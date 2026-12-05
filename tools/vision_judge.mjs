#!/usr/bin/env node
// Put the film's stills in front of a vision model through Ollama, and write
// what it said where triage applies.
//
//   node tools/vision_judge.mjs --pass owed --model molmo3:8b
//
// Flags:
//   --pass owed|full|smoke   which stills (default owed)
//   --model <name>           the Ollama model tag (required)
//   --host <url>             the Ollama server (default http://127.0.0.1:11434)
//   --out <path>             findings file (default .100x/vision/findings-<model>.md)
//   --timeout <s>            per call (default 1800; a GPU lane answers in
//                            seconds, a CPU-only lane can take minutes)
//   --seed <n>               the seed the model answers at (default 42)
//   --stills <a,b>           explicit stills, bypassing the pass
//
// One still at a time, the same four questions each time. A model that cannot
// see the thing answers "cannot tell" and is recorded as unanswered; a call
// that fails because the server is gone stops the run — a pass that carried on
// would write findings for frames nobody saw.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    pass: { type: 'string', default: 'owed' },
    model: { type: 'string' },
    host: { type: 'string', default: 'http://127.0.0.1:11434' },
    out: { type: 'string' },
    timeout: { type: 'string', default: '1800' },
    seed: { type: 'string', default: '42' },
    stills: { type: 'string' },
  },
});

const model = values.model;
if (!model) {
  console.error('no model given: --model <tag>');
  process.exit(2);
}
const host = values.host.replace(/\/$/, '');
const timeoutMs = Number(values.timeout) * 1000;
const seed = Number(values.seed);
const slug = model.replace(/[^a-zA-Z0-9._-]+/g, '-');

const QUESTIONS = [
  'Look at this still from a short animated film. List every person you can see in the frame, and say where each one stands (left, right, centre, near the door, in the doorway beyond the room). If you cannot tell a figure from the furniture, say so — do not guess.',
  'The film paints its dialogue as words in the picture. Where are the painted words in this still, and can you read them? Quote exactly what they say. If the words are too small or too unclear to read, say cannot tell — do not invent words.',
  'Is anything in this frame unfinished or wrong: a figure in an impossible place, a word cut off, part of the picture missing, a black or empty frame? Answer with what you see, or nothing I can see.',
  'What is happening in this frame? A single still cannot show movement — if answering needs something this one frame does not show, say cannot tell.',
];

// The end card's still is named by the clock, not by a remembered filename:
// t<centiseconds into the film>, the rule the stills tools write with, so a
// pass can never name a still from a build the film has moved past. (The
// first t005425.png in the tree came from a 54-second edit.)
const { BEATS } = await import('../src/chapter.js');
const cardBeat = BEATS.filter((b) => b.kind === 'card').pop();
const END_CARD = `t${String(Math.round(cardBeat.t0 * 100)).padStart(6, '0')}.png`;

const PASSES = {
  // the film run's owed work: the second visual pass over lines 44-71 and the end card.
  owed: [...Array.from({ length: 28 }, (_, i) => `line${String(44 + i).padStart(3, '0')}.png`), END_CARD],
  smoke: ['line011.png'],
  full: [...Array.from({ length: 71 }, (_, i) => `line${String(i + 1).padStart(3, '0')}.png`)],
};

const passName = values.stills ? 'explicit' : values.pass;
const files = values.stills ? values.stills.split(',').map((s) => s.trim()) : PASSES[values.pass];
if (!files) {
  console.error(`no such pass: ${passName} (owed, full, smoke)`);
  process.exit(2);
}

const rawDir = path.join('.100x', 'vision', 'raw', slug);
const outPath = values.out ?? path.join('.100x', 'vision', `findings-${slug}.md`);
fs.mkdirSync(rawDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

// the server is up and the model is here, before a single frame is sent: a
// missing model found halfway through the pass is a pass nobody can trust
async function preflight() {
  const version = await fetch(`${host}/api/version`);
  if (!version.ok) throw new Error(`the server at ${host} answered ${version.status}`);
  const tags = await fetch(`${host}/api/tags`);
  if (!tags.ok) throw new Error(`the server at ${host} answered ${tags.status} on /api/tags`);
  const { models } = await tags.json();
  const have = (models ?? []).map((m) => m.name);
  if (!have.some((name) => name === model || name.startsWith(`${model}:`))) {
    throw new Error(`the model ${model} is not here. Pull it first (ollama pull ${model}).`);
  }
}

// node:http, not fetch: node's fetch kills a call whose response headers take
// more than 300 s, and a cold model on a CPU-only machine takes longer than
// that to answer its first still. The timeout here is the one the caller set.
import http from 'node:http';

async function postJson(url, body, timeoutMs_) {
  const target = new URL(url);
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: target.hostname,
        port: target.port,
        path: target.pathname,
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) },
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if (response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(`answered ${response.statusCode}: ${text.slice(0, 200)}`));
            return;
          }
          try {
            resolve(JSON.parse(text));
          } catch (error) {
            reject(new Error(`the answer was not JSON: ${text.slice(0, 200)} (${why(error)})`));
          }
        });
      },
    );
    request.setTimeout(timeoutMs_, () => request.destroy(new Error(`no answer within ${timeoutMs_ / 1000} s`)));
    request.on('error', reject);
    request.end(payload);
  });
}

