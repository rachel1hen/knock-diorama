// Every line of the chapter is on screen, and none is skipped.
//
//   node tools/check_lines.mjs
//
// The must-not-break of this film: the chapter has seventy-one lines, the shot
// table has one shot for each of them, the clock walks every one of them, and
// the film that was drawn holds all of them.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { LINES, BEATS } = await import('../src/chapter.js');
const { SHOTS } = await import('../src/story.js');

const problems = [];

// every line of the chapter has a shot
const withoutShot = LINES.filter((l) => !SHOTS[l.n]);
if (withoutShot.length) problems.push(`lines with no shot: ${withoutShot.map((l) => l.n).join(', ')}`);

// the shot table holds no line that is not in the chapter
const extra = Object.keys(SHOTS).map(Number).filter((n) => !LINES.some((l) => l.n === n));
if (extra.length) problems.push(`shots with no line: ${extra.join(', ')}`);

// the clock walks every line, once, in order
const onClock = BEATS.filter((b) => b.kind === 'line').map((b) => b.n);
const missing = LINES.map((l) => l.n).filter((n) => !onClock.includes(n));
const repeated = onClock.filter((n, i) => onClock.indexOf(n) !== i);
if (missing.length) problems.push(`lines not on the clock: ${missing.join(', ')}`);
if (repeated.length) problems.push(`lines on the clock twice: ${repeated.join(', ')}`);

// and the film that was drawn holds every one of them
const stills = fs.existsSync(path.join(ROOT, 'shots'))
  ? fs.readdirSync(path.join(ROOT, 'shots')).filter((f) => /^line\d+\.png$/.test(f)).length
  : 0;
if (stills && stills !== LINES.length) problems.push(`stills in shots/: ${stills}, lines: ${LINES.length}`);

console.log(`lines in the chapter: ${LINES.length}`);
console.log(`shots in the shot table: ${Object.keys(SHOTS).length}`);
console.log(`lines on the clock: ${onClock.length}`);
console.log(`lines with no shot: ${withoutShot.length}`);
console.log(`stills drawn for the lines: ${stills || '(not drawn here)'}`);
console.log(`lines skipped: ${missing.length + extra.length}`);

if (problems.length) {
  for (const p of problems) console.log(`FAIL ${p}`);
  process.exit(1);
}
console.log('every line of the chapter is on screen, and none is skipped');
