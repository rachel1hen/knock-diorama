#!/usr/bin/env node
// Drive the Colab lane unattended: upload the notebook to a fresh Colab
// runtime, connect the GPU, run it, wait for the sentinel, bring the findings
// home.
//
//   node tools/colab_autonomous.mjs --pass smoke
//   node tools/colab_autonomous.mjs --pass owed --models "mimo-v2.6:latest,gemma4:12b"
//
// The Google login is the one human gate, and it is the owner's: run once with
//   AGENT_BROWSER_SESSION_NAME=knock-colab agent-browser open https://colab.research.google.com
// sign in, and every later run starts signed in. This script never holds a
// credential; the session lives in the browser state on this machine.
//
// What it does, in order: stages the runners and the pass's stills, secret-gists
// them (gists are secret by default), patches the notebook's CONFIG cell with
// the models, the pass and the gist URL, uploads it to a fresh Colab notebook,
// connects the runtime, runs all cells, polls for KNOCK_VISION_COMPLETE, and
// writes the findings to .100x/vision/colab/. A session that dies mid-run stops
// the script with a screenshot — it never writes findings nobody saw.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    pass: { type: 'string', default: 'smoke' },
    models: { type: 'string', default: 'mimo-v2.6:latest,gemma4:12b' },
    minutes: { type: 'string', default: '90' },
    keep: { type: 'boolean', default: false },
    connect: { type: 'string' },
    'prepare-only': { type: 'boolean', default: false },
  },
});

// Two modes: --connect <port> joins an already-open, already-logged-in Chrome
// (the owner's session; Google blocks automated sign-ins, so this is the only
// way Colab runs unattended). Without it, the driver launches its own browser
// — which cannot hold the Google session — and says so at the sign-in check.
const CONNECTED = Boolean(values.connect);
const sessionEnv = CONNECTED ? {} : { AGENT_BROWSER_SESSION_NAME: 'knock-colab' };

const PASS = values.pass;
const MODELS = values.models.split(',').map((m) => m.trim());
const DEADLINE = Number(values.minutes) * 60_000;
const SENTINEL = 'KNOCK_VISION_COMPLETE';

// The end card's still is named by the clock (t<centiseconds in>), the same
// rule the stills tools write with, so a pass can never name a still from a
// build the film has moved past.
const { BEATS } = await import('../src/chapter.js');
const cardBeat = BEATS.filter((b) => b.kind === 'card').pop();
const PASSES = {
  owed: [...Array.from({ length: 28 }, (_, i) => `line${String(44 + i).padStart(3, '0')}.png`), `t${String(Math.round(cardBeat.t0 * 100)).padStart(6, '0')}.png`],
  smoke: ['line011.png'],
  full: [...Array.from({ length: 71 }, (_, i) => `line${String(i + 1).padStart(3, '0')}.png`)],
};
if (!PASSES[PASS]) {
  console.error(`no such pass: ${PASS} (smoke, owed, full)`);
  process.exit(2);
}

const runDir = path.join('.100x', 'vision', 'colab', 'driver');
fs.mkdirSync(runDir, { recursive: true });
const started = new Date().toISOString().replace(/[:.]/g, '-');

const log = (line) => console.log(`[${((Date.now() - Date.parse(started)) / 1000).toFixed(0)}s] ${line}`);
const shot = (name) => {
  const file = path.join(runDir, `${started}-${name}.png`);
  try {
    execFileSync('agent-browser', ['screenshot', file], { stdio: 'ignore' });
    log(`screenshot ${file}`);
  } catch {
    /* a screenshot is evidence, not a gate */
  }
};

function agent(...args) {
  return execFileSync(AGENT_BROWSER, args, { encoding: 'utf8', timeout: 120_000, shell: true, env: { ...process.env, ...sessionEnv } });
}

const agentTry = (...args) => {
  try {
    return agent(...args);
  } catch {
    return null;
  }
};

// `agent-browser open` blocks on first navigation in this environment — it never
// returns even though the page comes up. So the navigation is launched detached
// and the driver polls snapshots until the page answers.
function openDetached(url) {
  const args = CONNECTED ? ['open', url] : ['--headed', '--session', 'knock-colab', 'open', url];
  const child = spawn(AGENT_BROWSER, args, {
    detached: true,
    stdio: 'ignore',
    shell: true,
    env: { ...process.env, ...sessionEnv },
  });
  child.unref();
  for (let i = 0; i < 40; i += 1) {
    const page = agentTry('snapshot', '-i');
    if (page && page.trim().length > 0) return page;
    sleep(3);
  }
  throw new Error('the browser did not answer a snapshot after two minutes');
}

