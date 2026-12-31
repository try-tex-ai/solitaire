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
  a **Finish** button appears in the bottom corner. It sends the remaining cards to the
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
