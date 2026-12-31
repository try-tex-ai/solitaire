# Solitaire

Classic Klondike solitaire in the browser: **https://try-tex-ai.github.io/solitaire/**

It is a static site of plain HTML, CSS and JavaScript modules. There is no build step and
nothing to install.

## How to play

Move all 52 cards to the four foundations, each suit in order from ace to king.

- **Stock** (top left): click it to draw. When it is empty, click it again to turn the waste
  over. You may do that as often as you like.
- **Moving cards**: drag a card to where it should go, or click the card and then click the
  destination. Cards lying on it come along. Click the card again to put it back, or drag it
  back to where it came from.
- **To a foundation**: double-click or double-tap a card, or press F while it has focus.
- **Columns** take the next lower card of the other colour, such as a red 7 on a black 8.
  An empty column takes a king.
- **Foundations** take an ace first, then the next card of the same suit. You may bring the
  top card back to a column.
- **Draw one or draw three**: choose in the bar at the top. It counts from the next new game.
- **Finishing**: when the stock and waste are empty and every card in the columns is face up,
  a **Finish** button appears in the toolbar at the top, in the title's place. It sends the remaining cards to the
  foundations one after another and ends in the usual win. It never starts by itself. A
  click on the table, Escape, Undo or New game stops it cleanly, and each card it plays is
  a normal move, so Undo takes back one card at a time (including during the run).

A new game is picked from deals that have been proven winnable for the chosen draw setting, so
every new game has a winning line (not every line wins). A deal picked lately in the same visit
is not offered again. Add `?seed=123` to the address to deal a known game; a game named by its
seed may not be winnable.

## Winnable deals

The seeds in `js/deals/winnable.js` were found offline for draw one and draw three by
`scripts/find-winnable.js`, which uses `scripts/solver.js`. A seed is kept only after its
winning moves have been replayed through the game's own rules (`applyMove`) to a win (`isWon`).
The browser picks from the list and never solves a deal.

```
node scripts/find-winnable.js --draw 1 --count 2000 --out /tmp/winnable-1.txt
node scripts/find-winnable.js --draw 3 --count 2000 --out /tmp/winnable-3.txt
node scripts/build-winnable.js /tmp/winnable-1.txt /tmp/winnable-3.txt
node scripts/check-winnable.js    # solve and replay every listed seed again
```

## Keyboard

Tab and Shift+Tab move through every pile and face-up card. Left and Right move between piles;
Up and Down step through the face-up cards of the focused column. The focused pile or card has
a yellow outline, and the status line reads out what happened.

- **Enter or Space**: pick up the focused card, or put the picked-up cards on the focused pile;
  on the stock, draw a card or turn the waste over.
- **Escape**: cancel the picked-up cards.
- **D**: draw from the stock, or turn the waste over when the stock is empty.
- **F**: send the focused card to a foundation when that is legal.
- **U** / **Y**: undo / redo.
- **H**: show a hint when one is available.
- **A**: finish the game automatically when the Finish button is showing.

Keys are left alone while a button, menu or dialog has the focus.

## Scoring

The game uses classic standard Klondike scoring. Every point value lives in `POINTS` in
`js/score/score.js`, and the score never drops below zero:

| Move | Points |
| --- | --- |
| Card to a foundation | +10 |
| Waste card to a column | +5 |
| Turning over a column card | +5 |
| Foundation card back to a column | -15 |

A move that both reaches a foundation and turns over the card below earns both bonuses.
The move count goes up for every move, including draws and turning the waste over. The
timer starts with the first move, pauses while the tab is hidden, and stops when the game
is won. Undo takes back the score and move of the undone move, and redo puts them back.
Every card the Finish button plays is an ordinary move to a foundation, so it scores,
counts and saves in the same way.

## Win celebrations

Winning plays a short celebration of the cards over the table. In **Settings**, under **Win
celebration**, pick **Surprise me** (the default) or one celebration by name. Surprise me picks at
random without repeating the last one when there is more than one, and remembers the last one
across reloads. The named choice is remembered between visits. **Preview** plays the chosen
celebration straight away without changing the game, score, moves, timer or statistics. Classic
cascade, Fireworks, Dominoes, Whirlwind and Flock are the celebrations available today. A click, tap or
Escape ends any celebration. There is no sound.

## Themes

Classic is the default and is the look built into `css/base.css`. It has no folder. Classic,
Neon Nights, Pixel Quest and Woodblock are the themes available today. In **Settings**, under
**Theme**, the themes are shown as small visual previews; choosing one applies it at once, even
in the middle of a game, without changing the game. The choice is remembered between visits. The
Theme group is hidden while Classic is the only theme, and appears once
`js/themes/registry.js` lists at least two themes. The active theme is the
`data-theme="<id>"` attribute on the `<html>` element.