const sleep = (s) => execFileSync('powershell', ['-NoProfile', '-Command', `Start-Sleep -Seconds ${s}`], { stdio: 'ignore' });

// node's spawn cannot run the npm-global shim (it is an extensionless script),
// and node refuses .cmd files without a shell — so the .cmd path is found once
// and every call goes through a shell
const AGENT_BROWSER =
  process.env.AGENT_BROWSER_BIN ??
  execFileSync('where', ['agent-browser'], { encoding: 'utf8' })
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.endsWith('.cmd'));
if (!AGENT_BROWSER || !fs.existsSync(AGENT_BROWSER)) {
  console.error('agent-browser.cmd not found: install it (npm i -g agent-browser) or set AGENT_BROWSER_BIN');
  process.exit(2);
}

// 1. stage the slice: the runners and the pass's stills, in the layout the notebook expects
const stage = path.join(runDir, `${started}-stage`);
const zip = path.join(runDir, `${started}-pass.zip`);
fs.mkdirSync(path.join(stage, 'tools'), { recursive: true });
fs.mkdirSync(path.join(stage, 'shots'), { recursive: true });
for (const f of ['vision_judge.mjs', 'ab_compare.mjs']) {
  fs.copyFileSync(path.join('tools', f), path.join(stage, 'tools', f));
}
for (const still of PASSES[PASS]) {
  fs.copyFileSync(path.join('shots', still), path.join(stage, 'shots', still));
}
execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${stage}\\*' -DestinationPath '${zip}' -Force`], { stdio: 'ignore' });
log(`staged ${PASSES[PASS].length} stills and the runners (${(fs.statSync(zip).size / 1e6).toFixed(1)} MB)`);

// 2. the payload reaches the notebook one of two ways: embedded in CONFIG (a
// small slice — a gist holds text, not a binary) or as base64 chunks in a
// secret gist, reassembled on the runtime
const zipB64 = fs.readFileSync(zip).toString('base64');
let payload = {};
let gistId = null;
let gistOut = '';
if (zipB64.length <= 4_000_000) {
  payload = { zip_b64: zipB64 };
  log(`payload embedded in the notebook (${(zipB64.length / 1e6).toFixed(1)} MB base64)`);
} else {
  const chunks = path.join(runDir, `${started}-chunks`);
  fs.mkdirSync(chunks, { recursive: true });
  const CHUNK = 512_000;
  const names = [];
  for (let i = 0; i * CHUNK < zipB64.length; i += 1) {
    const name = `k${String(i).padStart(3, '0')}`;
    fs.writeFileSync(path.join(chunks, name), zipB64.slice(i * CHUNK, (i + 1) * CHUNK));
    names.push(path.join(chunks, name));
  }
  gistOut = execFileSync('gh', ['gist', 'create', ...names], { encoding: 'utf8' });
  gistId = gistOut.trim().split('/').pop();
  const gist = JSON.parse(execFileSync('gh', ['api', `/gists/${gistId}`], { encoding: 'utf8' }));
  const chunkFile = Object.values(gist.files)[0];
  const base = chunkFile.raw_url.replace(/k\d+$/, '');
  payload = { chunks_url: base, chunks: names.length };
  log(`${names.length} chunks in a secret gist (${gistOut.trim()})`);
}

