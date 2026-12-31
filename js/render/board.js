// Draws a state on the page. Reads no input and knows no rules.
// Every pile and every card is one element for the life of the page: cards are moved
// between piles, never made again, so other pieces can hold on to them.
import { createDeck } from '../rules/cards.js';
import { FOUNDATIONS, PILES, TABLEAUS, getPile, pileKind } from '../rules/piles.js';
import { createCardElement, updateCardElement } from './card-view.js';

const LABELS = { stock: 'Stock', waste: 'Waste', foundation: 'Foundation', tableau: 'Column' };

function createPileElement(id) {
  const kind = pileKind(id);
  const index = id.split('-')[1];
  const el = document.createElement('div');
  el.className = `pile pile-${kind}`;
  el.dataset.pile = id;
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', index === undefined ? LABELS[kind] : `${LABELS[kind]} ${Number(index) + 1}`);
  return el;
}

export function createRenderer(root) {
  const piles = new Map(PILES.map((id) => [id, createPileElement(id)]));
  const cards = new Map(createDeck().map((card) => [card.id, createCardElement(card)]));

  const row = (className, ids) => {
    const el = document.createElement('div');
    el.className = className;
    el.append(...ids.map((id) => piles.get(id)));
    return el;
  };
  root.replaceChildren(row('row row-top', ['stock', 'waste', ...FOUNDATIONS]), row('row row-tableau', TABLEAUS));

  function renderPile(state, id) {
    const pile = getPile(state, id);
    const pileEl = piles.get(id);
    const kind = pileKind(id);
    let down = 0; // face-down and face-up cards lying under this one, in a column
    let up = 0;

    pile.forEach((card, i) => {
      const el = cards.get(card.id);
      updateCardElement(el, card);
      el.dataset.index = i;
      el.classList.toggle('is-top', i === pile.length - 1);
      el.style.setProperty('--down', kind === 'tableau' ? down : 0);
      el.style.setProperty('--up', kind === 'tableau' ? up : 0);
      // With draw three, the last three cards of the waste are spread out.
      const spread = kind === 'waste' && state.drawCount === 3 ? Math.min(3, pile.length) : 1;
      el.style.setProperty('--fan', Math.max(0, i - (pile.length - spread)));
      if (pileEl.children[i] !== el) pileEl.insertBefore(el, pileEl.children[i] ?? null);
      if (i < pile.length - 1) card.faceUp ? up++ : down++;
    });

    pileEl.style.setProperty('--down', down);
    pileEl.style.setProperty('--up', up);
    pileEl.classList.toggle('is-empty', pile.length === 0);
  }

  return {
    /** Make the page show this state. */
    render(state) {
      for (const id of PILES) renderPile(state, id);
      piles.get('stock').classList.toggle('can-recycle', !state.stock.length && state.waste.length > 0);
    },
    /** The element of a card, by id, such as 'H12'. */
    cardElement: (id) => cards.get(id),
    /** The element of a pile, by id, such as 'tableau-3'. */
    pileElement: (id) => piles.get(id),
  };
}
