// Try a camera on a shot and see what it holds.
//
//   node tools/cam_try.mjs 21
//   node tools/cam_try.mjs 21 "pos:[1.55,1.35,1.05] tgt:[2.40,0.55,-0.45]"
//   node tools/cam_try.mjs 9 "pos:[1.2,1.5,1.1] tgt:[-1.15,1.05,-0.55]" \
//       "beat:{mother:[[-0.35,-0.85],'stop'],chen:[[-1.25,-0.55],'stand']}"
//
// A camera is a place to stand and a place to look. This stands the camera
// where the shot wants it, draws the frame, and reports who can be seen in it:
// the actors named by the shot, and anybody else who happens to be in the way.
// The answer is measured from the picture, not worked out on paper — the wall
// beside the door and the corridor's own walls decide what a camera can see,
// and only the picture knows.
//
// The third argument tries new marks as well as a new camera, so a shot can
// be worked on without editing the shot table until it reads right.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const line = Number(process.argv[2]);
const spec = process.argv[3] || '';
const beatSpec = process.argv[4] || '';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.join(ROOT, url === '/' ? '/index.html' : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--font-render-hinting=none'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${port}/index.html?drive=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });

const result = await page.evaluate(({ line, spec, beatSpec }) => {
  const { cast, story, renderer } = window.__diorama;
  const { CAMS, SHOTS } = story;

  if (spec) {
    const pos = JSON.parse(spec.match(/pos:(\[[^\]]*\])/)[1]);
    const tgt = JSON.parse(spec.match(/tgt:(\[[^\]]*\])/)[1]);
    CAMS.__try = { pos, tgt };
    SHOTS[line].cam = '__try';
  }
  if (beatSpec) {
    const raw = JSON.parse(beatSpec.match(/beat:(\{.*\})/)[1]);
    for (const [who, mark] of Object.entries(raw)) {
      // the shot table is normalised to [mark, pose]; a flat mark goes the
      // same way the table's own normaliser sends it
      SHOTS[line].beat[who] = Array.isArray(mark[0]) ? mark : [[mark[0], mark[1]], mark[2]];
    }
  }

  const stage = document.getElementById('stage');
  const scratch = document.createElement('canvas');
  scratch.width = stage.width;
  scratch.height = stage.height;
  const sctx = scratch.getContext('2d', { willReadFrequently: true });
  renderer.shadowMap.enabled = false;

  const pixels = () => {
    sctx.drawImage(stage, 0, 0);
    return sctx.getImageData(0, 0, scratch.width, scratch.height).data;
  };
  const difference = (a, b) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i + 1] - b[i + 1]) > 8 || Math.abs(a[i + 2] - b[i + 2]) > 8) n++;
    }
    return n;
  };

  const beat = window.__diorama.beatFor(line);
  const t = beat.t0 + beat.dur * 0.5;
  const errors = [];
  try {
    window.__diorama.freeze(t);
  } catch (e) {
    errors.push(String(e));
  }
  const full = pixels();

  const seen = {};
  for (const [name, actor] of Object.entries(cast)) {
    actor.group.visible = false;
    try {
      window.__diorama.freeze(t);
    } catch (e) {
      errors.push(name + ': ' + String(e));
    }
    const without = pixels();
    actor.group.visible = true;
    const px = difference(full, without);
    if (px > 40) seen[name] = px;
  }

  const shot = story.SHOTS[line];
  const out = {
    line,
    cam: shot.cam,
    candidate: spec || null,
    beat: shot.beat,
    placed: Object.fromEntries(Object.entries(cast).map(([k, a]) => [k, [a.group.position.x, a.group.position.z]])),
    named: Object.keys(shot.beat || {}),
    inFrame: Object.keys(seen),
    missing: Object.keys(shot.beat || {}).filter((w) => !(w in seen)),
    pixels: seen,
    errors,
  };

  if (spec) {
    delete CAMS.__try;
    SHOTS[line].cam = out.cam === '__try' ? out.cam : out.cam;
  }
  return out;
}, { line, spec, beatSpec });

await browser.close();
server.close();
console.log(JSON.stringify(result, null, 1));
