import test from 'node:test';
import assert from 'node:assert/strict';

import { cardFaceSvg } from '../assets/themes/woodblock/cards.js';

const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANKS = Array.from({ length: 13 }, (_, i) => i + 1);
const LETTER_RANKS = new Set([1, 11, 12, 13]);
const MIN_EDGE = 6.5;
const MIN_RANK_FRAME = 5;
const MIN_SUIT_FRAME = 6;
const MIN_PIP_FRAME = 40;
const MIN_COURT_FRAME = 20;
const MIN_RANK_SUIT_GAP = 5.5;
const MARGIN_TOLERANCE = 1.5;
const HEIGHT_TOLERANCE = 1.5;

function cubicRoots(p0, p1, p2, p3) {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) return [];
    const t = -c / b;
    return t > 0 && t < 1 ? [t] : [];
  }
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return [];
  const root = Math.sqrt(discriminant);
  return [(-b - root) / (2 * a), (-b + root) / (2 * a)].filter((t) => t > 0 && t < 1);
}

function cubicAt(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function vectorAngle(ux, uy, vx, vy) {
  return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
}

function arcPoints(x1, y1, rxIn, ryIn, phiDeg, largeArc, sweep, x2, y2) {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-12 || ry < 1e-12 || (x1 === x2 && y1 === y2)) return [[x2, y2]];

  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy;
  const y1p = -sin * dx + cos * dy;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const ratio = Math.sqrt(lambda);
    rx *= ratio;
    ry *= ratio;
  }

  const numerator = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const denominator = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const sign = largeArc === sweep ? -1 : 1;
  const coefficient = sign * Math.sqrt(Math.max(0, numerator / denominator));
  const cxp = coefficient * ((rx * y1p) / ry);
  const cyp = coefficient * (-(ry * x1p) / rx);
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;
  const start = Math.atan2(uy, ux);
  let delta = vectorAngle(ux, uy, vx, vy);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;

  const points = [[x1, y1], [x2, y2]];
  const onArc = (theta) => {
    const relative = delta >= 0
      ? ((theta - start) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)
      : ((start - theta) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    return relative <= Math.abs(delta) + 1e-9;
  };
  const addExtrema = (base) => {
    for (let turn = -4; turn <= 4; turn += 1) {
      const theta = base + turn * Math.PI;
      if (!onArc(theta)) continue;
      points.push([
        cx + rx * Math.cos(theta) * cos - ry * Math.sin(theta) * sin,
        cy + rx * Math.cos(theta) * sin + ry * Math.sin(theta) * cos,
      ]);
    }
  };
  addExtrema(Math.atan2(-ry * sin, rx * cos));
  addExtrema(Math.atan2(ry * cos, rx * sin));
  return points;
}

function pathBounds(d) {
  const tokens = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi);
  assert.ok(tokens, `path has coordinates: ${d}`);
  let at = 0;
  let command = null;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const add = (px, py) => {
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
  };
  const number = () => {
    const value = Number(tokens[at]);
    at += 1;
    assert.ok(Number.isFinite(value), 'path coordinate is finite');
    return value;
  };

  while (at < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[at])) {
      command = tokens[at];
      at += 1;
    }
    if (command === 'M') {
      x = number();
      y = number();
      startX = x;
      startY = y;
      add(x, y);
      command = 'L';
    } else if (command === 'L') {
      x = number();
      y = number();
      add(x, y);
    } else if (command === 'H') {
      x = number();
      add(x, y);
    } else if (command === 'V') {
      y = number();
      add(x, y);
    } else if (command === 'C') {
      const x1 = number();
      const y1 = number();
      const x2 = number();
      const y2 = number();
      const nextX = number();
      const nextY = number();
      add(x, y);
      add(nextX, nextY);
      for (const t of cubicRoots(x, x1, x2, nextX)) {
        add(cubicAt(x, x1, x2, nextX, t), cubicAt(y, y1, y2, nextY, t));
      }
      for (const t of cubicRoots(y, y1, y2, nextY)) {
        add(cubicAt(x, x1, x2, nextX, t), cubicAt(y, y1, y2, nextY, t));
      }
      x = nextX;
      y = nextY;
    } else if (command === 'A' || command === 'a') {
      const rx = number();
      const ry = number();
      const rotation = number();
      const large = number() !== 0;
      const sweep = number() !== 0;
      let nextX = number();
      let nextY = number();
      if (command === 'a') {
        nextX += x;
        nextY += y;
      }
      for (const [px, py] of arcPoints(x, y, rx, ry, rotation, large, sweep, nextX, nextY)) {
        add(px, py);
      }
      x = nextX;
      y = nextY;
    } else if (command === 'Z') {
      x = startX;
      y = startY;
    } else {
      assert.fail(`unsupported path command: ${command}`);
    }
  }
  assert.ok(Number.isFinite(minX) && Number.isFinite(minY), `path has bounds: ${d}`);
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function attributes(source) {
  const result = {};
  for (const [, name, value] of source.matchAll(/([A-Za-z:-]+)="([^"]*)"/g)) {
    result[name] = value;
  }
  return result;
}