// 3. patch the notebook's CONFIG cell: the models, the pass, and the zip
const notebook = JSON.parse(fs.readFileSync('tools/colab_vision_judge.ipynb', 'utf8'));
const configCell = notebook.cells.find((c) => c.source.join('').includes('CONFIG = {'));
if (!configCell) throw new Error('the notebook has no CONFIG cell');
configCell.source = [
  'CONFIG = {\n',
  `    "models": ${JSON.stringify(MODELS)},\n`,
  `    "pass": "${PASS}",\n`,
  ...Object.entries(payload).map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`),
  '    "drive_project": "/content/drive/MyDrive/knock-diorama",\n',
  '}\n',
  'print(\"config:\", CONFIG["models"], CONFIG["pass"])',
];
const patched = path.join(runDir, `${started}-colab-patched.ipynb`);
fs.writeFileSync(patched, JSON.stringify(notebook, null, 1));
log(`patched notebook: ${MODELS.join(' + ')} on pass ${PASS}`);

// --prepare-only: stop here, with a clearly named upload file for the owner.
// Live browser work is not reliable enough to repeat; the owner uploads once.
if (values['prepare-only']) {
  const uploadMe = path.join('.100x', 'vision', 'colab', 'upload-me.ipynb');
  fs.writeFileSync(uploadMe, JSON.stringify(notebook, null, 1));
  console.log(path.resolve(uploadMe));
  process.exit(0);
}

// 4. fresh Colab notebook, upload the patched file into it
// 4. upload: connect to the owner's browser if a port was given, then reuse the
// running page or bring Colab up; Colab's own "Upload notebook" button does
// the work
if (CONNECTED) {
  execFileSync(AGENT_BROWSER, ['connect', values.connect], { stdio: 'ignore', timeout: 60_000, shell: true });
  log(`connected to the browser on port ${values.connect}`);
}
let page = agentTry('snapshot', '-i');
if (!page || !page.trim() || !/Colab/i.test(page)) page = openDetached('https://colab.research.google.com/');
if (/^\s*- link "Sign in"/m.test(page)) {
  console.error('Colab wants a sign-in. This run needs the owner\'s logged-in browser (Chrome with --remote-debugging-port).');
  process.exit(2);
}

// Colab's own upload flow, by text rather than by ref: this CLI's snapshots
// carry refs as [ref=eN], and a semantic find cannot go stale mid-dialog
const findClick = (role, name, exact) => {
  const args = ['find', role, 'click'];
  if (name) args.push('--name', name);
  if (exact) args.push('--exact');
  agent(...args);
};
let opened = false;
for (const attempt of [
  () => findClick('text', 'Upload notebook', true),
  () => agentTry('click', 'text="Upload notebook"'),
  () => agentTry('click', '[aria-label="Upload notebook"]'),
]) {
  try {
    attempt();
    opened = true;
    break;
  } catch {
    /* keep trying */
  }
}
if (!opened) {
  shot('no-upload-button');
  console.error('the "Upload notebook" button was not found — see the screenshot');
  process.exit(1);
}
sleep(2);
agent('upload', 'input[type="file"]', path.resolve(patched));
log('notebook uploaded');
let editor = null;
for (let i = 0; i < 20 && !editor; i += 1) {
  editor = agentTry('snapshot', '-i');
  if (editor && !/Connect|Add a code cell|File\b.*Edit/i.test(editor)) editor = null;
  if (!editor) sleep(3);
}
if (!editor) {
  shot('no-editor');
  console.error('the notebook did not open after the upload — see the screenshot');
  process.exit(1);
}
shot('uploaded');

// 5. connect the GPU runtime, then Run all
page = agent('snapshot', '-i');
if (/button "Connect"/.test(page)) {
  try {
    agent('find', 'role', 'button', 'click', '--name', 'Connect', '--exact');
    log('runtime connecting');
  } catch {
    log('the Connect button was listed but the click did not take; Run all continues anyway');
  }
} else {
  log('runtime already connected');
}
agent('press', 'Control+F9');
log('run all sent; polling for the sentinel');

// 6. poll for the sentinel, and for the ways a Colab session dies
let done = false;
const pollStart = Date.now();
while (Date.now() - pollStart < DEADLINE) {
  const out = agentTry('wait', '--text', SENTINEL);
  if (out !== null) {
    done = true;
    break;
  }
  const text = agentTry('get', 'text', 'body') ?? '';
  if (/Runtime disconnected|reconnect|Sign in to continue|out of memory|quota/i.test(text)) {
    shot('session-died');
    console.error('the Colab session died mid-run — see the screenshot; nothing is written as findings');
    process.exit(1);
  }
}
if (!done) {
  shot('timeout');
  console.error(`no sentinel within ${values.minutes} minutes — the run did not finish`);
  process.exit(1);
}
log('sentinel seen');
const body = agent('get', 'text', 'body');
shot('complete');

// 7. bring the findings home, between the markers the notebook prints
const outDir = path.join('.100x', 'vision', 'colab');
fs.mkdirSync(outDir, { recursive: true });
const marker = /===FILE (.+?)===\n([\s\S]*?)\n===END===/g;
let found = 0;
for (const match of body.matchAll(marker)) {
  // a findings file is a bare name; a raw record carries its path (raw/<slug>/…),
  // and it belongs where the A/B tool reads raw answers, not in colab/
  const nested = match[1].includes('/');
  const target = nested ? path.join('.100x', 'vision', match[1]) : path.join(outDir, match[1]);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${match[2]}\n`);
  found += 1;
  log(`wrote ${target} (${match[2].length} chars)`);
}
if (found === 0) {
  console.error('the sentinel was seen but no findings were read home — check the end-state screenshot');
  process.exit(1);
}
if (!values.keep) {
  try {
    execFileSync('gh', ['gist', 'delete', gistId, '--yes'], { stdio: 'ignore' });
    log('gist deleted');
  } catch {
    log(`(gist kept: ${gistOut.trim()})`);
  }
}
console.log(`\n${found} findings file(s) in ${outDir} — blind them with: node tools/ab_compare.mjs --a <slug-a> --b <slug-b>`);