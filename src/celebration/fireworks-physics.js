// The motion of the fireworks win celebration. Pure calculations: nothing here
// touches the page, reads the clock or draws. Distances are CSS pixels, times
// seconds, angles radians.

import { SUIT_ORDER, launchOrder } from './physics.js';

export { SUIT_ORDER };

export const STEP = 1 / 120;
export const TAU = Math.PI * 2;

export const TIMING = {
  longestRun: 10_500, // fade even if slow frames or particles are still going
  fade: 650,
  still: 5_000,
  safety: 12_000, // ends it even if a hidden tab gives no frames
};

export const BURST_PALETTE = [
  { name: 'red', colours: ['#ff5b6e', '#ff7f8f', '#e84158'] },
  { name: 'gold', colours: ['#ffd166', '#f6c453', '#ffb347'] },
  { name: 'cream', colours: ['#fff4d6', '#ffe7ad', '#fffaf0'] },
];

// Three waves of four larger shells make the finale. The x positions span the
// table and the y positions form a shallow canopy over it.
const FINALE_WAVES = [
  {
    at: 0, x: [0.18, 0.39, 0.61, 0.82], y: [0.22, 0.15, 0.15, 0.22],
    particles: 32, reach: 1.55, size: 1.32, life: [1.5, 1.88],
  },
  {
    at: 0.68, x: [0.27, 0.44, 0.56, 0.73], y: [0.15, 0.25, 0.25, 0.15],
    particles: 36, reach: 1.72, size: 1.44, life: [1.52, 1.9],
  },
  {
    at: 1.3, x: [0.14, 0.38, 0.62, 0.86], y: [0.25, 0.17, 0.17, 0.25],
    particles: 44, reach: 1.92, size: 1.58, life: [1.42, 1.76],
  },
];

const DEFAULT_CARD = { width: 70, height: 98 };
const CARD_INTERVAL = 0.105;
const CARD_WINDOW = 5.25;
const GOLDEN = 0.6180339887498949;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function defaultOrigins(width, height) {
  const margin = Math.max(8, width * 0.06);
  const gap = Math.max(8, width * 0.045);
  const available = Math.max(1, width - margin * 2 - gap * 3);
  const w = Math.min(DEFAULT_CARD.width, available / 4);
  const h = w * (DEFAULT_CARD.height / DEFAULT_CARD.width);
  const total = w * 4 + gap * 3;
  const left = (width - total) / 2;
  const top = Math.max(8, height * 0.025);
  return Array.from({ length: 4 }, (_, i) => ({
    x: left + i * (w + gap),
    y: top,
    width: w,
    height: h,
  }));
}

function usableOrigins(origins, width, height) {
  const boxes = (origins ?? []).filter((o) => o && Number.isFinite(o.x) && Number.isFinite(o.y));
  if (boxes.length === 0) return defaultOrigins(width, height);
  return boxes.map((o) => ({
    x: o.x,
    y: o.y,
    width: o.width > 0 ? o.width : DEFAULT_CARD.width,
    height: o.height > 0 ? o.height : DEFAULT_CARD.height,
  }));
}

/** A launch descriptor whose positions are fractions of the container. */
function makeLaunch(sim, card, index, originIndex) {
  const { random } = sim;
  const slot = (index * GOLDEN + 0.19) % 1;
  return {
    at: index * sim.interval,
    kind: 'card',
    card,
    id: index,
    originIndex,
    targetXFraction: clamp(0.1 + slot * 0.8 + (random() - 0.5) * 0.06, 0.08, 0.92),
    targetYFraction: clamp(0.055 + random() * 0.165, 0.05, 0.24),
    arcFraction: 0.11 + random() * 0.09,
    flight: 0.72 + random() * 0.28,
    reachScale: 1,
    particleCount: 12 + Math.floor(random() * 2) * 4,
    sizeScale: 1,
    lifeMin: 1.15,
    lifeMax: 1.78,
    flashLife: 0.3,
  };
}

function makeFinaleLaunch(sim, wave, waveIndex, slot, id, originIndex) {
  const { random } = sim;
  const jitterX = (random() - 0.5) * 0.045;
  const jitterY = (random() - 0.5) * 0.04;
  return {
    at: sim.finaleStart + wave.at + slot * 0.05,
    kind: 'finale',
    finaleWave: waveIndex,
    card: null,
    id,
    originIndex,
    targetXFraction: clamp(wave.x[slot] + jitterX, 0.08, 0.92),
    targetYFraction: clamp(wave.y[slot] + jitterY, 0.07, 0.35),
    arcFraction: 0.13 + random() * 0.09,
    flight: 0.82 + random() * 0.2,
    reachScale: wave.reach,
    particleCount: wave.particles,
    sizeScale: wave.size,
    lifeMin: wave.life[0],
    lifeMax: wave.life[1],
    flashLife: 0.44,
  };
}

