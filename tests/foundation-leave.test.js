import test from 'node:test';
import assert from 'node:assert/strict';
import { createFoundationBoard, GONE_CLASS, cardIdFor } from '../js/animations/foundations.js';
import { position, run } from './helpers.js';

function fakeElement(classes = []) {
  const set = new Set(classes);
  return {
    classList: {
      add: (name) => set.add(name),
      remove: (name) => set.delete(name),
      contains: (name) => set.has(name),
      toggle(name, force) {
        if (force === undefined) {
          if (set.has(name)) set.delete(name);
          else set.add(name);
        } else if (force) set.add(name);
        else set.delete(name);
      },
    },
  };
}

function fakeBoard(state) {
  const cardEls = new Map();
  const pileEls = new Map();
  const all = [
    ...state.stock, ...state.waste, ...state.foundations.flat(), ...state.tableau.flat(),
  ];
  for (const card of all) cardEls.set(card.id, fakeElement());
  for (let i = 0; i < 4; i += 1) {
    const el = fakeElement(state.foundations[i].length === 0 ? ['is-empty'] : []);
    el.focus = (options) => {
      doc.activeElement = el;
      el.focusOptions = options;
    };
    pileEls.set(`foundation-${i}`, el);
  }
  const doc = { activeElement: null };
  let current = state;
  const board = createFoundationBoard({
    renderer: {
      cardElement: (id) => cardEls.get(id),
      pileElement: (id) => pileEls.get(id),
    },
    getState: () => current,
    doc,
  });
  return {
    board,
    cardEls,
    pileEls,
    doc,
    setState(next) { current = next; },
  };
}

test('card ids are the same ids the rules use', () => {
  assert.equal(cardIdFor({ suit: 'spades', rank: 12 }), 'S12');
  assert.equal(cardIdFor({ suit: 'clubs', rank: 1 }), 'C1');
  assert.equal(cardIdFor(null), null);
  assert.equal(cardIdFor({ suit: '', rank: 1 }), null);
  assert.equal(cardIdFor({ suit: 'hearts', rank: '1' }), null);
});

test('preview takes only really present foundation cards off, one at a time', () => {
  const state = position({
    stock: 'H1',
    foundations: ['C1 C2 C3', 'D1', '', 'S1 S2'],
    tableau: ['C4'],
  });
  const { board, cardEls, pileEls } = fakeBoard(state);
  const show = board.begin(state);

  // Cards that are not on a foundation in this state were flown by the show,
  // but they are not hidden on the board.
  show.leave({ suit: 'clubs', rank: 4 });
  show.leave({ suit: 'hearts', rank: 1 });
  assert.equal(cardEls.get('C4').classList.contains(GONE_CLASS), false);
  assert.equal(cardEls.get('H1').classList.contains(GONE_CLASS), false);
  assert.equal(show.foundationsEmptied(), false);

  show.leave({ suit: 'clubs', rank: 3 });
  assert.equal(cardEls.get('C3').classList.contains(GONE_CLASS), true);
  assert.equal(cardEls.get('C2').classList.contains(GONE_CLASS), false, 'the card below still shows');
  assert.equal(pileEls.get('foundation-0').classList.contains('is-empty'), false);

  show.leave({ suit: 'clubs', rank: 3 }); // Defensive: a repeated report changes nothing.
  show.leave({ suit: 'clubs', rank: 2 });
  show.leave({ suit: 'clubs', rank: 1 });
  assert.equal(cardEls.get('C1').classList.contains(GONE_CLASS), true);
  assert.equal(pileEls.get('foundation-0').classList.contains('is-empty'), true);

  show.leave({ suit: 'diamonds', rank: 1 });
  show.leave({ suit: 'spades', rank: 2 });
  assert.equal(pileEls.get('foundation-3').classList.contains('is-empty'), false);
  show.leave({ suit: 'spades', rank: 1 });
  assert.equal(pileEls.get('foundation-3').classList.contains('is-empty'), true);
  assert.equal(show.foundationsEmptied(), true);

  show.restore();
  for (const el of cardEls.values()) assert.equal(el.classList.contains(GONE_CLASS), false);
  assert.equal(pileEls.get('foundation-0').classList.contains('is-empty'), false);
  assert.equal(pileEls.get('foundation-1').classList.contains('is-empty'), false);
  assert.equal(pileEls.get('foundation-2').classList.contains('is-empty'), true);
  assert.equal(pileEls.get('foundation-3').classList.contains('is-empty'), false);
});

