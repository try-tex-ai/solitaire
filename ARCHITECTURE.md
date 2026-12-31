# Architecture

```
player -> js/input -> store.dispatch(move) -> js/rules -> new state
                                                             |
page <- js/render <- main.js <- store tells its subscribers <-
```

- `js/rules/` and `js/store.js` never touch the page. A test checks this.
- Input never draws the cards, and rendering never reads input or decides a rule.
- State changes only through the store.
- Everything is an ES module with relative paths, because the site is served under `/solitaire/`.

## State

Plain data that survives `JSON.stringify`. The store freezes it deeply.

```js
{
  version: 1,           // STATE_VERSION in js/rules/deal.js
  seed: 123,            // whole number, 0 to 4294967295
  drawCount: 1,         // 1 or 3, fixed for the whole game
  stock: [Card],        // face down
  waste: [Card],        // face up
  foundations: [[Card], [Card], [Card], [Card]],   // any suit may start any foundation
  tableau: [[Card], /* 7 columns */],
}
Card = { id: 'H12', suit: 'hearts', rank: 12, faceUp: true }
// suit: 'clubs', 'diamonds', 'hearts' or 'spades'. rank: 1 (ace) to 13 (king).
// id: the suit's first letter and the rank. Read suit and rank from their own fields, not from the id.
```

**In every pile the last card is the top one**: the next to be drawn, or the one that can be played.

Piles have ids: `stock`, `waste`, `foundation-0` to `foundation-3`, `tableau-0` to `tableau-6`.

Score, move count, time and history are not in the state. Their own modules keep them.

## Moves

```js
{ type: 'draw' }        // takes drawCount cards, or what is left; the last one drawn is on top
{ type: 'recycle' }     // the stock is empty: turn the waste over. No limit
{ type: 'move', from: 'tableau-2', to: 'foundation-0', count: 1 }   // the top `count` cards
```

- `count` is always needed. It is above 1 only between columns.
- Turning over the exposed card is part of the move, not a move of its own.
- A foundation card may go back to a column, but not to another foundation.
- Once the game is won, no move is legal. Undo still works.

## Rules: `js/rules/`

| File | Exports |
| --- | --- |
| `cards.js` | `SUITS`, `RANKS`, `createDeck()`, `shuffle(cards, seed)`, `createRandom(seed)`, `colorOf(card)` → `'red'`/`'black'`, `cardName(card)` → `'Queen of Hearts'` |
| `piles.js` | `PILES`, `FOUNDATIONS`, `TABLEAUS` (ids), `isPile(id)`, `pileKind(id)`, `getPile(state, id)`, `withPiles(state, { [id]: cards })` |
| `deal.js` | `deal({ seed, drawCount = 1 })`, `STATE_VERSION` |
| `moves.js` | `whyIllegal(state, move)` → sentence or `null`, `isLegalMove(state, move)`, `legalMoves(state)`, `applyMove(state, move)` → new state, `turnedOverCard(state, move)` → card or `null` |
| `win.js` | `isWon(state)` |
| `validate.js` | `stateProblems(state)` → list of what is wrong, empty when sound |

None of them changes what it is given. `whyIllegal`, `isLegalMove` and `stateProblems` accept any
nonsense without throwing. `applyMove` throws on an illegal move. `turnedOverCard` wants the
state *before* a legal move. `legalMoves` includes moves that do not help.

## Auto-finish: `js/finish/`

| File | Exports |
| --- | --- |
| `rules.js` | `canFinish(state)`, `nextFinishMove(state)` |
| `runner.js` | `FINISH_TIMING`, `finishStepMs(count, timing)`, `createFinishRunner(game, options)` → `{ start(), stop(), isRunning(), isAvailable() }` |

`canFinish(state)` is true only when the game is not won, the stock and waste are empty, and
every card in the columns is face up. In a sound position like that, the lowest remaining card
is on top of its column and is the next card its suit needs, so `nextFinishMove` always has a
legal foundation move until the game is won. It never offers earlier, while cards remain in the
stock or waste.

