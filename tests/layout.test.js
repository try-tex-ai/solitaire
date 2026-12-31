import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boardMetrics,
  columnSteps,
  CARD_ASPECT,
  COLUMN_COUNT,
  DEFAULT_DOWN_STEP,
  DEFAULT_UP_STEP,
  MAX_CARD_W,
  MIN_DOWN_STEP,
  MIN_UP_STEP,
  WASTE_FAN_STEP,
} from '../js/render/layout.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

test('seven columns fit the available width from 320px phones to desktop', () => {
  // The table pads 8px on each side, so these are the content widths at the target sizes.
  for (const viewport of [320, 360, 740, 768, 1440]) {
    const content = viewport - 16;
    const m = boardMetrics({ width: content, height: 900 });
    assert.ok(m.width <= content, `${viewport}px: board is ${m.width}px`);
    assert.ok(m.cardW >= 28, `${viewport}px: card is only ${m.cardW}px`);
    assert.ok(m.gap >= 3, `${viewport}px: gap is ${m.gap}px`);
    close(m.cardH, m.cardW * CARD_ASPECT);
    close(m.width, COLUMN_COUNT * m.cardW + (COLUMN_COUNT - 1) * m.gap);
  }
});

test('card size is bounded and never wider than its column share', () => {
  const phone = boardMetrics({ width: 304, height: 740 });
  assert.ok(phone.cardW < 45, `phone card should be compact, got ${phone.cardW}`);
  const laptop = boardMetrics({ width: 1424, height: 900 });
  assert.equal(laptop.cardW, 135, 'a 900px-tall laptop is capped by height');
  assert.ok(laptop.width < 1424, 'laptop board is centered inside the table');
  const desktop = boardMetrics({ width: 1904, height: 1080 });
  assert.equal(desktop.cardW, 162);
  assert.ok(desktop.width > 1100, 'cards are a good size on a desktop screen');
  const large = boardMetrics({ width: 2544, height: 1440 });
  assert.equal(large.cardW, MAX_CARD_W);
  assert.ok(large.width > 1300, 'the board fills a good share of a large screen');
  const tiny = boardMetrics({ width: 100, height: 900 });
  assert.equal(tiny.cardW, 28, 'cards never shrink below the readable minimum');
});

test('short landscape screens cap card width by viewport height', () => {
  const wide = boardMetrics({ width: 724, height: 900 });
  const short = boardMetrics({ width: 724, height: 360 });
  assert.ok(short.cardW < wide.cardW);
  assert.ok(short.cardW <= 360 * 0.15 + 1e-9);
  assert.ok(short.width < 724, 'the seven columns still fit');
});

test('a column with room uses the full default steps', () => {
  const cardH = 80;
  const steps = columnSteps({ cardH, down: 3, up: 4, availableHeight: 1000 });
  close(steps.stepDown, cardH * DEFAULT_DOWN_STEP);
  close(steps.stepUp, cardH * DEFAULT_UP_STEP);
  close(steps.height, cardH + 3 * cardH * DEFAULT_DOWN_STEP + 4 * cardH * DEFAULT_UP_STEP);
  assert.equal(steps.fits, true);
});

test('a tight column squeezes face-down cards first and fits exactly', () => {
  const cardH = 80;
  const down = 5;
  const up = 3;
  const available = cardH + down * cardH * 0.1 + up * cardH * DEFAULT_UP_STEP;
  const steps = columnSteps({ cardH, down, up, availableHeight: available });
  close(steps.stepUp, cardH * DEFAULT_UP_STEP, 1e-6);
  assert.ok(steps.stepDown < cardH * DEFAULT_DOWN_STEP);
  assert.ok(steps.stepDown >= cardH * MIN_DOWN_STEP - 1e-9);
  close(steps.height, available, 1e-6);
  assert.equal(steps.fits, true);
});

test('when face-down cards are already tight, face-up cards tighten but keep the top fifth', () => {
  const cardH = 80;
  const down = 0;
  const up = 10;
  const available = cardH + 10 * cardH * 0.24;
  const steps = columnSteps({ cardH, down, up, availableHeight: available });
  close(steps.stepUp, cardH * 0.24, 1e-6);
  close(steps.height, available, 1e-6);
  assert.equal(steps.fits, true);
});

test('a very long column never hides more than four fifths of a face-up card', () => {
  const cardH = 60;
  const steps = columnSteps({ cardH, down: 6, up: 12, availableHeight: 100 });
  close(steps.stepUp, cardH * MIN_UP_STEP);
  close(steps.stepDown, cardH * MIN_DOWN_STEP);
  close(steps.height, cardH + 6 * cardH * MIN_DOWN_STEP + 12 * cardH * MIN_UP_STEP);
  assert.equal(steps.fits, false);
});

test('face-up and face-down visibility never drop below their minimums', () => {
  const cardH = 64;
  for (const availableHeight of [0, 40, 80, 120, 160, 240, 320, 480, 800]) {
    for (const down of [0, 1, 6, 20]) {
      for (const up of [0, 1, 7, 13]) {
        const steps = columnSteps({ cardH, down, up, availableHeight });
        assert.ok(steps.stepUp >= cardH * MIN_UP_STEP - 1e-9);
        assert.ok(steps.stepDown >= cardH * MIN_DOWN_STEP - 1e-9);
        assert.ok(steps.stepUp <= cardH * DEFAULT_UP_STEP + 1e-9);
        assert.ok(steps.stepDown <= cardH * DEFAULT_DOWN_STEP + 1e-9);
      }
    }
  }
});

test('the draw-three waste fan shows every card corner and clears the foundations', () => {
  // The corner of a 10 (the widest rank) reaches 131.7 of the card art's 250 units.
  const CORNER_SHARE = 131.7 / 250;
  assert.ok(WASTE_FAN_STEP >= CORNER_SHARE, `fan step ${WASTE_FAN_STEP} hides a spread waste card's suit`);
  // Content width and viewport height at the screen sizes the page targets.
  for (const [width, height] of [
    [304, 568], [374, 844], [724, 360], [752, 1024], [1424, 900], [1904, 1080], [2544, 1440],
  ]) {
    const m = boardMetrics({ width, height });
    const wasteLeft = m.cardW + m.gap; // second column
    const spreadRight = wasteLeft + m.cardW + 2 * WASTE_FAN_STEP * m.cardW;
    const foundationLeft = 3 * (m.cardW + m.gap); // fourth column, where foundation-0 sits
    assert.ok(spreadRight <= foundationLeft + 1e-9, `${width}x${height}: spread waste overlaps foundation-0`);
  }
});
