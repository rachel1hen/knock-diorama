#!/usr/bin/env node
// Put the film's stills in front of a vision model, and write what it said
// where triage applies.
//
//   node tools/vision_judge.mjs --pass owed --model molmo3:8b
//
// Flags:
//   --pass owed|full|smoke   which stills (default owed)
//   --model <name>           the model tag (required)
//   --host <url>             the server (default http://127.0.0.1:11434)
//   --out <path>             findings file (default .100x/vision/findings-<model>.md)
//   --timeout <s>            per call (default 1800; a GPU lane answers in
//                            seconds, a CPU-only lane can take minutes)
//   --seed <n>               the seed the model answers at (default 42)
//   --stills <a,b>           explicit stills, bypassing the pass
//   --shard <i>/<n>          this pass's fraction of the stills, by sorted
//                            filename, so several runners can judge one seat
//
// Environment:
//   KNOCK_VISION_CONCURRENCY   calls in flight against the one loaded model
//                              (default 1, which is the historical pass: one
//                              call at a time). A box bakes one, maybe two
//                              calls of a 12B in its 16 GB — depth is the
//                              pool's, the batch is the server's problem.
//   KNOCK_VISION_TRANSPORT     ollama (default, /api/chat) or llamacpp
//                              (llama-server, /v1/chat/completions, base64
//                              image in the message content)
//
// The same four questions per still, the same honesty rules: a model that
// cannot see the thing answers "cannot tell" and is recorded unanswered; a
// call that fails because the server is gone stops the pass — a pass that
// carried on would write findings for frames nobody saw.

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
    shard: { type: 'string' },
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

// how many calls the pass keeps in flight, and which server shape it speaks.
// Both default to the historical pass: one call at a time, through Ollama.
const CONCURRENCY = Math.max(1, Number(process.env.KNOCK_VISION_CONCURRENCY ?? '1') || 1);
const TRANSPORT = (process.env.KNOCK_VISION_TRANSPORT ?? 'ollama').toLowerCase();
if (TRANSPORT !== 'ollama' && TRANSPORT !== 'llamacpp') {
  console.error(`KNOCK_VISION_TRANSPORT is ${TRANSPORT}: ollama or llamacpp`);
  process.exit(2);
}

// this pass's fraction of the stills, so a seat's shards run in parallel: the
// sorted list split by index modulo, the same split every runner computes
// from the same files
const shardSpec = values.shard ?? '';
let shardOf = null;
if (shardSpec) {
  const parts = shardSpec.split('/').map(Number);
  const [i, n] = parts;
  if (parts.length !== 2 || !Number.isInteger(i) || !Number.isInteger(n) || n < 1 || i < 0 || i >= n) {
    console.error(`bad --shard ${shardSpec}: want <i>/<n>, zero-based, 0 <= i < n`);
    process.exit(2);
  }
  shardOf = parts;
}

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
let files = values.stills ? values.stills.split(',').map((s) => s.trim()) : PASSES[values.pass];
if (!files) {
  console.error(`no such pass: ${passName} (owed, full, smoke)`);
  process.exit(2);
}
if (shardOf) {
  const [i, n] = shardOf;
  files = files.slice().sort().filter((_, idx) => idx % n === i);
}

const rawDir = path.join('.100x', 'vision', 'raw', slug);
const outPath = values.out ?? path.join('.100x', 'vision', `findings-${slug}.md`);
fs.mkdirSync(rawDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

// the server is up and the model is here, before a single frame is sent: a
// missing model found halfway through the pass is a pass nobody can trust
async function preflight() {
  if (TRANSPORT === 'llamacpp') {
    // llama-server is an OpenAI-shaped server: /v1/models is both its health
    // check and its roster of what it loaded
    const models = await fetch(`${host}/v1/models`);
    if (!models.ok) throw new Error(`the server at ${host} answered ${models.status} on /v1/models`);
    const { data } = await models.json();
    const have = (data ?? []).map((m) => m.id);
    if (!have.length) {
      throw new Error(`no model is loaded at ${host}: start llama-server with a model`);
    }
    if (!have.some((id) => id === model || id.includes(model.split(':')[0]))) {
      throw new Error(`the model ${model} is not the one loaded at ${host} (${have.join(', ')})`);
    }
    return;
  }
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
  // the two server shapes: Ollama's own /api/chat takes the image beside the
  // text, llama-server the OpenAI-shaped message content array with a base64
  // data URL. Both answer to the same questions and the same seed.
  const [url, body, read] = TRANSPORT === 'llamacpp'
    ? [`${host}/v1/chat/completions`, {
      model,
      stream: false,
      messages: [{ role: 'user', content: [
        { type: 'text', text: question },
        { type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } },
      ] }],
      temperature: 0,
      seed,
      max_tokens: 2048,
    }, (json) => json.choices?.[0]?.message?.content?.trim() ?? '']
    : [`${host}/api/chat`, {
      model,
      stream: false,
      messages: [{ role: 'user', content: question, images: [b64] }],
      options: { temperature: 0, seed, num_ctx: 8192 },
    }, (json) => json.message?.content?.trim() ?? ''];
  const response = await postJson(url, body, timeoutMs);
  return { answer: read(response), elapsedMs: Date.now() - started };
}

