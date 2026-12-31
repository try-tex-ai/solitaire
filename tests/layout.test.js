import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boardMetrics,
  columnMinHeight,
  columnSteps,
  fitScale,
  nextBoardScale,
  CARD_ASPECT,
  COLUMN_COUNT,
  DEFAULT_DOWN_STEP,
  DEFAULT_UP_STEP,
  MAX_CARD_W,
  MIN_DOWN_STEP,
  MIN_SHRINK_CARD_W,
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

test('face-down cards may close to a sliver before a face-up card loses any of its corner', () => {
  const cardH = 100;
  const down = 6;
  const up = 11;
  // Room for the tightest face-down cards and the default face-up step.
  const steps = columnSteps({
    cardH,
    down,
    up,
    availableHeight: cardH + down * cardH * MIN_DOWN_STEP + up * cardH * DEFAULT_UP_STEP,
  });
  close(steps.stepDown, cardH * MIN_DOWN_STEP);
  close(steps.stepUp, cardH * DEFAULT_UP_STEP);
  assert.equal(steps.fits, true);
  assert.ok(MIN_DOWN_STEP < DEFAULT_DOWN_STEP, 'face-down cards tighten much further than before');
  assert.ok(MIN_DOWN_STEP > 0, 'face-down cards keep a visible sliver');
  assert.equal(MIN_UP_STEP, 0.2, 'every face-up card keeps its top fifth visible');
});

test('columnMinHeight is the tightest height columnSteps can reach', () => {
  const cardH = 80;
  for (const [down, up] of [[0, 0], [1, 2], [6, 12]]) {
    const min = columnMinHeight({ cardH, down, up });
    close(min, cardH + down * cardH * MIN_DOWN_STEP + up * cardH * MIN_UP_STEP);
    const tight = columnSteps({ cardH, down, up, availableHeight: 0 });
    close(tight.height, min);
    assert.equal(tight.fits, false);
  }
  assert.equal(columnMinHeight({ cardH: 0, down: 3, up: 4 }), 0);
});

test('a normal column keeps the full classic card size', () => {
  const cardW = 135;
  const cardH = 189;
  const columns = [
    { down: 3, up: 4 },
    { down: 6, up: 0 },
    { down: 0, up: 7 },
  ];
  // 1440x900 in the classic theme: toolbar 57, table padding 36, gap 16 + 10,
  // and a one-line status line 36.6 leave this much for the top row and a column.
  const boardRoom = 744.4;
  assert.equal(fitScale({ cardW, cardH, columns, boardRoom }), 1);
  assert.equal(fitScale({ cardW, cardH, columns, boardRoom: Infinity }), 1);
  assert.equal(fitScale({ cardW, cardH, columns: [], boardRoom: 100 }), 1);
});

test('fitScale shrinks only as much as the tallest column needs', () => {
  const cardW = 135;
  const cardH = 189;
  const columns = [{ down: 4, up: 11 }]; // 4 face-down and 12 face-up cards
  const boardRoom = 744.4;
  const scale = fitScale({ cardW, cardH, columns, boardRoom });
  assert.ok(scale < 1, 'a 16-card column must shrink on a 1440x900 screen');
  assert.ok(cardW * scale >= MIN_SHRINK_CARD_W, 'cards stay readable');
  const scaledH = cardH * scale;
  const needed = columnMinHeight({ cardH: scaledH, down: 4, up: 11 });
  assert.ok(scaledH + needed <= boardRoom + 1e-6, 'the shrunk column fits the room');
  // A fraction more card size would no longer fit.
  const justBigger = cardH * (scale + 0.001);
  assert.ok(justBigger + columnMinHeight({ cardH: justBigger, down: 4, up: 11 }) > boardRoom);
});

