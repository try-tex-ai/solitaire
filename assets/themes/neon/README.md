# Neon Nights theme

A 1980s synthwave night for the solitaire table: deep violet and black sky, a glowing
striped sun on the horizon, a perspective light grid, and dark-glass cards with glowing
neon outlines. Hot pink for hearts and diamonds, electric cyan for clubs and spades, so
the two card colours read at a glance and the suits are told apart by shape alone. Kings,
queens and jacks are drawn as single neon lines.

## Using it

Set `data-theme="neon"` on the `<html>` element, load `theme.css` after the game's own CSS,
and point the game's card artwork at `cards.js`:

```js
import { cardFaceSvg, cardBackSvg } from './assets/themes/neon/cards.js';
```

`cards.js` has the same interface as `assets/cards/card-art.js` (see its README):
`cardFaceSvg({ suit, rank })` returns an SVG string for `clubs`, `diamonds`, `hearts` or
`spades` and ranks 1 to 13, and `cardBackSvg()` returns the back. Both throw `RangeError`
for bad cards. The artwork keeps the 5:7 shape and puts the rank and suit inside the top
fifth and the left half of the card, so they show in stacked columns and in the draw-three
fan. It uses no ids, fonts, images or filters and touches no page globals.

Every style rule in `theme.css` starts with `:root[data-theme="neon"]`, so loading it has no
effect without that attribute. The background scene is `backdrop.svg` (a local file); a
cheap, filter-free glow layer pulses slowly and stops under `prefers-reduced-motion`.

## Demo

Serve the repository (`npm start`) and open
`/solitaire/assets/themes/neon/demo.html` to see the whole theme: toolbar, a mock board
with a long column, the draw-three waste fan, hints, selection, settings and statistics
panels, the win message, the 52 cards at 45 px and 104 px, the court cards and the back.

## Origin

All artwork here was made for this project: the card faces, the card back, the neon rank
glyphs, the court line drawings and `backdrop.svg`. No third-party artwork, fonts, images,
sounds or code are used, and nothing was copied or traced from an existing deck. `theme.css`
uses only the page's own system font stack.
