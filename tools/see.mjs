// What an eye would tell you about a frame, for a judge that cannot see.
//
//   node tools/see.mjs <image> [--ink]
//
// A text model handed a picture is handed base64 text: it cannot read it, and
// if it tries it invents what it saw. So instead of asking it to look, this
// gives it the facts: how bright the frame is, where the painted words sit and
// how big they are, how much of the frame is black, and a coarse map of the
// shapes. The judge reports these; it does not describe what it cannot measure.
//
// The measurements come from ffmpeg, so nothing here needs an image library.
//
//   --ink   also measure the painted words: where they sit and how tall they
//           are, which is how a phone-sized screen is judged.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const wantInk = args.includes('--ink');
if (!file || !fs.existsSync(file)) {
  console.error('usage: node tools/see.mjs <image> [--ink]');
  process.exit(2);
}

/** ffmpeg hands back raw bytes; this turns them into numbers. */
function raw(filter, w, h, fmt = 'gray') {
  const size = w * h * (fmt === 'rgb24' ? 3 : 1);
  const buf = execFileSync('ffmpeg', [
    '-v', 'error', '-i', file, '-vf', filter,
    '-f', 'rawvideo', '-pix_fmt', fmt, '-',
  ], { maxBuffer: 64 * 1024 * 1024 });
  if (buf.length < size) throw new Error('ffmpeg gave %d bytes, wanted %d' % (buf.length, size));
  return buf;
}

const probe = JSON.parse(execFileSync('ffprobe', [
  '-v', 'error', '-print_format', 'json', '-show_streams', file,
], { encoding: 'utf8' })).streams.find((s) => s.codec_type === 'video');
const W = probe.width;
const H = probe.height;
console.log(`image: ${path.basename(file)}  ${W}x${H}`);

// —— how bright, and how much of it is black ————————————————————————————
const frame = raw('format=gray', W, H);
let sum = 0;
let black = 0;
let white = 0;
for (let i = 0; i < frame.length; i++) {
  const v = frame[i];
  sum += v;
  if (v < 10) black++;
  if (v > 246) white++;
}
const n = frame.length;
console.log(`brightness: mean ${(sum / n).toFixed(1)}  min ${Math.min(...frame.slice(0, 100000))}  max ${Math.max(...frame.slice(0, 100000))}`);
console.log(`black: ${(black / n * 100).toFixed(1)}%   white: ${(white / n * 100).toFixed(1)}%`);

// —— a coarse map of the shapes ————————————————————————————————————————
const MAP_W = 32;
const MAP_H = 18;
const small = raw(`scale=${MAP_W}:${MAP_H}:flags=neighbor,format=gray`, MAP_W, MAP_H);
const RAMP = ' .:-=+*#%@';
let art = '';
for (let y = 0; y < MAP_H; y++) {
  let row = '';
  for (let x = 0; x < MAP_W; x++) {
    const v = small[y * MAP_W + x];
    row += RAMP[Math.min(RAMP.length - 1, Math.floor(v / 256 * RAMP.length))];
  }
  art += '  ' + row + '\n';
}
console.log('the frame, coarse (darker is less):');
process.stdout.write(art);

// —— the painted words: where they sit and how tall they are ————————————
if (wantInk) {
  // the words are painted low and to the left; find the bright ink down there
  const bandTop = Math.floor(H * 0.72);
  const bandH = H - bandTop;
  const band = raw(`crop=${W}:${bandH}:0:${bandTop},format=gray`, W, bandH);
  let left = W, right = -1, top = -1, bottom = -1;
  for (let y = 0; y < bandH; y++) {
    for (let x = 0; x < W; x++) {
      if (band[y * W + x] > 150) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (top < 0) top = y;
        bottom = y;
      }
    }
  }
  if (right < 0) {
    console.log('words: none in the lower band of this frame');
  } else {
    const h = bottom - top + 1;
    console.log(`words: x ${left}-${right}, y ${bandTop + top}-${bandTop + bottom} of ${W}x${H}; ${h} px tall`);
    console.log(`        on a 320 px wide screen that is ${(h * 320 / W).toFixed(1)} px tall, and ${(right - left + 1) > 0 ? ((right - left + 1) * 320 / W).toFixed(0) : 0} px wide`);
  }
}
