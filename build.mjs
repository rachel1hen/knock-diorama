// Bundle the diorama.
//
//   node build.mjs [--minify]
//
// Two canvases in the page: the WebGL diorama and the 2D type layer over it.

import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';

const minify = process.argv.includes('--minify');

await mkdir('dist', { recursive: true });

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  outfile: 'dist/app.js',
  minify,
  sourcemap: minify ? false : 'inline',
  legalComments: 'none',
  logLevel: 'info',
});

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>The Knock — chapter two</title>
<style>
  html, body { margin: 0; padding: 0; background: #000; overflow: hidden; height: 100%; }
  /* the film keeps its 16:9 shape and fits whatever screen it lands on */
  #wrap {
    position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
    width: min(100vw, calc(100vh * 16 / 9)); aspect-ratio: 16 / 9;
  }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; image-rendering: pixelated; }
  #type { pointer-events: none; }
  /* the film is shot in landscape: a phone held upright gets a word about it */
  #turn, #text {
    position: fixed; left: 0; right: 0; bottom: 0.7rem; margin: 0;
    text-align: center; color: #8d8271; font: italic 500 13px/1.4 Georgia, "Times New Roman", serif;
  }
  /* one line at a time: two would sit on the painted words, which end 76 px
     above the bottom of the frame */
  @media (orientation: landscape) { #turn { display: none; } }
  @media (orientation: portrait) { #text { display: none; } }
</style>
</head>
<body>
<div id="wrap">
  <canvas id="stage" role="img" aria-label="The Knock, chapter two: a diorama film, one shot for every line of the chapter"></canvas>
  <canvas id="type" width="1600" height="900"></canvas>
</div>
<p id="turn">Turn your phone sideways: the film is shot in landscape.</p>
<!-- the picture carries the chapter's narration — see README.md, "what a shot
     can and cannot show" — so the chapter's own words are named here, where a
     viewer can find them, rather than painted a second time over the picture -->
<p id="text">One shot for every line of the chapter; the chapter's words ship beside the film as chapter-transcript.md</p>
<script src="./dist/app.js"></script>
</body>
</html>
`;

await writeFile('index.html', html);
console.log('built dist/app.js and index.html');