`createFinishRunner` sends one `nextFinishMove` through `store.dispatch` at a time, timed so a
whole run takes about three seconds (`FINISH_TIMING`), or steps without delay under reduced
motion. Every step is an ordinary move, so history, score, moves, timer, statistics and saves
see each card separately. A store change that is not the runner's own move stops it cleanly.
The button and the `A` key live in `js/finish/index.js`; the button sits in the toolbar in the
title's place, out of flow over the `.toolbar-title` box so it never shifts the controls, grows
the toolbar, moves the board or covers a card, hidden unless `canFinish`, disabled while
running, and hidden again when the position no longer applies. Its colours use the theme custom properties
(`--highlight`, `--highlight-ink`, `--win-shadow`, `--drop-hover-ring`). Pressing it (or `A`)
twice does nothing extra. A click on the table, Escape, Undo or New game stops the run. Each
card is its own undo step: Undo during the run stops it and takes back the last card, and
Undo after the win removes the celebration and returns the last card; Redo replays it.

## Deals: `js/deals/`

| File | Exports |
| --- | --- |
| `winnable.js` | `WINNABLE_SEEDS` → `{ 1: [seed...], 3: [seed...] }`, generated offline |
| `pick.js` | `RECENT_LIMIT`, `createSeedPicker({ lists, random, recentLimit })` → `{ pick(drawCount), recent() }`, `pickSeed(drawCount)` |

`WINNABLE_SEEDS` holds seeds proven offline for each draw setting by `scripts/solver.js` and
`scripts/find-winnable.js`: a seed is kept only when its winning moves replayed through
`applyMove` end in `isWon`. Winnable means a winning line exists, not that every line wins.
`scripts/build-winnable.js` assembles the module from the two seed files, and
`scripts/check-winnable.js` checks the whole list again.

A new game picks a seed from the list for its draw setting with `pickSeed(drawCount)`, which
does not repeat one of the last `RECENT_LIMIT` picks in this visit (kept in `sessionStorage`,
with an in-memory fallback). If a list is missing or empty for a setting, the picker falls back
to a random seed so the game still deals. The page never runs the solver. `?seed=` in the
address and any seed passed to `game.newGame` or `store.newGame` still deal exactly that game,
which may not be winnable.

## Win celebrations: `src/celebration/`, `js/animations/`

| File | Exports |
| --- | --- |
| `src/celebration/registry.js` | `CELEBRATIONS`: the list of `{ id, name, start }`, first `classic` / `Classic cascade`; today also `fireworks`, `dominoes`, `whirlwind` and `flock` |
| `js/animations/choice.js` | `SURPRISE`, `SURPRISE_NAME`, `LAST_CELEBRATION_KEY`, `celebrationChoices()`, `isValidCelebrationChoice()`, `normalizeCelebrationChoice()`, `pickCelebration()`, `createCelebrationChooser()` |
| `js/animations/foundations.js` | `GONE_CLASS`, `cardIdFor()`, `createFoundationBoard({ renderer, getState, doc })` → `{ begin(state), restore() }` |

Every celebration has the same interface as `startCelebration` in `src/celebration/celebration.js`:
`startCelebration({ container, cards, origins, reducedMotion, onDone, onCardLeave, drawCard, drawCardBack })`
returns `{ stop() }`. To add one, import its start function in `src/celebration/registry.js` and
add one line to `CELEBRATIONS` with an `id`, a player-facing `name` and its `start` function. The
settings panel lists the registry, so no other change is needed.

`onCardLeave({ suit, rank })` is optional and called by the show exactly once for each card, in
the same frame in which that card is first drawn moving off its foundation. Until that call the
show does not draw the card, because the board still shows it; from that frame on the show draws
it and the board hides it, showing the next card below. Cards of one suit leave from the top
down, king to ace. A late frame reports every card due since the last; with reduced motion, all
the cards the still picture shows are reported in its first frame. It is never called after
`stop()` or `onDone`, and an error thrown by it does not break the show.