function union(boxes) {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.w));
  const bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return { x, y, w: right - x, h: bottom - y };
}

function multiplyMatrices(left, right) {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f,
  };
}

function parseTransform(source = '') {
  let matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  for (const [, kind, args] of source.matchAll(/(translate|scale|rotate)\(([^)]+)\)/g)) {
    const values = args.trim().split(/[\s,]+/).map(Number);
    let next;
    if (kind === 'translate') {
      next = { a: 1, b: 0, c: 0, d: 1, e: values[0], f: values[1] ?? 0 };
    } else if (kind === 'scale') {
      next = { a: values[0], b: 0, c: 0, d: values[1] ?? values[0], e: 0, f: 0 };
    } else {
      const angle = (values[0] * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      if (values.length >= 3) {
        const [, cx, cy] = values;
        next = {
          a: cos,
          b: sin,
          c: -sin,
          d: cos,
          e: cx - cos * cx + sin * cy,
          f: cy - sin * cx - cos * cy,
        };
      } else {
        next = { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 };
      }
    }
    matrix = multiplyMatrices(matrix, next);
  }
  return matrix;
}

function transformBox(box, matrix) {
  const xs = [];
  const ys = [];
  for (const [px, py] of [
    [box.x, box.y],
    [box.x + box.w, box.y],
    [box.x, box.y + box.h],
    [box.x + box.w, box.y + box.h],
  ]) {
    xs.push(matrix.a * px + matrix.c * py + matrix.e);
    ys.push(matrix.b * px + matrix.d * py + matrix.f);
  }
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function outlineBox(path, parent = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) {
  const stroke = Number(path['stroke-width'] ?? 0);
  const box = pathBounds(path.d);
  const half = stroke / 2;
  const local = {
    x: box.x - half,
    y: box.y - half,
    w: box.w + stroke,
    h: box.h + stroke,
  };
  return transformBox(local, multiplyMatrices(parent, parseTransform(path.transform)));
}

function pathElements(svg, part) {
  return [
    ...svg.matchAll(new RegExp(`<path\\b([^>]*data-part="${part}"[^>]*)\\/>`, 'g')),
  ].map((match) => attributes(match[1]));
}

function frameInner(svg) {
  const rects = [...svg.matchAll(/<rect\b([^>]*)\/>/g)].map((match) => attributes(match[1]));
  assert.ok(rects.length >= 2, 'card has an outer border and inner frame');
  const frame = rects[1];
  const x = Number(frame.x);
  const y = Number(frame.y);
  const width = Number(frame.width);
  const height = Number(frame.height);
  const stroke = Number(frame['stroke-width']);
  return {
    left: x + stroke / 2,
    top: y + stroke / 2,
    right: x + width - stroke / 2,
    bottom: y + height - stroke / 2,
  };
}

function frameMargins(box, frame) {
  const margins = {
    left: box.x - frame.left,
    top: box.y - frame.top,
    right: frame.right - (box.x + box.w),
    bottom: frame.bottom - (box.y + box.h),
  };
  return { ...margins, min: Math.min(...Object.values(margins)) };
}

function mirrorBox(box) {
  return { ...box, x: 250 - box.x - box.w, y: 350 - box.y - box.h };
}

function rankBoxes(svg) {
  const groups = [
    ...svg.matchAll(
      /<g data-part="rank" transform="([^"]+)">([\s\S]*?)<\/g>/g,
    ),
  ];
  assert.equal(groups.length, 2, 'one rank in each corner');
  return groups.map(([, transform, body]) => {
    const parent = parseTransform(transform);
    const paths = [...body.matchAll(/<path\b([^>]*)\/>/g)].map((match) => attributes(match[1]));
    assert.ok(paths.length > 0, 'rank has stroked paths');
    return union(paths.map((path) => outlineBox(path, parent)));
  });
}

