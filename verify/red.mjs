// Seed one defect per property and keep the failing run.
//
//   node verify/red.mjs            every twin
//   node verify/red.mjs <id>       one twin (the CI matrix runs them this way,
//                                  each twin beside the property it kills)
//
// A check that has never failed proves nothing, so each property gets a
// throwaway copy of the code with one flaw in it, and the check has to catch
// it. The output of each failing run is kept in verify/red/<id>.txt.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RED = path.join(ROOT, 'verify', 'red');
fs.mkdirSync(RED, { recursive: true });

const copy = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
};

/** A copy of the code, with node_modules linked so the checks can run. */
function makeTree(name) {
  const dir = path.join(os.tmpdir(), `knock-red-${name}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  copy(path.join(ROOT, 'src'), path.join(dir, 'src'));
  copy(path.join(ROOT, 'verify'), path.join(dir, 'verify'));
  copy(path.join(ROOT, 'dist'), path.join(dir, 'dist'));
  copy(path.join(ROOT, 'source'), path.join(dir, 'source'));
  copy(path.join(ROOT, 'index.html'), path.join(dir, 'index.html'));
  try {
    if (process.platform === 'win32') {
      // a junction: fast, and no administrator rights needed
      execFileSync('cmd', ['/c', 'mklink', '/J', path.join(dir, 'node_modules'), path.join(ROOT, 'node_modules')], { stdio: 'ignore' });
    } else {
      // Linux: mklink /J is a Windows command, and the copy fallback below
      // would copy node_modules once per twin — on a CI runner that is
      // gigabytes of playwright before the first check runs
      fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
    }
  } catch {
    // fall back to a copy; it is slower but works without links
    copy(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
  }
  return dir;
}

/** Swap one piece of text in a copied file. */
function patch(file, from, to) {
  const p = path.join(file);
  const text = fs.readFileSync(p, 'utf8');
  if (!text.includes(from)) throw new Error(`cannot seed the defect: "${from}" is not in ${p}`);
  fs.writeFileSync(p, text.replace(from, to));
}

const DEFECTS = {
  'shots-match-lines': {
    why: 'a line loses its shot',
    seed(dir) {
      patch(path.join(dir, 'src', 'story.js'), '  25: { cam:', '  // 25: { cam:');
      patch(path.join(dir, 'src', 'story.js'), "look: 'warm', beat: { mother: [2.5, 0.9, 'stand'] } },", '');
    },
  },
  'shot-changes-only-what-it-names': {
    why: 'a shot moves an actor it does not name',
    seed(dir) {
      patch(path.join(dir, 'src', 'scene', 'staging.js'),
        '  for (const [who, spec] of Object.entries((shot && shot.beat) || {})) {',
        '  for (const who of Object.keys(state)) state[who].x += 0.01;\n  for (const [who, spec] of Object.entries((shot && shot.beat) || {})) {');
    },
  },
  'clock-and-shots-determine-the-frame': {
    why: 'a shot names a camera that does not exist',
    seed(dir) {
      patch(path.join(dir, 'src', 'story.js'), "21: { cam: 'spill'", "21: { cam: 'nowhere'");
    },
  },
  'render-is-pure': {
    why: "the door's angle depends on how many frames were drawn before this one",
    seed(dir) {
      // the line inside drawFrame: the one every render() runs. There is a
      // second assignment of the same field in shotView(), the framing helper
      // the shots tool used, and a seed pointed there is never reached by
      // render() — which is exactly the "red run that passes" this file exists
      // to prevent.
      patch(path.join(dir, 'dist', 'app.js'),
        'set.doorHinge.rotation.y = openAngle * door;',
        'set.doorHinge.rotation.y = openAngle * door ' +
        '+ 0.05 * (window.__drawn = (window.__drawn | 0) + 1);');
    },
  },
  'type-ends-with-the-voice': {
    why: 'the words stay on screen after the voice has stopped',
    seed(dir) {
      patch(path.join(dir, 'dist', 'app.js'),
        'const fout = Math.min(1, Math.max(0, (painted.to + TYPE_OUT - t) / TYPE_OUT));',
        'const fout = 1;');
    },
  },
  'type-fits-its-band': {
    why: 'the painted words ride the bottom edge of the frame',
    seed(dir) {
      patch(path.join(dir, 'dist', 'app.js'), 'var BOTTOM = 0.93;', 'var BOTTOM = 1.0;');
    },
  },
  'motion-inside-a-shot': {
    why: 'the camera never pushes in, so the picture stands still for the whole shot',
    seed(dir) {
      patch(path.join(dir, 'dist', 'app.js'),
        'const push = (1 - 0.05 * k) * 0.82;',
        'const push = 0.82;');
    },
  },
  'painted-words-are-the-chapters': {
    why: 'a word on the screen is not the word in the chapter',
    seed(dir) {
      patch(path.join(dir, 'src', 'chapter.js'),
        '“So the Geng family is really like this?”',
        '“So the Geng family is really like that?”');
    },
  },
  'speakers-are-named': {
    why: 'the words are painted but nobody says who is speaking',
    seed(dir) {
      // the one function the drawing call and the check both read: a seed
      // anywhere else is a patch to a copy of the code the film does not use
      patch(path.join(dir, 'dist', 'app.js'),
        'speakerNameFor = (n) => n && SPEAKERS[n] || ""',
        'speakerNameFor = (n) => ""');
    },
  },
  'cast-colours-are-far-apart': {
    why: 'two of the ten cast colours are the same warm grey',
    seed(dir) {
      patch(path.join(dir, 'src', 'scene', 'cast.js'),
        "{ name: 'neigh2', who: 'a neighbour', colour: HEX.castGrey,",
        "{ name: 'neigh2', who: 'a neighbour', colour: HEX.olive,");
    },
  },
};

let incomplete = 0;
const only = process.argv[2];
if (only && !(only in DEFECTS)) {
  console.error(`no twin named ${only}: ${Object.keys(DEFECTS).join(', ')}`);
  process.exit(2);
}
for (const [id, defect] of Object.entries(DEFECTS)) {
  if (only && id !== only) continue;
  process.stdout.write(`# ${id}: ${defect.why}\n`);
  const dir = makeTree(id);
  defect.seed(dir);
  let out = '';
  let code = 0;
  try {
    out = execFileSync(process.execPath, [path.join(dir, 'verify', 'check.mjs'), id], {
      cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    code = e.status ?? 1;
    out = `${e.stdout || ''}${e.stderr || ''}`;
  }
  const caught = code !== 0 && /FAIL/.test(out);
  const header = `# ${id}\n# the defect: ${defect.why}\n# run: node verify/check.mjs ${id}\n# exit code: ${code}\n`;
  fs.writeFileSync(path.join(RED, `${id}.txt`), `${header}${out}`);
  console.log(caught ? `ok   the check caught it (exit ${code})` : `FAIL the check did not catch it (exit ${code})`);
  if (!caught) incomplete++;
  fs.rmSync(dir, { recursive: true, force: true });
}

if (incomplete) {
  console.log(`\n${incomplete} check(s) could not fail`);
  process.exit(1);
}
console.log(`\n${only ? `the check ${only} has` : 'every check has'} a failing run in verify/red/`);