`js/animations/index.js` passes `onCardLeave` for both wins and Preview. It hides only cards that
really are on a foundation in the game's current state, so a Preview still flies every card
while the board hides only the foundation's own cards. As the last card of a foundation leaves,
that pile gets `is-empty` and shows its theme's empty slot. The board's state, score, statistics,
saved game and undo history are untouched: the hidden cards carry `GONE_CLASS` and are put back
by `restore()` when the show ends, stops, fails or the board changes. Preview always restores
the whole board. After a win whose show emptied the foundations, they stay empty behind the win
message until New game, Undo, Redo or a reload redraws the state; a show stopped early, failed
or thrown restores them first. With reduced motion only the cards in the still picture leave,
so the board never shows those same cards twice, and a still picture that did not take every
foundation card returns its cards when it ends.

On a win, `js/animations/index.js` asks the chooser for a celebration. The settings value
`celebration` is `'surprise'` (the default; an unknown saved id falls back to it) or a celebration
id. A named choice always plays itself. Surprise me picks at random and never repeats the last
celebration while the list has more than one entry; the last id is kept in `localStorage` under
`solitaire.lastCelebration` (with an in-memory fallback when storage is blocked), so it holds
across reloads. A list of one always plays its only entry. Preview uses the same chooser.

The settings panel's Preview button closes the panel and calls `game.animations.preview()`, which
plays the chosen celebration over the table and returns `{ stop() }` or `null`. It does not touch
the store, score, timer or statistics and never shows the win message. Any change to the game
stops a preview; if the game was already won, the win message comes back after the preview ends.

`js/animations/index.js` supplies `drawCard` and `drawCardBack` from the active theme, clearing and
reloading its image cache whenever the theme changes. A theme switch also stops a running preview
or celebration so no old-theme canvas art stays on screen.

## Themes: `js/themes/`, `assets/themes/`

| File | Exports |
| --- | --- |
| `js/themes/registry.js` | `DEFAULT_THEME` (`'classic'`), `THEMES`, `themeById()`, `isValidThemeId()`, `normalizeThemeId()` |
| `js/themes/index.js` | `themeAssetUrl()`, `createThemeManager()`, `installThemes()` |
| `js/themes/boot.js` | A classic script in `<head>`; applies the saved `data-theme` and starts its stylesheet before first paint |

`THEMES` is the one list of `{ id, name, swatch }` entries, starting with `classic` /
`Classic` and today also `neon` / `Neon Nights`, `pixel` / `Pixel Quest` and `woodblock` /
`Woodblock`. Classic is built into `css/` and has no folder. Every other entry's folder is
`assets/themes/<id>/` with `theme.css` and `cards.js`; the latter exports
`cardFaceSvg({ suit, rank })` and `cardBackSvg()` just like `assets/cards/card-art.js`. Every rule
in a theme's `theme.css` starts with `:root[data-theme="<id>"]`. Adding a theme means creating
those two files and adding one short entry to `THEMES`.

The active theme is `data-theme="<id>"` on `<html>`. `installThemes()` runs before settings and the
renderer, normalizes the saved `theme` setting, loads the theme's CSS and cards only when needed,
and commits the attribute and art together. Unknown ids, blocked storage and load failures fall
back to `classic`; the settings panel shows the effective theme and saves the fallback. A sequence
token discards a slow load after a newer choice. `createThemeManager()` accepts fake roots and
loaders so the loading rules run in Node tests.

`game.theme` exposes `id`, `entry`, `art`, `apply(id)` → `{ id, requested, ok, changed?, fallback?, stale? }`
and `onChange(fn)` → unsubscribe. The renderer redraws every card face and back in place on a
theme change without replacing card elements or touching the store. The animations module clears
its preloaded images and rebuilds them for the new art. The settings panel lists the registry
with visual swatches and persists `theme` in `solitaire.settings`; the Theme group stays hidden
until the registry lists at least two themes.

