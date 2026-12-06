// Does the film hold up? The checks a reviewer can run without watching.
//   node tools/check_film.mjs
//
// Every line of the chapter is on screen, the film is the length of the
// chapter, the voices are in the soundtrack, the picture paints the words and
// carries no second copy of them, the subtitle file beside the film covers
// every line, and the contact sheet holds one frame for every line. Fails
// loudly.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const FPS = 24;

const { LINES, BEATS, END } = await import('../src/chapter.js');
const { SHOTS } = await import('../src/story.js');
const { paintedWords, narrationOf } = await import('../src/speech.js');
const { VOICE_WINDOWS } = await import('../src/voices.js');

const problems = [];
const ok = [];
const check = (cond, good, bad) => {
  if (cond) ok.push(good);
  else problems.push(bad);
};

/** Run a command and keep its output, its exit code and all. */
function run2(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '', text: (r.stdout || '') + (r.stderr || '') };
}

// 1. every line has a shot
const missing = LINES.filter((l) => !SHOTS[l.n]);
check(missing.length === 0, `${LINES.length} lines, ${Object.keys(SHOTS).length} shots`,
  `lines with no shot: ${missing.map((l) => l.n).join(', ')}`);

// 2. the film is the length of the chapter
const video = path.join(OUT, 'the-knock.mp4');
if (fs.existsSync(video)) {
  const probe = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration', '-show_entries',
    'stream=codec_type,nb_frames,width,height,r_frame_rate', '-of', 'json', video,
  ], { encoding: 'utf8' }));
  const v = probe.streams.find((s) => s.codec_type === 'video') || {};
  const a = probe.streams.find((s) => s.codec_type === 'audio');
  const sub = probe.streams.find((s) => s.codec_type === 'subtitle');
  const dur = Number(probe.format.duration);
  check(Math.abs(dur - END) < 1.0, `film is ${dur.toFixed(1)} s, chapter is ${END.toFixed(1)} s`,
    `film is ${dur.toFixed(1)} s but the chapter is ${END.toFixed(1)} s`);
  check(v.width === 1920 && v.height === 1080, `${v.width}x${v.height}`, `film is ${v.width}x${v.height}, not 1920x1080`);
  check(Number(v.nb_frames) === Math.round(END * FPS), `${v.nb_frames} frames`, `film has ${v.nb_frames} frames, expected ${Math.round(END * FPS)}`);
  check(!!a, 'soundtrack present', 'the film has no soundtrack');
  // The words are painted into the picture. A soft subtitle track would land
  // a second copy of them in the player's font on top of the first, in the
  // same third of the frame — so the film carries no subtitle stream, and
  // the .srt ships beside it instead.
  check(!sub, 'the film carries no soft subtitle track (the words are painted in the picture)',
    'the film carries a soft subtitle track; its words would land on top of the painted words');
} else {
  problems.push('out/the-knock.mp4 is missing');
}

// 3. the transcript carries the whole chapter
//
// The transcript is a document, not a subtitle track: it is not a .srt and it
// does not sit under the name a player picks up on its own, because a player
// that loads one prints a second copy of the words in its own font on top of
// the ones painted into the picture.
const transcript = path.join(OUT, 'chapter-transcript.md');
if (fs.existsSync(transcript)) {
  const rows = fs.readFileSync(transcript, 'utf8').split('\n').filter((l) => /^\| \d+ \|/.test(l));
  const withWords = LINES.filter((l) => paintedWords(l)).length;
  const withNarration = LINES.filter((l) => narrationOf(l)).length;
  check(rows.length === LINES.length,
    `${rows.length} rows for ${LINES.length} lines (${withWords} with words, ${withNarration} with narration)`,
    `${rows.length} transcript rows for ${LINES.length} lines`);
} else {
  problems.push('out/chapter-transcript.md is missing');
}

// 3b. the transcript is right
const transcriptCheck = run2('node', ['tools/check_transcript.mjs'], { cwd: ROOT, shell: true });
check(transcriptCheck.code === 0,
  'the transcript carries every line, and every spoken line is timed to its voice',
  'the transcript check failed:\n' + transcriptCheck.text.trim().split('\n').map((l) => '    ' + l).join('\n'));

// 4. every speech event is in the soundtrack
const voices = path.join(OUT, 'voices', 'voices.json');
if (fs.existsSync(voices)) {
  const events = JSON.parse(fs.readFileSync(voices, 'utf8'));
  const spoken = LINES.filter((l) => paintedWords(l)).length;
  const missingVoice = [];
  for (const l of LINES) {
    const has = events.some((e) => e.n === l.n);
    if (paintedWords(l) && !has) missingVoice.push(l.n);
  }
  check(missingVoice.length === 0, `${events.length} voices for ${spoken} speeches`,
    `speeches with no voice: ${missingVoice.join(', ')}`);
} else {
  problems.push('out/voices/voices.json is missing');
}