test('a completed win keeps its foundations empty; restore follows the current state', () => {
  const won = position({
    foundations: [run('C', 13), run('D', 13), run('H', 13), run('S', 13)],
  });
  const { board, cardEls, pileEls, setState } = fakeBoard(won);
  const show = board.begin(won);
  for (const suit of ['spades', 'hearts', 'diamonds', 'clubs']) {
    for (let rank = 13; rank >= 1; rank -= 1) show.leave({ suit, rank });
  }
  assert.equal(show.foundationsEmptied(), true);
  for (const el of cardEls.values()) {
    assert.equal(el.classList.contains(GONE_CLASS), true);
  }
  for (let i = 0; i < 4; i += 1) {
    assert.equal(pileEls.get(`foundation-${i}`).classList.contains('is-empty'), true);
  }

  // An undo puts one king back: every foundation is non-empty again.
  const undone = position({
    foundations: [run('C', 12), run('D', 13), run('H', 13), run('S', 13)],
    tableau: ['C13'],
  });
  setState(undone);
  board.restore();
  for (const el of cardEls.values()) assert.equal(el.classList.contains(GONE_CLASS), false);
  for (let i = 0; i < 4; i += 1) {
    assert.equal(pileEls.get(`foundation-${i}`).classList.contains('is-empty'), false);
  }

  // A new deal after a finished show leaves the genuinely empty foundations marked empty.
  const second = fakeBoard(won);
  const secondShow = second.board.begin(won);
  for (const suit of ['spades', 'hearts', 'diamonds', 'clubs']) {
    for (let rank = 13; rank >= 1; rank -= 1) secondShow.leave({ suit, rank });
  }
  second.setState(position());
  second.board.restore();
  for (let i = 0; i < 4; i += 1) {
    assert.equal(second.pileEls.get(`foundation-${i}`).classList.contains('is-empty'), true);
  }
});

test('a finished show stays hidden for an undo or new game until the board restores it', () => {
  const state = position({ foundations: ['C1', 'D1', '', 'S1'] });
  const { board, cardEls, pileEls, setState } = fakeBoard(state);
  const show = board.begin(state);
  show.leave({ suit: 'clubs', rank: 1 });
  show.leave({ suit: 'diamonds', rank: 1 });
  show.leave({ suit: 'spades', rank: 1 });
  assert.equal(cardEls.get('C1').classList.contains(GONE_CLASS), true);

  setState(position());
  board.restore();
  assert.equal(cardEls.get('C1').classList.contains(GONE_CLASS), false);
  for (let i = 0; i < 4; i += 1) {
    assert.equal(pileEls.get(`foundation-${i}`).classList.contains('is-empty'), true);
  }
});

test('hiding the focused card keeps keyboard focus on its foundation pile', () => {
  const state = position({ foundations: ['C1', '', '', ''] });
  const { board, cardEls, pileEls, doc } = fakeBoard(state);
  const cardEl = cardEls.get('C1');
  const pileEl = pileEls.get('foundation-0');
  doc.activeElement = cardEl;
  const show = board.begin(state);
  show.leave({ suit: 'clubs', rank: 1 });
  assert.equal(doc.activeElement, pileEl);
  assert.deepEqual(pileEl.focusOptions, { preventScroll: true });
  assert.equal(cardEl.classList.contains(GONE_CLASS), true);
});

test('starting a new show restores the old one and stale handles cannot clobber it', () => {
  const state = position({ foundations: ['C1 C2', 'D1', '', ''] });
  const { board, cardEls, pileEls } = fakeBoard(state);
  const first = board.begin(state);
  first.leave({ suit: 'clubs', rank: 2 });
  assert.equal(cardEls.get('C2').classList.contains(GONE_CLASS), true);

  const second = board.begin(state);
  assert.equal(cardEls.get('C2').classList.contains(GONE_CLASS), false);
  assert.equal(pileEls.get('foundation-0').classList.contains('is-empty'), false);

  first.restore();
  second.leave({ suit: 'clubs', rank: 2 });
  assert.equal(cardEls.get('C2').classList.contains(GONE_CLASS), true);
  first.leave({ suit: 'clubs', rank: 1 });
  assert.equal(cardEls.get('C1').classList.contains(GONE_CLASS), false, 'old show is dead');
  board.restore();
  assert.equal(cardEls.get('C2').classList.contains(GONE_CLASS), false);
});
