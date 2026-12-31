// Simple cards drawn with canvas paths: no images, no symbol fonts.

const INK = { clubs: '#22314a', spades: '#22314a', hearts: '#c62f45', diamonds: '#c62f45' };
const RANKS = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

export const TRAIL_COLOURS = ['#f6c453', '#f08a4b', '#d9527a', '#7d63c9', '#3f9bc4', '#4dbb8c'];

export function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/** Fill a suit sign centred on cx, cy, in a square of the given size. */
export function drawSuit(ctx, suit, cx, cy, size) {
  const s = size / 2;
  const stem = () => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.2);
    ctx.quadraticCurveTo(cx, cy + s * 0.8, cx - s * 0.4, cy + s);
    ctx.lineTo(cx + s * 0.4, cy + s);
    ctx.quadraticCurveTo(cx, cy + s * 0.8, cx, cy + s * 0.2);
    ctx.fill();
  };
  // A heart from its top to its tip; with the tip above, the blade of a spade.
  const heart = (top, tip) => {
    const at = (t) => top + (tip - top) * t;
    ctx.beginPath();
    ctx.moveTo(cx, at(1));
    ctx.bezierCurveTo(cx - s * 0.5, at(0.68), cx - s, at(0.5), cx - s, at(0.24));
    ctx.bezierCurveTo(cx - s, at(-0.1), cx - s * 0.2, at(-0.1), cx, at(0.22));
    ctx.bezierCurveTo(cx + s * 0.2, at(-0.1), cx + s, at(-0.1), cx + s, at(0.24));
    ctx.bezierCurveTo(cx + s, at(0.5), cx + s * 0.5, at(0.68), cx, at(1));
    ctx.fill();
  };
  if (suit === 'hearts') {
    heart(cy - s * 0.9, cy + s);
  } else if (suit === 'spades') {
    heart(cy + s * 0.62, cy - s);
    stem();
  } else if (suit === 'diamonds') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.quadraticCurveTo(cx + s * 0.3, cy - s * 0.4, cx + s * 0.78, cy);
    ctx.quadraticCurveTo(cx + s * 0.3, cy + s * 0.4, cx, cy + s);
    ctx.quadraticCurveTo(cx - s * 0.3, cy + s * 0.4, cx - s * 0.78, cy);
    ctx.quadraticCurveTo(cx - s * 0.3, cy - s * 0.4, cx, cy - s);
    ctx.fill();
  } else {
    for (const [dx, dy] of [[0, -0.5], [-0.52, 0.22], [0.52, 0.22]]) {
      ctx.beginPath();
      ctx.arc(cx + dx * s, cy + dy * s, s * 0.46, 0, Math.PI * 2);
      ctx.fill();
    }
    stem();
  }
}

/** The default drawCard: fills the box from 0, 0 to width, height. */
export function drawCard(ctx, card, width, height) {
  const label = RANKS[card.rank] ?? String(card.rank);
  roundedRect(ctx, 0, 0, width, height, width * 0.09);
  ctx.fillStyle = '#fffdf6';
  ctx.fill();
  ctx.fillStyle = INK[card.suit] ?? '#22314a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 ${width * 0.27}px Georgia, 'Times New Roman', serif`;
  const corner = () => {
    ctx.fillText(label, width * 0.18, height * 0.19, width * 0.28);
    drawSuit(ctx, card.suit, width * 0.18, height * 0.275, width * 0.17);
  };
  corner();
  ctx.save();
  ctx.translate(width, height);
  ctx.rotate(Math.PI);
  corner();
  ctx.restore();
  drawSuit(ctx, card.suit, width / 2, height / 2, width * 0.46);
}

/** The default drawCardBack: fills the box from 0, 0 to width, height. */
export function drawCardBack(ctx, width, height) {
  roundedRect(ctx, 0, 0, width, height, width * 0.09);
  ctx.fillStyle = '#1f3b63';
  ctx.fill();
  ctx.save();
  roundedRect(ctx, width * 0.09, height * 0.065, width * 0.82, height * 0.87, width * 0.045);
  ctx.strokeStyle = '#f1dfb4';
  ctx.lineWidth = Math.max(1, width * 0.025);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#f6c453';
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, width * 0.15, 0, Math.PI * 2);
  ctx.fill();
}
