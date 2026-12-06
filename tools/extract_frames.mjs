// Pull one frame per line out of the rendered film, so the contact sheet
// shows exactly what the film shows.
//
//   node tools/extract_frames.mjs [--from out/video.mp4]

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const multi = args.includes('--multi');   // a second still, 85% through each shot
const i = args.indexOf('--from');
const VIDEO = path.join(ROOT, i >= 0 ? args[i + 1] : 'out/video.mp4');
const SHOTS = path.join(ROOT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const { LINES, BEATS } = await import('../src/chapter.js');

if (!fs.existsSync(VIDEO)) {
  console.error(`no film at ${VIDEO} — render one first`);
  process.exit(2);
}

let n = 0;
for (const line of LINES) {
  const beat = BEATS.find((b) => b.n === line.n);
  const t = beat.t0 + beat.dur * 0.55;
  const out = path.join(SHOTS, `line${String(line.n).padStart(3, '0')}.png`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', VIDEO, '-frames:v', '1', out]);
  n++;
  if (multi && beat.dur > 2) {
    // a second look late in the shot: a frame the single still never saw,
    // named beside its sibling so a judge pass can name either
    const later = path.join(SHOTS, `line${String(line.n).padStart(3, '0')}-b.png`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(beat.t0 + beat.dur * 0.85), '-i', VIDEO, '-frames:v', '1', later]);
    n++;
  }
}
// the cards (the title card and the end card) are pulled at the beat they
// open on and named for that moment — t<centiseconds into the film> — the same
// rule the judge passes name them by, so a pass can never name a still from a
// build the film has moved past
for (const beat of BEATS.filter((b) => b.kind === 'card')) {
  const out = path.join(SHOTS, `t${String(Math.round(beat.t0 * 100)).padStart(6, '0')}.png`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(beat.t0), '-i', VIDEO, '-frames:v', '1', out]);
  n++;
}
console.log(`${n} frames pulled from ${path.relative(ROOT, VIDEO)} into shots/`);
