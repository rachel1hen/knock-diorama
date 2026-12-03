// Run one of the film's Python tools with the right interpreter.
//
//   node tools/py.mjs tools/mix.py [args...]
//
// The voices live in a small virtual environment (.venv-voice) that carries
// kokoro, so that one is used when it is there. Anywhere else the script
// falls back to python3 or python from the PATH, so the tools work on a
// machine that is not this one.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = process.argv[2];
if (!script) {
  console.error('usage: node tools/py.mjs <script.py> [args...]');
  process.exit(2);
}

const candidates = [
  path.join(ROOT, '.venv-voice', 'Scripts', 'python.exe'),  // windows
  path.join(ROOT, '.venv-voice', 'bin', 'python'),          // posix
  'python3',
  'python',
];

function run(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: 'inherit' });
    let settled = false;
    child.on('error', () => { if (!settled) { settled = true; resolve(null); } });
    child.on('exit', (code) => { if (!settled) { settled = true; resolve(code ?? 0); } });
  });
}

const args = process.argv.slice(3);
for (const cmd of candidates) {
  if (cmd.includes(path.sep) && !fs.existsSync(cmd)) continue;
  const code = await run(cmd, [script, ...args]);
  if (code !== null) process.exit(code);
}

console.error(`could not run ${script}: no python found (looked for .venv-voice, python3, python)`);
process.exit(127);
