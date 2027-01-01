// Draws a state on the page. Reads no input and knows no rules.
// Every pile and every card is one element for the life of the page: cards are moved
// between piles, never made again, so other pieces can hold on to them.
import { createDeck } from '../rules/cards.js';
import { FOUNDATIONS, PILES, TABLEAUS, getPile, pileKind } from '../rules/piles.js';
import * as classicArt from '../../assets/cards/card-art.js';
import { createCardElement, redrawCardElement, updateCardElement } from './card-view.js';
import {
  boardMetrics,
  columnSteps,
  fitScale,
  nextBoardScale,
  statusReserve,
  WASTE_FAN_STEP,
} from './layout.js';

const LABELS = { stock: 'Stock', waste: 'Waste', foundation: 'Foundation', tableau: 'Column' };

/** An element's height including its vertical margins. */
function boxHeight(el) {
  const style = getComputedStyle(el);
  return el.getBoundingClientRect().height
    + (parseFloat(style.marginTop) || 0)
    + (parseFloat(style.marginBottom) || 0);
}

/** The room an empty status line and a one-line status line take in the active theme. */
function probeStatus(status) {
  const host = status?.parentElement;
  if (!host) return { empty: 0, oneLine: 0 };
  const probe = status.cloneNode(false);
  for (const name of ['id', 'role', 'aria-live', 'aria-atomic']) probe.removeAttribute(name);
  probe.setAttribute('aria-hidden', 'true');
  probe.textContent = '\u00a0';
  probe.style.cssText = 'position: fixed; left: 0; top: 0; visibility: hidden; pointer-events: none;';
  host.append(probe);
  const oneLine = boxHeight(probe);
  probe.textContent = '';
  const empty = boxHeight(probe);
  probe.remove();
  return { empty, oneLine };
}

/** The room the status line needs right now: its empty, one-line or wrapped height. */
function statusRoom(status, probe) {
  if (!status) return 0;
  return statusReserve({ ...probe, actual: boxHeight(status) });
}

/** True for the opening position of a deal, which starts with the classic card size. */
function isFreshDeal(state) {
  return Boolean(state)
    && state.waste.length === 0
    && state.foundations.every((pile) => pile.length === 0)
    && state.stock.length === 24
    && state.tableau.every((pile, i) => pile.length === i + 1);
}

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