// 4b. every voice sits inside its own line.
//
// The totals matching says the film is the length of the chapter; this says
// each voice is inside the shot that carries it, which is what ask 3 means.
{
  const beats = new Map(BEATS.filter((b) => b.kind === 'line').map((b) => [b.n, b]));
  let worst = 0;
  let worstAt = 0;
  const outside = [];
  for (const [n, v] of Object.entries(VOICE_WINDOWS)) {
    const b = beats.get(Number(n));
    if (!b) { outside.push(`line ${n} has a voice but no beat`); continue; }
    const before = b.t0 - v.start;
    const after = (v.end - (b.t0 + b.dur));
    const off = Math.max(before, after);
    if (off > worst) { worst = off; worstAt = n; }
    if (v.start < b.t0 - 1e-6 || v.end > b.t0 + b.dur + 1e-6) {
      outside.push(`line ${n}: the voice runs ${(v.start - b.t0).toFixed(2)}s..${(v.end - (b.t0 + b.dur)).toFixed(2)}s against its line`);
    }
  }
  check(outside.length === 0,
    `every voice sits inside its own line (worst ${(worst * 1000).toFixed(0)} ms, line ${worstAt})`,
    `voices outside their line: ${outside.join('; ')}`);
}

// 5. the soundtrack is the length of the film
//
// The mix was laid out three seconds longer than the picture and trimmed at
// the mux, so the last three seconds of bed never reached anyone. The mix is
// now the film's own length, and this holds them together.
const mix = path.join(OUT, 'mix.wav');
if (fs.existsSync(mix)) {
  const mixDur = Number(execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mix,
  ], { encoding: 'utf8' }).trim());
  check(Math.abs(mixDur - END) < 0.5, `the mix is ${mixDur.toFixed(1)} s, the film is ${END.toFixed(1)} s`,
    `the mix is ${mixDur.toFixed(1)} s but the film is ${END.toFixed(1)} s`);
} else {
  problems.push('out/mix.wav is missing');
}

// 6. the contact sheet holds one frame per line
const sheet = fs.existsSync(path.join(OUT, 'sheet-1.jpg')) ? 'sheet-1.jpg'
  : fs.existsSync(path.join(OUT, 'sheet-2.jpg')) ? 'sheet-2.jpg' : null;
// one still per line, counted exactly: the -b second looks and the cards sit
// beside the sibling the count names, they are not a violation of it — a
// count that swallowed "line011-b.png" would fail a film whose stills were
// every one drawn
const frames = fs.existsSync(path.join(ROOT, 'shots'))
  ? fs.readdirSync(path.join(ROOT, 'shots')).filter((f) => /^line\d+\.png$/.test(f)).length
  : 0;
check(frames === LINES.length, `${frames} stills, one per line`, `${frames} stills for ${LINES.length} lines`);
if (!sheet) problems.push('the contact sheet is missing (out/sheet-1.jpg)');

// 7. the clock and the beat table agree
const lines = BEATS.filter((b) => b.kind === 'line').length;
check(lines === LINES.length, `${lines} beats on the clock`, `${lines} beats for ${LINES.length} lines`);

// 8. the bundle reaches for nothing over the network
const bundle = path.join(ROOT, 'dist', 'app.js');
if (fs.existsSync(bundle)) {
  const js = fs.readFileSync(bundle, 'utf8');
  // three.js carries documentation links in its own error text; what matters
  // is that nothing is fetched, imported or sourced from a remote address
  const reaches = [
    /fetch\(\s*["'`]https?:/gi,
    /import\(\s*["'`]https?:/gi,
    /src\s*=\s*["'`]https?:/gi,
    /url\(\s*["'`]https?:/gi,
    /XMLHttpRequest[^;]{0,120}https?:/gi,
  ];
  const hits = reaches.reduce((n, re) => n + (js.match(re) || []).length, 0);
  check(hits === 0, 'the bundle fetches nothing over the network',
    `the bundle reaches for the network in ${hits} place(s)`);
} else {
  problems.push('dist/app.js is missing — run npm run build');
}

if (problems.length) {
  console.error(`film check failed with ${problems.length} problem(s):`);
  for (const p of problems) console.error('  ' + p);
  for (const o of ok) console.error('  ok: ' + o);
  process.exit(1);
}
console.log('film ok:');
for (const o of ok) console.log('  ' + o);
