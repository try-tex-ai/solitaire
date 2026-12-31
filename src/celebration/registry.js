// The win celebrations the game can play. To add one, import its start function
// and add one line to CELEBRATIONS. Every start uses the interface in README.md.
import { startCelebration } from './celebration.js';

export const CELEBRATIONS = [
  { id: 'classic', name: 'Classic cascade', start: startCelebration },
];
