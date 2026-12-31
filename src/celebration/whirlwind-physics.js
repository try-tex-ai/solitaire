// The motion of the whirlwind win celebration. Pure calculations: nothing here
// touches the page, reads the clock or draws. Distances are CSS pixels, times
// seconds, angles radians. A card's x and y are its centre.
//
// The show runs in four acts:
//   0 .. 1.5s   cards lift from the four foundations and join a turning spiral
//   1.5 .. 4.8s the spiral tightens and speeds up, cards turning face and back
//   4.8 .. 6.2s the spiral opens out into one large, even ring of all the cards
//   6.2 .. 9.7s the ring holds, then the cards drift away and fade

import { SUIT_ORDER, createRandom } from './physics.js';

export { SUIT_ORDER };

export const TIMING = {
  takeoff: 0.58, // how long one card takes from its pile into the spiral
  takeoffWindow: 0.66, // spread of take-off times across a pile
  spiralEnd: 4.8, // the spiral has tightened by now
  ringEnd: 6.2, // the ring has formed
  holdEnd: 8.0, // the ring starts to drift away
  total: 9.7, // everything has faded and the show ends, seconds
  still: 5, // reduced-motion still picture, seconds
  safety: 14, // hard cap even when the browser gives no frames
};

const TAU = Math.PI * 2;
const DEFAULT_ASPECT = 1.4;
const SPIN_START = 1.9; // radians per second when the spiral starts
const SPIN_END = 4.6; // radians per second when it is tight
const FLIP_PERIOD = 2.1; // seconds per turn from face to back or back to face
const FLIP_TURN = 0.55; // seconds of each period spent actually turning
const GOLDEN_ARM = (Math.PI * 2) / 3; // three spiral arms
const SEED = 0x57484952;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const easeInOutCubic = (t) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

function defaultCardSize(width, height) {
  const w = clamp(Math.min(width, height) * 0.075, 32, 96);
  return { width: w, height: w * DEFAULT_ASPECT };
}

function usableOrigins(origins, width, height) {
  const fallback = defaultCardSize(width, height);
  const boxes = (origins ?? [])
    .filter((o) => o && Number.isFinite(o.x) && Number.isFinite(o.y))
    .map((o) => ({
      x: o.x,
      y: o.y,
      width: o.width > 0 ? o.width : fallback.width,
      height: o.height > 0 ? o.height : fallback.height,
    }));
  if (boxes.length > 0) return boxes;
  // No foundations given: four imaginary piles across the top centre, so the
  // cards still lift off together and stay visible.
  const gap = fallback.width * 0.35;
  const total = fallback.width * 4 + gap * 3;
  const left = (width - total) / 2;
  const top = Math.max(8, height * 0.06);
  return [0, 1, 2, 3].map((i) => ({
    x: left + i * (fallback.width + gap),
    y: top,
    width: fallback.width,
    height: fallback.height,
  }));
}

function aspectOf(boxes) {
  const first = boxes[0];
  const ratio = first.height / first.width;
  return Number.isFinite(ratio) && ratio >= 0.7 && ratio <= 2.6 ? ratio : DEFAULT_ASPECT;
}

function suitIndex(card) {
  const index = SUIT_ORDER.indexOf(card?.suit);
  return index < 0 ? SUIT_ORDER.length : index;
}

/**
 * Build the fixed plan for a show: which pile each card leaves, when, which
 * arm and lane of the spiral it follows and where it sits in the final ring.
 * The input is left alone.
 */
