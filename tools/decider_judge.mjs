#!/usr/bin/env node
// The same stills, put to a decision model: pplx-decider-flash answers typed
// questions with calibrated probabilities instead of describing what it saw.
// The questions are closed on purpose — it can only pick, not narrate, so it
// cannot invent a figure it did not see.
//
//   node tools/decider_judge.mjs --pass smoke --model pplx-decider-flash:4b
//
// Same flags as tools/vision_judge.mjs: --pass owed|full|smoke, --host, --out,
// --timeout, --seed, --stills. The endpoint is Ollama's /v1/systemone, not
// /api/chat: a decision model takes a state and named questions and answers
// them in one pass.
//
// Motion is not asked. A still cannot show it, so the unanswered entry is
// written by the runner rather than pretended about.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    pass: { type: 'string', default: 'owed' },
    model: { type: 'string', default: 'pplx-decider-flash:4b' },
    host: { type: 'string', default: 'http://127.0.0.1:11434' },
    out: { type: 'string' },
    timeout: { type: 'string', default: '1800' },
    seed: { type: 'string', default: '42' },
    stills: { type: 'string' },
  },
});

const model = values.model;
const host = values.host.replace(/\/$/, '');
const timeoutMs = Number(values.timeout) * 1000;
const seed = Number(values.seed);
const slug = model.replace(/[^a-zA-Z0-9._-]+/g, '-');

// The typed questions, one set per still. Every choice list is closed and
// names the film's own cast, so an answer outside the cast is impossible by
// construction.
const QUESTIONS = {
  who_in_frame: {
    type: 'choice',
    instructions: 'Look at this still from a short animated film. Which set of people is in the frame?',
    criteria: {
      mother_alone: "only Chen Ping's mother, in grey, near the door",
      mother_baldhead: "the mother and Bald Head (the largest man, bare arms)",
      mother_and_five: 'the mother, Bald Head and the four men who came in with him',
      neighbours: 'the three neighbours in the doorway beyond the room (red cardigan, brown coat, grey coat)',
      mother_and_son: "the mother and Chen Ping (thin, blue shirt)",
      nobody: 'an empty room or corridor, with no people in it',
    },
  },
  words_in_frame: {
    type: 'choice',
    instructions: 'The film paints its dialogue as words low in the picture. What is true of the painted words in this still?',
    criteria: {
      readable: 'the painted words are in the frame and can be read',
      present_too_small: 'there are painted words in the frame but too small or indistinct to read',
      none: 'there are no painted words in this frame',
    },
  },
  name_above_words: {
    type: 'choice',
    instructions: "The film paints the speaker's name in letterspaced small caps above the words. Whose name is painted in this still?",
    criteria: {
      none: 'no painted name, or no painted words to attach it to',
      chen_pings_mother: "Chen Ping's mother",
      bald_head: 'Bald Head',
      chen_ping: 'Chen Ping',
      a_neighbour: 'one of the neighbours',
    },
  },
  unfinished: {
    type: 'noul',
    instructions: 'Does anything in this frame look unfinished or wrong: a figure in an impossible place, a word cut off, part of the picture missing, a black or empty frame?',
    criteria: { true: 'something looks unfinished or wrong', false: 'nothing looks unfinished or wrong' },
  },
};

// Motion is not asked: one still cannot show it.
const MOTION_NOTE = 'motion: not asked — a single still cannot show it, so no model answer is recorded';

// The end card's still is named by the clock (t<centiseconds in>), the same
// rule the stills tools write with, so a pass can never name a still from a
// build the film has moved past.
const { BEATS } = await import('../src/chapter.js');
const END_CARD = `t${String(Math.round(BEATS.filter((b) => b.kind === 'card').pop().t0 * 100)).padStart(6, '0')}.png`;

