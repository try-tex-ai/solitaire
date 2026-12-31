// PIECE (a): input. Turns what the player does into store.dispatch(move). Draws nothing.
import { createSelection } from './selection.js';
import { installClick } from './click.js';
import { installDrag } from './drag.js';
import { installKeyboard } from './keyboard.js';

/** @returns {{selection: ReturnType<typeof createSelection>}} */
export function installInput(game) {
  const selection = createSelection(game);
  installClick(game, selection);
  installDrag(game, selection);
  installKeyboard(game, selection);
  return { selection };
}