The colours and style hooks for themes are the custom properties on `:root` in `css/base.css`
(listed in README.md). A theme can also override component rules with
`:root[data-theme="<id>"] <selector>`. Layout variables set by JavaScript (card sizes, steps, fan
and pile indices) remain owned by the renderer.

## Store: `js/store.js`

`createStore()` gives an empty store: `getState()` is `null` until the first game.

| Method | What it does |
| --- | --- |
| `getState()` | The current state, frozen. |
| `dispatch(move)` | Makes a legal move and returns `{ ok: true }`. Otherwise returns `{ ok: false, reason }`, changes nothing and tells nobody. |
| `newGame({ seed, drawCount })` | Deals. Most code should call `game.newGame()` instead. |
| `replace(state, { cause, move })` | Puts a whole state in place. `cause` is `'undo'`, `'redo'` or `'load'`; `move` is the move undone or redone. Keeps the same object. Throws if the state is not sound. |
| `subscribe(fn)` | Calls `fn(change)` after every change. Returns a function that stops it. |

```js
change = {
  cause: 'new' | 'move' | 'undo' | 'redo' | 'load',
  move,       // the move made, undone or redone; null for 'new' and 'load'
  state,      // after the change
  previous,   // before it; null the first time
}
```

Subscribers run at once, in the order they subscribed. If one of them changes the state again,
that change waits until everyone has heard of the first, so use `change.state`, not
`store.getState()`, for the change you are told of. An error in one subscriber goes to the console
and does not stop the others.

On an undo, `change.state` is the state before `change.move` and `change.previous` the one after it.

## The `game` object: `js/main.js`

`main.js` makes one `game` object and hands it to each piece's install function.

| Field | What it is | Set by |
| --- | --- | --- |
| `game.store` | the store | main |
| `game.board` | the `#board` element | main |
| `game.slots` | `{ history, settings, score }`: places in the toolbar | main |
| `game.announce(text)` | shows one sentence in the status line, which screen readers read out. Every change clears it | main |
| `game.newGame({ seed, drawCount })` | deals; both are optional: without a seed it picks a proven winnable seed for the draw setting (recent ones avoided), without `drawCount` it uses the setting | main |
| `game.theme` | `id`, `entry`, `art`, `apply(id)`, `onChange(fn)` | themes |
| `game.settings` | `get(name)`, `set(name, value)`; `drawCount` (`1` or `3`), `celebration` (`'surprise'` or an id) and `theme` (an id, default `'classic'`) | (f) |
| `game.renderer` | `render(state)`, `cardElement(cardId)`, `pileElement(pileId)` | (b) |
| `game.animations` | `beforeRender(change)`, `afterRender(change)`, `preview()` → `{ stop() }` or `null` | (e) |
| `game.history` | `undo()`, `redo()`, `canUndo()`, `canRedo()`, `snapshot()`, `restore(data)` | (c) |
| `game.score` | `get()` → `{ score, moves, seconds }`, `snapshot()`, `restore(data)` | (d) |
| `game.persistence` | `resume()` → `true` when a saved game was put in place | (f) |
| `game.input` | `{ selection }` | (a) |
| `game.finish` | `start()`, `stop()`, `isRunning()`, `isAvailable()` | (g) |

They are installed in the order theme, settings, renderer, animations, history, score, persistence,
input, finish.
**An install function may only use fields above its own**, but event handlers and subscribers can
use all of them, as they run later. The first game starts after everything is installed, so each
piece hears its `new` or `load`.

On each change the order is: clear the status line, `animations.beforeRender`, `renderer.render`,
`animations.afterRender`, history, score, persistence, input, finish.

`window.solitaire` is the `game` object, for the browser console only. For example
`solitaire.store.dispatch({ type: 'draw' })`. No module may rely on it.

## The page

