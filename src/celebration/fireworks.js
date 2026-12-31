import { canvasScale, stillLayout } from './physics.js';
import {
  BURST_PALETTE, SUIT_ORDER, TAU, TIMING, adaptDetail, advanceFireworks,
  createFireworksSimulation, isFinished, resizeFireworksSimulation, rocketPoint,
} from './fireworks-physics.js';
import {
  drawCard as defaultDrawCard, drawSuit, roundedRect,
} from './card-art.js';

export { TIMING };

const playing = new WeakMap(); // container -> stop()
const CARD_SCALE = 0.46;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const easeOutCubic = (t) => 1 - (1 - t) ** 3;

function hexToRgba(hex, alpha) {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

/** See README.md in this directory for the shared celebration interface. */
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
  let positionBefore = null;
  let detail = 1;
  let glowSprite = null;
  let stillCardsReported = false;
  const cardSprites = new Map(); // rocket id -> picture of its card
  const particleSprites = new Map(); // "suit colour" -> glowing suit symbol

  // Tell the board that a card has left its foundation. A broken callback must
  // not take the show down with it, and once the show has ended nothing more
  // may be reported.
  function reportLeave(card) {
    if (ended || !onCardLeave) return;
    try {
      onCardLeave({ suit: card.suit, rank: card.rank });
    } catch {
      // The board's problem is not the show's; keep flying.
    }
  }

  // Report every card that took off during the last advance, in take-off
  // order. A late frame can bring more than one; a callback that stops the
  // show ends the list at once.
  function reportDepartures() {
    if (!sim) return;
    const cards = sim.departures.splice(0);
    for (const card of cards) {
      if (ended) break;
      reportLeave(card);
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
    // Some phones keep a canvas's memory until its bitmap is made empty.
    for (const picture of [canvas, glowSprite, ...cardSprites.values(), ...particleSprites.values()]) {
      if (picture) picture.width = 0;
    }
    cardSprites.clear();
    particleSprites.clear();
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

  // Only a press that began during the celebration counts, so the press that
  // made the winning move does not dismiss the show on its way to a click.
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
      if (changed && width > 0 && height > 0) {
        if (still) drawStill();
        else if (sim) drawShow();
      }
    });
  }

  /** Fit the canvas to the container. True if its CSS size or pixel scale changed. */
  function measure() {
    const newWidth = container.clientWidth;
    const newHeight = container.clientHeight;
    const fit = canvasScale(newWidth, newHeight, win.devicePixelRatio);
    // Fireworks draw many translucent sprites; keep the main bitmap around five
    // megapixels on high-density desktops while the sprites themselves stay crisp.
    const newScale = Math.min(fit, Math.max(1, Math.sqrt(5_000_000 / Math.max(1, newWidth * newHeight))));
    if (newWidth === width && newHeight === height && newScale === scale) return false;
    width = newWidth;
    height = newHeight;
    scale = newScale;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    if (sim && width > 0 && height > 0) resizeFireworksSimulation(sim, width, height);
    return true;
  }

  function spriteDensity() {
    return Math.max(1.5, Math.min(3, scale || 1));
  }

  function picture(logicalWidth, logicalHeight, paint) {
    const density = spriteDensity();
    const image = doc.createElement('canvas');
    image.width = Math.max(1, Math.ceil(logicalWidth * density));
    image.height = Math.max(1, Math.ceil(logicalHeight * density));
    const imageCtx = image.getContext('2d');
    try {
      imageCtx.scale(image.width / logicalWidth, image.height / logicalHeight);
      paint(imageCtx);
    } catch (error) {
      image.width = 0;
      image.height = 0;
      throw error;
    }
    return image;
  }

  function glow() {
    if (!glowSprite) {
      glowSprite = picture(128, 128, (c) => {
        const gradient = c.createRadialGradient(64, 64, 2, 64, 64, 62);
        gradient.addColorStop(0, 'rgba(255, 245, 208, 0.95)');
        gradient.addColorStop(0.22, 'rgba(255, 221, 145, 0.62)');
        gradient.addColorStop(0.56, 'rgba(255, 185, 79, 0.24)');
        gradient.addColorStop(1, 'rgba(255, 170, 57, 0)');
        c.fillStyle = gradient;
        c.fillRect(0, 0, 128, 128);
      });
    }
    return glowSprite;
  }

  function particleSprite(suit, colour) {
    const key = `${suit} ${colour}`;
    if (!particleSprites.has(key)) {
      particleSprites.set(key, picture(64, 64, (c) => {
        const gradient = c.createRadialGradient(32, 32, 1, 32, 32, 31);
        gradient.addColorStop(0, hexToRgba(colour, 0.76));
        gradient.addColorStop(0.32, hexToRgba(colour, 0.38));
        gradient.addColorStop(0.68, hexToRgba(colour, 0.14));
        gradient.addColorStop(1, hexToRgba(colour, 0));
        c.fillStyle = gradient;
        c.fillRect(0, 0, 64, 64);

        c.fillStyle = colour;
        c.shadowColor = colour;
        c.shadowBlur = 12;
        drawSuit(c, suit, 32, 32, 47);
        c.shadowBlur = 0;
        drawSuit(c, suit, 32, 32, 45);
      }));
    }
    return particleSprites.get(key);
  }

  function ensureCardSprite(source) {
    if (!source.card || cardSprites.has(source.id ?? source.rocketId)) return;
    const id = source.id ?? source.rocketId;
    const cardWidth = source.originWidth > 0 ? source.originWidth : 70;
    const cardHeight = source.originHeight > 0 ? source.originHeight : 98;
    cardSprites.set(id, picture(cardWidth, cardHeight, (c) => {
      drawCard(c, source.card, cardWidth, cardHeight);
    }));
  }

  function pruneCardSprites() {
    const alive = new Set();
    for (const rocket of sim.rockets) if (rocket.card) alive.add(rocket.id);
    for (const flash of sim.flashes) if (flash.card) alive.add(flash.rocketId);
    for (const [id, sprite] of cardSprites) {
      if (alive.has(id)) continue;
      sprite.width = 0;
      cardSprites.delete(id);
    }
  }

  function drawGlowAt(x, y, radius, alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(glow(), x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }

  function drawStill() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (width <= 0 || height <= 0) return;

    const centreX = width / 2;
    const centreY = height / 2;
    const haloRadius = Math.min(width * 0.38, height * 0.34);
    const halo = ctx.createRadialGradient(centreX, centreY, 0, centreX, centreY, haloRadius);
    halo.addColorStop(0, 'rgba(255, 236, 184, 0.24)');
    halo.addColorStop(0.5, 'rgba(255, 208, 116, 0.1)');
    halo.addColorStop(1, 'rgba(255, 200, 100, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(centreX, centreY, haloRadius, 0, TAU);
    ctx.fill();

    const cardsInFan = stillLayout({ cards, origins, width, height });
    if (!stillCardsReported) {
      stillCardsReported = true;
      for (const item of cardsInFan) {
        if (ended) break;
        reportLeave(item.card);
      }
      if (ended) return;
    }
    const sampleWidth = cardsInFan[0]?.width ?? 70;
    const sampleHeight = cardsInFan[0]?.height ?? 98;
    const radiusX = Math.min(width * 0.42, sampleWidth * 2.15);
    const radiusY = Math.min(height * 0.31, sampleHeight * 1.35);
    const emblemSize = clamp(Math.min(width, height) * 0.052, 12, 36);
    const colours = [
      BURST_PALETTE[1].colours[0],
      BURST_PALETTE[0].colours[0],
      BURST_PALETTE[2].colours[1],
    ];

    // A calm wreath of suit signs behind the four cards: no motion, no flashing.
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * TAU - Math.PI / 2;
      const suit = SUIT_ORDER[i % SUIT_ORDER.length];
      const colour = colours[i % colours.length];
      const x = centreX + Math.cos(angle) * radiusX;
      const y = centreY + Math.sin(angle) * radiusY;
      const sprite = particleSprite(suit, colour);
      const size = emblemSize * (i % 2 === 0 ? 1 : 0.82);
      ctx.globalAlpha = i % 3 === 0 ? 0.7 : 0.48;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.18 + (i % 3) * 0.18);
      ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    for (const item of cardsInFan) {
      const { card, width: cardWidth, height: cardHeight, x, y, angle } = item;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.shadowColor = 'rgba(7, 22, 22, 0.45)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      roundedRect(ctx, -cardWidth / 2 - 3, -cardHeight / 2 - 3,
        cardWidth + 6, cardHeight + 6, cardWidth * 0.09 + 3);
      ctx.fillStyle = BURST_PALETTE[1].colours[1];
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.save();
      ctx.translate(-cardWidth / 2, -cardHeight / 2);
      drawCard(ctx, card, cardWidth, cardHeight);
      ctx.restore();
      ctx.restore();
    }
  }

  function drawFlashGlows() {
    for (const flash of sim.flashes) {
      const u = clamp(flash.age / flash.life, 0, 1);
      const radius = flash.reach * (0.45 + 0.75 * easeOutCubic(u));
      const alpha = (1 - u) ** 2 * (flash.kind === 'finale' ? 0.62 : 0.48);
      drawGlowAt(flash.x, flash.y, radius, alpha);
    }
  }

  function drawRockets() {
    for (const rocket of sim.rockets) {
      const u = clamp(rocket.age / rocket.flight, 0, 1);
      const head = rocketPoint(rocket, u);
      const startOfTrail = Math.max(0, u - (rocket.kind === 'finale' ? 0.17 : 0.13));
      const tail = rocketPoint(rocket, startOfTrail);

      if (u > 0.015) {
        const gradient = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        gradient.addColorStop(0, 'rgba(255, 200, 94, 0)');
        gradient.addColorStop(0.55, 'rgba(255, 204, 102, 0.34)');
        gradient.addColorStop(1, 'rgba(255, 248, 222, 0.96)');
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255, 179, 71, 0.2)';
        ctx.lineWidth = rocket.kind === 'finale' ? 10 : 7;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(head.x, head.y);
        ctx.stroke();
        ctx.strokeStyle = gradient;
        ctx.lineWidth = rocket.kind === 'finale' ? 4 : 2.8;
        ctx.stroke();
      }

      if (rocket.card) {
        ensureCardSprite(rocket);
        const sprite = cardSprites.get(rocket.id);
        const ratio = rocket.originHeight / Math.max(1, rocket.originWidth);
        // The board hides its card in this frame, so the card starts full size
        // and upright over the foundation and settles into the flying card as
        // it lifts away. Smoothstep keeps the first frame identical to the
        // card the board just hid.
        const lift = Math.min(1, rocket.age / 0.24);
        const settled = lift * lift * (3 - 2 * lift);
        const flyingWidth = clamp(rocket.originWidth * CARD_SCALE, 34, 88);
        const cardWidth = rocket.originWidth + (flyingWidth - rocket.originWidth) * settled;
        const cardHeight = cardWidth * ratio;
        const cardAlpha = 1 - Math.max(0, (u - 0.93) / 0.07) * 0.5;
        drawGlowAt(head.x, head.y, Math.max(cardWidth, cardHeight) * 0.86,
          0.42 * cardAlpha * settled);
        ctx.save();
        ctx.translate(head.x, head.y);
        ctx.rotate((head.angle + Math.PI / 2) * settled);
        ctx.globalAlpha = cardAlpha;
        ctx.drawImage(sprite, -cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawFlashes() {
    for (const flash of sim.flashes) {
      const u = clamp(flash.age / flash.life, 0, 1);
      const eased = easeOutCubic(u);
      const alpha = (1 - u) ** 1.6;
      ctx.strokeStyle = `rgba(255, 241, 204, ${0.84 * alpha})`;
      ctx.lineWidth = flash.kind === 'finale' ? 3.8 : 2.5;
      ctx.beginPath();
      ctx.arc(flash.x, flash.y, flash.reach * (0.15 + 0.85 * eased), 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 194, 85, ${0.5 * alpha})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(flash.x, flash.y, flash.reach * (0.08 + 0.68 * eased), 0, TAU);
      ctx.stroke();

      if (flash.kind === 'finale') {
        ctx.strokeStyle = `rgba(255, 235, 180, ${0.5 * alpha})`;
        ctx.lineWidth = 1.8;
        const length = flash.reach * (0.2 + 0.62 * eased);
        for (let ray = 0; ray < 8; ray += 1) {
          const angle = (ray / 8) * TAU + (flash.finaleWave ?? 0) * 0.3;
          const inner = length * 0.26;
          ctx.beginPath();
          ctx.moveTo(flash.x + Math.cos(angle) * inner, flash.y + Math.sin(angle) * inner);
          ctx.lineTo(flash.x + Math.cos(angle) * length, flash.y + Math.sin(angle) * length);
          ctx.stroke();
        }
      }

      if (flash.card) {
        ensureCardSprite(flash);
        const sprite = cardSprites.get(flash.rocketId);
        const ratio = flash.originHeight / Math.max(1, flash.originWidth);
        const cardWidth = flash.originWidth * (0.58 + 0.46 * eased);
        const cardHeight = cardWidth * ratio;
        ctx.save();
        ctx.translate(flash.x, flash.y);
        ctx.rotate((u - 0.5) * 0.22);
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, -cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawParticles() {
    const keepEvery = Math.max(1, Math.round(1 / Math.max(0.35, detail)));
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';

    for (let index = 0; index < sim.particles.length; index += 1) {
      if (index % keepEvery !== 0) continue;
      const particle = sim.particles[index];
      const speed = Math.hypot(particle.vx, particle.vy);
      if (speed < 30) continue;
      const u = particle.age / particle.life;
      if (u > 0.84) continue;
      const fadeIn = Math.min(1, particle.age / 0.06);
      const alpha = fadeIn * (1 - u) ** 0.55;
      const tail = 0.034;
      ctx.globalAlpha = alpha * 0.36;
      ctx.strokeStyle = particle.colour;
      ctx.lineWidth = Math.max(1.2, particle.size * 0.12);
      ctx.beginPath();
      ctx.moveTo(particle.x - particle.vx * tail, particle.y - particle.vy * tail);
      ctx.lineTo(particle.x, particle.y);
      ctx.stroke();
    }

    for (let index = 0; index < sim.particles.length; index += 1) {
      if (index % keepEvery !== 0) continue;
      const particle = sim.particles[index];
      const u = clamp(particle.age / particle.life, 0, 1);
      const fadeIn = Math.min(1, particle.age / 0.07);
      const twinkle = 0.82 + 0.18 * Math.sin(particle.twinkle + particle.age * 9.5);
      const alpha = clamp(fadeIn * (1 - u) ** 0.5 * twinkle, 0, 1);
      const sprite = particleSprite(particle.suit, particle.colour);
      const cos = Math.cos(particle.rotation) * scale;
      const sin = Math.sin(particle.rotation) * scale;
      ctx.setTransform(cos, sin, -sin, cos, particle.x * scale, particle.y * scale);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, -particle.size / 2, -particle.size / 2, particle.size, particle.size);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
  }

  function drawShow() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (width <= 0 || height <= 0 || !sim) return;
    // The canvas stays transparent throughout, so the green felt remains visible.
    drawFlashGlows();
    drawRockets();
    drawFlashes();
    drawParticles();
    pruneCardSprites();
  }

  let started = null;
  let last = null;
  let fadingSince = null;

  function frame(now) {
    frameId = null;
    if (ended) return;
    guarded(() => {
      started ??= now;
      const elapsed = last === null ? 0 : (now - last) / 1000;
      last = now;
      if (fadingSince === null) {
        if (last !== started) detail = adaptDetail(detail, elapsed);
        if (width > 0 && height > 0) {
          advanceFireworks(sim, Math.min(elapsed, 0.1));
          reportDepartures();
          if (!ended) drawShow();
        }
        if (ended) return;
        if (isFinished(sim) || now - started >= TIMING.longestRun) fadingSince = now;
      } else {
        const faded = (now - fadingSince) / TIMING.fade;
        if (faded >= 1) {
          finish();
          return;
        }
        if (width > 0 && height > 0 && !isFinished(sim)) {
          advanceFireworks(sim, Math.min(elapsed, 0.1));
          reportDepartures();
          if (!ended) drawShow();
        }
        if (ended) return;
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
      if (!ended) timer = win.setTimeout(finish, TIMING.still);
    } else {
      sim = createFireworksSimulation({ cards, origins, width, height });
      timer = win.setTimeout(finish, TIMING.safety);
      frameId = win.requestAnimationFrame(frame);
    }
  });
  return { stop: finish };
}
