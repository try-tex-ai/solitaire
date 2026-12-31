import { canvasScale } from './physics.js';
import { drawCard as defaultDrawCard, drawSuit, roundedRect } from './card-art.js';
import {
  TIMING, createShow, resizeShow, sample, stillLayout, takeoffOrder,
} from './whirlwind-physics.js';

export { TIMING };

const playing = new WeakMap(); // container -> stop()
const SHADOW_X = 0.035;
const SHADOW_Y = 0.045;
const SHADOW_EDGE = 2; // CSS pixels of padding around the sprite for its shadow
// Dense diagonal cards are expensive to rasterise, so the whirlwind trades a
// little sharpness on very large high-density screens for a steady frame rate.
const MAX_PIXELS = 4_000_000;

/** The same interface as celebration.js: see README.md in this directory. */
export function startCelebration({
  container, cards = [], origins = [], reducedMotion, onDone,
  drawCard = defaultDrawCard, drawCardBack, onCardLeave,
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
  let show = null;
  let takeoff = [];
  let currentT = 0;
  let started = null;
  let back = null;
  let positionBefore = null; // the inline position we replaced, if we did
  const sprites = new Map(); // card index -> picture of its face
  const left = new Set(); // card indexes whose foundation card has been released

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
    for (const picture of [canvas, ...sprites.values(), ...(back ? [back] : [])]) {
      picture.width = 0;
    }
    sprites.clear();
    back = null;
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
      const changed = measure();
      if (!show && width > 0 && height > 0) {
        show = createShow({ cards, origins, width, height });
        takeoff = takeoffOrder(show);
      }
      if (!changed) return;
      if (still) drawStill();
      else if (show) draw(currentT);
    });
  }

  function reportLeave(item) {
    if (!onCardLeave || left.has(item.index)) return;
    left.add(item.index);
    try {
      onCardLeave({ suit: item.card.suit, rank: item.card.rank });
    } catch {
      // A listener in the page must not be able to freeze or break the show.
    }
  }

  function reportDue(t) {
    if (!onCardLeave || ended) return;
    for (const item of takeoff) {
      if (left.has(item.index) || !(item.delay < t)) continue;
      reportLeave(item);
      if (ended) return;
    }
  }

  function reportAll() {
    if (!onCardLeave || ended) return;
    for (const item of takeoff) {
      if (left.has(item.index)) continue;
      reportLeave(item);
      if (ended) return;
    }
  }

  function visible(items) {
    return onCardLeave ? items.filter((item) => left.has(item.index)) : items;
  }

  /** Fit the canvas to the container, keeping the plan in step. True if it changed. */
  function measure() {
    const newWidth = container.clientWidth;
    const newHeight = container.clientHeight;
    const newScale = canvasScale(newWidth, newHeight, win.devicePixelRatio, MAX_PIXELS);
    if (newWidth === width && newHeight === height && newScale === scale) return false;
    width = newWidth;
    height = newHeight;
    scale = newScale;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    if (show && width > 0 && height > 0) resizeShow(show, width, height);
    return true;
  }

  // A card face or back with its soft shadow baked in, so each card is one
  // drawImage per frame even on a large high-density screen.
  function cardPicture(paint) {
    const cardW = show.spriteW;
    const cardH = show.spriteH;
    const padX = cardW * SHADOW_X + SHADOW_EDGE;
    const padY = cardH * SHADOW_Y + SHADOW_EDGE;
    const w = cardW + padX * 2;
    const h = cardH + padY * 2;
    const image = doc.createElement('canvas');
    image.width = Math.max(1, Math.ceil(w * scale));
    image.height = Math.max(1, Math.ceil(h * scale));
    const imageCtx = image.getContext('2d');
    imageCtx.scale(image.width / w, image.height / h);
    imageCtx.save();
    imageCtx.translate(padX, padY);
    imageCtx.fillStyle = 'rgba(5, 18, 14, 0.2)';
    roundedRect(imageCtx, cardW * SHADOW_X, cardH * SHADOW_Y, cardW, cardH, cardW * 0.09);
    imageCtx.fill();
    imageCtx.restore();
    imageCtx.save();
    imageCtx.translate(padX, padY);
    paint(imageCtx, cardW, cardH);
    imageCtx.restore();
    return image;
  }

  function faceSprite(item) {
    let sprite = sprites.get(item.index);
    if (!sprite) {
      sprite = cardPicture((c, w, h) => drawCard(c, item.card, w, h));
      sprites.set(item.index, sprite);
    }
    return sprite;
  }

  function backSprite() {
    if (!back) {
      back = cardPicture(drawCardBack ?? drawBack);
    }
    return back;
  }

  function paintItems(items) {
    for (const item of items) {
      const turn = Math.cos(item.flip);
      const squeeze = Math.max(0.045, Math.abs(turn));
      const sprite = turn >= 0 ? faceSprite(item) : backSprite();
      const w = Math.max(1, item.width);
      const h = Math.max(1, item.height);
      const ratio = w / show.spriteW;
      const padX = (show.spriteW * SHADOW_X + SHADOW_EDGE) * ratio;
      const padY = (show.spriteH * SHADOW_Y + SHADOW_EDGE) * ratio;
      const cos = Math.cos(item.angle);
      const sin = Math.sin(item.angle);
      ctx.globalAlpha = item.alpha;
      ctx.setTransform(
        scale * cos * squeeze,
        scale * sin * squeeze,
        -scale * sin,
        scale * cos,
        item.x * scale,
        item.y * scale,
      );
      ctx.drawImage(sprite, -w / 2 - padX, -h / 2 - padY, w + padX * 2, h + padY * 2);
    }
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (width <= 0 || height <= 0 || !show || ended) return;
    reportDue(t);
    if (ended) return;
    paintItems(visible(sample(show, t)));
  }

  function drawStill() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (width <= 0 || height <= 0 || !show || ended) return;
    reportAll();
    if (ended) return;
    // A quiet scrim makes the still ring read clearly; the felt stays visible.
    ctx.fillStyle = 'rgba(9, 25, 22, 0.3)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    paintItems(visible(stillLayout(show)));
  }

  function frame(now) {
    frameId = null;
    guarded(() => {
      started ??= now;
      const elapsed = (now - started) / 1000;
      if (elapsed >= TIMING.total) {
        finish();
        return;
      }
      currentT = elapsed;
      draw(currentT);
      if (!ended) frameId = win.requestAnimationFrame(frame);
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
    if (width > 0 && height > 0) {
      show = createShow({ cards, origins, width, height });
      takeoff = takeoffOrder(show);
    }
    if (still) {
      drawStill();
      if (!ended) timer = win.setTimeout(finish, Math.round(TIMING.still * 1000));
    } else {
      draw(0);
      if (!ended) {
        timer = win.setTimeout(finish, Math.round(TIMING.safety * 1000));
        frameId = win.requestAnimationFrame(frame);
      }
    }
  });
  return { stop: finish };
}

