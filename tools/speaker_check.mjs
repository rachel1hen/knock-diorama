// Does each line show the person who says it?
//
//   node tools/speaker_check.mjs
//
// A line's words are painted into the picture over the shot they belong to.
// If the speaker is not in that shot's frame, the words hang over somebody
// else — which is what the judge saw and called "the words are Chen Ping's
// over Bald Head's face". This asks the picture, not the shot table.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const { LINES } = await import('../src/chapter.js');
const { SHOTS } = await import('../src/story.js');
const { paintedWords } = await import('../src/speech.js');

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
await page.goto(`http://127.0.0.1:${port}/index.html?drive=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });

const views = await page.evaluate((lines) => lines.map((n) => window.__diorama.shotView(n)), LINES.map((l) => l.n));
await browser.close();
server.close();

// who says each line, read from the voices that were made for it
const voices = JSON.parse(fs.readFileSync(path.join(ROOT, 'out', 'voices', 'voices.json'), 'utf8'));
const speakerOf = new Map(voices.map((v) => [v.n, v.speaker]));

// the plate names a man and his men as one speaker; so does "Bald Head and
// his men", and the crowd shots show them together
const SPEAKERS_OF = {
  men: ['bald', 'man1', 'man2', 'man3', 'man4'],
  n1: ['neigh1'],
  n2: ['neigh2'],
  n3: ['neigh3'],
};

const missing = [];
let spoken = 0;
for (const v of views) {
  const who = speakerOf.get(v.n);
  if (!who) continue;
  spoken++;
  const wanted = SPEAKERS_OF[who] || [who];
  // the speaker must be in the frame; for a crowd, at least one of them
  const seen = wanted.some((w) => v.inFrame.includes(w));
  if (!seen) {
    missing.push({
      n: v.n,
      cam: v.cam,
      who,
      wanted: wanted.join(', '),
      inFrame: v.inFrame.join(', ') || 'nobody',
      blocked: v.blocked ? Object.entries(v.blocked).map(([k, w]) => `${k} by ${w}`).join('; ') : '',
    });
  }
}

console.log(`${spoken} lines carry spoken words; ${spoken - missing.length} show their speaker`);
for (const m of missing) {
  console.log(`  line ${m.n} (${m.cam}): ${m.who} is not in frame — in frame: ${m.inFrame}${m.blocked ? `; ${m.blocked}` : ''}`);
}
if (missing.length) process.exitCode = 1;
