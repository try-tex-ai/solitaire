// PIECE (e): card animations and the win celebration. Styled by css/animations.css.
import { isWon } from '../rules/win.js';
import { RANKS, SUITS } from '../rules/cards.js';
import { startCelebration } from '../../src/celebration/celebration.js';
import { CELEBRATIONS } from '../../src/celebration/registry.js';
import {
  drawCard as drawSimpleCard,
  drawCardBack as drawSimpleBack,
} from '../../src/celebration/card-art.js';
import * as classicArt from '../../assets/cards/card-art.js';
import { allCards, celebrationOrigins, planAnimations, winStep } from './plan.js';
import { createFoundationBoard } from './foundations.js';
import { SURPRISE, createCelebrationChooser } from './choice.js';

const REDUCE_MOTION = '(prefers-reduced-motion: reduce)';
const WIN_TEXT = 'You won! Well played.';

function rectOf(el) {
  const box = el.getBoundingClientRect();
  return { left: box.left, top: box.top, width: box.width, height: box.height };
}

function createWinPanel(onNewGame) {
  const panel = document.createElement('div');
  panel.className = 'win-message';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'win-title');

  const title = document.createElement('h2');
  title.id = 'win-title';
  title.textContent = 'You won!';

  const text = document.createElement('p');
  text.textContent = 'All 52 cards are on the foundations.';

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'New game';
  button.addEventListener('click', onNewGame);

  panel.append(title, text, button);
  return panel;
}

