// Cards, and a shuffle that a seed makes repeatable. Never touches the page.

/** @typedef {'clubs'|'diamonds'|'hearts'|'spades'} Suit */
/** The id is the first letter of the suit and the rank, such as 'H12'. */
/** @typedef {{id: string, suit: Suit, rank: number, faceUp: boolean}} Card */

export const SUITS = Object.freeze(['clubs', 'diamonds', 'hearts', 'spades']);
export const RANKS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);

const SUIT_NAMES = { clubs: 'Clubs', diamonds: 'Diamonds', hearts: 'Hearts', spades: 'Spades' };
const RANK_NAMES = { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' };

export const colorOf = (card) => (card.suit === 'hearts' || card.suit === 'diamonds' ? 'red' : 'black');

/** "Queen of Hearts" */
export const cardName = (card) =>
  `${RANK_NAMES[card.rank] ?? card.rank} of ${SUIT_NAMES[card.suit]}`;

/** The 52 cards in a fixed order, face down. */
export const createDeck = () =>
  SUITS.flatMap((suit) =>
    RANKS.map((rank) => ({ id: suit[0].toUpperCase() + rank, suit, rank, faceUp: false })),
  );

/** A generator of numbers in [0, 1) that always gives the same run for a seed (mulberry32). */
export function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled copy (Fisher-Yates). */
export function shuffle(cards, seed) {
  const random = createRandom(seed);
  const result = [...cards];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
