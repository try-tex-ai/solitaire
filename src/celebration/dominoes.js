import { canvasScale } from './physics.js';
import { drawCard as defaultDrawCard, roundedRect } from './card-art.js';
import {
  TIMING as MOTION_TIMING, createSimulation, orderCards, posesAt, resizeSimulation, sparklesAt,
} from './dominoes-physics.js';

export const TIMING = MOTION_TIMING;

const playing = new WeakMap(); // container -> stop()
const GLOW_COLOUR = '#ffe5a3';

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

/** The dominoes win celebration. It has the same interface as celebration.js. */
export function startCelebration({
  container, cards = [], origins = [], reducedMotion, onCardLeave, onDone, drawCard = defaultDrawCard,
}) {
  playing.get(container)?.();

  const doc = container.ownerDocument;
  const win = doc.defaultView;
  const still = reducedMotion
    ?? Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const canvas = doc.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    display: 'block',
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
  let positionBefore = null;
  let shadowBlob = null;
  let elapsed = 0;
  let lastNow = null;
  const sprites = new Map(); // item index -> canvas picture of its card
  const reported = new Set(); // item indexes already passed to onCardLeave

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
    for (const picture of [canvas, shadowBlob, ...sprites.values()]) {
      if (picture) picture.width = 0;
    }
    sprites.clear();
    shadowBlob = null;
    if (positionBefore !== null) container.style.position = positionBefore;
    if (playing.get(container) === finish) playing.delete(container);
    onDone?.();
  }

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
      if (changed && still && sim) {
        prepareSprites();
        drawStill();
      }
    });
  }

  function measure() {
    const newWidth = container.clientWidth;
    const newHeight = container.clientHeight;
    const newScale = canvasScale(newWidth, newHeight, win.devicePixelRatio);
    if (newWidth === width && newHeight === height && newScale === scale) return false;
    width = newWidth;
    height = newHeight;
    scale = newScale;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    if (sim && width > 0 && height > 0) sim = resizeSimulation(sim, width, height);
    return true;
  }

  function prepareShadowBlob() {
    if (shadowBlob) return;
    shadowBlob = doc.createElement('canvas');
    shadowBlob.width = 96;
    shadowBlob.height = 96;
    const sctx = shadowBlob.getContext('2d');
    if (!sctx) return;
    for (let i = 0; i < 8; i += 1) {
      const radius = 46 * (1 - i / 10);
      sctx.beginPath();
      sctx.ellipse(48, 48, radius, radius * 0.62, 0, 0, Math.PI * 2);
      sctx.fillStyle = 'rgba(3, 17, 13, 0.11)';
      sctx.fill();
    }
  }

  function prepareSprites() {
    if (!sim || sprites.size > 0 || width <= 0 || height <= 0) return;
    // Keep a little extra detail so a later resize cannot blur the card art.
    const spriteWidth = Math.max(sim.cardWidth, 74);
    const spriteHeight = spriteWidth * (sim.cardHeight / sim.cardWidth);
    for (let i = 0; i < sim.items.length; i += 1) {
      const item = sim.items[i];
      const image = doc.createElement('canvas');
      image.width = Math.max(1, Math.ceil(spriteWidth * scale));
      image.height = Math.max(1, Math.ceil(spriteHeight * scale));
      sprites.set(i, image);
      const imageCtx = image.getContext('2d');
      if (!imageCtx) {
        sprites.delete(i);
        continue;
      }
      imageCtx.scale(image.width / spriteWidth, image.height / spriteHeight);
      drawCard(imageCtx, item.card, spriteWidth, spriteHeight);
    }
  }

  function useTransform(x, y, rotation) {
    const cos = Math.cos(rotation) * scale;
    const sin = Math.sin(rotation) * scale;
    ctx.setTransform(cos, sin, -sin, cos, x * scale, y * scale);
  }

  function clearCanvas() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function drawShadows(poses) {
    if (!shadowBlob) return;
    for (const pose of poses) {
      if (!pose.visible || !(pose.shadowAlpha > 0)) continue;
      ctx.globalAlpha = clamp(pose.shadowAlpha, 0, 1);
      useTransform(pose.shadowX, pose.shadowY, pose.shadowRotation);
      ctx.drawImage(
        shadowBlob,
        -pose.shadowWidth / 2,
        -pose.shadowHeight / 2,
        pose.shadowWidth,
        pose.shadowHeight,
      );
    }
    ctx.globalAlpha = 1;
  }

  function drawCardPose(pose, sprite) {
    if (!pose.visible || !sprite) return;
    const left = -pose.width / 2;
    const top = -pose.height / 2;
    useTransform(pose.x, pose.y, pose.rotation);

    const edge = Math.max(0, pose.width - pose.faceWidth);
    if (edge > 0.25) {
      const edgeX = left + pose.faceWidth - 0.8;
      roundedRect(ctx, edgeX, top, edge + 0.8, pose.height, Math.min(edge * 0.5, pose.height * 0.055));
      ctx.fillStyle = '#d8cdb4';
      ctx.fill();
      ctx.fillStyle = 'rgba(34, 42, 37, 0.38)';
      ctx.fillRect(edgeX, top + 1, 0.9, Math.max(0, pose.height - 2));
    }

    ctx.drawImage(sprite, left, top, pose.faceWidth, pose.height);

    if (pose.glow > 0.01) {
      const gx = left - 2;
      const gy = top - 2;
      const gw = pose.faceWidth + 4;
      const gh = pose.height + 4;
      const radius = Math.max(4, pose.width * 0.11);
      ctx.globalAlpha = pose.glow * 0.26;
      roundedRect(ctx, gx, gy, gw, gh, radius + 1.5);
      ctx.strokeStyle = GLOW_COLOUR;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.globalAlpha = pose.glow * 0.94;
      roundedRect(ctx, gx, gy, gw, gh, radius);
      ctx.strokeStyle = GLOW_COLOUR;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawSparkles(sparks) {
    if (sparks.length === 0) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const spark of sparks) {
      useTransform(spark.x, spark.y, spark.rotation);
      ctx.globalAlpha = clamp(spark.alpha, 0, 1);
      const outer = spark.size;
      const inner = outer * 0.27;
      ctx.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const angle = (k * Math.PI) / 4;
        const radius = k % 2 === 0 ? outer : inner;
        const sx = Math.cos(angle) * radius;
        const sy = Math.sin(angle) * radius;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fillStyle = GLOW_COLOUR;
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function drawPoses(poses, withSparkles, time) {
    drawShadows(poses);
    // Earlier cards in the line lie over the cards they tipped into.
    for (let i = poses.length - 1; i >= 0; i -= 1) {
      drawCardPose(poses[i], sprites.get(i));
    }
    if (withSparkles) drawSparkles(sparklesAt(sim, time));
  }

  function reportLeaving(time) {
    if (typeof onCardLeave !== 'function' || !sim || ended) return;
    for (let i = 0; i < sim.items.length; i += 1) {
      if (ended) return;
      if (reported.has(i) || time < sim.items[i].hopDelay) continue;
      reported.add(i);
      const { suit, rank } = sim.items[i].card;
      try {
        onCardLeave({ suit, rank });
      } catch {
        // A caller's callback must not stop or freeze the celebration.
      }
    }
  }

  function drawStill() {
    if (!ctx || !sim || width <= 0 || height <= 0) return;
    reportLeaving(Infinity);
    if (ended) return;
    clearCanvas();
    drawPoses(posesAt(sim, sim.fallEnd + 0.001), false, 0);
  }

  function draw(time) {
    if (!ctx || !sim || width <= 0 || height <= 0) return;
    reportLeaving(time);
    if (ended) return;
    clearCanvas();
    drawPoses(posesAt(sim, time), true, time);
  }

  function frame(now) {
    frameId = null;
    if (ended) return;
    guarded(() => {
      if (lastNow === null) lastNow = now;
      const step = clamp((now - lastNow) / 1000, 0, 0.25);
      lastNow = now;
      elapsed += step;
      if (elapsed >= sim.total) {
        finish();
        return;
      }
      if (elapsed >= sim.fadeStart) {
        canvas.style.opacity = String(1 - clamp((elapsed - sim.fadeStart) / sim.fadeDuration, 0, 1));
      } else {
        canvas.style.opacity = '';
      }
      prepareSprites();
      draw(elapsed);
      if (ended) return;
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

  const ordered = orderCards(cards);
  if (!ctx || ordered.length === 0) {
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
    sim = createSimulation({ cards: ordered, origins, width, height });
    prepareShadowBlob();
    prepareSprites();
    if (still) {
      drawStill();
      if (ended) return;
      timer = win.setTimeout(finish, TIMING.still);
    } else {
      draw(0);
      if (ended) return;
      timer = win.setTimeout(finish, Math.ceil(sim.safety * 1000));
      frameId = win.requestAnimationFrame(frame);
    }
  });
  return { stop: finish };
}