export function createFireworksSimulation({
  cards = [], origins = [], width = 0, height = 0, random = Math.random,
} = {}) {
  const queue = launchOrder(cards);
  const autoOrigins = (origins ?? []).filter(
    (o) => o && Number.isFinite(o.x) && Number.isFinite(o.y),
  ).length === 0;
  const interval = Math.min(CARD_INTERVAL, CARD_WINDOW / Math.max(1, queue.length));
  const sim = {
    width,
    height,
    random,
    autoOrigins,
    origins: usableOrigins(origins, width, height),
    time: 0,
    leftover: 0,
    interval,
    finaleStart: Math.min(6.25, queue.length * interval + 0.8),
    launches: [],
    nextLaunch: 0,
    // Cards whose rockets have just left their foundations, oldest first,
    // waiting for the page to be told. The page drains this each frame.
    departures: [],
    rockets: [],
    particles: [],
    flashes: [],
    nextId: 0,
    nextParticleId: 0,
    bursts: 0,
  };

  queue.forEach((card, index) => {
    const suitIndex = Math.max(0, SUIT_ORDER.indexOf(card.suit));
    sim.launches.push(makeLaunch(sim, card, index, suitIndex));
  });

  let id = queue.length;
  FINALE_WAVES.forEach((wave, waveIndex) => {
    for (let slot = 0; slot < 4; slot += 1) {
      sim.launches.push(makeFinaleLaunch(sim, wave, waveIndex, slot, id, slot));
      id += 1;
    }
  });
  sim.launches.sort((a, b) => a.at - b.at || a.id - b.id);
  return sim;
}

function originAt(sim, index) {
  return sim.origins[Math.max(0, index) % sim.origins.length];
}

function launchRocket(sim, descriptor) {
  const origin = originAt(sim, descriptor.originIndex);
  const startX = origin.x + origin.width / 2;
  const startY = origin.y + origin.height / 2;
  const marginX = Math.min(sim.width * 0.08, 28);
  const marginY = Math.min(sim.height * 0.07, 30);
  const targetX = clamp(descriptor.targetXFraction * sim.width, marginX, sim.width - marginX);
  const targetY = clamp(descriptor.targetYFraction * sim.height, marginY, sim.height - marginY);
  // The arc lifts the path above its straight chord without leaving the canvas.
  const headroom = Math.max(0, (startY + targetY) / 2 - 8);
  const arc = Math.min(sim.height * descriptor.arcFraction, headroom);
  const rocket = {
    ...descriptor,
    startX,
    startY,
    targetX,
    targetY,
    arc,
    age: 0,
    originWidth: origin.width,
    originHeight: origin.height,
  };
  sim.rockets.push(rocket);
  if (rocket.card) sim.departures.push(rocket.card);
  return rocket;
}

/**
 * Where a rocket is at `u` (0 at launch, 1 at its burst), plus the velocity
 * direction there. The path is a lifted parabola in a straight-line frame.
 */
export function rocketPoint(rocket, u = rocket.age / rocket.flight) {
  const t = clamp(u, 0, 1);
  const dx = rocket.targetX - rocket.startX;
  const dy = rocket.targetY - rocket.startY;
  const lift = 4 * rocket.arc * t * (1 - t);
  const dxDt = dx;
  const dyDt = dy - 4 * rocket.arc * (1 - 2 * t);
  return {
    x: rocket.startX + dx * t,
    y: rocket.startY + dy * t - lift,
    vx: dxDt / Math.max(0.001, rocket.flight),
    vy: dyDt / Math.max(0.001, rocket.flight),
    angle: Math.atan2(dyDt, dxDt),
  };
}

function burstBaseReach(sim) {
  return clamp(Math.min(sim.width * 0.11, sim.height * 0.15), 56, 170);
}

function burstBaseSize(sim) {
  return clamp(Math.min(sim.width, sim.height) * 0.021, 9, 22);
}