`index.html` holds the toolbar with its slots, `#board` and `#status`, links every base CSS file,
and runs `js/themes/boot.js` before the body. A piece fills its slot from its own module. For a
dialog or overlay, append an element to `document.body` from your module. So you should not need
to edit `index.html` or `main.js`.

`js/render/board.js` builds this once:

```html
<div id="board" class="board">
  <div class="row row-top"> stock, waste, foundation-0 .. foundation-3 </div>
  <div class="row row-tableau"> tableau-0 .. tableau-6 </div>
</div>

<div class="pile pile-tableau" data-pile="tableau-2">
  <div class="card red is-face-up is-top" data-card="H12" data-index="0">...</div>
</div>
```

What other pieces may rely on, and piece (b) must keep:

- There is one element per pile and per card for the life of the page. A card's element is **moved**
  to its new pile, never made again. Moving it makes it lose the keyboard focus.
- A pile element's children are exactly its cards, bottom first. Put nothing else in there.
- `data-pile` on piles; `data-card` and `data-index` (its place in the pile, 0 at the bottom) on cards.
- Classes on cards: `card`, `red` or `black`, `is-face-up` or `is-face-down`, `is-top`.
  On piles: `pile`, `pile-stock`, `pile-waste`, `pile-foundation`, `pile-tableau`, `is-empty`;
  and `can-recycle` on the stock.
- CSS variables on cards: `--down` and `--up` (face-down and face-up cards under it in its column)
  and `--fan` (0 to 2, its place in the spread waste). On columns `--down` and `--up` count
  the cards under the top one. `css/table.css` works out positions from them.
- `--card-w` and `--card-h` are set on `#board`. `js/render/layout.js` decides the card size,
  the gap and each column's steps. A normal position keeps the classic card size and default
  steps. A long column closes its face-down cards first (to `MIN_DOWN_STEP`, a thin sliver),
  then its face-up cards down to `MIN_UP_STEP` (the top fifth, never less). If even that is
  too tall, the whole board shrinks just enough to fit, never below `MIN_SHRINK_CARD_W`
  (60px wide). The scale only shrinks within a deal, so a column opening or closing does not
  make the board bounce; a new deal, window resize or theme change resets it. Boards already
  using cards 60px wide or narrower (phones) keep their layout and may still scroll.
- `updateLayout` measures the real toolbar, table padding, top-row gap and a one-line status
  message in the active theme, taking `scrollY` into account so a scrolled column keeps its
  steps. A toolbar height change, such as a control being added there, is picked up by a
  `ResizeObserver`.
- The renderer leaves classes and styles it does not know alone. So `is-selected` belongs to
  (a), and `style.transform` may be used by (a) while dragging and by (e) while animating. Whoever sets
  one must clear it.
- A transform or animation may carry a card past the window edge. `css/base.css` clips the page at
  its own box (`overflow: clip` on `body`) so the card is cut off there and never grows the page or
  brings in a scroll bar; do not clip at the board or table, which would cut shadows, selection and
  hint marks. On a computer the only scroll bar is for a column too tall to fit: it is slim, uses
  the theme custom properties, and `scrollbar-gutter: stable` keeps the table from shifting when it
  comes or goes. Touch screens keep their own scrolling.

## Who owns what

Two parts are made apart from the pieces, in folders of their own: the card artwork in `assets/cards/`
(with `tests/card-art.test.js`) and the win celebration in `src/celebration/` (with
`tests/celebration.test.js`). They use the same suits and ranks. Leave their files alone, and wire them in here:

- Artwork: `assets/cards/card-art.js` is the Classic theme's art; `js/render/card-view.js` draws
  whichever theme is active and redraws the same card elements in place when it changes.
