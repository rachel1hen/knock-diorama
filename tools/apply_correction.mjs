#!/usr/bin/env node
// Apply one correction family to the film's source, in CI, on the record.
//
//   node tools/apply_correction.mjs --family words --params '{"line":11,"text":"How is the money ready?"}'
//   node tools/apply_correction.mjs --family cast-colour --params '{"name":"mother","hex":"#c8b496"}'
//   node tools/apply_correction.mjs --family cam --params '{"shot":11,"pos":[1.5,1.55,2.9],"tgt":[2.8,1.3,0.95]}'
//
// Every family writes a normal git diff, so a correction is reviewable the
// same way any change is, and an unknown family or a bad parameter exits 2
// instead of half-patching the film. The families are the corrections the
// judges can name; a correction nobody can name yet is a job for exactly one
// placeholder, added when the finding that needs it exists.

import fs from 'node:fs';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    family: { type: 'string' },
    params: { type: 'string', default: '{}' },
    chapter: { type: 'string', default: '2' },
  },
});

const die = (msg) => { console.error(`correction refused: ${msg}`); process.exit(2); };

if (!values.family) die('a family is required');
let params;
try {
  params = JSON.parse(values.params);
} catch {
  die('--params is not JSON');
}

const patch = (file, from, to) => {
  const s = fs.readFileSync(file, 'utf8');
  if (!(from instanceof RegExp ? from.test(s) : s.includes(from))) {
    die(`the thing to change is not in ${file}: ${String(from).slice(0, 80)}`);
  }
  fs.writeFileSync(file, s.replace(from, to));
  console.log(`patched ${file}`);
};

const chapterFile = `source/chapter_${values.chapter}.txt`;

switch (values.family) {
  // the words painted on a line are the chapter's words: the correction is a
  // rewrite of that line's quoted span, and the clock rebuilds from it
  case 'words': {
    const { line, text } = params;
    if (!Number.isInteger(line) || !text) die('words needs {"line": <n>, "text": "..."}');
    const source = fs.readFileSync(chapterFile, 'utf8');
    const lines = source.replace('\r\n', '\n').split('\n').filter(Boolean);
    const target = lines[line - 1];
    if (target == null) die(`chapter ${values.chapter} has no line ${line}`);
    const replaced = /[“"]([^”"]+)[”"]/.test(target)
      ? target.replace(/[“"]([^”"]+)[”"]/, `“${text}”`)
      : target.replace(/(.{40,}?)(。|!|\?|$)/, `$1“${text}”`);
    if (replaced === target) die(`line ${line} carries no words to replace`);
    lines[line - 1] = replaced;
    fs.writeFileSync(chapterFile, lines.join('\n') + '\n');
    console.log(`family words: line ${line} of ${chapterFile} now reads “${text}”`);
    break;
  }
  // a cast colour too close to its neighbour: the palette entry moves
  case 'cast-colour': {
    const { name, hex } = params;
    if (!name || !/^#[0-9a-fA-F]{6}$/.test(hex ?? '')) die('cast-colour needs {"name": "<cast>", "hex": "#rrggbb"}');
    patch('src/scene/cast.js', new RegExp(`(\\{ name: '${name}',[^]*?colour: )HEX\\.[a-zA-Z]+`), `$1'${hex.toLowerCase()}'`);
    console.log(`family cast-colour: ${name} carries ${hex}`);
    break;
  }
  // a framing that does not say what the shot claims: the camera moves
  case 'cam': {
    const { shot, pos, tgt } = params;
    if (!Number.isInteger(shot) || (!pos && !tgt)) die('cam needs {"shot": n, "pos": [x,y,z], "tgt": [x,y,z]}');
    const s = fs.readFileSync('src/story.js', 'utf8');
    const re = new RegExp(`(  ${shot}:\\s*\\{ cam: '[^']+', look: '[^']+'[^]*?)(?:pos: \\[[^\\]]*\\])?(?:,?\\s*tgt: \\[[^\\]]*\\])?([,}])`);
    if (!re.test(s)) die(`shot ${shot} has no CAMS row in src/story.js`);
    const next = s.replace(re, (m, head, tail) => {
      const bits = [];
      if (pos) bits.push(`pos: [${pos.join(', ')}]`);
      if (tgt) bits.push(`tgt: [${tgt.join(', ')}]`);
      return `${head}${bits.join(', ')}${bits.length ? ', ' : ''}${tail}`.replace(/, ([,}])/, '$1');
    });
    fs.writeFileSync('src/story.js', next);
    console.log(`family cam: shot ${shot} reframed${pos ? ', pos' : ''}${tgt ? ', tgt' : ''}`);
    break;
  }
  // a material that reads wrong in the picture (the cloth bag that clips to
  // white, a wall too bright): its hex moves, one named call
  case 'material': {
    const { call, hex } = params;
    if (!/^[a-zA-Z]+$/.test(call ?? '') || !/^#[0-9a-fA-F]{6}$/.test(hex ?? '')) {
      die('material needs {"call": "<colour name in set.js>", "hex": "#rrggbb"}');
    }
    const s = fs.readFileSync('src/scene/set.js', 'utf8');
    const re = new RegExp(`(    ${call}: mat\\(')#[0-9a-fA-F]{6}(')`);
    if (!re.test(s)) die(`set.js has no ${call} colour`);
    fs.writeFileSync('src/scene/set.js', s.replace(re, `$1${hex.toLowerCase()}$2`));
    console.log(`family material: ${call} now ${hex}`);
    break;
  }
  default:
    die(`unknown family "${values.family}" — words, cast-colour, cam, material`);
}