export function installAnimations(game) {
  const { renderer, store, announce } = game;
  const reduceQuery = window.matchMedia?.(REDUCE_MOTION);
  const reduceMotion = () => Boolean(reduceQuery?.matches);

  let cardArt = new Map();
  let backArt = null;
  function preloadCardArt(art = classicArt) {
    cardArt = new Map();
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const image = new Image();
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
          art.cardFaceSvg({ suit, rank }),
        )}`;
        cardArt.set(`${suit}-${rank}`, image);
      }
    }
    backArt = new Image();
    backArt.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(art.cardBackSvg())}`;
  }
  preloadCardArt(game.theme?.art ?? classicArt);

  function drawCardArt(ctx, card, width, height) {
    const image = cardArt.get(`${card.suit}-${card.rank}`);
    if (image?.complete && image.naturalWidth > 0) {
      ctx.drawImage(image, 0, 0, width, height);
    } else {
      drawSimpleCard(ctx, card, width, height);
    }
  }
  function drawCardBackArt(ctx, width, height) {
    if (backArt?.complete && backArt.naturalWidth > 0) {
      ctx.drawImage(backArt, 0, 0, width, height);
    } else {
      drawSimpleBack(ctx, width, height);
    }
  }

  const running = new Map(); // card element -> Animation
  let pending = null; // what beforeRender saw, for afterRender
  let generation = 0; // bumps whenever a win is cleared, so stale callbacks are ignored
  let winActive = false;
  let celebration = null; // { stop() } while the show is running
  let preview = null; // { layer, handle } while a preview is running
  let winLayer = null; // the fixed layer under the toolbar that holds the canvas
  let panel = null; // the win message with its New game button
  let snappedOnPress = false; // pointerdown stopped a card in flight
  const chooser = createCelebrationChooser({ celebrations: CELEBRATIONS });
  const currentChoice = () => game.settings?.get('celebration') ?? SURPRISE;
  const foundations = createFoundationBoard({
    renderer, getState: () => store.getState(), doc: document,
  });

  function cancelAnimations() {
    for (const [el, animation] of running) {
      el.classList.remove('is-animating');
      try {
        animation.cancel();
      } catch {
        // It has already finished.
      }
    }
    running.clear();
  }

  // The moment a player reaches for anything, cards snap to the board so a drag
  // or a click starts from where the cards really are.
  window.addEventListener('pointerdown', () => {
    snappedOnPress = running.size > 0;
    cancelAnimations();
  }, true);

  // Snapping a card under the pointer can leave the browser's click pointing at
  // the pile it was flying over. Send that click to whatever is under the
  // pointer now. Nothing is sent when the click already lands on the right card.
  window.addEventListener('click', (event) => {
    if (!snappedOnPress) return;
    snappedOnPress = false;
    if (!event.isTrusted) return;
    const under = document.elementFromPoint(event.clientX, event.clientY);
    if (!under || under === event.target || !under.closest('.pile')) return;
    if (under.closest('.card') === event.target.closest('.card')) return;
    event.stopPropagation();
    event.preventDefault();
    under.dispatchEvent(new MouseEvent('click', {
      bubbles: true, cancelable: true, view: window, clientX: event.clientX, clientY: event.clientY,
    }));
  }, true);

  function measureCards(state) {
    const rects = {};
    for (const card of allCards(state)) {
      const el = renderer.cardElement(card.id);
      if (!el?.isConnected) continue;
      const box = el.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        rects[card.id] = { left: box.left, top: box.top, width: box.width, height: box.height };
      }
    }
    return rects;
  }

  function stockBox() {
    const el = renderer.pileElement('stock');
    return el?.isConnected ? rectOf(el) : null;
  }

  function animateCard({ id, dx, dy, delay, duration, flip }) {
    const el = renderer.cardElement(id);
    if (!el?.isConnected || typeof el.animate !== 'function') return;
    const flying = Math.abs(dx) > 0 || Math.abs(dy) > 0;
    const glide = `translate(${dx}px, ${dy}px)`;
    const rest = 'translate(0px, 0px)';
    const from = flip
      ? `perspective(700px) ${glide} rotateY(${flip === 'up' ? -75 : 75}deg)`
      : glide;
    const to = flip ? `perspective(700px) ${rest} rotateY(0deg)` : rest;
    let animation;
    try {
      animation = el.animate([{ transform: from }, { transform: to }], {
        duration,
        delay,
        easing: flip ? 'cubic-bezier(0.25, 0.7, 0.3, 1)' : 'cubic-bezier(0.2, 0.7, 0.3, 1)',
        fill: 'backwards',
      });
    } catch {
      return; // The browser cannot animate this card; it is already in place.
    }
    const forget = () => {
      if (running.get(el) !== animation) return;
      running.delete(el);
      el.classList.remove('is-animating');
    };
    animation.addEventListener('finish', forget);
    animation.addEventListener('cancel', forget);
    if (flying) el.classList.add('is-animating');
    running.set(el, animation);
  }

  function removeWin() {
    generation += 1;
    winActive = false;
    const current = celebration;
    celebration = null;
    if (current) {
      try {
        current.stop(); // Calls onDone, which sees the new generation and stops there.
      } catch (error) {
        console.error('Could not stop the old celebration', error);
      }
    }
    foundations.restore();
    winLayer?.remove();
    winLayer = null;
    panel?.remove();
    panel = null;
  }

  function showWinMessage(mine) {
    if (generation !== mine || panel) return;
    if (!isWon(store.getState())) return;
    panel = createWinPanel(() => game.newGame());
    document.body.append(panel);
    panel.querySelector('button')?.focus({ preventScroll: true });
  }

  function createLayer() {
    // A layer below the toolbar, so its buttons (New game, Undo, Settings) still work.
    const layer = document.createElement('div');
    layer.className = 'celebration-layer';
    const toolbar = document.querySelector('.toolbar');
    const toolbarBottom = toolbar ? toolbar.getBoundingClientRect().bottom : 0;
    if (toolbarBottom > 0) layer.style.top = `${toolbarBottom}px`;
    document.body.append(layer);
    return layer;
  }

  function sceneFor(layer, state) {
    const layerBox = layer.getBoundingClientRect();
    const boxes = state.foundations.map((_, i) => {
      const pile = renderer.pileElement(`foundation-${i}`);
      const box = pile.getBoundingClientRect();
      return {
        x: box.left - layerBox.left,
        y: box.top - layerBox.top,
        width: box.width,
        height: box.height,
      };
    });
    return {
      cards: allCards(state).map(({ suit, rank }) => ({ suit, rank })),
      origins: celebrationOrigins(state.foundations, boxes),
    };
  }

  function startWin(state) {
    const mine = ++generation;
    winActive = true;
    announce(WIN_TEXT);

    const layer = createLayer();
    winLayer = layer;
    const foundationShow = foundations.begin(state);

    const { cards, origins } = sceneFor(layer, state);
    const entry = chooser.next(currentChoice());
    const start = typeof entry?.start === 'function' ? entry.start : startCelebration;

    let handle = null;
    const done = () => {
      layer.remove();
      if (winLayer === layer) winLayer = null;
      if (generation !== mine) {
        foundationShow.restore();
        return;
      }
      if (celebration === handle) celebration = null;
      // If the whole show took every card off, the foundations stay empty
      // behind the win message. A show stopped before then puts them back.
      if (!foundationShow.foundationsEmptied()) foundationShow.restore();
      // Let a click that ended the show (New game, Undo) run first, so the
      // message cannot appear for a game that is already over.
      queueMicrotask(() => showWinMessage(mine));
    };

    try {
      handle = start({
        container: layer,
        cards,
        origins,
        reducedMotion: reduceMotion(),
        drawCard: drawCardArt,
        drawCardBack: drawCardBackArt,
        onCardLeave: (card) => foundationShow.leave(card),
        onDone: done,
      });
    } catch (error) {
      console.error('The win celebration could not start', error);
      foundationShow.restore();
      layer.remove();
      if (winLayer === layer) winLayer = null;
      queueMicrotask(() => showWinMessage(mine));
      return;
    }
    if (generation === mine) celebration = handle;
  }

  function restoreWinMessage() {
    if (winActive || panel || celebration) return;
    const mine = generation;
    queueMicrotask(() => {
      if (generation !== mine) return;
      if (winActive || panel || celebration) return;
      if (!isWon(store.getState())) return;
      winActive = true;
      announce(WIN_TEXT);
      showWinMessage(mine);
    });
  }

  function stopPreview({ restore = false } = {}) {
    const show = preview;
    if (!show) return;
    preview = null;
    try {
      show.handle?.stop();
    } catch (error) {
      console.error('Could not stop the celebration preview', error);
    }
    show.foundationShow.restore();
    show.layer.remove();
    if (restore) restoreWinMessage();
  }

  /** Play the chosen celebration over the table without changing the game. */
  function previewCelebration(choice = currentChoice()) {
    stopPreview();
    const state = store.getState();
    if (!state) return null;
    const entry = chooser.next(choice);
    if (!entry || typeof entry.start !== 'function') return null;
    if (winActive || celebration || winLayer || panel) removeWin();

    const layer = createLayer();
    const foundationShow = foundations.begin(state);
    const show = { layer, handle: null, foundationShow };
    const done = () => {
      layer.remove();
      foundationShow.restore();
      if (preview !== show) return;
      preview = null;
      restoreWinMessage();
    };
    try {
      const { cards, origins } = sceneFor(layer, state);
      show.handle = entry.start({
        container: layer,
        cards,
        origins,
        reducedMotion: reduceMotion(),
        drawCard: drawCardArt,
        drawCardBack: drawCardBackArt,
        onCardLeave: (card) => foundationShow.leave(card),
        onDone: done,
      });
    } catch (error) {
      console.error('The celebration preview could not start', error);
      foundationShow.restore();
      layer.remove();
      if (preview === show) preview = null;
      restoreWinMessage();
      return null;
    }
    preview = show;
    return {
      stop() {
        if (preview !== show) return;
        stopPreview({ restore: true });
      },
    };
  }

  function syncWin(change) {
    stopPreview();
    const active = winActive;
    const step = winStep({ cause: change.cause, won: isWon(change.state), active });
    if (step === 'keep') return;
    if (step === 'clear') {
      if (active || celebration || winLayer || panel) removeWin();
      return;
    }
    removeWin();
    if (step === 'celebrate') {
      startWin(change.state);
      return;
    }
    // A restored or redone win: show the message, never start the celebration.
    announce(WIN_TEXT);
    winActive = true;
    showWinMessage(generation);
  }

  game.theme?.onChange(({ art }) => {
    preloadCardArt(art);
    if (preview) stopPreview({ restore: true });
    if (celebration) {
      const state = store.getState();
      removeWin();
      if (isWon(state)) {
        winActive = true;
        announce(WIN_TEXT);
        showWinMessage(generation);
      }
    }
  });

  return {
    /** The page still shows change.previous. */
    beforeRender(change) {
      foundations.restore();
      const before = change.previous ? measureCards(change.previous) : {};
      const dealOrigin = stockBox();
      // Measure the cards as they look now, then put them back in place.
      cancelAnimations();
      pending = { before, dealOrigin };
    },

    /** The page now shows change.state. */
    afterRender(change) {
      const snapshot = pending;
      pending = null;

      // A drag that just dropped its cards may have left a transform on them.
      // Clear it before measuring where the cards now belong.
      for (const card of allCards(change.state)) {
        renderer.cardElement(card.id)?.style.removeProperty('transform');
      }

      const after = measureCards(change.state);
      if (snapshot) {
        const plan = planAnimations({
          cause: change.cause,
          move: change.move,
          previous: change.previous,
          state: change.state,
          before: snapshot.before,
          after,
          dealOrigin: snapshot.dealOrigin,
          reducedMotion: reduceMotion(),
        });
        for (const item of plan) animateCard(item);
      }
      syncWin(change);
    },

    /** Play the chosen celebration over the table straight away. Returns a handle or null. */
    preview: previewCelebration,
  };
}
