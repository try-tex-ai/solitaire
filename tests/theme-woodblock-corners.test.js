import test from 'node:test';
import assert from 'node:assert/strict';

import { cardFaceSvg } from '../assets/themes/woodblock/cards.js';

const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANKS = Array.from({ length: 13 }, (_, i) => i + 1);
const LETTER_RANKS = new Set([1, 11, 12, 13]);
const MIN_EDGE = 6.5;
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

function rankBoxes(svg) {
  const groups = [
    ...svg.matchAll(
      /<g data-part="rank" transform="translate\(([^)]+)\) scale\(([^)]+)\)">([\s\S]*?)<\/g>/g,
    ),
  ];
  assert.equal(groups.length, 2, 'one rank in each corner');
  return groups.map(([, translate, scaleText, body]) => {
    const [tx, ty] = translate.split(/\s+/).map(Number);
    const scale = Number(scaleText);
    const paths = [...body.matchAll(/<path\b([^>]*)\/>/g)].map((match) => attributes(match[1]));
    assert.ok(paths.length > 0, 'rank has stroked paths');
    const boxes = paths.map((path) => {
      const stroke = Number(path['stroke-width']);
      assert.ok(stroke > 0, 'rank path has a stroke width');
      const box = pathBounds(path.d);
      const half = stroke / 2;
      return {
        x: tx + scale * (box.x - half),
        y: ty + scale * (box.y - half),
        w: scale * (box.w + stroke),
        h: scale * (box.h + stroke),
      };
    });
    return union(boxes);
  });
}

const measured = SUITS.flatMap((suit) =>
  RANKS.map((rank) => ({
    suit,
    rank,
    svg: cardFaceSvg({ suit, rank }),
    boxes: rankBoxes(cardFaceSvg({ suit, rank })),
  })),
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

test('every corner rank keeps a minimum distance from the edge and stays in its corner', () => {
  for (const { suit, rank, svg, boxes } of measured) {
    assert.equal(svg.match(/<g transform="rotate\(180 125 175\)"><g data-part="rank"/g)?.length, 1);
    assert.deepEqual(boxes[1], boxes[0], `${rank} of ${suit} has the same corners`);
    const [box] = boxes;
    assert.ok(box.x >= MIN_EDGE, `${rank} of ${suit} is ${box.x} px from the left edge`);
    assert.ok(box.y >= MIN_EDGE, `${rank} of ${suit} is ${box.y} px from the top edge`);
    assert.ok(box.x + box.w <= 125, `${rank} of ${suit} stays in the left half`);
    assert.ok(box.y + box.h <= 70, `${rank} of ${suit} stays in the top fifth`);

    const turned = {
      x: 250 - box.x - box.w,
      y: 350 - box.y - box.h,
      w: box.w,
      h: box.h,
    };
    assert.ok(250 - turned.x - turned.w >= MIN_EDGE, `${rank} of ${suit} stays clear of the right edge`);
    assert.ok(350 - turned.y - turned.h >= MIN_EDGE, `${rank} of ${suit} stays clear of the bottom edge`);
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
