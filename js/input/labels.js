// PIECE (a): words for the status line and the accessible names of piles and cards.
// Never touches the page, so Node can test it.
import { cardName } from '../rules/cards.js';
import { getPile, pileKind } from '../rules/piles.js';

const KIND_NAMES = { stock: 'Stock', waste: 'Waste', foundation: 'Foundation', tableau: 'Column' };

/** "Column 3" */
export function pileTitle(pile) {
  const kind = pileKind(pile);
  const index = pile.includes('-') ? Number(pile.split('-')[1]) + 1 : null;
  return index === null ? KIND_NAMES[kind] : `${KIND_NAMES[kind]} ${index}`;
}

/** A short accessible name for a pile, with its top card when it has one. */
export function pileLabel(state, pile) {
  const cards = getPile(state, pile);
  const kind = pileKind(pile);
  const title = pileTitle(pile);

  if (kind === 'stock') {
    const n = cards.length;
    if (n) return `Stock, ${n} face-down card${n === 1 ? '' : 's'}`;
    return state.waste.length ? 'Stock, empty, turn over waste' : 'Stock, empty';
  }
  if (!cards.length) return `${title}, empty`;

  const top = cardName(cards.at(-1));
  if (kind === 'waste') {
    const n = cards.length;
    return `Waste, ${n} card${n === 1 ? '' : 's'}, top card ${top}`;
  }
  if (kind === 'foundation') return `${title}, ${top}`;
  const n = cards.length;
  return `${title}, ${n} card${n === 1 ? '' : 's'}, top card ${top}`;
}

/** An accessible name for a card that says where it is in its pile. */
export function cardLabel(state, pile, index) {
  const cards = getPile(state, pile);
  const card = cards[index];
  if (!card) return '';
  const title = pileTitle(pile);
  const place = pileKind(pile) === 'tableau' ? `, card ${index + 1} of ${cards.length}` : '';
  return card.faceUp ? `${cardName(card)}, ${title}${place}` : `Face-down card, ${title}${place}`;
}

/** What the screen reader hears after cards are picked up. */
export function selectionMessage(state, { pile, count }) {
  const cards = getPile(state, pile).slice(-count);
  if (!cards.length) return '';
  if (count === 1) return `Picked up ${cardName(cards[0])} from ${pileTitle(pile)}.`;
  return `Picked up ${count} cards from ${pileTitle(pile)}.`;
}