function suitBoxes(svg) {
  const suits = pathElements(svg, 'corner-suit');
  assert.equal(suits.length, 2, 'one corner suit at each end');
  return suits.map((suit) => outlineBox(suit));
}

function pipBoxes(svg) {
  return pathElements(svg, 'pip').map((pip) => outlineBox(pip));
}

function courtFrameBox(svg) {
  const rects = [...svg.matchAll(/<rect\b([^>]*)\/>/g)].map((match) => attributes(match[1]));
  const court = rects.slice(2).find(
    (rect) => Number(rect.width) >= 180 && Number(rect['stroke-width']) === 2.6,
  );
  if (!court) return null;
  const stroke = Number(court['stroke-width']);
  return {
    x: Number(court.x) - stroke / 2,
    y: Number(court.y) - stroke / 2,
    w: Number(court.width) + stroke,
    h: Number(court.height) + stroke,
  };
}

const measured = SUITS.flatMap((suit) =>
  RANKS.map((rank) => {
    const svg = cardFaceSvg({ suit, rank });
    const boxes = rankBoxes(svg);
    const suits = suitBoxes(svg);
    return {
      suit,
      rank,
      svg,
      boxes,
      suitBox: suits[0],
      suitBoxes: suits,
      frame: frameInner(svg),
      pips: pipBoxes(svg),
      courtFrame: courtFrameBox(svg),
    };
  }),
);

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const numbers = measured.filter(({ rank }) => rank >= 2 && rank <= 9);
const numberLeft = median(numbers.map(({ boxes }) => boxes[0].x));
const numberTop = median(numbers.map(({ boxes }) => boxes[0].y));
const numberHeight = median(numbers.map(({ boxes }) => boxes[0].h));
const allGaps = measured.map(({ boxes, suitBox }) => suitBox.x - (boxes[0].x + boxes[0].w));

test('every corner rank keeps a minimum distance from the edge and stays in its corner', () => {
  for (const { suit, rank, svg, boxes } of measured) {
    assert.equal(svg.match(/<g transform="rotate\(180 125 175\)"><g data-part="rank"/g)?.length, 1);
    assert.deepEqual(boxes[1], boxes[0], `${rank} of ${suit} has the same corners`);
    const [box] = boxes;
    assert.ok(box.x >= MIN_EDGE, `${rank} of ${suit} is ${box.x} px from the left edge`);
    assert.ok(box.y >= MIN_EDGE, `${rank} of ${suit} is ${box.y} px from the top edge`);
    assert.ok(box.x + box.w <= 125, `${rank} of ${suit} stays in the left half`);
    assert.ok(box.x + box.w <= 132.5, `${rank} of ${suit} stays in the draw-three fan`);
    assert.ok(box.y + box.h <= 70, `${rank} of ${suit} stays in the top fifth`);

    const turned = mirrorBox(box);
    assert.ok(turned.x >= MIN_EDGE, `${rank} of ${suit} stays clear of the right edge`);
    assert.ok(350 - turned.y - turned.h >= MIN_EDGE, `${rank} of ${suit} stays clear of the bottom edge`);
  }
});

