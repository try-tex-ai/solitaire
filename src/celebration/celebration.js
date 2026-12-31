import {
  adaptSpacing, advance, canvasScale, createSimulation, isFinished, resizeSimulation, stillLayout,
} from './physics.js';
import { TRAIL_COLOURS, drawCard as defaultDrawCard, roundedRect } from './card-art.js';

export const TIMING = {
  longestRun: 13_000, // after this the cards fade even if some still fly
  fade: 600,
  still: 5_000, // how long the reduced-motion picture stays
  safety: 16_000, // ends it even if the browser gives no frames (hidden tab)
};

const EDGE = 1.5; // width of the coloured rim that makes the ribbons
const STAMPS_PER_COLOUR = 5;
const playing = new WeakMap(); // container -> stop()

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
  const sprites = new Map(); // body id -> picture of its card
  const rims = new Map(); // "colour width height" -> coloured rim
  const reported = new Set(); // cards the canvas has already shown leaving

  function reportLeaving(stamps) {
    if (typeof onCardLeave !== 'function') return;
    for (const { body, index } of stamps) {
      if (ended) return;
      if (index !== 0) continue;
      const key = `${body.card.suit}-${body.card.rank}`;
      if (reported.has(key)) continue;
      reported.add(key);
      try {
        onCardLeave({ suit: body.card.suit, rank: body.card.rank });
      } catch {
        // An error in the caller's callback must not break the show.
      }
    }
  }

  function reportStill(items) {
    if (typeof onCardLeave !== 'function') return;
    for (const { card } of items) {
      if (ended) return;
      const key = `${card.suit}-${card.rank}`;
      if (reported.has(key)) continue;
      reported.add(key);
      try {
        onCardLeave({ suit: card.suit, rank: card.rank });
      } catch {
        // An error in the caller's callback must not break the show.
      }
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
    for (const picture of [canvas, ...sprites.values(), ...rims.values()]) picture.width = 0;
    sprites.clear();
    rims.clear();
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

  /** Fit the canvas to the container, keeping the trails. True if it changed. */
  function measure() {
    const newWidth = container.clientWidth;
    const newHeight = container.clientHeight;
    const newScale = canvasScale(newWidth, newHeight, win.devicePixelRatio);
    if (newWidth === width && newHeight === height && newScale === scale) return false;
    let old = null;
    if (!still && width > 0 && height > 0 && newWidth > 0 && newHeight > 0) {
      old = doc.createElement('canvas');
      old.width = canvas.width;
      old.height = canvas.height;
      old.getContext('2d').drawImage(canvas, 0, 0);
    }
    width = newWidth;
    height = newHeight;
    scale = newScale;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    if (old) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(old, 0, 0, canvas.width, canvas.height);
      old.width = 0;
    }
    if (sim && width > 0 && height > 0) resizeSimulation(sim, width, height);
    return true;
  }

  function picture(w, h, paint) {
    const image = doc.createElement('canvas');
    image.width = Math.max(1, Math.ceil(w * scale));
    image.height = Math.max(1, Math.ceil(h * scale));
    const imageCtx = image.getContext('2d');
    imageCtx.scale(image.width / w, image.height / h);
    paint(imageCtx);
    return image;
  }

  function place(x, y, angle) {
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    ctx.setTransform(cos, sin, -sin, cos, x * scale, y * scale);
  }

  function rimFor(colour, w, h) {
    const key = `${colour} ${w} ${h}`;
    if (!rims.has(key)) {
      const outerW = w + EDGE * 2;
      const outerH = h + EDGE * 2;
      rims.set(key, picture(outerW, outerH, (c) => {
        roundedRect(c, 0, 0, outerW, outerH, w * 0.09 + EDGE);
        c.fillStyle = colour;
        c.fill();
      }));
    }
    return rims.get(key);
  }

  function paintStamp({ body, x, y, angle, index }) {
    const { width: w, height: h } = body;
    if (!sprites.has(body.id)) {
      sprites.set(body.id, picture(w, h, (c) => drawCard(c, body.card, w, h)));
    }
    const step = Math.floor(index / STAMPS_PER_COLOUR) + body.id;
    const colour = TRAIL_COLOURS[step % TRAIL_COLOURS.length];
    place(x, y, angle);
    ctx.drawImage(rimFor(colour, w, h), -w / 2 - EDGE, -h / 2 - EDGE, w + EDGE * 2, h + EDGE * 2);
    ctx.drawImage(sprites.get(body.id), -w / 2, -h / 2, w, h);
  }

  function drawStill() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (width === 0 || height === 0) return;
    ctx.fillStyle = 'rgba(12, 28, 34, 0.45)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const items = stillLayout({ cards, origins, width, height });
    reportStill(items);
    if (ended) return;
    for (const item of items) {
      const { card, width: w, height: h } = item;
      place(item.x, item.y, item.angle);
      ctx.translate(-w / 2, -h / 2);
      roundedRect(ctx, -EDGE, -EDGE, w + EDGE * 2, h + EDGE * 2, w * 0.09 + EDGE);
      ctx.fillStyle = TRAIL_COLOURS[0];
      ctx.fill();
      ctx.save();
      drawCard(ctx, card, w, h);
      ctx.restore();
    }
  }

  let started = null;
  let last = null;
  let fadingSince = null;
  let sparse = 1;

  function frame(now) {
    frameId = null;
    guarded(() => {
      started ??= now;
      const elapsed = last === null ? 0 : (now - last) / 1000;
      last = now;
      if (fadingSince === null) {
        if (last !== started) sparse = adaptSpacing(sparse, elapsed);
        if (width > 0 && height > 0) {
          const spacing = Math.max(5, sim.origins[0].width * 0.12) * sparse;
          // A long gap is a pause, not a jump: never catch up more than 0.1 s.
          const stamps = advance(sim, Math.min(elapsed, 0.1), spacing);
          reportLeaving(stamps);
          if (ended) return;
          stamps.forEach(paintStamp);
          const flying = new Set(sim.active.map((body) => body.id));
          for (const [id, sprite] of sprites) {
            if (flying.has(id)) continue;
            sprite.width = 0;
            sprites.delete(id);
          }
        }
        if (isFinished(sim) || now - started >= TIMING.longestRun) fadingSince = now;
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
    if (still) {
      drawStill();
      timer = win.setTimeout(finish, TIMING.still);
    } else {
      sim = createSimulation({ cards, origins, width, height });
      timer = win.setTimeout(finish, TIMING.safety);
      frameId = win.requestAnimationFrame(frame);
    }
  });
  return { stop: finish };
}
