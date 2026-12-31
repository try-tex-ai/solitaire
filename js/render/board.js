// Draws a state on the page. Reads no input and knows no rules.
// Every pile and every card is one element for the life of the page: cards are moved
// between piles, never made again, so other pieces can hold on to them.
import { createDeck } from '../rules/cards.js';
import { FOUNDATIONS, PILES, TABLEAUS, getPile, pileKind } from '../rules/piles.js';
import * as classicArt from '../../assets/cards/card-art.js';
import { createCardElement, redrawCardElement, updateCardElement } from './card-view.js';
import { boardMetrics, columnSteps, WASTE_FAN_STEP } from './layout.js';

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

export function createRenderer(root, { theme } = {}) {
  const piles = new Map(PILES.map((id) => [id, createPileElement(id)]));
  const deck = createDeck();
  let art = theme?.art ?? classicArt;
  let backMarkup = art.cardBackSvg();
  const cards = new Map(deck.map((card) => [card.id, createCardElement(card, art, backMarkup)]));
  const table = root.parentElement;
  let resizeFrame = 0;

  const row = (className, ids) => {
    const el = document.createElement('div');
    el.className = className;
    el.append(...ids.map((id) => piles.get(id)));
    return el;
  };
  root.replaceChildren(row('row row-top', ['stock', 'waste', ...FOUNDATIONS]), row('row row-tableau', TABLEAUS));

  function updateLayout() {
    if (!table) return;
    const tableStyle = getComputedStyle(table);
    const padLeft = parseFloat(tableStyle.paddingLeft) || 0;
    const padRight = parseFloat(tableStyle.paddingRight) || 0;
    const padBottom = parseFloat(tableStyle.paddingBottom) || 0;
    const width = table.clientWidth - padLeft - padRight;
    const metrics = boardMetrics({ width, height: window.innerHeight });

    root.style.setProperty('--gap', `${metrics.gap}px`);
    root.style.setProperty('--card-w', `${metrics.cardW}px`);
    root.style.setProperty('--card-h', `${metrics.cardH}px`);
    root.style.setProperty('--fan-step', `${WASTE_FAN_STEP}`);

    const tableauRow = root.querySelector('.row-tableau');
    const status = document.querySelector('.status');
    const tableauTop = tableauRow ? tableauRow.getBoundingClientRect().top + window.scrollY : 0;
    const statusHeight = status ? status.getBoundingClientRect().height : 0;
    const availableHeight = Math.max(
      metrics.cardH,
      window.scrollY + window.innerHeight - tableauTop - statusHeight - padBottom,
    );

    for (const id of TABLEAUS) {
      const pileEl = piles.get(id);
      const down = Number(pileEl.style.getPropertyValue('--down')) || 0;
      const up = Number(pileEl.style.getPropertyValue('--up')) || 0;
      const steps = columnSteps({ cardH: metrics.cardH, down, up, availableHeight });
      pileEl.style.setProperty('--step-down', `${steps.stepDown}px`);
      pileEl.style.setProperty('--step-up', `${steps.stepUp}px`);
    }
  }

  const scheduleLayout = () => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      updateLayout();
    });
  };
  window.addEventListener('resize', scheduleLayout, { passive: true });
  if (document.fonts?.ready) document.fonts.ready.then(scheduleLayout);

  theme?.onChange(({ art: nextArt }) => {
    art = nextArt ?? classicArt;
    backMarkup = art.cardBackSvg();
    for (const card of deck) redrawCardElement(cards.get(card.id), card, art, backMarkup);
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
      updateLayout();
    },
    /** The element of a card, by id, such as 'H12'. */
    cardElement: (id) => cards.get(id),
    /** The element of a pile, by id, such as 'tableau-3'. */
    pileElement: (id) => piles.get(id),
  };
}