function emitBurst(sim, rocket, point, events) {
  const centreX = point.x;
  const centreY = point.y;
  const reach = burstBaseReach(sim) * rocket.reachScale;
  const baseSize = burstBaseSize(sim) * rocket.sizeScale;
  const suitOffset = rocket.card
    ? Math.max(0, SUIT_ORDER.indexOf(rocket.card.suit))
    : (rocket.finaleWave ?? 0);
  const spinPhase = rocket.finaleWave === undefined ? rocket.id * 0.7 : rocket.finaleWave * 1.1;

  const flash = {
    id: rocket.id,
    rocketId: rocket.id,
    x: centreX,
    y: centreY,
    age: 0,
    life: rocket.flashLife,
    reach,
    kind: rocket.kind,
    finaleWave: rocket.finaleWave,
    card: rocket.card,
    originWidth: rocket.originWidth,
    originHeight: rocket.originHeight,
  };
  sim.flashes.push(flash);

  for (let i = 0; i < rocket.particleCount; i += 1) {
    const suit = SUIT_ORDER[(i + suitOffset) % SUIT_ORDER.length];
    const family = BURST_PALETTE[i % BURST_PALETTE.length];
    const colour = family.colours[Math.floor(sim.random() * family.colours.length)];
    const angle = (i / rocket.particleCount) * TAU
      + (sim.random() - 0.5) * 0.24
      + spinPhase;
    const speed = reach * (1.3 + sim.random() * 1.05);
    const life = rocket.lifeMin + sim.random() * (rocket.lifeMax - rocket.lifeMin);
    const size = baseSize * (0.72 + sim.random() * 0.58);
    const lift = rocket.kind === 'finale' ? reach * 0.16 : reach * 0.08;
    sim.particles.push({
      id: sim.nextParticleId++,
      x: centreX + Math.cos(angle) * (2 + sim.random() * 5),
      y: centreY + Math.sin(angle) * (2 + sim.random() * 5),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - lift,
      age: 0,
      life,
      size,
      suit,
      colour,
      colourFamily: family.name,
      rotation: sim.random() * TAU,
      spin: (sim.random() - 0.5) * 5.4,
      drag: rocket.kind === 'finale' ? 1.5 + sim.random() * 0.35 : 1.65 + sim.random() * 0.45,
      gravityFactor: rocket.kind === 'finale' ? 0.23 + sim.random() * 0.05 : 0.32 + sim.random() * 0.07,
      twinkle: sim.random() * TAU,
    });
  }

  sim.bursts += 1;
  events.push({
    id: rocket.id,
    kind: rocket.kind,
    finaleWave: rocket.finaleWave,
    card: rocket.card,
    x: centreX,
    y: centreY,
    particles: rocket.particleCount,
    time: sim.time,
  });
}

function moveParticles(sim, dt) {
  const height = sim.height;
  for (const particle of sim.particles) {
    particle.age += dt;
    if (particle.age >= particle.life) continue;
    const damp = Math.exp(-particle.drag * dt);
    particle.vx *= damp;
    particle.vy = particle.vy * damp + height * particle.gravityFactor * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.rotation += particle.spin * dt;
  }
  sim.particles = sim.particles.filter((particle) => particle.age < particle.life);
}

function moveFlashes(sim, dt) {
  for (const flash of sim.flashes) flash.age += dt;
  sim.flashes = sim.flashes.filter((flash) => flash.age < flash.life);
}

/**
 * Run the show on by some seconds. Fixed inner steps keep the flight and the
 * bursts identical at any frame rate. Returns the bursts that happened now.
 */
export function advanceFireworks(sim, seconds) {
  const events = [];
  sim.leftover += Math.max(0, seconds);
  while (sim.leftover >= STEP) {
    sim.leftover -= STEP;
    sim.time += STEP;

    while (
      sim.nextLaunch < sim.launches.length
      && sim.launches[sim.nextLaunch].at <= sim.time + 1e-9
    ) {
      launchRocket(sim, sim.launches[sim.nextLaunch]);
      sim.nextLaunch += 1;
    }

    const flying = [];
    for (const rocket of sim.rockets) {
      rocket.age += STEP;
      if (rocket.age >= rocket.flight) {
        const point = rocketPoint(rocket, 1);
        emitBurst(sim, rocket, point, events);
      } else {
        flying.push(rocket);
      }
    }
    sim.rockets = flying;
    moveParticles(sim, STEP);
    moveFlashes(sim, STEP);

    if (isFinished(sim)) {
      sim.leftover = 0;
      break;
    }
  }
  return events;
}

export function isFinished(sim) {
  return sim.nextLaunch >= sim.launches.length
    && sim.rockets.length === 0
    && sim.particles.length === 0
    && sim.flashes.length === 0;
}

/** The container changed size: keep active motion and origins in proportion. */
export function resizeFireworksSimulation(sim, width, height) {
  const sx = sim.width > 0 ? width / sim.width : 1;
  const sy = sim.height > 0 ? height / sim.height : 1;
  if (sim.autoOrigins && (sim.width <= 0 || sim.height <= 0)) {
    sim.origins = defaultOrigins(width, height);
  } else {
    // The piles sit in a row at the top, so only their x follows the width.
    sim.origins = sim.origins.map((o) => ({
      ...o,
      x: (o.x + o.width / 2) * sx - o.width / 2,
    }));
  }
  for (const rocket of sim.rockets) {
    rocket.startX *= sx;
    rocket.targetX *= sx;
    rocket.startY *= sy;
    rocket.targetY *= sy;
    rocket.arc *= sy;
  }
  for (const particle of sim.particles) {
    particle.x *= sx;
    particle.y *= sy;
    particle.vx *= sx;
    particle.vy *= sy;
  }
  const average = (sx + sy) / 2;
  for (const flash of sim.flashes) {
    flash.x *= sx;
    flash.y *= sy;
    flash.reach *= average;
  }
  sim.width = width;
  sim.height = height;
}

/** Paint fewer particles when frames are slow, and more when they recover. */
export function adaptDetail(factor, frameSeconds) {
  if (frameSeconds > 0.03) return Math.max(0.55, factor - 0.12);
  if (frameSeconds < 0.02) return Math.min(1, factor + 0.025);
  return factor;
}
