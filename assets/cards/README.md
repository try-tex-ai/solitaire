# Card artwork

Fifty-two card faces and one back, drawn as SVG by `card-art.js`. The module has
no dependencies and does not touch the page when imported.

```js
import { cardFaceSvg, cardBackSvg } from './assets/cards/card-art.js';

element.innerHTML = cardFaceSvg({ suit: 'hearts', rank: 12 }); // queen of hearts
element.innerHTML = cardBackSvg();
```

| Function | Returns |
| --- | --- |
| `cardFaceSvg({ suit, rank })` | An SVG string. `suit` is `'clubs'`, `'diamonds'`, `'hearts'` or `'spades'`; `rank` is a whole number from 1 (ace) to 13 (king), with 11 jack, 12 queen and 13 king. Anything else throws a `RangeError`. |
| `cardBackSvg()` | An SVG string, the same for every card. |

## Using it

- **Size:** the shape is 5:7 (`viewBox="0 0 250 350"`) with no fixed width or
  height, so size it with CSS. Rounded corners are part of the drawing, with
  a radius of about 7% of the width; the area outside them is transparent.
- **Stacked columns:** the rank and suit sit side by side within the top fifth of
  the card (about 13 px on a card 45 px wide). Leave at least that much showing.
- **Many cards at once:** the markup has no ids, styles, text, fonts or images, so
  cards can be inline together. The strings also work as `data:image/svg+xml`
  images once passed through `encodeURIComponent`.
- **Screen readers:** each SVG has `role="img"` and a label such as
  "Queen of hearts" or "Face-down card". If the element around it already has a
  label, put `aria-hidden="true"` on a wrapper around the SVG.

`preview.html` shows everything at phone and desktop size. Serve the repository
over HTTP to open it, for example with `python3 -m http.server`, then visit
`/assets/cards/preview.html`.

## Origin

All of this artwork, including the court figures and the shapes of the ranks, is
original work made for this project. Nothing was copied or traced from an existing
deck, and no third-party artwork or fonts are used.
