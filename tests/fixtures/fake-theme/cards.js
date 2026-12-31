// Test-only card art with the same interface as assets/cards/card-art.js.
export function cardFaceSvg({ suit, rank } = {}) {
  if (!['clubs', 'diamonds', 'hearts', 'spades'].includes(suit)
    || !Number.isInteger(rank) || rank < 1 || rank > 13) {
    throw new RangeError('Invalid card');
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350" data-theme="fake">' +
    '<rect width="250" height="350" fill="#ff00ff"/>' +
    `<text x="125" y="180" text-anchor="middle" fill="#000">${suit} ${rank}</text></svg>`
  );
}

export function cardBackSvg() {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350" data-theme="fake">' +
    '<rect width="250" height="350" fill="#00ffff"/></svg>'
  );
}
