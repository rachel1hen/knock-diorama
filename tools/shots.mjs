// Stills from the film, for review.
//
//   node tools/shots.mjs                      every shot, one frame each
//   node tools/shots.mjs --at 12.5,34,57.25   the times you name
//   node tools/shots.mjs --lines              one still per line of the chapter
//
// Writes PNGs into shots/ and prints where they went. A reviewer reads the
// contact sheet; this makes the sheet.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const OUT = path.join(ROOT, 'shots');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(k);
const W = Number(opt('--w', 960)), H = Math.round((W * 1080) / 1920);

const { LINES, BEATS } = await import('../src/chapter.js');
const { SHOTS } = await import('../src/story.js');
const { VOICE_WINDOWS } = await import('../src/voices.js');

let times = [];
const perLine = flag('--lines');
if (flag('--at')) {
  times = opt('--at', '').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
} else if (perLine) {
  // where the words are spoken, when there is a voice; otherwise a third of
  // the way into the shot
  times = LINES.map((l) => {
    const b = BEATS.find((x) => x.n === l.n);
    const voice = VOICE_WINDOWS[l.n];
    if (voice) return (voice.start + voice.end) / 2;
    return b.t0 + b.dur * 0.55;
  });
} else {
  // one still per shot, a third of the way in
  times = Object.keys(SHOTS).map((n) => {
    const b = BEATS.find((x) => x.n === Number(n));
    return b.t0 + b.dur * 0.4;
  });
  times.push(0.6, BEATS[BEATS.length - 1].t0 + 1.2);
}

// —— server ————————————————————————————————————————————————————————————————
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.join(ROOT, url === '/' ? '/index.html' : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--font-render-hinting=none'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${port}/index.html?drive=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });

fs.mkdirSync(OUT, { recursive: true });
const written = [];
let i = 0;
for (const t of times) {
  await page.evaluate((tt) => window.render(tt), t);
  // the whole page, not the diorama canvas: the film carries the painted words
  // on a second canvas over the picture, and a sheet that shows only the
  // picture hides the words the judge is being asked about
  // with --lines the still is named after the chapter line it shows, so the
  // contact sheet can label it
  const name = perLine
    ? `line${String(LINES[i].n).padStart(3, '0')}.png`
    : `t${String(Math.round(t * 100)).padStart(6, '0')}.png`;
  await page.screenshot({
    path: path.join(OUT, name),
    clip: { x: 0, y: 0, width: 1920, height: 1080 },
  });
  written.push(name);
  i++;
}
await browser.close();
server.close();

console.log(`${written.length} still(s) in ${OUT}`);
if (errors.length) {
  console.error(`the page logged ${errors.length} error(s):`);
  for (const e of errors.slice(0, 5)) console.error('  ' + e.slice(0, 300));
  process.exit(1);
}
