import {
  TILT, TIMING, createFlock, isFinishedFlock, resizeFlock, sampleFlock, stillFlock,
} from './flock-physics.js';
import { canvasScale } from './physics.js';
import { drawCard as defaultDrawCard } from './card-art.js';

export { TIMING };

const playing = new WeakMap(); // container -> stop()
const SHADOW_PX = 128;
const MAX_SPRITE_CSS_W = 96;
const MAX_CANVAS_PIXELS = 4_000_000;
const BEAK = '#e0a43a';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Sharp on high-density screens, but a full 4K canvas every frame is more
// than a software renderer or a modest laptop can keep up with.
function flockScale(width, height, dpr) {
  const base = canvasScale(width, height, dpr);
  const area = Math.max(1, width * height);
  return Math.min(base, Math.max(1, Math.sqrt(MAX_CANVAS_PIXELS / area)));
}

/** See README.md in this directory for the interface. */
export function startCelebration({
  container, cards = [], origins = [], reducedMotion, onDone, onCardLeave,
  drawCard = defaultDrawCard,
}) {
  playing.get(container)?.();

  const doc = container.ownerDocument;
  const win = doc.defaultView;
  const still = reducedMotion
    ?? win.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ?? false;

  const canvas = doc.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    width: '100%',
    height: '100%',
    zIndex: '1000',
    touchAction: 'none',
  });
  const ctx = canvas.getContext('2d');

  let width = 0;
  let height = 0;
  let scale = 1;
  let ended = false;
  let frameId = null;
  let timer = null;
  let observer = null;
  let pressed = false;
  let sim = null;
  let positionBefore = null; // the inline position we replaced, if we did
  let spriteW = 0;
  let spriteH = 0;
  let spriteScale = 1;
  let shadow = null;
  const sprites = new Map(); // bird index -> picture of its card
  const reported = new Set(); // bird indexes already handed to onCardLeave

  // Tell the game as each card is first painted, so its foundation card can be
  // hidden in the same frame. A failing callback must not stop the show.
  function reportLeaving(states) {
    if (typeof onCardLeave !== 'function' || ended) return;
    for (const state of states) {
      if (!state.visible) continue;
      const { index, card } = state.bird;
      if (reported.has(index)) continue;
      reported.add(index);
      try {
        onCardLeave({ suit: card.suit, rank: card.rank });
      } catch {
        // Keep the show going even if the game's callback fails.
      }
      if (ended) return;
    }
  }

  function finish() {
    if (ended) return;
    ended = true;
    if (frameId !== null) win.cancelAnimationFrame(frameId);
    if (timer !== null) win.clearTimeout(timer);
    observer?.disconnect();
    win.removeEventListener('resize', onResize);
    win.removeEventListener('pointerdown', onPointerDown, true);
    win.removeEventListener('click', onClick, true);
    win.removeEventListener('keydown', onKeyDown, true);
    canvas.remove();
    // Some phones keep a canvas's memory until it is made empty.
    for (const picture of [canvas, shadow, ...sprites.values()]) {
      if (picture) picture.width = 0;
    }
    sprites.clear();
    shadow = null;
    if (positionBefore !== null) container.style.position = positionBefore;
    if (playing.get(container) === finish) playing.delete(container);
    onDone?.();
  }

  // Whatever goes wrong while drawing (say, in a caller's drawCard), the game
  // must not be left under a dead canvas.
  function guarded(work) {
    try {
      work();
    } catch (error) {
      finish();
      throw error;
    }
  }

  function onPointerDown(event) {
    pressed = true;
    if (event.target === canvas) event.stopPropagation();
  }

  // Only a press that began during the celebration counts. The press that made
  // the winning move may still be on its way to becoming a click.
  function onClick(event) {
    if (!pressed) return;
    if (event.target === canvas) {
      event.stopPropagation();
      event.preventDefault();
    }
    finish();
  }

  function onKeyDown(event) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    finish();
  }

  function onResize() {
    guarded(() => {
      if (measure() && still) drawStill();
    });
  }

  /** Fit the canvas to the container. True if it changed. */
  function measure() {
    const newWidth = container.clientWidth;
    const newHeight = container.clientHeight;
    const newScale = flockScale(newWidth, newHeight, win.devicePixelRatio);
    if (newWidth === width && newHeight === height && newScale === scale) return false;
    width = newWidth;
    height = newHeight;
    scale = newScale;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    if (sim && width > 0 && height > 0) resizeFlock(sim, width, height);
    return true;
  }

  function buildSprites() {
    for (const picture of sprites.values()) picture.width = 0;
    sprites.clear();
    if (!sim || sim.birds.length === 0) return;
    spriteW = Math.max(sim.flightWidth, Math.min(sim.cardWidth, MAX_SPRITE_CSS_W));
    spriteH = spriteW * sim.aspect;
    const pw = Math.max(2, Math.ceil((spriteW * spriteScale) / 2) * 2);
    const ph = Math.max(1, Math.ceil(spriteH * spriteScale));
    for (const bird of sim.birds) {
      const image = doc.createElement('canvas');
      image.width = pw;
      image.height = ph;
      sprites.set(bird.index, image);
      const imageCtx = image.getContext('2d');
      imageCtx.scale(pw / spriteW, ph / spriteH);
      drawCard(imageCtx, bird.card, spriteW, spriteH);
    }
  }

  function buildShadow() {
    if (shadow) shadow.width = 0;
    shadow = doc.createElement('canvas');
    shadow.width = SHADOW_PX;
    shadow.height = SHADOW_PX;
    const c = shadow.getContext('2d');
    const gradient = c.createRadialGradient(
      SHADOW_PX / 2, SHADOW_PX / 2, 0,
      SHADOW_PX / 2, SHADOW_PX / 2, SHADOW_PX / 2,
    );
    gradient.addColorStop(0, 'rgba(8, 22, 20, 0.68)');
    gradient.addColorStop(0.45, 'rgba(8, 22, 20, 0.48)');
    gradient.addColorStop(0.8, 'rgba(8, 22, 20, 0.14)');
    gradient.addColorStop(1, 'rgba(8, 22, 20, 0)');
    c.fillStyle = gradient;
    c.fillRect(0, 0, SHADOW_PX, SHADOW_PX);
  }

  function drawShadow(state, size) {
    if (!shadow) return;
    const { x, y, heading, spin, fold, width: w, height: h, altitude, shadow: strength, alpha } = state;
    const ox = x * scale + (4 + altitude * 20) * size;
    const oy = y * scale + (10 + altitude * 34) * size;
    const angle = heading * spin;
    const cosH = Math.cos(angle);
    const sinH = Math.sin(angle);
    const spread = 0.88 + 0.12 * Math.cos(fold);
    const rx = (w * 0.62 * (1 - spin) + h * 0.46 * spin) * spread;
    const ry = h * 0.42 * (1 - spin) + w * 0.50 * spin;
    const amount = clamp(strength * alpha * (0.95 - altitude * 0.45), 0, 1) * 0.95;
    ctx.globalAlpha = amount;
    ctx.setTransform(cosH * scale, sinH * scale, -sinH * scale, cosH * scale, ox, oy);
    ctx.drawImage(shadow, -rx, -ry, rx * 2, ry * 2);
    ctx.globalAlpha = 1;
  }

  // The card's long axis is the wingspan: fold it across the middle and each
  // half is a wing. Until take-off turns it into a bird, the card lies upright.
  function cardMatrix(state, angle, side) {
    const { heading, spin } = state;
    const s = spin;
    const cosH = Math.cos(heading);
    const sinH = Math.sin(heading);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const norm = 1 / Math.hypot(1 - s, s);
    return {
      M11: norm * ((1 - s) - s * sinH),
      M12: norm * (-s * cosA * cosH),
      M21: norm * (s * cosH),
      M22: norm * ((1 - s) - s * cosA * sinH - s * side * sinA * TILT),
    };
  }

  /** Paint one wing half of a folded card, shaded as it tilts. */
  function drawWing(sprite, state, side, angle) {
    const { x, y, width: w, height: h } = state;
    const { M11, M12, M21, M22 } = cardMatrix(state, angle, side);
    const du = w / spriteW;
    const dv = h / spriteH;
    const u0 = -w / 2;
    const v0 = side < 0 ? -h / 2 : 0;
    const e = (x + M11 * u0 + M12 * v0) * scale;
    const f = (y + M21 * u0 + M22 * v0) * scale;
    ctx.setTransform(M11 * du * scale, M21 * du * scale, M12 * dv * scale, M22 * dv * scale, e, f);
    const sy = side < 0 ? 0 : sprite.height / 2;
    ctx.drawImage(
      sprite, 0, sy, sprite.width, sprite.height / 2,
      0, 0, spriteW, spriteH / 2,
    );
  }

  function drawBeak(state) {
    const { x, y, width: w, height: h, fold, spin } = state;
    const show = clamp(fold / 0.24, 0, 1) * clamp((spin - 0.45) / 0.55, 0, 1);
    if (show <= 0.02) return;
    const { M11, M12, M21, M22 } = cardMatrix(state, 0, 0);
    const at = (u, v) => [x + M11 * u + M12 * v, y + M21 * u + M22 * v];
    const [bx1, by1] = at(-w * 0.46, -h * 0.062);
    const [bx2, by2] = at(-w * 0.46, h * 0.062);
    const [tx, ty] = at(-w * 0.68, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = show;
    ctx.fillStyle = BEAK;
    ctx.beginPath();
    ctx.moveTo(bx1, by1);
    ctx.lineTo(tx, ty);
    ctx.lineTo(bx2, by2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawBird(state) {
    const sprite = sprites.get(state.bird.index);
    if (!sprite) return;
    drawWing(sprite, state, -1, state.fold + state.bank);
    drawWing(sprite, state, 1, state.fold - state.bank);
    drawBeak(state);
  }

  function drawStates(states) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (width === 0 || height === 0) return;
    reportLeaving(states);
    if (ended) return;
    const size = clamp(Math.min(width, height) / 800, 0.5, 1.5);
    for (const state of states) {
      if (state.visible) drawShadow(state, size);
    }
    const ordered = states
      .filter((state) => state.visible)
      .sort((a, b) => a.altitude - b.altitude || a.y - b.y);
    for (const state of ordered) drawBird(state);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  function drawStill() {
    if (!sim) return;
    drawStates(stillFlock(sim));
  }

  let started = null;
  let last = null;
  let fadingSince = null;
  let simTime = 0;

  function frame(now) {
    frameId = null;
    guarded(() => {
      started ??= now;
      const elapsed = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
      last = now;
      if (fadingSince === null) {
        simTime += elapsed;
        if (width > 0 && height > 0) drawStates(sampleFlock(sim, simTime));
        if (ended) return;
        if (isFinishedFlock(sim, simTime) || now - started >= TIMING.longestRun) {
          fadingSince = now;
        }
      } else {
        const faded = (now - fadingSince) / TIMING.fade;
        if (faded >= 1) {
          finish();
          return;
        }
        canvas.style.opacity = String(1 - faded);
      }
      frameId = win.requestAnimationFrame(frame);
    });
  }

  playing.set(container, finish);
  if (win.getComputedStyle(container).position === 'static') {
    positionBefore = container.style.position;
    container.style.position = 'relative';
  }
  container.append(canvas);
  win.addEventListener('pointerdown', onPointerDown, true);
  win.addEventListener('click', onClick, true);
  win.addEventListener('keydown', onKeyDown, true);

  if (!ctx || cards.length === 0) {
    // Nothing can be shown. Still answer later, never before we return.
    timer = win.setTimeout(finish, 0);
    return { stop: finish };
  }

  win.addEventListener('resize', onResize);
  if (win.ResizeObserver) {
    observer = new win.ResizeObserver(onResize);
    observer.observe(container);
  }
  guarded(() => {
    measure();
    sim = createFlock({ cards, origins, width, height });
    spriteScale = Math.max(0.75, scale);
    buildSprites();
    buildShadow();
    if (still) {
      drawStill();
      if (!ended) timer = win.setTimeout(finish, TIMING.still);
    } else if (!ended) {
      timer = win.setTimeout(finish, TIMING.safety);
      frameId = win.requestAnimationFrame(frame);
    }
  });
  return { stop: finish };
}
