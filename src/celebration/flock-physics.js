// The motion of the flock win celebration. Pure calculations: nothing here
// touches the page, reads the clock or draws. Distances are CSS pixels, times
// seconds, angles radians. A bird's x and y are the centre of its card.

import { SUIT_ORDER, launchOrder } from './physics.js';

export { SUIT_ORDER };

export const TIMING = {
  longestRun: 11_000, // after this the flock fades even if it is still leaving
  fade: 500,
  still: 5_000, // how long the reduced-motion picture stays
  safety: 12_500, // ends it even if the browser gives no frames (hidden tab)
};

export const CHOREOGRAPHY = {
  takeoffStart: 0.05,
  takeoffWindow: 2.85, // the whole deck is airborne by about here
  join: 1.4, // each bird's climb from its foundation into the flock
  shapeStart: 4.55,
  shapeStagger: 0.5,
  shapeMorph: 1.15,
  exitStart: 8.05,
  exitStagger: 0.5,
  exitDur: 1.65,
};

export const TOTAL = CHOREOGRAPHY.exitStart + CHOREOGRAPHY.exitStagger + CHOREOGRAPHY.exitDur;
const TAU = Math.PI * 2;
const DEFAULT_CARD = { width: 70, height: 98 };
const HEART_CENTRE_Y = 2.538; // vertical midpoint of the heart curve below
const TILT = 0.92; // how much a wing's depth shows as up/down movement
const SHAPE_Y = 0.47; // heart centre, as a share of the container height

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const easeInOutCubic = (t) => {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - ((-2 * c + 2) ** 3) / 2;
};
const wrapAngle = (a) => {
  let x = a;
  while (x > Math.PI) x -= TAU;
  while (x < -Math.PI) x += TAU;
  return x;
};
const lerpAngle = (from, to, t) => from + wrapAngle(to - from) * t;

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

/** A point on the classic heart curve, centred and scaled to [-0.5, 0.5]. */
export function heartPoint(theta) {
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const x = 16 * s * s * s;
  const y = 13 * c - 5 * Math.cos(2 * theta) - 2 * Math.cos(3 * theta) - Math.cos(4 * theta);
  return { x: x / 32, y: -(y + HEART_CENTRE_Y) / 32 };
}

