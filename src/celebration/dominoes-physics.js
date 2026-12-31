// Pure motion for the dominoes win celebration. Nothing here touches the page,
// reads the clock or draws: distances are CSS pixels, times seconds, angles
// radians, and a card's x and y are its centre.

import { SUIT_ORDER } from './physics.js';

export const TIMING = {
  still: 5_000,
  fade: 420,
  safety: 13_000,
};

export const CARD_RATIO = 1.4;
export const STAND_TOTAL_WIDTH = 0.62;
export const STAND_FACE_WIDTH = 0.55;
export const STAND_HEIGHT = 1.24;

const HOP_DURATION = 1.02;
const HOP_SETTLE = 0.24;
const HOP_WINDOW = 3.06; // the whole deck is in the line within this time
const PAUSE = 0.62;
const FALL_WINDOW = 3.45;
const FALL_DURATION = 0.68;
const FLOURISH_DURATION = 1.16;
const GLOW_LENGTH = 0.36;
const GLOW_STAGGER = 0.0105;
const DEFAULT_CARD = { width: 70, height: 98 };

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

/** Deterministic numbers in [0, 1), so a resize repeats the same show. */
function unit(n) {
  const x = Math.sin((n + 1) * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** A signed angle in (-pi, pi], so a card tips the shorter way to its line. */
function signedAngle(angle) {
  let a = (angle + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/** One card of each rank, alternating suits, so the fallen line is varied. */
export function orderCards(cards = []) {
  return cards
    .filter((card) => card && Number.isFinite(card.rank) && typeof card.suit === 'string')
    .map((card, original) => ({ card, original }))
    .sort((a, b) =>
      a.card.rank - b.card.rank
      || suitIndex(a.card.suit) - suitIndex(b.card.suit)
      || a.original - b.original)
    .map(({ card }) => card);
}

function suitIndex(suit) {
  const i = SUIT_ORDER.indexOf(suit);
  return i < 0 ? SUIT_ORDER.length : i;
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

function addLine(points, x, y) {
  const last = points[points.length - 1];
  const dx = x - last.x;
  const dy = y - last.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 5));
  for (let k = 1; k <= steps; k += 1) {
    const t = k / steps;
    points.push({ x: last.x + dx * t, y: last.y + dy * t });
  }
}

function addQuad(points, cx, cy, x, y) {
  const start = points[points.length - 1];
  const length = Math.hypot(cx - start.x, cy - start.y) + Math.hypot(x - cx, y - cy);
  const steps = Math.max(8, Math.ceil(length / 5));
  for (let k = 1; k <= steps; k += 1) {
    const t = k / steps;
    const a = 1 - t;
    points.push({
      x: a * a * start.x + 2 * a * t * cx + t * t * x,
      y: a * a * start.y + 2 * a * t * cy + t * t * y,
    });
  }
}

/** A rounded serpentine from left to right, down, back, and so on. */
function rawPath({ xMin, xMax, y0, rows, gap, radius }) {
  const points = [{ x: xMin, y: y0 }];
  for (let row = 0; row < rows; row += 1) {
    const y = y0 + row * gap;
    const rightwards = row % 2 === 0;
    if (row === rows - 1) {
      addLine(points, rightwards ? xMax : xMin, y);
    } else if (rightwards) {
      addLine(points, xMax - radius, y);
      addQuad(points, xMax, y, xMax, y + radius);
      addLine(points, xMax, y + gap - radius);
      addQuad(points, xMax, y + gap, xMax - radius, y + gap);
    } else {
      addLine(points, xMin + radius, y);
      addQuad(points, xMin, y, xMin, y + radius);
      addLine(points, xMin, y + gap - radius);
      addQuad(points, xMin, y + gap, xMin + radius, y + gap);
    }
  }
  return points;
}

function cumulativeLengths(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  return lengths;
}

function pointAt(points, lengths, distance) {
  const total = lengths[lengths.length - 1];
  const target = clamp(distance, 0, total);
  let lo = 0;
  let hi = lengths.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (lengths[mid] <= target) lo = mid;
    else hi = mid;
  }
  const span = lengths[hi] - lengths[lo];
  const t = span > 0 ? (target - lengths[lo]) / span : 0;
  return {
    x: lerp(points[lo].x, points[hi].x, t),
    y: lerp(points[lo].y, points[hi].y, t),
  };
}

function samplePath(points, count) {
  const lengths = cumulativeLengths(points);
  const total = lengths[lengths.length - 1];
  if (count <= 0 || total <= 0) return { items: [], total };
  const reach = Math.max(1, Math.min(total * 0.004, total / Math.max(1, count) / 3));
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const distance = total * ((i + 0.5) / count);
    const at = pointAt(points, lengths, distance);
    const before = pointAt(points, lengths, distance - reach);
    const after = pointAt(points, lengths, distance + reach);
    let tx = after.x - before.x;
    let ty = after.y - before.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const angle = Math.atan2(ty, tx);
    items.push({
      x: at.x,
      y: at.y,
      tangentX: tx,
      tangentY: ty,
      angle,
      fallRotation: signedAngle(angle + Math.PI / 2),
    });
  }
  return { items, total };
}

function pathFit({ width, height, cards, origins }) {
  const count = cards.length;
  const safeW = Math.max(1, width || 1);
  const safeH = Math.max(1, height || 1);
  const boxes = usableOrigins(origins, safeW);
  const originBottom = Math.max(...boxes.map((o) => o.y + o.height), 0);
  let cardW = Math.max(30, Math.min(74, safeW * 0.08, safeH * 0.073));
  cardW = Math.min(cardW, safeH * 0.085);
  // A card tipping at the end of a row sweeps up to its own height past the
  // pivot, so keep that much felt clear at either side.
  const marginX = Math.min(
    Math.max(16, safeW * 0.055, cardW * CARD_RATIO * 1.18),
    safeW * 0.25,
  );
  const top = clamp(Math.max(originBottom + 18, safeH * 0.15), 0, safeH * 0.38);
  const bottomMargin = Math.max(14, safeH * 0.05);
  const availW = Math.max(40, safeW - marginX * 2);
  const availH = Math.max(60, safeH - top - bottomMargin);

  for (let attempt = 0; attempt < 9; attempt += 1) {
    const cardH = cardW * CARD_RATIO;
    const standH = cardH * STAND_HEIGHT;
    const maxRows = Math.min(Math.max(1, count), 9);
    let found = null;

    for (let rows = 1; rows <= maxRows; rows += 1) {
      const usable = availH - standH - cardW * 0.55;
      if (rows > 1 && usable <= 0) break;
      let gap = 0;
      if (rows > 1) {
        const maxGap = usable / (rows - 1);
        const targetSpan = Math.min(availH, safeH * 0.60);
        const wanted = (targetSpan - standH - cardW * 0.55) / (rows - 1);
        const comfortable = Math.max(cardH * 3.2, availH / (rows + 1));
        gap = Math.min(maxGap, Math.max(cardW * 1.8, wanted), comfortable);
        if (gap < cardW * 1.55) continue;
      }
      const radius = rows > 1 ? Math.min(gap * 0.48, availW * 0.16) : 0;
      const probe = rawPath({ xMin: 0, xMax: availW, y0: 0, rows, gap, radius });
      const length = cumulativeLengths(probe).at(-1);
      const spacing = length / Math.max(1, count);
      if (count > 1 && spacing < cardW * 0.55) continue;
      found = { rows, gap, radius, length, spacing };
      break;
    }

    if (!found) {
      cardW *= 0.88;
      continue;
    }

    const { rows, gap, radius } = found;
    const visualH = standH + (rows - 1) * gap + cardW * 0.55;
    const yTop = top + Math.max(0, (availH - visualH) / 2);
    const y0 = yTop + standH;
    let xMin = marginX;
    let xMax = marginX + availW;

    // A handful of cards should stand close together, not stretch the table.
    if (rows === 1 && count > 1) {
      const wantedWidth = count * cardW * 0.72;
      if (wantedWidth < availW) {
        const middle = (xMin + xMax) / 2;
        xMin = middle - wantedWidth / 2;
        xMax = middle + wantedWidth / 2;
      }
    }

    const points = rawPath({ xMin, xMax, y0, rows, gap, radius });
    const sampled = samplePath(points, count);
    const standWidth = cardW * STAND_TOTAL_WIDTH;
    const standFace = cardW * STAND_FACE_WIDTH;
    const items = sampled.items.map((place, index) => {
      const card = cards[index];
      const suit = card ? suitIndex(card.suit) : 0;
      const origin = boxes[Math.max(0, suit) % boxes.length];
      const lean = (unit(index + 17) - 0.5) * 0.035;
      return {
        ...place,
        index,
        origin: { ...origin },
        lean,
        hopArc: 0.46 + 0.44 * unit(index + 43),
        hopDrift: (unit(index + 71) - 0.5) * cardW * 1.6,
        hopLean: (unit(index + 97) - 0.5) * 0.24,
      };
    });
    return {
      width: safeW,
      height: safeH,
      cardWidth: cardW,
      cardHeight: cardH,
      standWidth,
      standFace,
      standHeight: standH,
      rows,
      gap,
      pathLength: sampled.total,
      spacing: sampled.total / Math.max(1, count),
      items,
      path: points,
      origins: boxes.map((box) => ({ ...box })),
    };
  }

  // Tiny containers can still get a single readable row.
  const fallbackW = 20;
  const fallbackH = fallbackW * CARD_RATIO;
  const points = rawPath({
    xMin: marginX, xMax: safeW - marginX, y0: safeH / 2,
    rows: 1, gap: 0, radius: 0,
  });
  const sampled = samplePath(points, count);
  return {
    width: safeW,
    height: safeH,
    cardWidth: fallbackW,
    cardHeight: fallbackH,
    standWidth: fallbackW * STAND_TOTAL_WIDTH,
    standFace: fallbackW * STAND_FACE_WIDTH,
    standHeight: fallbackH * STAND_HEIGHT,
    rows: 1,
    gap: 0,
    pathLength: sampled.total,
    spacing: sampled.total / Math.max(1, count),
    items: sampled.items.map((place, index) => ({
      ...place,
      index,
      origin: { ...boxes[Math.max(0, suitIndex(cards[index]?.suit)) % boxes.length] },
      lean: 0,
      hopArc: 1,
      hopDrift: 0,
      hopLean: 0,
    })),
    path: points,
    origins: boxes.map((box) => ({ ...box })),
  };
}

/** Geometry for one card: a standing base on the line and a resting face-up pose. */
export function layoutDominoes({ cards = [], origins = [], width, height }) {
  const ordered = orderCards(cards);
  return pathFit({ width, height, cards: ordered, origins });
}

function fallCurve(t) {
  if (t < 0.82) return Math.pow(t / 0.82, 1.8);
  const u = (t - 0.82) / 0.18;
  return 1 + 0.055 * Math.sin(u * Math.PI) * (1 - u);
}

export function createSimulation({ cards = [], origins = [], width, height }) {
  const ordered = orderCards(cards);
  const layout = layoutDominoes({ cards: ordered, origins, width, height });
  const count = ordered.length;
  const hopSpan = count > 1 ? Math.min(HOP_WINDOW, (count - 1) * 0.085) : 0;
  const hopStagger = count > 1 ? hopSpan / (count - 1) : 0;
  const lineUpEnd = hopSpan + HOP_DURATION + HOP_SETTLE;
  const fallStart = lineUpEnd + PAUSE;
  const fallSpan = count > 1 ? Math.min(FALL_WINDOW, (count - 1) * 0.09) : 0;
  const fallStagger = count > 1 ? fallSpan / (count - 1) : 0;
  const fallEnd = fallStart + fallSpan + FALL_DURATION;
  const flourishStart = fallEnd;
  const fadeStart = flourishStart + FLOURISH_DURATION;
  const fadeDuration = TIMING.fade / 1000;
  const total = fadeStart + fadeDuration;

  const items = layout.items.map((item, index) => ({
    ...item,
    card: ordered[index],
    hopDelay: index * hopStagger,
    fallTime: fallStart + index * fallStagger,
  }));

  return {
    width: width > 0 ? width : 0,
    height: height > 0 ? height : 0,
    cardWidth: layout.cardWidth,
    cardHeight: layout.cardHeight,
    standWidth: layout.standWidth,
    standFace: layout.standFace,
    standHeight: layout.standHeight,
    rows: layout.rows,
    gap: layout.gap,
    pathLength: layout.pathLength,
    spacing: layout.spacing,
    items,
    path: layout.path,
    origins: layout.origins,
    count,
    hopDuration: HOP_DURATION,
    hopSettle: HOP_SETTLE,
    lineUpEnd,
    fallStart,
    fallDuration: FALL_DURATION,
    fallEnd,
    flourishStart,
    flourishDuration: FLOURISH_DURATION,
    fadeStart,
    fadeDuration,
    total,
    safety: Math.max(TIMING.safety / 1000, total + 1.5),
  };
}

function rotate(x, y, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

function standingPose(sim, item, squash = 0, rotation = item.lean) {
  const height = sim.standHeight * (1 - 0.045 * squash);
  const width = sim.standWidth * (1 + 0.035 * squash);
  const faceWidth = sim.standFace * (1 + 0.035 * squash);
  const offset = rotate(0, -height / 2, rotation);
  return {
    x: item.x + offset.x,
    y: item.y + offset.y,
    rotation,
    width,
    faceWidth,
    height,
  };
}

function fallenPose(sim, item) {
  return {
    x: item.x + item.tangentX * sim.cardHeight / 2,
    y: item.y + item.tangentY * sim.cardHeight / 2,
    rotation: item.fallRotation,
    width: sim.cardWidth,
    faceWidth: sim.cardWidth,
    height: sim.cardHeight,
  };
}

function glowFor(sim, index, time) {
  const base = time - sim.flourishStart - (sim.count - 1 - index) * GLOW_STAGGER;
  if (base <= 0 || base >= GLOW_LENGTH) return 0;
  return Math.pow(Math.sin(Math.PI * (base / GLOW_LENGTH)), 2);
}

/** Everything the canvas needs for one card at one moment. */
export function poseAt(sim, item, time) {
  const index = item.index;
  const landTime = item.hopDelay + sim.hopDuration;
  const fallFinish = item.fallTime + sim.fallDuration;

  if (time < item.hopDelay) {
    return { phase: 'hidden', visible: false, glow: 0, shadowAlpha: 0 };
  }

  if (time < landTime) {
    const u = clamp((time - item.hopDelay) / sim.hopDuration, 0, 1);
    const go = smooth(u);
    const origin = item.origin;
    const startX = origin.x + origin.width / 2;
    const startY = origin.y + origin.height / 2;
    const target = standingPose(sim, item);
    const morph = smooth(clamp((u - 0.12) / 0.88, 0, 1));
    const width = lerp(origin.width, sim.standWidth, morph);
    const faceWidth = lerp(origin.width, sim.standFace, morph);
    const height = lerp(origin.height, sim.standHeight, morph);
    const rotation = item.lean + Math.sin(Math.PI * 2 * u) * item.hopLean * (1 - u * 0.5);
    const arc = sim.cardHeight * item.hopArc * 4 * u * (1 - u);
    const c = Math.abs(Math.cos(rotation));
    const s = Math.abs(Math.sin(rotation));
    const halfX = (width * c + height * s) / 2;
    const halfY = (width * s + height * c) / 2;
    const rawX = lerp(startX, target.x, go) + Math.sin(Math.PI * u) * item.hopDrift;
    const rawY = lerp(startY, target.y, go) - arc;
    const x = sim.width >= halfX * 2 ? clamp(rawX, halfX, sim.width - halfX) : sim.width / 2;
    const y = sim.height >= halfY * 2 ? clamp(rawY, halfY, sim.height - halfY) : sim.height / 2;
    const groundX = lerp(startX, item.x, go);
    const groundY = lerp(origin.y + origin.height, item.y, go);
    const high = arc / Math.max(1, sim.cardHeight * 2.2);
    return {
      phase: 'hop',
      visible: true,
      x,
      y,
      rotation,
      width,
      faceWidth,
      height,
      glow: 0,
      hopProgress: u,
      shadowX: groundX,
      shadowY: groundY + 2,
      shadowWidth: lerp(origin.width * 0.9, sim.cardWidth * 0.58, morph) * (1 - 0.3 * high),
      shadowHeight: lerp(origin.height * 0.16, sim.cardWidth * 0.18, morph) * (1 - 0.3 * high),
      shadowRotation: item.angle,
      shadowAlpha: 0.10 + 0.26 * (1 - high) * smooth(clamp(u * 4, 0, 1)),
    };
  }

  if (time < fallFinish) {
    const settleEnd = landTime + sim.hopSettle;
    if (time < settleEnd) {
      const tail = clamp((time - landTime) / sim.hopSettle, 0, 1);
      const wobble = Math.sin(tail * Math.PI) * Math.exp(-2.2 * tail);
      const pose = standingPose(sim, item, wobble, item.lean + wobble * 0.026);
      return {
        ...pose,
        phase: 'standing',
        visible: true,
        glow: 0,
        shadowX: item.x,
        shadowY: item.y + 2,
        shadowWidth: sim.cardWidth * 0.58,
        shadowHeight: sim.cardWidth * 0.18,
        shadowRotation: item.angle,
        shadowAlpha: 0.42,
      };
    }

    if (time < item.fallTime) {
      const pose = standingPose(sim, item);
      return {
        ...pose,
        phase: 'standing',
        visible: true,
        glow: 0,
        shadowX: item.x,
        shadowY: item.y + 2,
        shadowWidth: sim.cardWidth * 0.58,
        shadowHeight: sim.cardWidth * 0.18,
        shadowRotation: item.angle,
        shadowAlpha: 0.42,
      };
    }

    const t = clamp((time - item.fallTime) / sim.fallDuration, 0, 1);
    const eased = fallCurve(t);
    const flat = clamp(eased, 0, 1);
    const rotation = lerp(item.lean, item.fallRotation, eased);
    const width = lerp(sim.standWidth, sim.cardWidth, flat);
    const faceWidth = lerp(sim.standFace, sim.cardWidth, flat);
    const height = lerp(sim.standHeight, sim.cardHeight, flat);
    const offset = rotate(0, -height / 2, rotation);
    const glow = glowFor(sim, index, time);
    const scale = 1 + glow * 0.045;
    const shadowX = item.x + item.tangentX * sim.cardHeight * 0.5 * flat;
    const shadowY = item.y + item.tangentY * sim.cardHeight * 0.5 * flat + 2;
    return {
      phase: 'falling',
      visible: true,
      x: item.x + offset.x,
      y: item.y + offset.y - glow * 3.5,
      rotation,
      width: width * scale,
      faceWidth: faceWidth * scale,
      height: height * scale,
      glow,
      fallProgress: t,
      shadowX,
      shadowY,
      shadowWidth: lerp(sim.cardWidth * 0.58, sim.cardWidth * 0.95, flat),
      shadowHeight: lerp(sim.cardWidth * 0.18, sim.cardHeight * 0.95, flat),
      shadowRotation: lerp(item.angle, item.fallRotation, flat),
      shadowAlpha: lerp(0.42, 0.28, flat),
    };
  }

  const pose = fallenPose(sim, item);
  const glow = glowFor(sim, index, time);
  const scale = 1 + glow * 0.045;
  return {
    phase: 'fallen',
    visible: true,
    x: pose.x,
    y: pose.y - glow * 3.5,
    rotation: pose.rotation,
    width: pose.width * scale,
    faceWidth: pose.faceWidth * scale,
    height: pose.height * scale,
    glow,
    fallProgress: 1,
    shadowX: pose.x + 3,
    shadowY: pose.y + 4,
    shadowWidth: sim.cardWidth * 0.95,
    shadowHeight: sim.cardHeight * 0.95,
    shadowRotation: pose.rotation,
    shadowAlpha: 0.28 + glow * 0.06,
  };
}

export function posesAt(sim, time) {
  return sim.items.map((item) => poseAt(sim, item, time));
}

/** A burst of small gold sparks above the last card at the end of the show. */
export function sparklesAt(sim, time) {
  if (sim.count === 0) return [];
  const base = time - sim.flourishStart;
  if (base < 0 || base > 0.95) return [];
  const last = sim.items[sim.items.length - 1];
  const rest = fallenPose(sim, last);
  const sparks = [];
  for (let i = 0; i < 20; i += 1) {
    const delay = unit(i + 201) * 0.16;
    const life = 0.52 + unit(i + 221) * 0.24;
    const p = (base - delay) / life;
    if (p <= 0 || p >= 1) continue;
    const angle = -Math.PI * 0.78 + unit(i + 241) * Math.PI * 1.06;
    const distance = (12 + unit(i + 261) * 62) * (1 - Math.pow(1 - p, 2.1)) * (sim.cardWidth / 64);
    const size = (3.4 + 4.8 * unit(i + 281)) * Math.sin(Math.PI * p) * (sim.cardWidth / 64);
    sparks.push({
      x: rest.x + Math.cos(angle) * distance,
      y: rest.y + Math.sin(angle) * distance - 22 * p,
      size: Math.max(1.2, size),
      alpha: 0.96 * Math.sin(Math.PI * p),
      rotation: unit(i + 301) * Math.PI,
    });
  }
  return sparks;
}

/** The calm picture for reduced motion: all cards at rest in the same pattern. */
export function stillLayout({ cards = [], origins = [], width, height }) {
  const sim = createSimulation({ cards, origins, width, height });
  return {
    sim,
    poses: sim.items.map((item) => {
      const pose = fallenPose(sim, item);
      return {
        ...pose,
        phase: 'fallen',
        visible: true,
        glow: 0,
        shadowX: pose.x + 3,
        shadowY: pose.y + 4,
        shadowWidth: sim.cardWidth * 0.95,
        shadowHeight: sim.cardHeight * 0.95,
        shadowRotation: pose.rotation,
        shadowAlpha: 0.28,
      };
    }),
  };
}

/** Resize the path while keeping the show's clock. */
export function resizeSimulation(sim, width, height) {
  const sx = sim.width > 0 ? width / sim.width : 1;
  const sy = sim.height > 0 ? height / sim.height : 1;
  const cards = sim.items.map((item) => item.card);
  const origins = sim.origins.map((o) => ({
    ...o,
    x: (o.x + o.width / 2) * sx - o.width / 2,
    y: (o.y + o.height / 2) * sy - o.height / 2,
  }));
  // Rebuild with the same ordered cards and timing; only geometry changes.
  const next = createSimulation({ cards, origins, width, height });
  next.items = next.items.map((item, i) => ({
    ...item,
    hopDelay: sim.items[i].hopDelay,
    fallTime: sim.items[i].fallTime,
  }));
  return next;
}
