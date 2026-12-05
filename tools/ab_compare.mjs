#!/usr/bin/env node
// Blind the A/B between the two vision seats, and keep the key apart.
//
//   node tools/ab_compare.mjs --a <raw-slug> --b <raw-slug>
//
// Reads the two runners' raw answers (.100x/vision/raw/<slug>/): the chat seat
// writes one file per (still, question), the decider one per still. It writes:
//   .100x/vision/ab/blinded.md      the two answers side by side, seat A and
//                                   seat B, with no model name anywhere
//   .100x/vision/ab/key.md          which seat is which model, kept apart
//   .100x/vision/ab/agreement.json  where the two seats can be compared
//                                   without eyes: answered / cannot tell /
//                                   error, per still and question
//
// The chat seat's answers are free text and the decider's are closed picks, so
// the machine-comparable part is the status; which answer matches the still is
// the adjudicator's job on the blinded file, and ground truth is the owner's
// eyes. The claude route cannot itself see the stills (proved: it described a
// diorama room as a spreadsheet chart), so it reads the blinded text and never
// the key.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    a: { type: 'string' },
    b: { type: 'string' },
  },
});

if (!values.a || !values.b) {
  console.error('usage: node tools/ab_compare.mjs --a <raw-slug> --b <raw-slug>');
  process.exit(2);
}

const rawRoot = path.join('.100x', 'vision', 'raw');
const dirFor = (name) => {
  const slug = name.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const dir = path.join(rawRoot, slug);
  if (!fs.existsSync(dir)) {
    console.error(`no raw answers for ${name} (looked in ${dir})`);
    process.exit(1);
  }
  return { slug, dir };
};

// one seat's records: still path -> { bytes, answers: [{ question, answer, error }] }
function readSeat(seat) {
  const records = new Map();
  for (const file of fs.readdirSync(seat.dir).sort()) {
    if (!file.endsWith('.json')) continue;
    const record = JSON.parse(fs.readFileSync(path.join(seat.dir, file), 'utf8'));
    const key = record.still ?? path.basename(file).replace(/-q\d+\.json$/, '.png');
    const entry = records.get(key) ?? { path: record.still, bytes: record.bytes, answers: [] };
    entry.answers.push({
      question: record.question ?? '(the whole question set)',
      answer: record.answer ?? record.answers ?? null,
      error: record.error ?? null,
    });
    records.set(key, entry);
  }
  return records;
}

const statusOf = (answer) => {
  if (!answer) return 'error';
  const text = typeof answer === 'string' ? answer : JSON.stringify(answer);
  if (/cannot tell/i.test(text) && text.length < 240) return 'cannot tell';
  return 'answered';
};

const seatA = dirFor(values.a);
const seatB = dirFor(values.b);
const a = readSeat(seatA);
const b = readSeat(seatB);
const stills = [...new Set([...a.keys(), ...b.keys()])].sort();

const abDir = path.join('.100x', 'vision', 'ab');
fs.mkdirSync(abDir, { recursive: true });

const lines = [
  '# The A/B, blinded',
  '',
  'Two models saw the same stills. Their answers sit below as seat A and seat',
  'B — no model names, and an order that means nothing. Which answer matches',
  'the still is the adjudicator\'s call on this file; where they disagree, the',
  'owner looks. The key is in key.md and is deliberately not in this file.',
  '',
];
const agreement = [];
for (const key of stills) {
  lines.push(`## ${key}`);
  for (const [label, entry] of [['A', a.get(key)], ['B', b.get(key)]]) {
    if (!entry) {
      lines.push(`- seat ${label}: (no answers recorded)`);
      continue;
    }
    for (const ans of entry.answers) {
      const text = ans.error
        ? `cannot tell — the model did not answer (${ans.error.slice(0, 120)})`
        : JSON.stringify(ans.answer).slice(0, 700);
      lines.push(`- seat ${label}: ${text}`);
    }
  }
  agreement.push({
    still: key,
    seatA: a.get(key)?.answers.map((x) => statusOf(x.answer ?? x.error)) ?? [],
    seatB: b.get(key)?.answers.map((x) => statusOf(x.answer ?? x.error)) ?? [],
  });
  lines.push('');
}

fs.writeFileSync(path.join(abDir, 'blinded.md'), lines.join('\n'));
fs.writeFileSync(
  path.join(abDir, 'key.md'),
  [
    '# The key',
    '',
    `- seat A is \`${values.a}\` (raw answers: ${path.relative('.', seatA.dir)})`,
    `- seat B is \`${values.b}\` (raw answers: ${path.relative('.', seatB.dir)})`,
    '',
    'Blinded by tools/ab_compare.mjs. Keep this file out of anything the',
    'adjudicator reads. Regenerate the blinding from the same raw answers to',
    're-roll the seat letters.',
    '',
  ].join('\n'),
);
fs.writeFileSync(path.join(abDir, 'agreement.json'), JSON.stringify(agreement, null, 2));

const agreeCount = agreement.filter((s) => JSON.stringify(s.seatA) === JSON.stringify(s.seatB)).length;
console.log(`wrote blinded.md, key.md, agreement.json in ${abDir}`);
console.log(`${agreeCount} of ${agreement.length} stills have the same answer status in both seats — and that is all the machine can say without eyes`);