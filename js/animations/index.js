// PIECE (e), STUB: animations and the win celebration. Styled by css/animations.css.
import { isWon } from '../rules/win.js';

/**
 * main.js calls both functions on every change, around the render.
 * To do: note where the cards are in beforeRender, and in afterRender play them from there
 * to where they are now, with transforms only. Obey prefers-reduced-motion. Never hold up
 * the game: the player may move again while cards are still travelling.
 * To do: a real celebration. For now a win is a sentence.
 */
export function installAnimations({ announce }) {
  return {
    /** The page still shows change.previous. */
    beforeRender(change) {},
    /** The page now shows change.state. */
    afterRender({ cause, state }) {
      if (cause === 'move' && isWon(state)) announce('You won! Well played.');
    },
  };
}
