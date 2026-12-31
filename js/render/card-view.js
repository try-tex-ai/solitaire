// PIECE (b): what one card looks like. Styled by css/cards.css.
import { cardName, colorOf } from '../rules/cards.js';
import { cardBackSvg, cardFaceSvg } from '../../assets/cards/card-art.js';

let backMarkup;

/**
 * Make the element for a card, once. It must keep class "card" and data-card.
 * The SVG is drawn once here; rendering only switches the face and back with CSS.
 */
export function createCardElement(card) {
  const el = document.createElement('div');
  el.className = `card ${colorOf(card)}`;
  el.dataset.card = card.id;
  el.setAttribute('role', 'img');

  const face = document.createElement('div');
  face.className = 'card-face';
  face.setAttribute('aria-hidden', 'true');
  face.innerHTML = cardFaceSvg({ suit: card.suit, rank: card.rank });

  const back = document.createElement('div');
  back.className = 'card-back';
  back.setAttribute('aria-hidden', 'true');
  backMarkup ??= cardBackSvg();
  back.innerHTML = backMarkup;

  el.append(face, back);
  el.setAttribute('aria-label', card.faceUp ? cardName(card) : 'Face-down card');
  return el;
}

/** Bring the element up to date with the card. Called on every render; never redraws it. */
export function updateCardElement(el, card) {
  const hasUp = el.classList.contains('is-face-up');
  const hasDown = el.classList.contains('is-face-down');
  if (hasUp !== card.faceUp || hasDown === card.faceUp) {
    el.classList.toggle('is-face-up', card.faceUp);
    el.classList.toggle('is-face-down', !card.faceUp);
  }
  const label = card.faceUp ? cardName(card) : 'Face-down card';
  if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
}
