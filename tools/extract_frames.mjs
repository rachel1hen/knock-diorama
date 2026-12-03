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
}
console.log(`${n} frames pulled from ${path.relative(ROOT, VIDEO)} into shots/`);
