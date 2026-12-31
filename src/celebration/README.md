# Win celebration

Cards spring from the four foundations, bounce across the table and leave
coloured ribbons. It has no dependencies and does not know about the game.

```js
import { startCelebration } from './src/celebration/celebration.js';

const celebration = startCelebration({ container, cards, origins, reducedMotion, onDone });
celebration.stop(); // end it early
```

| Option | Meaning |
| --- | --- |
| `container` | The element to cover. If its position is `static` it is made `relative` until the end. |
| `cards` | List of `{ suit, rank }`: suit `'clubs'`, `'diamonds'`, `'hearts'` or `'spades'`, rank 1 to 13. Any order; kings leave first. |
| `origins` | Four `{ x, y, width, height }` boxes in CSS pixels, measured from the container's inner top left corner (inside its border), **in the order clubs, diamonds, hearts, spades**. If your piles can hold any suit, sort the boxes to match. |
| `reducedMotion` | `true` for the still picture, `false` for the full show. If left out, the player's system setting decides. |
| `onDone` | Called once, without arguments, after everything is cleaned up. |
| `onCardLeave({ suit, rank })` | Optional. Called exactly once for each card, in the same frame in which that card is first drawn moving off its foundation. Until that call the show does not draw the card, because the board still shows it; from that frame on the show draws it and the board hides it, showing the next card below. Cards of one suit leave from the top down, king to ace. A late frame reports every card due since the last. With reduced motion, all the cards the still picture shows are reported in its first frame. Never called after `stop()` or `onDone`. If it throws, the error is ignored and the show continues. |
| `drawCard(ctx, card, width, height)` | Optional. Draws one card face in the box from 0, 0 to width, height. It is called once per card and the picture is reused, so load any images first. |
| `drawCardBack(ctx, width, height)` | Optional. Draws the back of a card in the box from 0, 0 to width, height. The game supplies the active theme's back here; celebrations that show backs should use it. |

What to expect:

- `onDone` is called exactly once however it ends: by itself, by the player or by
  `stop()`. `stop()` calls it before returning, and does nothing the second time.
  It is never called before `startCelebration` returns, unless drawing fails.
- A full deck runs for about 10 to 13 seconds and never more than 16. The still
  picture stays for 5 seconds.
- A click or tap anywhere, or Escape, ends it. A click on the canvas and the
  Escape key are not passed on to the game; a click outside the container (a New
  game button, say) is. A click only counts if its press began after the start,
  so the press that wins the game does not end the show.
- Starting again on the same container ends the earlier celebration first.
- When the container changes size, the origins move sideways in proportion.
- If the game removes the container or starts a new deal, call `stop()`.
- The canvas is `aria-hidden`: announce the win in the page itself.
- If `drawCard` or `drawCardBack` throws, the celebration cleans up, calls `onDone` and lets the
  error through.

The game's `js/animations/index.js` passes both `drawCard` and `drawCardBack` from the active
theme, preloaded. The default drawing functions in `card-art.js` are `drawCard` and
`drawCardBack`.

The game also passes `onCardLeave` so that each foundation empties as its cards take off. A show
must still draw correctly when the option is left out: a standalone demo or test does not have
to supply it.

Files: `physics.js` (pure motion calculations), `card-art.js` (card drawing),
`celebration.js` (canvas, input and clean-up), `registry.js` (the list of celebrations)
and `demo.html`. To see the demo,
serve the repository (`python3 -m http.server`) and open
`/src/celebration/demo.html`. Tests: `node --test tests/celebration.test.js`.

## Adding a celebration

`registry.js` is the list the game chooses from. Import the new start function and add one line
to `CELEBRATIONS`:

```js
import { startCelebration as startFireworks } from './fireworks.js';

export const CELEBRATIONS = [
  { id: 'classic', name: 'Classic cascade', start: startCelebration },
  { id: 'fireworks', name: 'Fireworks', start: startFireworks },
];
```

Each entry has an `id` (unique, and not `surprise`), a player-facing `name` and a `start` using
the interface above. The settings panel and the win chooser read the list from there.

All the artwork is drawn by the code here; nothing is taken from elsewhere.
