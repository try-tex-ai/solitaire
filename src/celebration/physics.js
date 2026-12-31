// The motion of the win celebration. Pure calculations: nothing here touches
// the page, reads the clock or draws. Distances are CSS pixels, times seconds,
// angles radians. A card's x and y are its centre.

export const SUIT_ORDER = ['clubs', 'diamonds', 'hearts', 'spades'];
export const STEP = 1 / 120;

const LAUNCH_INTERVAL = 0.17; // between two cards...
const LAUNCH_WINDOW = 7; // ...but a whole deck is away within this time
const GRAVITY = 3.4; // container heights per second squared
const DEFAULT_CARD = { width: 70, height: 98 };

/** A small repeatable random source (mulberry32), giving numbers in [0, 1). */
export function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Top cards first: kings, then queens, taking the four piles in turn. */
export function launchOrder(cards) {
  return [...cards].sort((a, b) =>
    b.rank - a.rank || SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit));
}

/** Half the width and height of the upright box around a tilted card. */
export function extents(width, height, angle) {
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  return { x: (width * c + height * s) / 2, y: (width * s + height * c) / 2 };
}

/** Canvas pixels per CSS pixel: sharp, but never an unreasonably big canvas. */
export function canvasScale(width, height, devicePixelRatio, maxPixels = 8_300_000) {
  const area = Math.max(1, width * height);
  const wanted = Math.min(3, Math.max(1, devicePixelRatio || 1));
  return Math.min(wanted, Math.sqrt(maxPixels / area));
}

function usableOrigins(origins, width) {
  const boxes = (origins ?? []).filter((o) => o && Number.isFinite(o.x) && Number.isFinite(o.y));
  if (boxes.length === 0) {
    return [{ x: (width - DEFAULT_CARD.width) / 2, y: 0, ...DEFAULT_CARD }];
  }
  return boxes.map((o) => ({
    x: o.x,
    y: o.y,
    width: o.width > 0 ? o.width : DEFAULT_CARD.width,
    height: o.height > 0 ? o.height : DEFAULT_CARD.height,
  }));
}

export function createSimulation({ cards, origins, width, height, random = Math.random }) {
  const queue = launchOrder(cards);
  return {
    width,
    height,
    random,
    origins: usableOrigins(origins, width),
    queue,
    interval: Math.min(LAUNCH_INTERVAL, LAUNCH_WINDOW / Math.max(1, queue.length)),
    untilLaunch: 0,
    leftover: 0,
    active: [],
    launched: 0,
  };
}

function launch(sim) {
  const card = sim.queue.shift();
  const { random, width, height } = sim;
  const pile = Math.max(0, SUIT_ORDER.indexOf(card.suit)) % sim.origins.length;
  const origin = sim.origins[pile];
  const x = origin.x + origin.width / 2;
  // Usually towards the roomier side, so that most cards cross the table.
  const chanceRight = Math.min(0.8, Math.max(0.2, 1 - x / Math.max(1, width)));
  const direction = random() < chanceRight ? 1 : -1;
  const rise = height * (0.01 + 0.1 * random());
  const body = {
    id: sim.launched,
    card,
    width: origin.width,
    height: origin.height,
    x,
    y: origin.y + origin.height / 2,
    vx: direction * Math.max(60, width * (0.22 + 0.26 * random())),
    vy: -Math.sqrt(2 * GRAVITY * height * rise),
    angle: 0,
    spin: direction * (0.15 + 0.55 * random()),
    bounce: 0.7 + 0.16 * random(),
    sinceStamp: 0,
    stamps: 0,
  };
  sim.launched += 1;
  sim.active.push(body);
  return body;
}

/** Move one card by dt. True while any of it can still be seen. */
export function moveBody(body, dt, width, height) {
  const gravity = GRAVITY * height;
  body.x += body.vx * dt;
  body.y += body.vy * dt + (gravity * dt * dt) / 2;
  body.vy += gravity * dt;
  body.angle += body.spin * dt;
  const reach = extents(body.width, body.height, body.angle);
  if (body.y + reach.y > height) {
    body.y = height - reach.y;
    if (body.vy > 0) {
      body.vy *= -body.bounce;
      body.spin *= -0.85;
    }
  }
  return body.x + reach.x > 0 && body.x - reach.x < width;
}

/**
 * Run the simulation on by some seconds. Returns the card pictures to paint,
 * oldest first: a card leaves one each time it has travelled `spacing` pixels.
 * Fixed inner steps make the flight the same at any frame rate.
 */
export function advance(sim, seconds, spacing) {
  const stamps = [];
  const stamp = (body) => {
    stamps.push({ body, x: body.x, y: body.y, angle: body.angle, index: body.stamps });
    body.stamps += 1;
    body.sinceStamp = 0;
  };
  sim.leftover += Math.max(0, seconds);
  while (sim.leftover >= STEP) {
    sim.leftover -= STEP;
    sim.untilLaunch -= STEP;
    if (sim.queue.length > 0 && sim.untilLaunch <= 0) {
      sim.untilLaunch += sim.interval;
      stamp(launch(sim));
    }
    sim.active = sim.active.filter((body) => {
      const { x, y } = body;
      const visible = moveBody(body, STEP, sim.width, sim.height);
      body.sinceStamp += Math.hypot(body.x - x, body.y - y);
      if (visible && body.sinceStamp >= spacing) stamp(body);
      return visible;
    });
  }
  return stamps;
}

export function isFinished(sim) {
  return sim.queue.length === 0 && sim.active.length === 0;
}

/** The container changed size: cards in the air keep their relative place. */
export function resizeSimulation(sim, width, height) {
  const sx = sim.width > 0 ? width / sim.width : 1;
  const sy = sim.height > 0 ? height / sim.height : 1;
  for (const body of sim.active) {
    body.x *= sx;
    body.vx *= sx;
    body.y *= sy;
    body.vy *= sy;
  }
  // The piles sit in a row at the top, so only their x follows the width.
  sim.origins = sim.origins.map((o) => ({ ...o, x: (o.x + o.width / 2) * sx - o.width / 2 }));
  sim.width = width;
  sim.height = height;
}

/** Paint less when frames are slow, and more again when they recover. */
export function adaptSpacing(factor, frameSeconds) {
  if (frameSeconds > 0.03) return Math.min(4, factor * 1.15);
  if (frameSeconds < 0.02) return Math.max(1, factor * 0.98);
  return factor;
}

/** The still version: the highest card of each suit in an even, centred fan. */
export function stillLayout({ cards, origins, width, height }) {
  const best = SUIT_ORDER
    .map((suit) => launchOrder(cards.filter((card) => card.suit === suit))[0])
    .filter(Boolean);
  const size = usableOrigins(origins, width)[0];
  const scale = Math.min(1.5, (width * 0.34) / size.width, (height * 0.55) / size.height);
  const w = size.width * scale;
  const h = size.height * scale;
  return best.map((card, i) => {
    const place = i - (best.length - 1) / 2;
    const angle = place * 0.2;
    return {
      card,
      width: w,
      height: h,
      x: width / 2 + place * w * 0.45,
      y: height / 2 + place * place * h * 0.05,
      angle,
    };
  });
}
