// PIECE (a), STUB: dragging with a mouse or a finger. Does nothing yet.
//
// To do: use pointer events on game.board. Find the cards with pick() from click-logic.js,
// move their elements with a transform while dragging, and on release call
// game.store.dispatch({ type: 'move', from, to, count }). Put the elements back whether or
// not the move was legal: the renderer puts them in their new place. A drag must not also
// count as a click.

export function installDrag(game, selection) {}