export function createShow({ cards = [], origins = [], width = 0, height = 0 }) {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 0;
  const boxes = usableOrigins(origins, safeWidth || 640, safeHeight || 480);
  const maxOriginW = Math.max(...boxes.map((box) => box.width));
  const aspect = aspectOf(boxes);
  const minDim = Math.min(safeWidth || 640, safeHeight || 480);
  const baseW = clamp(minDim * 0.115, maxOriginW * 0.68, maxOriginW * 0.96);
  const baseH = baseW * aspect;
  const spriteW = Math.max(baseW * 1.18, maxOriginW);
  const spriteH = spriteW * aspect;

  const random = createRandom(SEED);
  const n = cards.length;

  // Take-off order per pile: kings first, as they sit on top of the foundation.
  const delay = new Array(n).fill(0);
  const byPile = new Map();
  cards.forEach((card, i) => {
    const pile = suitIndex(card) % boxes.length;
    if (!byPile.has(pile)) byPile.set(pile, []);
    byPile.get(pile).push(i);
  });
  for (const members of byPile.values()) {
    members.sort((a, b) => (cards[b].rank ?? 0) - (cards[a].rank ?? 0) || a - b);
    const last = Math.max(1, members.length - 1);
    members.forEach((index, order) => {
      delay[index] = (order / last) * TIMING.takeoffWindow;
    });
  }

  // The ring order runs by rank, then suit, so the suits alternate neatly.
  const ringOrder = cards.map((_, i) => i).sort((a, b) =>
    (cards[a].rank ?? 0) - (cards[b].rank ?? 0) || suitIndex(cards[a]) - suitIndex(cards[b]) || a - b);
  const ringSlot = new Array(n);
  ringOrder.forEach((index, slot) => { ringSlot[index] = slot; });

  const items = cards.map((card, i) => {
    const slot = ringSlot[i];
    const arm = slot % 3;
    const lane = Math.floor(slot / 3);
    const laneCount = Math.max(1, Math.ceil((n - arm) / 3));
    const frac = 0.24 + 0.76 * ((lane + 0.5) / laneCount);
    return {
      index: i,
      card,
      pile: suitIndex(card) % boxes.length,
      delay: delay[i],
      ringU: (slot + 0.5) / Math.max(1, n),
      arm,
      frac,
      armAngle: arm * GOLDEN_ARM + frac * TAU * 1.18 + (random() * 2 - 1) * 0.08,
      wobble: random() * TAU,
      sway: 0.09 + random() * 0.12,
      flipStart: 0.05 + ((slot * 0.61803398875) % 1) * 1.45,
      driftSpin: (random() * 2 - 1) * 0.5,
      driftReach: 0.75 + random() * 0.55,
      driftRise: 0.55 + random() * 0.8,
    };
  });

  return {
    cards: items.map((item) => item.card),
    origins: boxes,
    items,
    width: safeWidth,
    height: safeHeight,
    baseW,
    baseH,
    spriteW,
    spriteH,
    aspect,
  };
}

/**
 * The cards in first-leaving order. Each suit runs from king down to ace, so
 * a late frame can report every card due since the last one in launch order.
 */
export function takeoffOrder(show) {
  if (!show || !show.items) return [];
  return [...show.items].sort((a, b) =>
    a.delay - b.delay
    || (b.card?.rank ?? 0) - (a.card?.rank ?? 0)
    || a.pile - b.pile
    || a.index - b.index);
}

/** The container changed size: the piles keep their size and move in proportion. */
export function resizeShow(show, width, height) {
  if (!show || !(width > 0) || !(height > 0)) return false;
  if (!(show.width > 0) || !(show.height > 0)) {
    show.width = width;
    show.height = height;
    return true;
  }
  const sx = width / show.width;
  const sy = height / show.height;
  show.origins = show.origins.map((o) => ({
    ...o,
    x: (o.x + o.width / 2) * sx - o.width / 2,
    y: (o.y + o.height / 2) * sy - o.height / 2,
  }));
  show.width = width;
  show.height = height;
  return true;
}

function ellipseArc(rx, ry, steps = 192) {
  const table = new Float64Array(steps + 1);
  let total = 0;
  let px = rx;
  let py = 0;
  for (let i = 1; i <= steps; i += 1) {
    const angle = (i / steps) * TAU;
    const x = Math.cos(angle) * rx;
    const y = Math.sin(angle) * ry;
    total += Math.hypot(x - px, y - py);
    table[i] = total;
    px = x;
    py = y;
  }
  return { table, total, steps };
}

function angleForU(arc, u) {
  const target = (((u % 1) + 1) % 1) * arc.total;
  let lo = 0;
  let hi = arc.steps;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (arc.table[mid] <= target) lo = mid;
    else hi = mid;
  }
  const segment = arc.table[hi] - arc.table[lo];
  const part = segment > 0 ? (target - arc.table[lo]) / segment : 0;
  return ((lo + part) / arc.steps) * TAU;
}

