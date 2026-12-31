// The win celebrations the game can play. To add one, import its start function
// and add one line to CELEBRATIONS. Every start uses the interface in README.md.
import { startCelebration } from './celebration.js';
import { startCelebration as startFireworks } from './fireworks.js';
import { startCelebration as startDominoes } from './dominoes.js';
import { startCelebration as startWhirlwind } from './whirlwind.js';
import { startCelebration as startFlock } from './flock.js';

export const CELEBRATIONS = [
  { id: 'classic', name: 'Classic cascade', start: startCelebration },
  { id: 'fireworks', name: 'Fireworks', start: startFireworks },
  { id: 'dominoes', name: 'Dominoes', start: startDominoes },
  { id: 'whirlwind', name: 'Whirlwind', start: startWhirlwind },
  { id: 'flock', name: 'Flock', start: startFlock },
];