// A TypeError from fetch loses its cause in the message; the cause is the
// thing that says why (refused, reset, terminated).
const why = (error) => [String(error), String(error?.cause ?? '')].join(' | ');

// the shapes a dead server takes on the wire: refused, reset, terminated,
// and the hang-up — a connected socket destroyed without an answer, which a
// seat that died mid-call leaves behind. All four say the same thing.
const GONE = /fetch failed|ECONNREFUSED|ECONNRESET|terminated|socket hang up|EPIPE|socket closed/i;

// One retry on a transport error, five seconds later, and it is written down.
// The server on this machine has restarted underfoot once already (an
// auto-update); a single pause is not a retry loop that could hide a pass
// nobody saw.
async function askAgain(still, b64, question) {
  try {
    return await ask(still, b64, question);
  } catch (error) {
    if (!GONE.test(why(error))) throw error;
    console.error(`  ${still}: the transport failed (${why(error).slice(0, 140)}) — retrying once in 5 s`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
    return ask(still, b64, question);
  }
}

const fmt = (ms) => (ms >= 60000 ? `${(ms / 60000).toFixed(1)} min` : `${(ms / 1000).toFixed(1)} s`);

await preflight();
console.log(`${model} at ${host}${TRANSPORT === 'llamacpp' ? ' (llama-server)' : ''} — pass ${passName}${shardOf ? ` (shard ${shardOf[0] + 1}/${shardOf[1]})` : ''}, ${files.length} stills, timeout ${values.timeout}s, ${CONCURRENCY} call(s) in flight`);

// every still is read once, up front: a missing file still stops the pass
// before a single call is sent, and the pool works from memory rather than
// racing the disk
const entries = [];
const tasks = [];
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
  const entry = { file, stillPath, bytes, answers: [] };
  entries.push(entry);
  for (let q = 0; q < QUESTIONS.length; q += 1) {
    tasks.push({ entry, q, b64, question: QUESTIONS[q] });
  }
}

const writeRaw = (task, extra) => {
  const recordPath = path.join(rawDir, `${path.basename(task.entry.file, '.png')}-q${task.q + 1}.json`);
  fs.writeFileSync(recordPath, JSON.stringify({
    model, still: task.entry.stillPath, bytes: task.entry.bytes,
    question: task.question, ...extra,
  }, null, 2));
};

// the pool: N workers take (still, question) calls off the front of the list
// and file each answer in its question slot, so findings assemble in the
// pass's order however the calls completed. One worker is the historical
// pass, call by call. A dead server stops every worker — the pass writes
// nothing for frames nobody saw, the same promise it always made.
let next = 0;
let dead = null;
async function callWorker() {
  while (next < tasks.length && !dead) {
    const task = tasks[next];
    next += 1;
    try {
      const record = await askAgain(task.entry.stillPath, task.b64, task.question);
      writeRaw(task, record);
      task.entry.answers[task.q] = record;
      console.log(`  ${task.entry.file} q${task.q + 1}: answered in ${fmt(record.elapsedMs)}`);
    } catch (error) {
      const gone = GONE.test(why(error));
      writeRaw(task, { error: why(error) });
      if (gone) {
        dead = `the server stopped answering mid-pass at ${task.entry.stillPath} (${why(error).slice(0, 140)}) — stopping, no findings written for what was not seen`;
        return;
      }
      console.error(`  ${task.entry.file} q${task.q + 1}: unanswered (${why(error).slice(0, 120)})`);
      task.entry.answers[task.q] = { question: task.question, answer: null, error: why(error) };
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, callWorker));
if (dead) {
  console.error(dead);
  process.exit(1);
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
  `Reviewer: ${model} through ${TRANSPORT === 'llamacpp' ? 'llama-server' : 'Ollama'} at ${host},`,
  `seed ${seed}, ${CONCURRENCY > 1 ? `up to ${CONCURRENCY} calls in flight` : 'one still at a time'}${shardOf ? `, shard ${shardOf[0] + 1} of ${shardOf[1]}` : ''},`,
  'the four questions below and nothing else — no source, no sheets, no',
  'measurements, no other still in front of it. Where it says "cannot tell"',
  'that word is kept as the answer. Raw answers:',
  `.100x/vision/raw/${slug}/, one file per (still, question).`,
  '',
  'The questions:',
  ...QUESTIONS.map((q, i) => `${i + 1}. ${q}`),
  '',
  `Pass ${passName}${shardOf ? ` (shard ${shardOf[0] + 1}/${shardOf[1]})` : ''}: ${entries.length} stills.`,
  '',
];
for (const entry of entries) {
  lines.push(`## ${entry.stillPath} (${entry.bytes} bytes)`);
  for (let q = 0; q < QUESTIONS.length; q += 1) {
    const a = entry.answers[q];
    lines.push(`- ${a?.answer ?? `cannot tell — the model did not answer (${a?.error ?? 'no answer'})`}`);
  }
  lines.push('');
}
fs.writeFileSync(outPath, lines.join('\n'));
console.log(`wrote ${outPath}`);