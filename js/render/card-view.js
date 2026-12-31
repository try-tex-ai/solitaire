// PIECE (b): what one card looks like. Styled by css/cards.css.
import { cardName, colorOf } from '../rules/cards.js';

// U+FE0E asks for the plain text form of the symbol, not an emoji.
const SYMBOLS = { spades: '\u2660\uFE0E', hearts: '\u2665\uFE0E', diamonds: '\u2666\uFE0E', clubs: '\u2663\uFE0E' };
const LETTERS = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

function span(className, text) {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

/** Make the element for a card, once. It must keep class "card" and data-card. */
export function createCardElement(card) {
  const el = document.createElement('div');
  el.className = `card ${colorOf(card)}`;
  el.dataset.card = card.id;
  el.setAttribute('role', 'img');
  const rank = LETTERS[card.rank] ?? String(card.rank);
  const face = document.createElement('div');
  face.className = 'card-face';
  face.append(span('card-corner', rank + SYMBOLS[card.suit]), span('card-pip', SYMBOLS[card.suit]));
  const back = document.createElement('div');
  back.className = 'card-back';
  el.append(face, back);
  return el;
}

/** Bring the element up to date with the card. Called on every render. */
export function updateCardElement(el, card) {
  el.classList.toggle('is-face-up', card.faceUp);
  el.classList.toggle('is-face-down', !card.faceUp);
  el.setAttribute('aria-label', card.faceUp ? cardName(card) : 'Face-down card');
}