function heartTangent(theta) {
  const dx = 48 * Math.sin(theta) ** 2 * Math.cos(theta);
  const dy = -(
    -13 * Math.sin(theta)
    + 10 * Math.sin(2 * theta)
    + 6 * Math.sin(3 * theta)
    + 4 * Math.sin(4 * theta)
  ) / 32;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

let heartTable = null;

function heartSamples() {
  if (heartTable) return heartTable;
  const count = 2048;
  const points = [];
  let length = 0;
  let previous = heartPoint(0);
  for (let i = 0; i < count; i += 1) {
    const theta = (i / count) * TAU;
    const point = heartPoint(theta);
    const step = Math.hypot(point.x - previous.x, point.y - previous.y);
    points.push({ theta, length });
    length += step;
    previous = point;
  }
  heartTable = { points, length };
  return heartTable;
}

/** `count` places, evenly spaced by arc length round the heart, with a little jitter. */
export function heartOutline(count, random = Math.random) {
  if (count <= 0) return [];
  const { points, length } = heartSamples();
  const spacing = length / count;
  const slots = [];
  let cursor = 0;
  for (let i = 0; i < count; i += 1) {
    const target = ((i + 0.5) / count) * length;
    while (cursor < points.length - 1 && points[cursor + 1].length < target) cursor += 1;
    const point = points[cursor];
    const tangent = heartTangent(point.theta);
    const along = (random() - 0.5) * spacing * 0.26;
    const across = (random() - 0.5) * spacing * 0.22;
    const base = heartPoint(point.theta);
    slots.push({
      x: base.x + tangent.x * along - tangent.y * across,
      y: base.y + tangent.y * along + tangent.x * across,
      tx: tangent.x,
      ty: tangent.y,
    });
  }
  return slots;
}

function shuffled(values, random) {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function sizeOf(sim, height) {
  const width = sim.width;
  const minDim = Math.min(width, height);
  const phone = width < 520;
  const shapeSize = Math.min(width * (phone ? 0.84 : 0.72), height * 0.66);
  const spacing = (heartSamples().length / (sim.birdCount || 52)) * shapeSize;
  const shapeWidth = clamp(spacing * 0.95, 10, 36);
  const flightWidth = clamp(sim.cardWidth * 0.36, 22, 54);
  return {
    minDim,
    shapeSize,
    shapeWidth,
    flightWidth,
    heartY: height * SHAPE_Y,
  };
}

export function createFlock({
  cards = [], origins = [], width = 1, height = 1, random = Math.random,
}) {
  const boxes = usableOrigins(origins, width);
  const base = boxes[0];
  const aspect = base.height / base.width;
  const ordered = launchOrder(cards);
  const sim = {
    width: Math.max(0, width),
    height: Math.max(0, height),
    random,
    origins: boxes,
    cardWidth: base.width,
    aspect,
    birdCount: ordered.length || 52,
    birds: [],
    duration: TOTAL,
  };
  Object.assign(sim, sizeOf(sim, sim.height));

  const count = ordered.length;
  const stagger = Math.min(0.12, CHOREOGRAPHY.takeoffWindow / Math.max(1, count));
  const slots = heartOutline(count, random);
  const slotOrder = shuffled(slots.map((_, i) => i), random);
  const exitOrder = shuffled(slots.map((_, i) => i), random);

  sim.birds = ordered.map((card, index) => {
    const pile = Math.max(0, SUIT_ORDER.indexOf(card.suit)) % boxes.length;
    const slotIndex = slotOrder[index];
    return {
      index,
      card,
      pile,
      launchAt: CHOREOGRAPHY.takeoffStart + index * stagger,
      orbitPhase: random() * TAU,
      orbitR: 0.18 + 0.82 * Math.sqrt(random()),
      orbitTurn: (random() - 0.5) * 0.3,
      wobble: random() * TAU,
      flapOffset: (random() - 0.5) * 1.7 + slots[slotIndex].x * 1.4,
      alt: 0.45 + 0.5 * random(),
      takeoffSwirl: (random() * 2 - 1) * (random() < 0.5 ? 1 : 0.45),
      slot: slots[slotIndex],
      slotIndex,
      morphStart: CHOREOGRAPHY.shapeStart
        + (count > 1 ? (index / (count - 1)) * CHOREOGRAPHY.shapeStagger : 0),
      exitAt: CHOREOGRAPHY.exitStart
        + (count > 1 ? (exitOrder[index] / (count - 1)) * CHOREOGRAPHY.exitStagger : 0),
      exitLane: 0.10 + 0.28 * random(),
      exitArc: random(),
    };
  });
  return sim;
}

const TAKEOFF_SIDE = 0.14;
const TAKEOFF_LIFT = 0.11;

function flockCenter(sim, t) {
  return {
    x: sim.width * (0.5 + 0.22 * Math.sin(t * 1.1 + 2.2)),
    y: sim.height * (0.47 + 0.11 * Math.sin(t * 2.2 + 1.0)),
  };
}

function flockPosition(sim, bird, t) {
  const { x: cx, y: cy } = flockCenter(sim, t);
  const squeeze = 0.15 * Math.sin(t * 1.35 + 0.6);
  const rx = Math.min(sim.width * 0.24, sim.height * 0.32) * (1 + squeeze);
  const ry = Math.min(sim.width * 0.30, sim.height * 0.18) * (1 - squeeze * 0.7);
  const angle = bird.orbitPhase + t * (1.05 + bird.orbitTurn);
  const ripple = 1 + 0.16 * Math.sin(angle * 2 + t * 0.9 + bird.wobble * 0.2);
  const wobble = sim.minDim * 0.016;
  return {
    x: cx + rx * bird.orbitR * ripple * Math.cos(angle)
      + wobble * Math.cos(t * 2.3 + bird.wobble),
    y: cy + ry * bird.orbitR * ripple * Math.sin(angle)
      + wobble * 0.7 * Math.sin(t * 2.9 + bird.wobble * 1.7),
  };
}

function originBox(sim, bird) {
  return sim.origins[bird.pile % sim.origins.length];
}

function takeoffPosition(sim, bird, t) {
  const { x: fx, y: fy } = flockPosition(sim, bird, t);
  const origin = originBox(sim, bird);
  const sx = origin.x + origin.width / 2;
  const sy = origin.y + origin.height / 2;
  const u = clamp((t - bird.launchAt) / CHOREOGRAPHY.join, 0, 1);
  const e = smooth(u);
  const arc = Math.sin(Math.PI * u) * (1 - u);
  return {
    x: lerp(sx, fx, e) + sim.minDim * TAKEOFF_SIDE * bird.takeoffSwirl * arc,
    y: lerp(sy, fy, e) - sim.height * TAKEOFF_LIFT * arc,
  };
}

function heartAnchor(sim, bird) {
  return {
    x: sim.width / 2 + bird.slot.x * sim.shapeSize,
    y: sim.heartY + bird.slot.y * sim.shapeSize,
  };
}

function heartPosition(sim, bird, t) {
  const p = heartAnchor(sim, bird);
  const cx = sim.width / 2;
  const cy = sim.heartY;
  const breathe = 1 + 0.012 * Math.sin(t * 1.5 + 0.4);
  const wave = Math.sin(t * 1.7 + bird.slotIndex * 0.55) * sim.shapeSize * 0.009;
  return {
    x: cx + ((p.x - cx) + bird.slot.tx * wave) * breathe,
    y: cy + ((p.y - cy) + bird.slot.ty * wave) * breathe,
  };
}

function exitPosition(sim, bird, t) {
  const start = heartAnchor(sim, bird);
  const end = {
    x: sim.width + sim.shapeSize * 0.55 + sim.flightWidth * 2 + 90,
    y: sim.height * (bird.exitLane + (bird.exitArc - 0.5) * 0.06),
  };
  const control = {
    x: start.x + (end.x - start.x) * 0.42,
    y: Math.min(start.y, sim.height * 0.30) - sim.height * (0.10 + 0.08 * bird.exitArc),
  };
  const u = clamp((t - bird.exitAt) / CHOREOGRAPHY.exitDur, 0, 1);
  const a = (1 - u) * (1 - u);
  const b = 2 * (1 - u) * u;
  const c = u * u;
  return {
    x: a * start.x + b * control.x + c * end.x,
    y: a * start.y + b * control.y + c * end.y,
  };
}

function exitVelocity(sim, bird, t) {
  const start = heartAnchor(sim, bird);
  const end = {
    x: sim.width + sim.shapeSize * 0.55 + sim.flightWidth * 2 + 90,
    y: sim.height * (bird.exitLane + (bird.exitArc - 0.5) * 0.06),
  };
  const control = {
    x: start.x + (end.x - start.x) * 0.42,
    y: Math.min(start.y, sim.height * 0.30) - sim.height * (0.10 + 0.08 * bird.exitArc),
  };
  const u = clamp((t - bird.exitAt) / CHOREOGRAPHY.exitDur, 0, 1);
  return {
    x: 2 * (1 - u) * (control.x - start.x) + 2 * u * (end.x - control.x),
    y: 2 * (1 - u) * (control.y - start.y) + 2 * u * (end.y - control.y),
  };
}

/** The card's forward edge (its top) points along (dx, dy). */
function headingOf(dx, dy) {
  return Math.atan2(dx, -dy);
}

function finiteHeading(positionAt, sim, bird, t) {
  const a = positionAt(sim, bird, t - 0.025);
  const b = positionAt(sim, bird, t + 0.025);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.hypot(dx, dy) < 1e-6) return 0;
  return headingOf(dx, dy);
}

function heartHeading(bird, t) {
  return headingOf(bird.slot.tx, bird.slot.ty) + 0.06 * Math.sin(t * 1.3 + bird.slotIndex);
}

function headingAt(sim, bird, t) {
  if (t < bird.launchAt) return 0;
  const joinU = clamp((t - bird.launchAt) / CHOREOGRAPHY.join, 0, 1);
  const flight = finiteHeading(flockPosition, sim, bird, t);
  let heading = lerpAngle(0, finiteHeading(takeoffPosition, sim, bird, t), smooth(joinU / 0.32));
  if (joinU >= 1) heading = flight;
  const morphU = clamp((t - bird.morphStart) / CHOREOGRAPHY.shapeMorph, 0, 1);
  const m = easeInOutCubic(morphU);
  if (m > 0) heading = lerpAngle(heading, heartHeading(bird, t), m);
  if (t > bird.exitAt) {
    const exitU = clamp((t - bird.exitAt) / CHOREOGRAPHY.exitDur, 0, 1);
    const blend = smooth(exitU / 0.2);
    if (blend > 0) {
      const v = exitVelocity(sim, bird, t);
      heading = lerpAngle(heading, headingOf(v.x, v.y), blend);
    }
  }
  return heading;
}

function flapPhase(bird, t) {
  return bird.flapOffset + TAU * (
    2.7 * t
    + 0.8 * Math.min(t, 1.8)
    - 0.7 * Math.max(0, t - bird.morphStart)
    + 1.2 * Math.max(0, t - bird.exitAt)
  );
}

function sampleBird(sim, bird, t) {
  if (t < bird.launchAt) {
    return { bird, visible: false, x: 0, y: 0, heading: 0, spin: 0, bank: 0, fold: 0, flap: 0, width: 0, height: 0, altitude: 0, shadow: 0, alpha: 0 };
  }
  const joinU = clamp((t - bird.launchAt) / CHOREOGRAPHY.join, 0, 1);
  const morphU = clamp((t - bird.morphStart) / CHOREOGRAPHY.shapeMorph, 0, 1);
  const exitU = clamp((t - bird.exitAt) / CHOREOGRAPHY.exitDur, 0, 1);
  const m = easeInOutCubic(morphU);
  const exitBlend = smooth(exitU / 0.18);

  let pos = takeoffPosition(sim, bird, t);
  if (m > 0) {
    const h = heartPosition(sim, bird, t);
    pos = { x: lerp(pos.x, h.x, m), y: lerp(pos.y, h.y, m) };
  }
  if (exitU > 0) {
    const e = exitPosition(sim, bird, t);
    const h = heartPosition(sim, bird, t);
    pos = { x: lerp(h.x, e.x, exitBlend), y: lerp(h.y, e.y, exitBlend) };
  }

  const heading = headingAt(sim, bird, t);
  const before = headingAt(sim, bird, t - 0.09);
  const turn = wrapAngle(heading - before) / 0.09;
  const bank = clamp(-turn * 0.2, -0.5, 0.5) * smooth((joinU - 0.1) / 0.3);
  const spin = smooth(joinU / 0.34);

  const origin = originBox(sim, bird);
  const lift = smooth(joinU / 0.30);
  const flightW = sim.flightWidth;
  const shapeW = sim.shapeWidth;
  let width = lerp(origin.width, flightW, smooth(joinU / 0.30));
  width = lerp(width, shapeW, m);
  width = lerp(width, shapeW * 0.86, exitBlend);
  const height = width * sim.aspect;

  const ramp = smooth((joinU - 0.10) / 0.42);
  let flapAmp = ramp * (1 - 0.45 * m);
  flapAmp = lerp(flapAmp, 1, exitBlend);
  const phase = flapPhase(bird, t);
  const flap = Math.sin(phase);
  const baseFold = 0.68 + 0.06 * m - 0.05 * exitBlend;
  let fold = (baseFold + flapAmp * 0.55 * flap) * lift;
  fold = clamp(fold, -0.55, 1.05);

  let altitude = lerp(0, bird.alt, smooth(joinU));
  altitude += 0.10 * Math.sin(t * 2.2 + bird.wobble) * joinU;
  const heartAlt = 0.62 + 0.10 * Math.sin(bird.slotIndex * 1.4 + t * 1.2);
  altitude = lerp(altitude, heartAlt, m);
  altitude = lerp(altitude, 1, exitBlend);
  altitude = clamp(altitude, 0, 1.1);

  const alpha = exitU >= 1 ? 0 : 1;
  return {
    bird,
    visible: alpha > 0,
    x: pos.x,
    y: pos.y,
    heading,
    spin,
    bank,
    fold,
    flap,
    phase,
    flapAmp,
    width,
    height,
    altitude,
    shadow: lerp(0.9, 0.35, exitBlend),
    alpha,
  };
}

export function sampleFlock(sim, t) {
  return sim.birds.map((bird) => sampleBird(sim, bird, t));
}

/** A calm, still pose for reduced motion: the whole flock resting as a heart. */
export function stillFlock(sim) {
  const t = Math.max(0, CHOREOGRAPHY.shapeStart + CHOREOGRAPHY.shapeStagger + CHOREOGRAPHY.shapeMorph + 0.45);
  return sim.birds.map((bird) => {
    const pos = heartAnchor(sim, bird);
    const heading = heartHeading(bird, t);
    const fold = 0.40 + 0.16 * Math.sin(bird.slotIndex * 0.72);
    return {
      bird,
      visible: true,
      x: pos.x,
      y: pos.y,
      heading,
      spin: 1,
      bank: 0,
      fold,
      flap: Math.sin(bird.slotIndex * 0.72),
      phase: 0,
      flapAmp: 0.4,
      width: sim.shapeWidth,
      height: sim.shapeWidth * sim.aspect,
      altitude: 0.6,
      shadow: 0.85,
      alpha: 1,
    };
  });
}

export function resizeFlock(sim, width, height) {
  const sx = sim.width > 0 && width > 0 ? width / sim.width : 1;
  sim.origins = sim.origins.map((o) => ({ ...o, x: (o.x + o.width / 2) * sx - o.width / 2 }));
  sim.width = Math.max(0, width);
  sim.height = Math.max(0, height);
  Object.assign(sim, sizeOf(sim, sim.height));
}

export function isFinishedFlock(sim, t) {
  return t >= sim.duration;
}

export { TILT };
