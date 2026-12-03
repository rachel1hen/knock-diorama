import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.join(ROOT, url === '/' ? '/index.html' : url);
  if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--font-render-hinting=none'] });

const hash = async (page) => page.evaluate(() => {
  const st = document.getElementById('stage');
  const ty = document.getElementById('type');
  return st.toDataURL().length + ':' + ty.toDataURL().length + ':' + st.toDataURL().slice(-64) + ty.toDataURL().slice(-64);
});

const mk = async (q) => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/index.html${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  return { page, errors };
};

// 1. the plain page plays by itself
{
  const { page, errors } = await mk('');
  await page.waitForTimeout(1500);
  const a = await hash(page);
  await page.waitForTimeout(1500);
  const b = await hash(page);
  console.log('autoplay: frames change over time =', a !== b, '| errors:', errors.length);
  await page.close();
}
// 2. ?drive=1 holds the clock
{
  const { page, errors } = await mk('?drive=1');
  await page.waitForTimeout(1500);
  const a = await hash(page);
  await page.waitForTimeout(1500);
  const b = await hash(page);
  console.log('drive=1: frames hold still =', a === b, '| errors:', errors.length);
  await page.close();
}
// 3. the same t, reached two ways, is the same frame
for (const t of [45.0, 162.0, 210.0, 400.0]) {
  const fresh = await mk('?drive=1');
  await fresh.page.evaluate((tt) => window.render(tt), t);
  const hf = await hash(fresh.page);
  const swept = await mk('?drive=1');
  await swept.page.evaluate(async (tt) => {
    for (let u = 0; u <= tt; u += 1 / 8) window.render(u);
    window.render(tt);
  }, t);
  const hs = await hash(swept.page);
  console.log(`purity t=${t}: fresh === swept =`, hf === hs);
  await fresh.page.close();
  await swept.page.close();
}
await browser.close();
server.close();
