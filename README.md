# Solitaire

Classic Klondike solitaire in the browser: **https://try-tex-ai.github.io/solitaire/**

It is a static site of plain HTML, CSS and JavaScript modules. There is no build step and
nothing to install.

## How to play

Move all 52 cards to the four foundations, each suit in order from ace to king.

- **Stock** (top left): click it to draw. When it is empty, click it again to turn the waste
  over. You may do that as often as you like.
- **Moving cards**: click a card, then click where it should go. Cards lying on it come along.
  Click the card again to put it back.
- **Columns** take the next lower card of the other colour, such as a red 7 on a black 8.
  An empty column takes a king.
- **Foundations** take an ace first, then the next card of the same suit. You may bring the
  top card back to a column.
- **Draw one or draw three**: choose in the bar at the top. It counts from the next new game.

Add `?seed=123` to the address to deal a known game.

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

## Working on it

Read [ARCHITECTURE.md](ARCHITECTURE.md) first: it says how the modules fit together and which
files belong to which piece of work.

## Artwork

The card faces and back are original SVG drawings made for this project, in
`assets/cards/card-art.js` (see `assets/cards/README.md`). They are drawn into the page once
per card. The repository holds no third-party artwork, fonts or sounds. Note the source and
the licence here if you add any.
