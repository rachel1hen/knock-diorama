// Join a seat's shard findings back into the one file the pass used to write.
//
//   node tools/merge_findings.mjs            # every *-shardN.md pair in .100x/vision
//
// Shards run in parallel jobs, one file per (seat, shard): each still's
// section is carried whole back into a file ordered by still filename, the
// shape a serial pass produced, so a reader (and anything downstream) sees
// one findings file per seat and not four slices.
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.join('.100x', 'vision');
const shards = fs.readdirSync(DIR)
  .filter((f) => /^findings-.+-shard\d+\.md$/.test(f))
  .sort();

const seats = new Map();
for (const file of shards) {
  const seat = file.replace(/^findings-/, '').replace(/-shard\d+\.md$/, '');
  if (!seats.has(seat)) seats.set(seat, []);
  seats.get(seat).push(file);
}

let wrote = 0;
for (const [seat, files] of seats) {
  // the header is the same on every shard of the seat; the sections carry
  // the shard's own stills, and the whole finding is the union, in order
  let header = null;
  const sections = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(DIR, file), 'utf8');
    const [head, ...rest] = text.split(/^## /m);
    header ??= head.trimEnd();
    for (const section of rest) {
      const name = section.split(' (')[0];
      sections.push({ name, body: `## ${section.trimEnd()}` });
    }
  }
  sections.sort((a, b) => a.name.localeCompare(b.name));
  const out = [header ?? '', ...sections.map((s) => s.body)].join('\n\n') + '\n';
  const outPath = path.join(DIR, `findings-${seat}.md`);
  fs.writeFileSync(outPath, out);
  for (const f of files) fs.rmSync(path.join(DIR, f));
  console.log(`${files.length} shards → ${outPath} (${sections.length} stills)`);
  wrote += 1;
}
if (!wrote) console.log('no shard findings to merge');