A theme lives in `assets/themes/<id>/` and has two required files:

- `theme.css`: every rule starts with `:root[data-theme="<id>"]`, so it changes nothing while
  another theme is on. It may use other local files in the same folder with relative URLs.
- `cards.js`: an ES module exporting `cardFaceSvg({ suit, rank })` and `cardBackSvg()`, with the
  same interface and return value as `assets/cards/card-art.js` (a complete SVG string; invalid
  cards throw `RangeError`).

To add a theme:

1. Make `assets/themes/<id>/theme.css` and `assets/themes/<id>/cards.js`.
2. Add one short entry to `THEMES` in `js/themes/registry.js`:

```js
{ id: 'neon', name: 'Neon Nights', swatch: { table: '#120a30', card: '#0b0824', ink: '#ff2d8a', back: '#120a35' } },
```

That is all. The registry drives the settings previews, lazy loading, the active card art and the
fallback. The id must match the folder name and contain only lowercase letters, digits and hyphens.
`theme.css` and `cards.js` are loaded only when the theme is chosen or restored.

An unknown saved id, a theme whose CSS or cards fail to load, blocked storage and old saved
settings all fall back to Classic. A tiny synchronous script in `<head>` applies the saved theme
before first paint, and the game waits for its card art before drawing the board.

### Theme hooks

The CSS custom properties in `:root` in `css/base.css` are the supported colour and style hooks:

- **Table and toolbar:** `--felt`, `--felt-light`, `--felt-dark`, `--rail`, `--rail-light`,
  `--ink-on-felt`, `--ink-muted`, `--highlight`, `--title-ink`, `--title-shadow`,
  `--table-background`, `--toolbar-background`, `--toolbar-border`, `--toolbar-shadow`.
- **Typography and controls:** `--font-body`, `--font-display`, `--control-background`,
  `--control-border`, `--control-shadow`, `--control-active-shadow`, `--control-hover`,
  `--control-hover-border`, `--option-background`.
- **Slots:** `--slot-border`, `--slot-background`, `--slot-shadow`, `--slot-ink`, `--slot-font`,
  `--recycle-border`, `--recycle-background`, `--recycle-background-hover`.
- **Cards and feedback:** `--card-paper`, `--card-shadow`, `--card-radius-factor`,
  `--drop-radius-factor`, `--hint-radius-factor`, `--drop-glow`, `--drop-hover-ring`,
  `--drop-hover-glow`, `--hint-glow`, `--win-shadow`, `--highlight-ink`.
- **Panels:** `--panel-scheme`, `--panel-background`, `--panel-ink`, `--panel-backdrop`,
  `--panel-shadow`, `--panel-border`, `--panel-button-background`, `--panel-button-ink`,
  `--panel-button-background-hover`, `--panel-danger-background`,
  `--panel-danger-background-hover`, `--panel-focus`, `--panel-choice-hover`, `--panel-note`,
  `--confirm-border`, `--confirm-background`, `--confirm-ink`.

A theme can override any component rule with `:root[data-theme="<id>"] <selector>` as well. Do not
override the layout variables that JavaScript sets (`--card-w`, `--card-h`, `--gap`, `--step-down`,
`--step-up`, `--down`, `--up`, `--fan`, `--fan-step`).

The `swatch` in the registry has four colours: `table`, `card`, `ink` and `back`.
`cardFaceSvg` and `cardBackSvg` provide the board, dragged and animated cards. Win celebrations
receive the active art as `drawCard(ctx, card, width, height)` and
`drawCardBack(ctx, width, height)`, both already preloaded.

## Run it locally

You need [Node](https://nodejs.org) 22 or later. Browsers do not load JavaScript modules from
`file://`, so use the small server:

```
npm start             # http://localhost:8000/solitaire/
npm start -- 9000     # another port
```

## Test

```
npm test
```

This uses Node's own test runner, so there is no `npm install`.

The Settings and Statistics panels also have a browser check. It opens each panel in every
theme at the computer and phone sizes, measures that neither scrolls, and checks the X close
button stays in reach and large enough to tap. It needs Playwright's Chromium, which is not a
dependency of the game:

```
NODE_PATH=/path/to/node_modules node scripts/check-settings-panel.js
```

## Working on it

Read [ARCHITECTURE.md](ARCHITECTURE.md) first: it says how the modules fit together and which
files belong to which piece of work.

## Artwork

The card faces and back are original SVG drawings made for this project, in
`assets/cards/card-art.js` (see `assets/cards/README.md`). They are drawn into the page once
per card. The repository holds no third-party artwork, fonts or sounds. Note the source and
the licence here if you add any.
