// Check every seed in js/deals/winnable.js: solve it again from scratch and replay the
// resulting moves through the game's own applyMove until isWon says the game is won.
//
//   node scripts/check-winnable.js [--draw 1|3] [--budget N]
import { WINNABLE_SEEDS } from '../js/deals/winnable.js';
import { solve, verifyLine } from './solver.js';

const args = process.argv.slice(2);
const getArg = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const onlyDraw = getArg('--draw');
const budget = Number(getArg('--budget') ?? 20000);
const draws = [1, 3].filter((d) => !onlyDraw || Number(onlyDraw) === d);

let totalFailures = 0;
for (const drawCount of draws) {
  const seeds = WINNABLE_SEEDS[drawCount] ?? [];
  const started = Date.now();
  let nodes = 0;
  let longest = 0;
  let checked = 0;
  let failures = 0;
  for (const seed of seeds) {
    const result = solve(seed, drawCount, { totalBudget: budget });
    nodes += result.nodes;
    checked++;
    if (!result.found || !verifyLine(seed, drawCount, result.moves)) {
      failures++;
      console.error(`draw ${drawCount} seed ${seed}: FAILED`);
      continue;
    }
    longest = Math.max(longest, result.moves.length);
    if (checked % 500 === 0) {
      console.log(
        `draw ${drawCount}: checked ${checked}/${seeds.length} ` +
          `(${((Date.now() - started) / 1000).toFixed(1)}s)`,
      );
    }
  }
  console.log(
    `draw ${drawCount}: ${seeds.length - failures}/${seeds.length} seeds proven, ` +
      `${checked} checked, ${nodes} nodes, longest line ${longest} moves, ` +
      `${((Date.now() - started) / 1000).toFixed(1)}s`,
  );
  if (seeds.length === 0) {
    failures++;
    console.error(`draw ${drawCount}: the seed list is empty`);
  }
  totalFailures += failures;
}
process.exit(totalFailures ? 1 : 0);