test('every corner rank and suit keeps a clear, even margin inside the frame', () => {
  for (const { suit, rank, boxes, suitBox, suitBoxes: pair, frame } of measured) {
    assert.deepEqual(pair[1], pair[0], `${rank} of ${suit} has the same corner suits`);
    const rankMargins = frameMargins(boxes[0], frame);
    const suitMargins = frameMargins(suitBox, frame);
    assert.ok(
      rankMargins.min >= MIN_RANK_FRAME,
      `${rank} of ${suit} rank is ${rankMargins.min} px inside the frame`,
    );
    assert.ok(
      suitMargins.min >= MIN_SUIT_FRAME,
      `${rank} of ${suit} suit is ${suitMargins.min} px inside the frame`,
    );
    assert.ok(suitBox.x >= MIN_SUIT_FRAME, `${rank} of ${suit} suit stays inside the frame`);
    assert.ok(suitBox.x + suitBox.w <= 125, `${rank} of ${suit} suit stays in the left half`);
    assert.ok(suitBox.x + suitBox.w <= 132.5, `${rank} of ${suit} suit stays in the draw-three fan`);
    assert.ok(suitBox.y + suitBox.h <= 70, `${rank} of ${suit} suit stays in the top fifth`);

    const gap = suitBox.x - (boxes[0].x + boxes[0].w);
    assert.ok(
      gap >= MIN_RANK_SUIT_GAP,
      `${rank} of ${suit} rank-to-suit gap is ${gap} px`,
    );

    const mirroredFrame = {
      left: 250 - frame.right,
      top: 350 - frame.bottom,
      right: 250 - frame.left,
      bottom: 350 - frame.top,
    };
    assert.ok(frameMargins(mirrorBox(boxes[0]), mirroredFrame).min >= MIN_RANK_FRAME);
    assert.ok(frameMargins(mirrorBox(suitBox), mirroredFrame).min >= MIN_SUIT_FRAME);
  }
  assert.ok(
    Math.max(...allGaps) - Math.min(...allGaps) <= 0.25,
    `rank-to-suit gaps are even: ${Math.min(...allGaps)}..${Math.max(...allGaps)}`,
  );
});

test('pips and the court frame stay clear inside the frame', () => {
  for (const { suit, rank, frame, pips, courtFrame } of measured) {
    for (const [index, box] of pips.entries()) {
      const margins = frameMargins(box, frame);
      assert.ok(
        margins.min >= MIN_PIP_FRAME,
        `${rank} of ${suit} pip ${index + 1} is ${margins.min} px inside the frame`,
      );
    }
    if (rank > 10) {
      assert.ok(courtFrame, `${rank} of ${suit} has a court frame`);
      const margins = frameMargins(courtFrame, frame);
      assert.ok(
        margins.min >= MIN_COURT_FRAME,
        `${rank} of ${suit} court frame is ${margins.min} px inside the frame`,
      );
    }
  }
});

test('the letters keep margins and height close to the numbers', () => {
  for (const { suit, rank, boxes } of measured.filter(({ rank }) => LETTER_RANKS.has(rank))) {
    const [box] = boxes;
    assert.ok(
      Math.abs(box.x - numberLeft) <= MARGIN_TOLERANCE,
      `${rank} of ${suit} left margin ${box.x} is close to ${numberLeft}`,
    );
    assert.ok(
      Math.abs(box.y - numberTop) <= MARGIN_TOLERANCE,
      `${rank} of ${suit} top margin ${box.y} is close to ${numberTop}`,
    );
    assert.ok(
      Math.abs(box.h - numberHeight) <= HEIGHT_TOLERANCE,
      `${rank} of ${suit} height ${box.h} is close to ${numberHeight}`,
    );
  }

  for (const { suit, boxes } of measured.filter(({ rank }) => rank === 10)) {
    const [box] = boxes;
    assert.ok(
      Math.abs(box.x - numberLeft) <= MARGIN_TOLERANCE,
      `10 of ${suit} left margin ${box.x} is close to ${numberLeft}`,
    );
  }
});
