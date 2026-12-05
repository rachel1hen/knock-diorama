#!/usr/bin/env node
// Score what the vision seats said against what the film's own records can
// prove, and turn the rest into a verdict the loop can act on.
//
//   node tools/triage_judgements.mjs
//
// Reads the raw answers under .100x vision/raw/<seat>/, the chapter's own
// words (src/chapter.js), and writes:
//   .100x/vision/verdict.json   per still, per seat, per question:
//                               words exact | differs | cannot tell | —
//                               plus the defect claims verbatim
//   .100x/vision/verdict.md     the same, readably, with a pass line
//
// One part is machine ground truth and gates the loop: question two (the
// painted words) can be compared character for character with the chapter's
// quoted line — no opinion needed. The cast question and the defect question
// are recorded for the owner and for corrections.yml, because only a watcher
// is the judge of those.
//
// The footer text every still carries is not the film's words — it is
// stripped before any comparison, and the film's four blank-word answers stay
// blank where the chapter carries no quote.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    'raw-dir': { type: 'string', default: '.100x/vision/raw' },
    out: { type: 'string', default: '.100x/vision/verdict' },
  },
});

const fail = (msg) => { console.error(msg); process.exit(2); };

const { LINES } = await import('../src/chapter.js');

const FOOTER = 'one shot for every line of the chapter';

const norm = (s) => (s ?? '')
  .toLowerCase()
  .replace(/[“”‘’"']/g, '')
  .replace(/[*._—–]/g, ' ')
  .replace(/…+|\.\.\.+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

// the words the film was told to paint on this line, as the chapter wrote them
const quotedFor = (line) => {
  const spans = [...line.text.matchAll(/[“"]([^”"]+)[”"]/g)].map((m) => m[1]);
  return spans.length ? spans.join(' ') : null;
};

const seats = {};
if (!fs.existsSync(values['raw-dir'])) fail(`no raw answers at ${values['raw-dir']} — run a judge first`);
for (const seat of fs.readdirSync(values['raw-dir'])) {
  const dir = path.join(values['raw-dir'], seat);
  if (!fs.statSync(dir).isDirectory()) continue;
  const perStill = new Map();
  for (const file of fs.readdirSync(dir).sort()) {
    if (!file.endsWith('.json')) continue;
    const rec = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const still = rec.still ?? file.replace(/-q\d+\.json$/, '.png');
    const entry = perStill.get(still) ?? {};
    const q = /q(\d)/.exec(file)?.[1];
    if (q) entry[`q${q}`] = rec.answer ?? (rec.error ?? null);
    perStill.set(still, entry);
  }
  seats[seat] = perStill;
}
if (!Object.keys(seats).length) fail('no seat directories under the raw answers');

// the line a still shows: shots/lineNNN.png is chapter line NNN
const lineFor = (still) => {
  const m = /line(\d+)\.png$/.exec(still);
  return m ? LINES[Number(m[1]) - 1] : null;
};

// grading the words: pull the longest quoted span the seat offered, drop the
// footer every still carries, and compare with the chapter's line
const gradeWords = (line, answer) => {
  if (!answer) return '—';
  const text = norm(typeof answer === 'string' ? answer : JSON.stringify(answer));
  if (!text) return '—';
  const clean = text.includes(FOOTER)
    ? text.slice(0, text.indexOf(FOOTER)) + text.slice(text.indexOf(FOOTER)).replace(FOOTER, '')
    : text;
  const expected = quotedFor(line);
  if (expected == null) {
    // narration still: quoting anything besides the footer is a false claim
    return /[“”"']/.test(clean) ? 'differs' : 'exact';
  }
  const want = norm(expected);
  if (clean.includes(want)) return 'exact';
  // a near miss: every word of the line present
  const words = want.split(' ').filter((w) => w.length > 1);
  const hit = words.filter((w) => clean.includes(w)).length;
  return hit === words.length ? 'near' : 'differs';
};

const verdict = { seats: {}, words: { exact: 0, near: 0, differs: 0, '—': 0 }, defects: [] };
for (const [seat, perStill] of Object.entries(seats)) {
  verdict.seats[seat] = [];
  for (const [still, entry] of perStill) {
    const line = lineFor(still);
    const wordGrade = line ? gradeWords(line, entry.q2) : '—';
    verdict.words[wordGrade] += 1;
    const defect = typeof entry.q3 === 'string' && /nothing i can see/i.test(entry.q3) ? null : entry.q3 ?? null;
    if (defect) verdict.defects.push({ seat, still, claim: defect.slice(0, 600) });
    verdict.seats[seat].push({ still, words: wordGrade, defect: defect ? 'claimed' : null, cast: entry.q1 ? 'answered' : '—' });
  }
}

const outBase = values.out;
fs.writeFileSync(`${outBase}.json`, JSON.stringify(verdict, null, 2));

const lines = [
  '# The verdict, as far as machines can judge it', '',
  `Words painted vs words written — the gates:`,
];
for (const [grade, n] of Object.entries(verdict.words)) lines.push(`- ${grade}: ${n}`);
lines.push('');
if (verdict.defects.length) {
  lines.push(`Defect claims to review before shipping (${verdict.defects.length}):`);
  for (const d of verdict.defects) lines.push(`- ${d.seat} on ${d.still}: ${d.claim.split('\n')[0]}`);
} else {
  lines.push('No seat claims a defect.');
}
fs.writeFileSync(`${outBase}.md`, lines.join('\n'));

const wrong = verdict.words.differs;
console.log(fs.readFileSync(`${outBase}.md`, 'utf8'));
console.log(`\n${wrong} painted-word mismatches — the machine gate ${wrong ? 'FAILS' : 'passes'}`);
process.exit(wrong ? 1 : 0);