- Celebration: `src/celebration/registry.js` lists the celebrations (Classic cascade, Fireworks,
  Dominoes, Whirlwind and Flock);
  `js/animations/index.js` picks one through `js/animations/choice.js` and starts it where the win
  message is, and stops it when the next change comes. It wants `origins` in the order clubs,
  diamonds, hearts, spades, but here any suit may be on any foundation, so sort them by the suit of
  each pile. `js/persistence/settings.js` adds the "Win celebration" choice and the Preview button.

Stay in your own files. Add new files beside them as you need.

| Piece | Files | Now |
| --- | --- | --- |
| **(a)** Drag and drop, touch, keyboard | `js/input/index.js`, `click.js`, `click-logic.js`, `selection.js`, `drag.js`, `keyboard.js`; `css/input.css`; `tests/click-logic.test.js` | Click, drag, touch and keyboard moves work. |
| **(b)** Card faces, backs, table, responsive layout | `js/render/board.js`, `card-view.js`, `layout.js`; `css/table.css`, `css/cards.css`, `css/base.css`; `tests/layout.test.js` | Card art, table and responsive layout work; a theme change redraws in place. Long columns fit the window, with cards shrinking only when no tight column steps can fit them. |
| **(c)** Undo, redo, hints | `js/history/index.js`, `history.js`, `hints.js`; `css/history.css` | Undo, redo and hints work. |
| **(d)** Score, move count, timer | `js/score/index.js`, `score.js`; `css/score.css` | Score, move count and timer work. |
| **(e)** Animations, win celebration | `js/animations/index.js`, `foundations.js`; `css/animations.css` | Card animations, the celebration chooser, Preview and foundations that empty as cards leave work. |
| **(f)** Saving, settings, statistics | `js/persistence/index.js`, `storage.js`, `settings.js`, `saved-game.js`, `stats.js`; `css/settings.css` | Saved games, settings, statistics and the celebration/theme choices work. |
| **Themes** | `js/themes/registry.js`, `index.js`, `boot.js`; `assets/themes/<id>/` | Theme registry, lazy loader and Settings previews (hidden until two themes); Classic is built in. |
| **(g)** Auto-finish | `js/finish/rules.js`, `runner.js`, `index.js`; `css/finish.css`; `tests/finish.test.js` | Finish button, A key and runner work. |
| Shared | `index.html`, `js/main.js`, `js/store.js`, `js/rules/`, `scripts/serve.js`, `package.json`, `tests/` | Change as little as you can, and say so in the pull request. |

Where pieces meet:

- **(a) and (c)**: a hint gives a move; mark its cards through `game.renderer`, with a class of (c)'s
  own, not `is-selected`. Keys for undo and hint belong to (a), which calls `game.history`.
- **(a) and (e)**: on a drop, (a) calls `dispatch` first and clears its `style.transform` when that returns.
  So `beforeRender` measures the cards where they were dropped. The transform is still there in
  `afterRender`: (e) must clear `style.transform` on the cards before it measures their new places.
- **(c) and (f)**: `snapshot()` holds one whole state per move, about 3 KB of JSON each, so a
  long game can take some hundred KB of `localStorage`. `storage.save` returns `false` if it is full.
- **(d) and (f)**: call `restore(data)` *after* `store.replace(state, { cause: 'load' })`, for history
  and score alike, because `load` resets both.
- **(e) and (f)**: a win is a change with cause `'move'` whose state passes `isWon`. After an undo
  the same game can be won again. The "Win celebration" choice is part of `solitaire.settings`; the
  last celebration played is kept under `solitaire.lastCelebration`. The Preview button calls
  `game.animations.preview()` without changing the store, score, timer or statistics.

## Tests

`npm test` runs every `tests/*.test.js`. Put new tests in a new file. `tests/helpers.js` builds positions from text:
`position({ waste: 'H7', tableau: ['-S6 S8'] })`, where `-` means face down; `assertWhole(state)` checks
that all 52 cards are there exactly once. `tests/random-play.js` plays random games and checks the
legal moves against a second version of the rules. If you change a rule, change both.

`tests/site.test.js` checks that every import and every file in `index.html` exists, in the right case.
