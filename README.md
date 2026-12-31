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

Add `?seed=123` to the address to deal a known game.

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

Keys are left alone while a button, menu or dialog has the focus.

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

The cards are drawn with CSS and the suit characters of Unicode, in the fonts of the player's
device. The repository holds no artwork, fonts or sounds by others. Note the source and the
licence here if you add any.
