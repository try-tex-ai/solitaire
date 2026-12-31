// The opening position. Never touches the page.
import { createDeck, shuffle } from './cards.js';

export const STATE_VERSION = 1;

/**
 * Deal a new game. The same seed always gives the same cards.
 * @param {{seed: number, drawCount?: 1|3}} options seed is a whole number from 0 to 4294967295
 */
export function deal({ seed, drawCount = 1 }) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new Error('seed must be a whole number from 0 to 4294967295');
  }
  if (drawCount !== 1 && drawCount !== 3) throw new Error('drawCount must be 1 or 3');

  const stock = shuffle(createDeck(), seed);
  const tableau = [[], [], [], [], [], [], []];
  for (let row = 0; row < 7; row++) {
    for (let column = row; column < 7; column++) {
      tableau[column].push({ ...stock.pop(), faceUp: column === row });
    }
  }
  return {
    version: STATE_VERSION,
    seed,
    drawCount,
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
  };
}