function geometry(show) {
  const { width, height, baseW, baseH } = show;
  const minDim = Math.min(width, height);
  const margin = Math.max(6, minDim * 0.022);
  const rx = Math.max(baseH * 0.6, Math.min(width * 0.46, width / 2 - baseH / 2 - margin));
  const ry = Math.max(baseH * 0.6, Math.min(height * 0.43, height / 2 - baseH / 2 - margin));
  const spiralRx = Math.max(baseW, Math.min(width * 0.38, width / 2 - margin));
  const spiralRy = Math.max(baseW, Math.min(height * 0.36, height / 2 - margin - baseH * 0.3));
  return { rx, ry, spiralRx, spiralRy, arc: ellipseArc(rx, ry) };
}

function spinAt(t) {
  const T = TIMING.spiralEnd;
  const delta = SPIN_END - SPIN_START;
  const upto = (u) => SPIN_START * u + delta * ((u ** 3) / (T * T) - 0.5 * (u ** 4) / (T ** 3));
  if (t <= 0) return 0;
  if (t <= T) return upto(t);
  return upto(T) + SPIN_END * (t - T);
}

function spiralRadiusScale(t) {
  const start = 0.6;
  if (t <= start) return 1.02;
  const u = clamp((t - start) / (TIMING.spiralEnd - start), 0, 1);
  return lerp(1.02, 0.6, easeInOutCubic(u));
}

const depthScale = (z) => 0.6 + 0.54 * ((z + 1) / 2);
const depthAlpha = (z) => 0.82 + 0.18 * ((z + 1) / 2);

function spiralPointAt(item, t, g, cx, cy) {
  const theta = item.armAngle + spinAt(t);
  const radiusScale = spiralRadiusScale(t);
  const reach = radiusScale * item.frac;
  const wobble = 1 + 0.025 * Math.sin(t * 2.6 + item.wobble);
  const x = cx + Math.cos(theta) * g.spiralRx * reach * wobble;
  const y = cy + Math.sin(theta) * g.spiralRy * reach * wobble;
  const z = Math.sin(theta);
  const scale = depthScale(z);
  const angle = theta + Math.PI / 2 + item.sway * Math.sin(t * 2.2 + item.wobble);
  return { x, y, z, scale, angle, alpha: depthAlpha(z) };
}

function flipAt(item, t) {
  const local = t - item.delay - item.flipStart;
  if (local <= 0) return 0;
  const phase = local / FLIP_PERIOD;
  const turn = Math.floor(phase);
  const part = phase - turn;
  const hold = 1 - FLIP_TURN / FLIP_PERIOD;
  const turning = smooth((part - hold) / (FLIP_TURN / FLIP_PERIOD));
  return (turn + turning) * Math.PI;
}

function faceUpFlip(item) {
  const flip = flipAt(item, TIMING.spiralEnd);
  return Math.round(flip / TAU) * TAU;
}

function ringPoint(item, g, cx, cy) {
  const ringAngle = angleForU(g.arc, item.ringU);
  return {
    ringAngle,
    x: cx + Math.cos(ringAngle) * g.rx,
    y: cy + Math.sin(ringAngle) * g.ry,
    angle: ringAngle + Math.PI / 2,
  };
}

function wrapAngleNear(angle, reference) {
  return angle + TAU * Math.round((reference - angle) / TAU);
}

/**
 * Every card's picture at time `t` (seconds), sorted from far to near (the
 * painting order). Returns an empty list before the show has a size or after
 * it has finished.
 */