export function createRenderer(root, { theme } = {}) {
  const piles = new Map(PILES.map((id) => [id, createPileElement(id)]));
  const deck = createDeck();
  let art = theme?.art ?? classicArt;
  let backMarkup = art.cardBackSvg();
  const cards = new Map(deck.map((card) => [card.id, createCardElement(card, art, backMarkup)]));
  const table = root.parentElement;
  let resizeFrame = 0;
  let cardScale = 1;
  let statusProbe = { empty: 0, oneLine: 0 };
  let statusProbeKey = '';

  const row = (className, ids) => {
    const el = document.createElement('div');
    el.className = className;
    el.append(...ids.map((id) => piles.get(id)));
    return el;
  };
  root.replaceChildren(row('row row-top', ['stock', 'waste', ...FOUNDATIONS]), row('row row-tableau', TABLEAUS));

  function updateLayout({ resetScale = false, resetStatus = false } = {}) {
    if (!table) return;
    const tableStyle = getComputedStyle(table);
    const padLeft = parseFloat(tableStyle.paddingLeft) || 0;
    const padRight = parseFloat(tableStyle.paddingRight) || 0;
    const padBottom = parseFloat(tableStyle.paddingBottom) || 0;
    const width = table.clientWidth - padLeft - padRight;
    const base = boardMetrics({ width, height: window.innerHeight });

    root.style.setProperty('--gap', `${base.gap}px`);
    root.style.setProperty('--fan-step', `${WASTE_FAN_STEP}`);

    const tableauRow = root.querySelector('.row-tableau');
    if (!tableauRow) return;
    const rowTop = root.querySelector('.row-top');
    const status = document.querySelector('.status');
    const tableauTop = tableauRow.getBoundingClientRect().top + window.scrollY;
    const appliedHeight = rowTop ? rowTop.getBoundingClientRect().height : base.cardH;
    // The top row is exactly one card tall, so everything above it stays put when
    // the cards shrink and the room left for the top row and the tallest column is
    // measured from the real toolbar, table padding, gap and status line.
    const chromeAbove = tableauTop - appliedHeight;
    const statusKey = `${document.documentElement.dataset.theme ?? ''}|${status?.className ?? ''}`;
    if (resetStatus || statusKey !== statusProbeKey) {
      statusProbe = probeStatus(status);
      statusProbeKey = statusKey;
    }
    const statusHeight = statusRoom(status, statusProbe);
    const boardRoom = window.scrollY + window.innerHeight - chromeAbove - statusHeight - padBottom;

    const columns = TABLEAUS.map((id) => {
      const pileEl = piles.get(id);
      return {
        down: Number(pileEl.style.getPropertyValue('--down')) || 0,
        up: Number(pileEl.style.getPropertyValue('--up')) || 0,
      };
    });
    const needed = fitScale({
      cardW: base.cardW,
      cardH: base.cardH,
      columns,
      boardRoom,
    });
    cardScale = nextBoardScale({ current: cardScale, needed, reset: resetScale });

    const cardW = base.cardW * cardScale;
    const cardH = base.cardH * cardScale;
    root.style.setProperty('--card-w', `${cardW}px`);
    root.style.setProperty('--card-h', `${cardH}px`);

    const availableHeight = Math.max(cardH, boardRoom - cardH);
    TABLEAUS.forEach((id, i) => {
      const pileEl = piles.get(id);
      const { down, up } = columns[i];
      const steps = columnSteps({ cardH, down, up, availableHeight });
      pileEl.style.setProperty('--step-down', `${steps.stepDown}px`);
      pileEl.style.setProperty('--step-up', `${steps.stepUp}px`);
    });
  }

  const scheduleLayout = () => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      updateLayout({ resetScale: true, resetStatus: true });
    });
  };
  window.addEventListener('resize', scheduleLayout, { passive: true });
  if (document.fonts?.ready) document.fonts.ready.then(scheduleLayout);

  // The toolbar can change height without a window resize, such as when another
  // piece adds a control to it. Keep the board in step with the real toolbar height.
  const toolbar = document.querySelector('.toolbar');
  if (toolbar && typeof ResizeObserver === 'function') {
    let lastBox = toolbar.getBoundingClientRect();
    new ResizeObserver(() => {
      const box = toolbar.getBoundingClientRect();
      if (Math.abs(box.height - lastBox.height) < 0.5 && Math.abs(box.width - lastBox.width) < 0.5) return;
      lastBox = box;
      updateLayout();
    }).observe(toolbar);
  }

  // A message can wrap to a new line without a window resize. Keep the board in
  // step with the real status height so the page never grows past the window.
  const statusEl = document.querySelector('.status');
  if (statusEl && typeof MutationObserver === 'function') {
    new MutationObserver(() => updateLayout()).observe(statusEl, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }
  if (statusEl && typeof ResizeObserver === 'function') {
    new ResizeObserver(() => updateLayout()).observe(statusEl);
  }

  theme?.onChange(({ art: nextArt }) => {
    art = nextArt ?? classicArt;
    backMarkup = art.cardBackSvg();
    for (const card of deck) redrawCardElement(cards.get(card.id), card, art, backMarkup);
    updateLayout({ resetScale: true, resetStatus: true });
  });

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
      if (isFreshDeal(state)) cardScale = 1;
      updateLayout();
    },
    /** The element of a card, by id, such as 'H12'. */
    cardElement: (id) => cards.get(id),
    /** The element of a pile, by id, such as 'tableau-3'. */
    pileElement: (id) => piles.get(id),
  };
}