test('fitScale never shrinks cards below MIN_SHRINK_CARD_W and leaves phones alone', () => {
  // 1280x600 in the classic theme, with the widest possible 19-card column.
  const base = boardMetrics({ width: 1264, height: 600 });
  const boardRoom = 445.25;
  const maxColumn = [{ down: 6, up: 12 }];
  const scale = fitScale({ cardW: base.cardW, cardH: base.cardH, columns: maxColumn, boardRoom });
  assert.ok(scale < 1);
  assert.ok(base.cardW * scale >= MIN_SHRINK_CARD_W - 1e-9);
  const scaledH = base.cardH * scale;
  assert.ok(scaledH + columnMinHeight({ cardH: scaledH, down: 6, up: 12 }) <= boardRoom + 1e-6);

  // A phone uses cards narrower than MIN_SHRINK_CARD_W, so its layout is unchanged.
  const phone = boardMetrics({ width: 724, height: 360 });
  assert.ok(phone.cardW <= MIN_SHRINK_CARD_W);
  assert.equal(fitScale({ cardW: phone.cardW, cardH: phone.cardH, columns: maxColumn, boardRoom: 162 }), 1);

  // Even an impossibly tall column stops at the card width floor.
  const tinyRoom = fitScale({ cardW: 90, cardH: 126, columns: maxColumn, boardRoom: 250 });
  close(tinyRoom, MIN_SHRINK_CARD_W / 90);
});

test('a maximum 19-card column fits every target desktop size without scrolling', () => {
  // Classic theme chrome measured in a browser: toolbar height, vertical table
  // padding, the gap above the columns and a one-line status message.
  const TOOLBAR_H = 57;
  const TABLE_PAD = 18;
  const STATUS_ROOM = 36.59375;
  const maxColumn = [{ down: 6, up: 12 }];
  const seedOneColumn = [{ down: 4, up: 11 }];
  for (const [width, height] of [
    [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [1280, 600],
  ]) {
    const base = boardMetrics({ width: width - 16, height });
    const boardRoom = height - TOOLBAR_H - TABLE_PAD - (base.gap + 10) - STATUS_ROOM - TABLE_PAD;
    for (const columns of [maxColumn, seedOneColumn]) {
      const scale = fitScale({ cardW: base.cardW, cardH: base.cardH, columns, boardRoom });
      const cardH = base.cardH * scale;
      const cardW = base.cardW * scale;
      assert.ok(cardW >= MIN_SHRINK_CARD_W - 1e-9, `${width}x${height}: card is only ${cardW}px wide`);
      const steps = columnSteps({
        cardH,
        down: columns[0].down,
        up: columns[0].up,
        availableHeight: boardRoom - cardH,
      });
      assert.equal(steps.fits, true, `${width}x${height}: column still overflows`);
      assert.ok(steps.stepUp >= cardH * MIN_UP_STEP - 1e-9);
      assert.ok(cardH + steps.height <= boardRoom + 1e-6, `${width}x${height}: page is too tall`);
    }
  }
  // A normal starting column keeps the classic card width at these sizes.
  const wide = boardMetrics({ width: 1424, height: 900 });
  const normalRoom = 900 - TOOLBAR_H - TABLE_PAD - (wide.gap + 10) - STATUS_ROOM - TABLE_PAD;
  assert.equal(
    fitScale({ cardW: wide.cardW, cardH: wide.cardH, columns: [{ down: 6, up: 0 }], boardRoom: normalRoom }),
    1,
  );
  close(wide.cardW, 135);

  // A 2560x1440 screen keeps the 200px cards and now fits the longest column
  // without shrinking, because face-down cards can close to a sliver.
  const large = boardMetrics({ width: 2544, height: 1440 });
  const largeRoom = 1440 - TOOLBAR_H - TABLE_PAD - (large.gap + 10) - STATUS_ROOM - TABLE_PAD;
  close(large.cardW, MAX_CARD_W);
  assert.equal(fitScale({ cardW: large.cardW, cardH: large.cardH, columns: maxColumn, boardRoom: largeRoom }), 1);
});

test('the card scale shrinks during play and resets on a new deal or resize', () => {
  assert.equal(nextBoardScale({ current: 1, needed: 1 }), 1);
  assert.equal(nextBoardScale({ current: 1, needed: 0.92 }), 0.92);
  assert.equal(nextBoardScale({ current: 0.92, needed: 0.88 }), 0.88);
  assert.equal(nextBoardScale({ current: 0.92, needed: 1 }), 0.92, 'never grows back during play');
  assert.equal(nextBoardScale({ current: 0.92, needed: 1, reset: true }), 1);
  assert.equal(nextBoardScale({ current: 0.92, needed: 0.95, reset: true }), 0.95);
});