const PASSES = {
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

const why = (error) => [String(error), String(error?.cause ?? '')].join(' | ');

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

async function ask(still, b64) {
  const started = Date.now();
  const body = await postJson(
    `${host}/v1/systemone`,
    { model, images: [b64], questions: QUESTIONS, options: { seed } },
    timeoutMs,
  );
  return { answers: body.answers ?? {}, elapsedMs: Date.now() - started };
}

async function askAgain(still, b64) {
  try {
    return await ask(still, b64);
  } catch (error) {
    if (!/fetch failed|ECONNREFUSED|ECONNRESET|terminated/i.test(why(error))) throw error;
    console.error(`  ${still}: the transport failed (${why(error).slice(0, 140)}) — retrying once in 5 s`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
    return ask(still, b64);
  }
}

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
  const entry = { file, stillPath, bytes, answers: null };
  entries.push(entry);

  try {
    entry.answers = await askAgain(stillPath, b64);
    const recordPath = path.join(rawDir, `${path.basename(file, '.png')}.json`);
    fs.writeFileSync(recordPath, JSON.stringify({ model, still: stillPath, bytes, ...entry.answers }, null, 2));
    console.log(`  ${file}: answered in ${(entry.answers.elapsedMs / 1000).toFixed(1)} s`);
  } catch (error) {
    const gone = /fetch failed|ECONNREFUSED|ECONNRESET|terminated/i.test(why(error));
    const recordPath = path.join(rawDir, `${path.basename(file, '.png')}.json`);
    fs.writeFileSync(recordPath, JSON.stringify({ model, still: stillPath, bytes, error: why(error) }, null, 2));
    if (gone) {
      console.error(`the Ollama server stopped answering mid-pass at ${stillPath} (${why(error).slice(0, 140)}) — stopping, no findings written for what was not seen`);
      process.exit(1);
    }
    console.error(`  ${file}: unanswered (${why(error).slice(0, 120)})`);
    entry.answers = { error: why(error), elapsedMs: 0 };
  }
}

for (const entry of entries) {
  const now = fs.statSync(entry.stillPath).size;
  if (now !== entry.bytes) {
    console.error(`${entry.stillPath} changed size during the pass (${entry.bytes} then ${now}) — stopping`);
    process.exit(1);
  }
}

const fmtAnswer = (name, a) => {
  if (!a || a.error) return `- ${name}: cannot tell — the model did not answer (${a?.error ?? 'no answer'})`;
  const pick = a.choice ?? (a.noul !== undefined ? (a.noul > 0.5 ? 'yes' : 'no') : `score ${a.score}`);
  const probs = a.probabilities
    ? Object.entries(a.probabilities)
        .map(([k, v]) => `${k} ${(Number(v) * 100).toFixed(1)}%`)
        .join(', ')
    : '';
  const conf = a.confidence !== undefined ? ` (confidence ${(Number(a.confidence) * 100).toFixed(1)}%)` : '';
  return `- ${name}: **${pick}**${conf}${probs ? ` — ${probs}` : ''}`;
};

const lines = [
  `# Findings — decision-model pass, ${model}`,
  '',
  `Reviewer: ${model} through Ollama at ${host}, seed ${seed}, the typed`,
  'questions below, one still at a time and nothing else. It answers by',
  'picking from closed lists with calibrated probabilities — it cannot',
  'describe, so it cannot invent. Raw answers:',
  `.100x/vision/raw/${slug}/, one file per still.`,
  '',
  'The questions:',
  ...Object.entries(QUESTIONS).map(([name, q]) => `- ${name} (${q.type}): ${q.instructions}`),
  '',
  MOTION_NOTE,
  '',
  `Pass ${passName}: ${entries.length} stills.`,
  '',
];
for (const entry of entries) {
  lines.push(`## ${entry.stillPath} (${entry.bytes} bytes)`);
  const answers = entry.answers?.answers ?? entry.answers ?? {};
  for (const name of Object.keys(QUESTIONS)) {
    lines.push(fmtAnswer(name, answers[name]));
  }
  if (entry.answers?.error) lines.push(fmtAnswer('who_in_frame', { error: entry.answers.error }));
  lines.push('');
}
fs.writeFileSync(outPath, lines.join('\n'));
console.log(`wrote ${outPath}`);