// Puts the pieces together. Each piece is installed once, in this order, and gets the
// same `game` object. ARCHITECTURE.md describes it.
import { createStore } from './store.js';
import { createRenderer } from './render/board.js';
import { installSettings } from './persistence/settings.js';
import { installPersistence } from './persistence/index.js';
import { installAnimations } from './animations/index.js';
import { installHistory } from './history/index.js';
import { installScore } from './score/index.js';
import { installInput } from './input/index.js';
import { installFinish } from './finish/index.js';
import { pickSeed } from './deals/pick.js';
import { installThemes } from './themes/index.js';

const byId = (id) => document.getElementById(id);

const game = {
  store: createStore(),
  board: byId('board'),
  slots: {
    history: byId('slot-history'),
    settings: byId('slot-settings'),
    score: byId('slot-score'),
  },
  /** Show the player one short sentence. Screen readers read it out. */
  announce(text) {
    byId('status').textContent = text;
  },
  /** Deal a new game. Without a seed it picks a winnable deal for the draw setting. */
  newGame({ seed, drawCount = game.settings.get('drawCount') } = {}) {
    game.store.newGame({ seed: seed ?? pickSeed(drawCount), drawCount });
  },
};

game.theme = await installThemes();
game.settings = installSettings(game);
game.renderer = createRenderer(game.board, { theme: game.theme });
game.animations = installAnimations(game);

// The first subscriber, so the page is up to date before any other piece hears of a change.
game.store.subscribe((change) => {
  game.announce('');
  game.animations.beforeRender(change);
  game.renderer.render(change.state);
  game.animations.afterRender(change);
});

game.history = installHistory(game);
game.score = installScore(game);
game.persistence = installPersistence(game);
game.input = installInput(game);
game.finish = installFinish(game);

byId('new-game').addEventListener('click', () => game.newGame());

// ?seed=123 deals a known game, which makes a bug easy to show again.
const seed = new URLSearchParams(location.search).get('seed');
if (seed !== null && /^\d{1,10}$/.test(seed) && Number(seed) < 2 ** 32) {
  game.newGame({ seed: Number(seed) });
} else if (!game.persistence.resume()) {
  game.newGame();
}

// For trying things in the browser console. No module may rely on it.
globalThis.solitaire = game;