export function sample(show, seconds) {
  const t = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  if (!show || show.width <= 0 || show.height <= 0 || show.items.length === 0) return [];
  if (t >= TIMING.total) return [];

  const g = geometry(show);
  const cx = show.width / 2;
  const cy = show.height / 2;
  const minDim = Math.min(show.width, show.height);
  const out = [];

  for (const item of show.items) {
    const origin = show.origins[item.pile % show.origins.length];
    const ox = origin.x + origin.width / 2;
    const oy = origin.y + origin.height / 2;
    const originScale = origin.width / show.baseW;
    const ring = ringPoint(item, g, cx, cy);
    let x;
    let y;
    let angle;
    let scale;
    let flip;
    let alpha;
    let depth;
    let key;

    if (t <= TIMING.spiralEnd) {
      const p = easeInOutCubic(clamp((t - item.delay) / TIMING.takeoff, 0, 1));
      const spiral = spiralPointAt(item, t, g, cx, cy);
      const arc = Math.sin(p * Math.PI) * minDim * 0.06;
      x = lerp(ox, spiral.x, p);
      y = lerp(oy, spiral.y, p) - arc;
      angle = lerp(0, spiral.angle, p);
      scale = lerp(originScale, spiral.scale, p);
      flip = flipAt(item, t);
      alpha = lerp(1, spiral.alpha, p);
      depth = lerp(0, spiral.z, p);
      // Cards still on a pile keep their top card on top; once flying, the
      // spiral's depth (and in the next act its ring slot) decides the order.
      key = p < 1 ? p * 10 - item.delay * 0.05 : 20 + spiral.z;
    } else if (t <= TIMING.ringEnd) {
      const start = spiralPointAt(item, TIMING.spiralEnd, g, cx, cy);
      const stagger = item.ringU * 0.14;
      const span = TIMING.ringEnd - TIMING.spiralEnd - 0.14;
      const e = easeInOutCubic(clamp((t - TIMING.spiralEnd - stagger) / span, 0, 1));
      const fromFlip = flipAt(item, TIMING.spiralEnd);
      const toFlip = Math.round(fromFlip / TAU) * TAU;
      x = lerp(start.x, ring.x, e);
      y = lerp(start.y, ring.y, e);
      angle = lerp(start.angle, wrapAngleNear(ring.angle, start.angle), e);
      scale = lerp(start.scale, 1, e);
      flip = lerp(fromFlip, toFlip, e);
      alpha = lerp(start.alpha, 1, e);
      depth = lerp(start.z, 1, e);
      key = lerp(20 + start.z, 30 + item.ringU * 10, e);
    } else if (t <= TIMING.holdEnd) {
      x = ring.x;
      y = ring.y;
      angle = ring.angle;
      scale = 1;
      flip = faceUpFlip(item);
      alpha = 1;
      depth = 1;
      key = 30 + item.ringU * 10;
    } else {
      const driftSpan = TIMING.total - TIMING.holdEnd - 0.14;
      const d = clamp((t - TIMING.holdEnd - item.ringU * 0.14) / driftSpan, 0, 1);
      const e = smooth(d);
      const reach = minDim * (0.08 + 0.08 * item.driftReach) * e;
      const rise = minDim * 0.12 * item.driftRise * e;
      x = ring.x + Math.cos(ring.ringAngle) * reach;
      y = ring.y + Math.sin(ring.ringAngle) * reach * 0.65 - rise;
      angle = ring.angle + item.driftSpin * e;
      scale = 1 + 0.1 * e;
      flip = faceUpFlip(item);
      alpha = 1 - smooth(clamp((d - 0.18) / 0.72, 0, 1));
      depth = 1;
      key = 30 + item.ringU * 10 + e * 1e-4;
    }

    out.push({
      index: item.index,
      card: item.card,
      x,
      y,
      width: show.baseW * scale,
      height: show.baseH * scale,
      angle,
      flip,
      faceUp: Math.cos(flip) >= 0,
      alpha: clamp(alpha, 0, 1),
      depth,
      key,
    });
  }

  out.sort((a, b) => a.key - b.key || a.index - b.index);
  return out;
}

/** The reduced-motion picture: all the cards face up in one even, still ring. */
export function stillLayout(show) {
  if (!show || show.width <= 0 || show.height <= 0 || show.items.length === 0) return [];
  const g = geometry(show);
  const cx = show.width / 2;
  const cy = show.height / 2;
  const ordered = [...show.items].sort((a, b) => a.ringU - b.ringU);
  return ordered.map((item) => {
    const ring = ringPoint(item, g, cx, cy);
    return {
      index: item.index,
      card: item.card,
      x: ring.x,
      y: ring.y,
      width: show.baseW,
      height: show.baseH,
      angle: ring.angle,
      flip: faceUpFlip(item),
      faceUp: true,
      alpha: 1,
      depth: 1,
      key: 30 + item.ringU * 10,
    };
  });
}
