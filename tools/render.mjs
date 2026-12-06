// Render the film.
//
//   node tools/render.mjs [--fps 24] [--workers 4] [--from 0] [--to 10] [--out out/video.mp4]
//
// The page draws one frame at a time (window.render(t)), so this drives the
// clock frame by frame, captures the canvas and pipes the frames to ffmpeg.
// Each worker owns its own browser and writes its own segment; the segments
// are joined losslessly at the end.
//
// On a machine with no GPU (a CI runner) add --swiftshader: the picture is
// then rendered in software and every frame costs more.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(k);

const FPS = Number(opt('--fps', 24));
const WORKERS = Number(opt('--workers', Math.max(1, Math.min(4, os.cpus().length - 2))));
const FROM = Number(opt('--from', 0));
const TO = Number(opt('--to', 0));           // 0 means the whole film
const OUT = path.resolve(opt('--out', path.join(ROOT, 'out', 'video.mp4')));
const SIZE = opt('--size', '1920x1080');
const [W, H] = SIZE.split('x').map(Number);

if (!Number.isInteger(WORKERS) || WORKERS < 1) { console.error('bad --workers'); process.exit(2); }

// —— the static server ————————————————————————————————————————————————————
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.css': 'text/css', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain',
};

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = url === '/' ? '/index.html' : url;
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const URL_ = `http://127.0.0.1:${port}/index.html?drive=1`;

// —— the browser ————————————————————————————————————————————————————————
const browserArgs = [
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  '--font-render-hinting=none',
  '--force-color-profile=srgb',
  '--hide-scrollbars',
];
if (flag('--swiftshader')) browserArgs.push('--use-gl=angle', '--use-angle=swiftshader');

async function openPage() {
  const browser = await chromium.launch({ args: browserArgs });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_, { waitUntil: 'load' });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  return { browser, page, errors };
}

// —— probe the film length ————————————————————————————————————————————————
const probe = await openPage();
const DUR = await probe.page.evaluate(() => window.DUR);
const end = TO > 0 ? Math.min(TO, DUR) : DUR;
await probe.browser.close();
if (!(DUR > 0)) { console.error('window.DUR is not a positive number of seconds'); server.close(); process.exit(2); }

// one slice of the film, so N runners can draw it at the same time: the
// frame is a function of the clock, so a slice can be drawn on its own
const SLICE = Number(opt('--slice', -1));
const SLICES = Number(opt('--slices', 1));

let first = Math.max(0, Math.floor(FROM * FPS));
let lastFrame = Math.min(Math.round(DUR * FPS), Math.round(end * FPS));
if (SLICE >= 0 && SLICES > 1) {
  const per = Math.ceil((lastFrame - first) / SLICES);
  const a = first + SLICE * per;
  const b = Math.min(lastFrame, a + per);
  if (a >= b) { console.error(`empty slice ${SLICE}`); server.close(); process.exit(1); }
  first = a;
  lastFrame = b;
}
const TOTAL = lastFrame - first;
if (TOTAL <= 0) { console.error('nothing to render'); server.close(); process.exit(2); }

console.log(`film ${DUR.toFixed(1)} s, rendering frames ${first}..${lastFrame - 1} (${TOTAL} frames) at ${FPS} fps on ${WORKERS} worker(s)`);

const segDir = fs.mkdtempSync(path.join(path.dirname(OUT), '.segs-'));
const per = Math.ceil(TOTAL / WORKERS);
const t0 = Date.now();
let failed = null;

await Promise.all([...Array(WORKERS)].map(async (_, w) => {
  const a = first + w * per;
  const b = Math.min(lastFrame, a + per);
  if (a >= b) return;

  const { browser, page, errors } = await openPage();
  // The picture is painted from an RGB canvas, and ffmpeg converts RGB to
  // YUV assuming FULL range unless told otherwise — so the film was delivered
  // as yuvj420p with the pc flag, on flat art whose blacks are near zero and
  // whose one flare blows 43% of the frame. A player that honours the flag
  // shows it; one that ignores it crushes the shadows and clips the flare. The
  // platform for this film is h264 yuv420p, so the range and the colour are
  // said out loud here rather than left to the encoder's default.
  const ff = spawn('ffmpeg', [
    '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS),
    '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14',
    '-pix_fmt', 'yuv420p', '-color_range', 'tv',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    // every segment starts on an IDR: the workers' and the slices' segments are
    // joined with -c copy, and a segment that opens mid-GOP shows its first
    // frames as garbage until the next keyframe arrives
    '-force_key_frames', '0',
    `seg_${w}.mp4`,
  ], { cwd: segDir, stdio: ['pipe', 'inherit', 'inherit'] });
  let dead = null;
  ff.on('error', (e) => { dead = e.message; });
  ff.stdin.on('error', () => { dead ??= 'ffmpeg closed its input early'; });

  for (let f = a; f < b && !dead; f++) {
    try {
      await page.evaluate((t) => window.render(t), f / FPS);
      const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    } catch (e) {
      failed = `worker ${w} stopped at frame ${f}: ${String(e.message || e).split('\n')[0]}`;
      break;
    }
    if ((f - a) % 48 === 0) {
      const done = f - a + 1, total = b - a, rate = done / ((Date.now() - t0) / 1000);
      console.log(`w${w} ${done}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s  ${rate.toFixed(1)} fps`);
    }
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  await browser.close();
  if (errors.length && !failed) failed = `worker ${w}: the page logged ${errors.length} error(s): ${errors[0].slice(0, 200)}`;
}));

if (failed) { console.error(failed); server.close(); process.exit(1); }

// —— join the segments ————————————————————————————————————————————————————
const list = path.join(segDir, 'segs.txt');
fs.writeFileSync(list, [...Array(WORKERS)].map((_, w) => `file 'seg_${w}.mp4'`).filter((_, w) => first + w * per < lastFrame).join('\n'));
try {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'segs.txt', '-c', 'copy', 'merged.mp4'], { cwd: segDir, stdio: ['ignore', 'inherit', 'inherit'] });
} catch {
  console.error('ffmpeg could not join the segments');
  server.close();
  process.exit(1);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.copyFileSync(path.join(segDir, 'merged.mp4'), OUT);
fs.rmSync(segDir, { recursive: true, force: true });
server.close();
console.log(`done ${OUT}  ${TOTAL} frames  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
