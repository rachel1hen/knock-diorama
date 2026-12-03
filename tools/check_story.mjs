// The story must be whole: every line of the chapter is a shot.
//
//   node tools/check_story.mjs
//
// Fails, and says why, when a line has no shot, a shot names an actor or a
// pose or a camera that does not exist, or the clock does not cover the
// chapter. This is the check a reviewer runs before a render.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');

const problem = [];
const note = (m) => problem.push(m);

// the generated chapter
const chapterPath = path.join(ROOT, 'src', 'chapter.js');
if (!fs.existsSync(chapterPath)) {
  console.error('src/chapter.js is missing — run: node tools/build_story.mjs');
  process.exit(2);
}
const { LINES, BEATS, END } = await import('../src/chapter.js');

// the authored story
const { SHOTS, CAMS, LOOKS } = await import('../src/story.js');
const { POSE, CAST_NAMES } = await import('../src/scene/cast.js');
const { paintedWords, narrationOf } = await import('../src/speech.js');
const { VOICE_WINDOWS } = await import('../src/voices.js');

// the cast
const actors = new Set(CAST_NAMES);

// 1. every line has a shot
for (const l of LINES) {
  if (!SHOTS[l.n]) note(`line ${l.n} has no shot: "${l.text.slice(0, 48)}"`);
}
// 2. no shot without a line
for (const n of Object.keys(SHOTS)) {
  if (!LINES.some((l) => l.n === Number(n))) note(`shot ${n} does not match any line of the chapter`);
}
// 3. a shot's camera, look, actors and poses must exist
for (const [n, shot] of Object.entries(SHOTS)) {
  if (!CAMS[shot.cam]) note(`shot ${n}: no camera named "${shot.cam}"`);
  if (!LOOKS[shot.look]) note(`shot ${n}: no look named "${shot.look}"`);
  for (const [who, spec] of Object.entries(shot.beat || {})) {
    if (!actors.has(who)) note(`shot ${n}: no actor named "${who}"`);
    if (spec[1] && !POSE[spec[1]]) note(`shot ${n}: no pose named "${spec[1]}" for ${who}`);
  }
}
// 4. the clock covers the chapter
const lineBeats = BEATS.filter((b) => b.kind === 'line');
if (lineBeats.length !== LINES.length) note(`the clock has ${lineBeats.length} line shots for ${LINES.length} lines`);
for (const b of lineBeats) {
  if (!b.spoken && !LINES.find((l) => l.n === b.n)?.spoken === false) {
    // spoken flags must agree between the chapter and the clock
  }
  const l = LINES.find((x) => x.n === b.n);
  if (l && l.spoken !== b.spoken) note(`line ${b.n}: the clock and the chapter disagree on whether it is spoken`);
  if (l && Math.abs(l.duration - b.dur) > 1e-6) note(`line ${b.n}: the clock and the chapter disagree on its length`);
}
const last = BEATS[BEATS.length - 1];
if (Math.abs(last.t0 + last.dur - END) > 1e-6) note('the end of the clock does not match the end of the chapter');

// 5. every actor must be placed in at least one shot
for (const a of actors) {
  if (!Object.values(SHOTS).some((s) => s.beat && s.beat[a])) note(`actor "${a}" never appears in a shot`);
}

// 6. one number for the spoken lines, and the sets that make it agree.
//
// "Spoken" means two different things in this project and the film was
// printing both: the chapter flags a line spoken when the line begins with a
// quotation, while the film carries a voice and a painted line for every line
// that holds a quotation — including the lines with narration around the
// words. The counts below are all taken from one definition, the one the
// chapter transcript uses, so that this check and the transcript check cannot
// print two different answers to the same question.
const withWords = LINES.filter((l) => paintedWords(l));
const withNarration = LINES.filter((l) => narrationOf(l));
const wordsAlone = LINES.filter((l) => paintedWords(l) && !narrationOf(l));
const spoken = withWords.length;
const voiced = Object.keys(VOICE_WINDOWS).map(Number).sort((a, b) => a - b);
const wordNumbers = withWords.map((l) => l.n).sort((a, b) => a - b);
const speechNumbers = LINES.filter((l) => l.spoken).map((l) => l.n).sort((a, b) => a - b);

for (const n of speechNumbers) {
  if (!wordNumbers.includes(n)) note(`line ${n} is flagged spoken but carries no words`);
}
for (const n of wordNumbers) {
  if (!voiced.includes(n)) note(`line ${n} carries words but has no voice`);
}
for (const n of voiced) {
  if (!wordNumbers.includes(n)) note(`line ${n} has a voice but carries no words`);
}
if (voiced.length !== wordNumbers.length) {
  note(`${voiced.length} voices for ${wordNumbers.length} lines that carry words`);
}

if (problem.length) {
  console.error(`story check failed with ${problem.length} problem(s):`);
  for (const p of problem) console.error('  ' + p);
  process.exit(1);
}
console.log(`story ok: ${LINES.length} lines (${spoken} carry words — ${wordsAlone.length} are words alone and ` +
  `${spoken - wordsAlone.length} also carry narration; ${withNarration.length} lines carry narration), ` +
  `${Object.keys(SHOTS).length} shots, ${actors.size} actors, ${END.toFixed(1)} s`);
// the sets themselves, because the count is only half of the claim
console.log(`the words painted into the picture and the voices spoken are the same ${spoken} lines: ` +
  wordNumbers.map((n) => String(n).padStart(3, '0')).join(' '));
