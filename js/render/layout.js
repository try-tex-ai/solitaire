// Pure layout calculations for the board: card size from the available space, and how
// tightly cards overlap in a column so long columns stay usable without hiding the top
// fifth of any face-up card. board.js applies these numbers to css/table.css.

export const COLUMN_COUNT = 7;
export const CARD_ASPECT = 1.4;
export const MIN_CARD_W = 28;
export const MAX_CARD_W = 200;

// On short screens (phones in landscape) cap the card width by the viewport height so
// the top row and a normal column still fit on screen.
export const CARD_W_PER_HEIGHT = 0.15;

export const DEFAULT_DOWN_STEP = 0.13; // share of card height a covered card shows
export const DEFAULT_UP_STEP = 0.29; // share of card height a face-up card shows
export const MIN_DOWN_STEP = 0.03; // face-down cards may close to a thin, countable sliver
export const MIN_UP_STEP = 0.2; // keep the top fifth of every face-up card showing

// The smallest card width the board will shrink to so a very long column fits.
// Phones already use narrower cards, so they keep their layout and scroll as before.
export const MIN_SHRINK_CARD_W = 60;

// How far each of the three spread waste cards in draw three shifts to the right, as
// a share of the card width. The corner rank and suit of the widest rank span 52.7%
// of the card art, so a step that narrow shows the rank but hides the suit. Two steps
// still fit in the two columns left of foundation-0.
export const WASTE_FAN_STEP = 0.53;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * The vertical room to keep for the status line. The live line can differ from
 * its one-line look: a theme may give the empty line a taller min-height, and a
 * long message can wrap onto more lines. Reserve the largest of the three.
 */
export function statusReserve({ empty = 0, oneLine = 0, actual = 0 } = {}) {
  return Math.max(0, Number(empty) || 0, Number(oneLine) || 0, Number(actual) || 0);
}

/**
 * Card and gap sizes for a board that has `width` px for the seven columns and
 * `height` px of viewport. The returned width never exceeds `width`.
 */
export function boardMetrics({ width, height, gapMin = 3, gapMax = 16, cardMax = MAX_CARD_W }) {
  const usableWidth = Math.max(0, width - 1); // 1px slack against rounding and scrollbars
  const gap = clamp(usableWidth * 0.012, gapMin, gapMax);
  const widthCard = (usableWidth - (COLUMN_COUNT - 1) * gap) / COLUMN_COUNT;
  const heightCard = height > 0 ? height * CARD_W_PER_HEIGHT : Infinity;
  const cardW = clamp(Math.min(widthCard, heightCard, cardMax), MIN_CARD_W, cardMax);
  const cardH = cardW * CARD_ASPECT;
  return {
    gap,
    cardW,
    cardH,
    width: COLUMN_COUNT * cardW + (COLUMN_COUNT - 1) * gap,
  };
}

/**
 * Vertical overlap for a tableau column. `down` and `up` count the face-down and
 * face-up cards under the top card; `availableHeight` is the room from the top of
 * the column to the bottom of the viewport.
 *
 * When the default steps do not fit, face-down cards tighten first, then face-up
 * cards, never below MIN_UP_STEP of the card height. If even that is too tall the
 * column keeps the minimum steps and reports fits: false (the page scrolls).
 */
export function columnSteps({
  cardH,
  down = 0,
  up = 0,
  availableHeight = Infinity,
  downStep = DEFAULT_DOWN_STEP,
  upStep = DEFAULT_UP_STEP,
}) {
  if (!(cardH > 0)) {
    return { stepDown: 0, stepUp: 0, height: 0, fits: true };
  }

  const d = Math.max(0, Number(down) || 0);
  const u = Math.max(0, Number(up) || 0);
  const minDown = cardH * MIN_DOWN_STEP;
  const minUp = cardH * MIN_UP_STEP;
  let stepDown = cardH * Math.max(downStep, MIN_DOWN_STEP);
  let stepUp = cardH * Math.max(upStep, MIN_UP_STEP);

  const defaultHeight = cardH + d * stepDown + u * stepUp;
  if (defaultHeight <= availableHeight) {
    return { stepDown, stepUp, height: defaultHeight, fits: true };
  }

  let excess = defaultHeight - availableHeight;
  const downRoom = d * (stepDown - minDown);
  const takeDown = Math.min(excess, downRoom);
  if (d > 0) stepDown -= takeDown / d;
  excess -= takeDown;

  const upRoom = u * (stepUp - minUp);
  const takeUp = Math.min(excess, upRoom);
  if (u > 0) stepUp -= takeUp / u;
  excess -= takeUp;

  return {
    stepDown,
    stepUp,
    height: cardH + d * stepDown + u * stepUp,
    fits: excess <= 1e-9,
  };
}

/**
 * The smallest height a column can take at its tightest steps, with `down`
 * face-down and `up` face-up cards under the top card.
 */
export function columnMinHeight({ cardH, down = 0, up = 0 }) {
  if (!(cardH > 0)) return 0;
  const d = Math.max(0, Number(down) || 0);
  const u = Math.max(0, Number(up) || 0);
  return cardH + d * cardH * MIN_DOWN_STEP + u * cardH * MIN_UP_STEP;
}

/**
 * How much to shrink the cards on the whole board so the tallest column fits.
 * `boardRoom` is the height available for the top row and the tallest column
 * together, after the toolbar, table padding and status line are taken out.
 *
 * Shrinking the cards also shortens the top row, so the scale is
 * `boardRoom / (cardH + tallestMinHeight)`. Returns 1 when everything already
 * fits, or when the cards are already as small as MIN_SHRINK_CARD_W.
 */
export function fitScale({
  cardW,
  cardH,
  columns = [],
  boardRoom = Infinity,
  minCardW = MIN_SHRINK_CARD_W,
}) {
  if (!(cardW > 0) || !(cardH > 0) || !(boardRoom > 0) || !columns.length) return 1;

  let tallest = 0;
  for (const column of columns) {
    tallest = Math.max(tallest, columnMinHeight({ cardH, down: column.down, up: column.up }));
  }
  if (tallest <= boardRoom - cardH + 1e-9) return 1;
  if (cardW <= minCardW) return 1;

  const scale = boardRoom / (tallest + cardH);
  return clamp(scale, minCardW / cardW, 1);
}

/**
 * Card scale across renders. Shrink at once when a column needs it, but do not
 * grow back during play, which would make the whole board jump each time a long
 * column opens or closes. A new deal, resize or theme change passes reset: true.
 */
export function nextBoardScale({ current = 1, needed = 1, reset = false }) {
  return reset ? needed : Math.min(current, needed);
}
