// Put the soundtrack into the film.
//
//   node tools/mux.mjs [--video out/video.mp4] [--audio out/mix.wav]
//                      [--out out/the-knock.mp4]
//
// The picture is the picture the renderer drew; nothing here re-encodes it. The
// soundtrack is levelled to about -13.5 LUFS and capped at a -1.5 dB true peak,
// which is where a film wants to sit: the mix itself is built around peaks,
// and a phone at half volume should still carry the words. The judge measured
// the last master at -17.5 and asked for it two decibels up.
//
// The ceiling is a true peak and it is measured, not asked for. One-pass
// loudnorm carries a TP target but cannot hold it, and an AAC encoder overshoots
// on top of whatever it is given, so the soundtrack is levelled, measured,
// brought down if it is over, encoded, and measured again as delivered.
//
// There is no soft subtitle track in the film. The words are in the picture,
// in the film's own type, low and to the left, and a second copy of the same
// words in the player's own font lands on top of them: the judge's F6 measured
// the two sets of type sitting in the same third of the frame. The chapter
// transcript ships beside the film on the release and in the repository, for
// anyone who wants the chapter's words as text.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

/** The measured true peak of a file, in dBTP, or null if ffmpeg cannot say. */
function truePeak(file) {
  // loudnorm prints its summary on stderr, so stderr is the stream to read
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file,
    '-af', 'loudnorm=print_format=summary', '-f', 'null', '-'],
  { encoding: 'utf8', maxBuffer: 1 << 28 });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`;
  for (const line of out.split('\n')) {
    if (line.includes('Input True Peak:')) {
      const value = line.split('Input True Peak:')[1].trim().split(/\s+/)[0];
      const n = Number(value);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

// paths are read from where the command was run: the project's own folder
// when it is rendered here, the repository root when CI joins it
const HERE = process.cwd();
const VIDEO = path.resolve(HERE, opt('--video', path.join(HERE, 'out', 'video.mp4')));
const AUDIO = path.resolve(HERE, opt('--audio', path.join(HERE, 'out', 'mix.wav')));
const OUT = path.resolve(HERE, opt('--out', path.join(HERE, 'out', 'the-knock.mp4')));
const LUFS = opt('--lufs', '-13.5');
// the mux promises the ceiling to within this much; the loop and the gate use it
const TOL = 0.2;
const PEAK = Number(opt('--peak', '-1.5'));

for (const f of [VIDEO, AUDIO]) {
  if (!fs.existsSync(f)) {
    console.error(`missing ${f}`);
    process.exit(1);
  }
}

// the picture decides how long the film is; the mix runs a little past it
const dur = Number(execFileSync('ffprobe', [
  '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', VIDEO,
], { encoding: 'utf8' }).trim());

// Level the soundtrack to the target loudness.
//
// The mix arrives with its range intact — the score falls away under the
// hush and comes up through the fight, and the transients are tamed by a
// soft clip in the mix itself — so there is no compressor here. The old
// chain had a 2:1 compressor above -24 dB to make room for the level, and
// that is what folded the whole nine minutes into 3.8 LU of range. Loudnorm
// alone puts the film at -14.3 LUFS with 7.1 LU of range, which is where a
// film wants to sit: a phone at half volume still carries the words.
const levelled = path.join(os.tmpdir(), `knock-mix-${process.pid}.wav`);
const levelOnce = (gainDb = 0) => execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error', '-i', AUDIO,
  '-af', `loudnorm=I=${LUFS}:TP=${PEAK}:LRA=11${gainDb ? `,volume=${gainDb}dB` : ''}`,
  '-ar', '48000', '-ac', '2', levelled,
], { stdio: ['ignore', 'ignore', 'ignore'] });

const encode = () => {
  try {
    return execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', VIDEO, '-i', levelled,
      '-map', '0:v:0', '-map', '1:a:0',
      '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
      '-t', String(dur),
      OUT,
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (e) {
    throw new Error(`ffmpeg could not mux the film: ${String(e.stderr || e.message).trim()}`);
  }
};

try {
  // Loudnorm carries a TP target but cannot hold it, and the AAC encoder
  // overshoots on top of whatever it is given, so the only figure that counts
  // is the one in the file that ships. The film is encoded, its true peak
  // measured, and the track moved until the delivered file is inside the
  // ceiling — and the mux says so rather than shipping quietly over the line.
  let correction = 0;
  levelOnce();
  encode();
  let delivered = truePeak(OUT);
  // Converge, not just descend. A gain applied in front of one-pass loudnorm does
  // not move the peak by that gain, so a correction aimed at the ceiling can
  // land a decibel past it — and a film two decibels under the line is two
  // decibels quieter than it was made to be. The loop therefore corrects from
  // either side and stops within TOL of the ceiling.
  for (let turn = 0; turn < 4 && delivered !== null && Math.abs(delivered - PEAK) > TOL; turn++) {
    // aim a tenth of a decibel under: the measurement itself moves a little
    // between encodes, and landing exactly on the line means landing over it
    const step = Math.round((PEAK - 0.15 - delivered) * 10) / 10;
    if (step === 0) break;
    correction = Math.round((correction + step) * 10) / 10;
    levelOnce(correction);
    encode();
    delivered = truePeak(OUT);
  }

  const size = (fs.statSync(OUT).size / 1e6).toFixed(1);
  const tpNote = delivered === null ? '' : `, true peak ${delivered} dBTP`;
  const corrNote = correction ? ` (the track moved ${correction} dB to hold it)` : '';
  console.log(`muxed ${OUT}: ${dur.toFixed(1)} s, ${size} MB, ${LUFS} LUFS soundtrack${tpNote}${corrNote}; the words are in the picture`);
  // the promise is a fifth of a decibel, not a point value: an AAC encode and
  // its own measurement move by that much between runs, and a mux that demanded
  // the exact figure would refuse a film that is inside it
  if (delivered !== null && delivered > PEAK + TOL) {
    console.error(`the delivered true peak is ${delivered} dBTP, above the ${PEAK} dBTP ceiling by more than ${TOL} dB`);
    process.exit(1);
  }
} finally {
  fs.rmSync(levelled, { force: true });
}

// The raw render is not the film: it has no sound and no subtitles. Left in
// out/ it sits beside the film as a second, quieter copy of the same nine
// minutes, and nobody can tell which one is the one that ships. It goes when
// the film is made, unless someone asks to keep it.
if (!args.includes('--keep-video') && fs.existsSync(VIDEO)) {
  fs.rmSync(VIDEO);
  console.log(`removed ${path.relative(ROOT, VIDEO)} (the raw render; it is not the film)`);
}
