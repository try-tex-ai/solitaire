// Find proven winnable seeds for one draw setting. Each seed is solved offline and its
// winning moves are replayed through the game's own applyMove/isWon before it is kept.
//
//   node scripts/find-winnable.js --draw 1 --count 2000 --out /tmp/winnable-1.txt
//   node scripts/find-winnable.js --draw 3 --count 2000 --out /tmp/winnable-3.txt
//
// Seeds are written to --out one per line as they are found (the file is truncated first).
import { appendFileSync, writeFileSync } from 'node:fs';
import { solve, verifyLine } from './solver.js';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const item = argv[i];
    if (!item.startsWith('--')) continue;
    const eq = item.indexOf('=');
    if (eq >= 0) args[item.slice(2, eq)] = item.slice(eq + 1);
    else args[item.slice(2)] = argv[++i];
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const drawCount = Number(args.draw ?? 1);
const count = Number(args.count ?? 2000);
const start = Number(args.start ?? 0);
const budget = Number(args.budget ?? 20000);
const out = args.out;
if ((drawCount !== 1 && drawCount !== 3) || !Number.isInteger(count) || count < 1 ||
    !Number.isInteger(start) || start < 0 || !Number.isInteger(budget) || budget < 1 || !out) {
  console.error('usage: node scripts/find-winnable.js --draw 1|3 --count N --out FILE [--start S] [--budget N]');
  process.exit(2);
}

writeFileSync(out, '');
let found = 0;
let examined = 0;
let totalNodes = 0;
const started = Date.now();

for (let seed = start; found < count; seed++) {
  examined++;
  const result = solve(seed, drawCount, { totalBudget: budget });
  totalNodes += result.nodes;
  if (!result.found) continue;
  if (!verifyLine(seed, drawCount, result.moves)) {
    console.error(`seed ${seed}: solver line did not win when replayed; skipped`);
    continue;
  }
  found++;
  appendFileSync(out, `${seed}\n`);
  if (found % 100 === 0 || found === count) {
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(
      `draw ${drawCount}: ${found}/${count} proven after ${examined} seeds, ${totalNodes} nodes, ${seconds}s`,
    );
  }
}

console.log(
  `draw ${drawCount}: done, ${found} proven of ${examined} seeds tried, ${totalNodes} nodes, ` +
    `${((Date.now() - started) / 1000).toFixed(1)}s -> ${out}`,
);