async function ask(still, b64, question) {
  const started = Date.now();
  const body = await postJson(
    `${host}/api/chat`,
    {
      model,
      stream: false,
      messages: [{ role: 'user', content: question, images: [b64] }],
      options: { temperature: 0, seed, num_ctx: 8192 },
    },
    timeoutMs,
  );
  return { answer: body.message?.content?.trim() ?? '', elapsedMs: Date.now() - started };
}

// A TypeError from fetch loses its cause in the message; the cause is the
// thing that says why (refused, reset, terminated).
const why = (error) => [String(error), String(error?.cause ?? '')].join(' | ');

// One retry on a transport error, five seconds later, and it is written down.
// The server on this machine has restarted underfoot once already (an
// auto-update); a single pause is not a retry loop that could hide a pass
// nobody saw.
async function askAgain(still, b64, question) {
  try {
    return await ask(still, b64, question);
  } catch (error) {
    if (!/fetch failed|ECONNREFUSED|ECONNRESET|terminated/i.test(why(error))) throw error;
    console.error(`  ${still}: the transport failed (${why(error).slice(0, 140)}) — retrying once in 5 s`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
    return ask(still, b64, question);
  }
}

const fmt = (ms) => (ms >= 60000 ? `${(ms / 60000).toFixed(1)} min` : `${(ms / 1000).toFixed(1)} s`);

await preflight();
console.log(`${model} at ${host} — pass ${passName}, ${files.length} stills, timeout ${values.timeout}s`);

const entries = [];
for (const file of files) {
  // a still named under a folder (a planted copy in .100x/vision/work/) is
  // taken as the path it is; a bare name is the film's own still
  const stillPath = file.includes('/') ? file : path.join('shots', file);
  let bytes;
  try {
    bytes = fs.statSync(stillPath).size;
  } catch {
    console.error(`the still ${stillPath} is not on disk — stopping`);
    process.exit(1);
  }
  const b64 = fs.readFileSync(stillPath).toString('base64');
  const perStill = { file, stillPath, bytes, answers: [] };
  entries.push(perStill);

  for (let q = 0; q < QUESTIONS.length; q += 1) {
    let record;
    try {
      record = { question: QUESTIONS[q], ...(await askAgain(stillPath, b64, QUESTIONS[q])) };
    } catch (error) {
      const gone = /fetch failed|ECONNREFUSED|ECONNRESET|terminated/i.test(why(error));
      const recordPath = path.join(rawDir, `${path.basename(file, '.png')}-q${q + 1}.json`);
      fs.writeFileSync(recordPath, JSON.stringify({ model, still: stillPath, bytes, question: QUESTIONS[q], error: why(error) }, null, 2));
      if (gone) {
        console.error(`the Ollama server stopped answering mid-pass at ${stillPath} (${why(error).slice(0, 140)}) — stopping, no findings written for what was not seen`);
        process.exit(1);
      }
      console.error(`  ${file} q${q + 1}: unanswered (${why(error).slice(0, 120)})`);
      perStill.answers.push({ question: QUESTIONS[q], answer: null, error: why(error) });
      continue;
    }
    const recordPath = path.join(rawDir, `${path.basename(file, '.png')}-q${q + 1}.json`);
    fs.writeFileSync(recordPath, JSON.stringify({ model, still: stillPath, bytes, question: QUESTIONS[q], ...record }, null, 2));
    perStill.answers.push(record);
    console.log(`  ${file} q${q + 1}: answered in ${fmt(record.elapsedMs)}`);
  }
}

// every finding names a still that exists, with the bytes recorded at read
// time — a finding with no still behind it is a false pass
for (const entry of entries) {
  const now = fs.statSync(entry.stillPath).size;
  if (now !== entry.bytes) {
    console.error(`${entry.stillPath} changed size during the pass (${entry.bytes} then ${now}) — stopping`);
    process.exit(1);
  }
}

const lines = [
  `# Findings — vision pass, ${model}`,
  '',
  `Reviewer: ${model} through Ollama at ${host}, seed ${seed}, one still at a`,
  'time, the four questions below and nothing else — no source, no sheets, no',
  'measurements, no other still in front of it. Where it says "cannot tell"',
  'that word is kept as the answer. Raw answers:',
  `.100x/vision/raw/${slug}/, one file per (still, question).`,
  '',
  'The questions:',
  ...QUESTIONS.map((q, i) => `${i + 1}. ${q}`),
  '',
  `Pass ${passName}: ${entries.length} stills.`,
  '',
];
for (const entry of entries) {
  lines.push(`## ${entry.stillPath} (${entry.bytes} bytes)`);
  for (const a of entry.answers) {
    lines.push(`- ${a.answer ?? `cannot tell — the model did not answer (${a.error ?? 'no answer'})`}`);
  }
  lines.push('');
}
fs.writeFileSync(outPath, lines.join('\n'));
console.log(`wrote ${outPath}`);