/** A classic navy lattice back with a gold spade medallion, drawn with code. */
function drawBack(ctx, w, h) {
  const paper = '#fffdf6';
  const navy = '#1f3b63';
  const pale = '#f1dfb4';
  const gold = '#e0ad45';

  roundedRect(ctx, 0, 0, w, h, w * 0.09);
  ctx.fillStyle = paper;
  ctx.fill();

  roundedRect(ctx, w * 0.055, h * 0.04, w * 0.89, h * 0.92, w * 0.065);
  ctx.fillStyle = navy;
  ctx.fill();

  ctx.save();
  roundedRect(ctx, w * 0.095, h * 0.07, w * 0.81, h * 0.86, w * 0.045);
  ctx.clip();
  ctx.strokeStyle = 'rgba(241, 223, 180, 0.55)';
  ctx.lineWidth = Math.max(1, w * 0.011);
  ctx.beginPath();
  const step = w * 0.17;
  for (let x = -h; x <= w + h; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h, h);
    ctx.moveTo(x + h, 0);
    ctx.lineTo(x, h);
  }
  ctx.stroke();
  ctx.restore();

  roundedRect(ctx, w * 0.095, h * 0.07, w * 0.81, h * 0.86, w * 0.045);
  ctx.strokeStyle = pale;
  ctx.lineWidth = Math.max(1, w * 0.018);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = navy;
  ctx.fill();
  ctx.strokeStyle = pale;
  ctx.lineWidth = Math.max(1, w * 0.022);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.165, 0, Math.PI * 2);
  ctx.strokeStyle = gold;
  ctx.lineWidth = Math.max(1, w * 0.012);
  ctx.stroke();

  ctx.fillStyle = gold;
  drawSuit(ctx, 'spades', w / 2, h / 2, w * 0.2);
}
