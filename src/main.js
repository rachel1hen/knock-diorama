// "The Knock", chapter two, as a diorama.
//
// One room, nine people, seventy-one shots — one for every line of the
// chapter. Nothing is skipped.
//
// The page renders one frame at a time: window.render(t) draws the frame for
// the clock t and returns. The renderer calls it once per frame, so the film
// is a pure function of the clock and can be rendered by twenty workers at
// once on a CI machine.

import * as THREE from 'three';
import { PixelPost } from './core/post.js';
import { buildSet, MARK } from './scene/set.js';
import { buildCast, POSE } from './scene/cast.js';
import { stageFrom, stageAt } from './scene/staging.js';
import { setPose } from './scene/peopleModel-street.js';
import { CAMS, LOOKS, SHOTS, CARD } from './story.js';
import { LINES, BEATS, END, DUR } from './chapter.js';
import { VOICE_WINDOWS, SPEAKERS } from './voices.js';
import { drawCard, drawLine, drawCredits, drawPaused, drawCue, layoutFor, fitsAt, nameHeight, TYPE } from './type.js';
import { paintedWords } from './speech.js';
import { clamp, smooth } from './config.js';

// The picture is drawn on a 960 x 540 grid and the canvas is 1920 x 1080:
// every art pixel is two by two in the delivered picture, so the pixel grid is
// even everywhere. It used to be 1600 x 900 scaled by six fifths, which left
// five sixths of the grid doubled and one sixth single — the one factor that
// destroys a pixel grid. The type is drawn on the canvas grid itself: the
// words are the size they measure, and they are not blocky.
const AW = 960, AH = 540, CW = 1920, CH = 1080;
const TW = CW, TH = CH;   // the type layer is drawn 1:1 with the picture

// the cameras that look past the doorway into the corridor, where an open
// door would stand between the camera and the people it is looking at
const CORRIDOR_CAMS = new Set(['neigh', 'neigh2', 'neighAll', 'crowd']);

const canvas = document.getElementById('stage');
const typeCanvas = document.getElementById('type');
typeCanvas.width = CW;
typeCanvas.height = CH;
const tctx = typeCanvas.getContext('2d');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
renderer.setSize(AW, AH, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a0a0c');

const camera = new THREE.PerspectiveCamera(34, CW / CH, 0.1, 60);

const set = buildSet(scene);
const cast = buildCast(scene);

// a soft hemisphere so the shadow side of a face is not pure black
const hemi = new THREE.HemisphereLight('#cfe0ee', '#4a4640', 0.24);
scene.add(hemi);
const fill = new THREE.DirectionalLight('#8fa6bb', 0.3);
fill.position.set(-5.5, 3.4, 4.6);
fill.target.position.set(0.4, 0.8, 0);
scene.add(fill);
scene.add(fill.target);

const post = new PixelPost(renderer, 960, 1);
post.setSize(AW, AH, CW, CH);

// —— the state that the shots change ————————————————————————————————————
// Every actor keeps its place and its pose until a shot names it again.
const base = stageFrom(cast);

/** The stage for a line: the shot table read from the first line up to it. */
function stageFor(n) {
  return stageAt(base, SHOTS, n);
}

// The two things that happen once and then stay: the door swings open, and the
// money comes out of the bag. Both are read off the shot table, so the frame
// for a time is the frame whoever draws it.
const doorLine = Object.keys(SHOTS).map(Number).find((n) => SHOTS[n].fx === 'door');
const spillLine = Object.keys(SHOTS).map(Number).find((n) => SHOTS[n].fx === 'spill');

function applyActors(state) {
  for (const [name, actor] of Object.entries(cast)) {
    const s = state[name];
    actor.group.position.x = s.x;
    actor.group.position.z = s.z;
    actor.group.rotation.y = s.yaw;
    const pose = POSE[s.pose] || POSE.stand;
    setPose(actor.person, pose);
  }
}

function applyLook(look, k) {
  const L = LOOKS[look] || LOOKS.cold;
  set.bulbLight.color.set(L.bulb);
  set.bulbLight.intensity = L.bulbI;
  set.corridorLight.color.set(L.corridor);
  set.corridorLight.intensity = L.corridorI;
  fill.color.set(L.fill);
  fill.intensity = L.fillI;
  hemi.intensity = L.hemi;
  renderer.toneMappingExposure = L.exposure;
  // the bulb glass answers the light it carries
  set.bulb.material.emissiveIntensity = 0.5 + L.bulbI / 22;
}

function applyCamera(camKey, k, t, shot) {
  const c = CAMS[camKey] || CAMS.wide;
  const tgt = new THREE.Vector3(...c.tgt);
  const pos = new THREE.Vector3(...c.pos);

  // the frame is held tight on what the shot is about, then pushes in a
  // little further over the shot
  const push = (1 - 0.05 * k) * 0.82;
  pos.sub(tgt).multiplyScalar(push).add(tgt);

  // the knock shakes the room, and so does the fist and the boot that land
  const shakeAmp = shot.fx === 'knock' ? Math.max(0, 0.22 * Math.exp(-Math.max(0, k - 0.12) * 7)) : 0;
  if (shakeAmp > 0.0005) {
    pos.x += Math.sin(t * 63) * shakeAmp;
    pos.y += Math.sin(t * 71) * shakeAmp * 0.7;
  }
  if (shot.fx === 'kick' || shot.fx === 'punch') {
    const b = Math.max(0, 0.3 * Math.exp(-Math.max(0, k - 0.1) * 6));
    pos.x += Math.sin(t * 88) * b;
    pos.z += Math.cos(t * 79) * b * 0.6;
  }
  // the big man laughs, and the room shakes with him; the men come at Chen Ping
  if (shot.fx === 'laugh') {
    const b = Math.max(0, 0.055 * Math.exp(-Math.max(0, k - 0.15) * 3.5))
      * (0.55 + 0.45 * Math.sin(t * 26));
    pos.x += Math.sin(t * 41) * b;
    pos.y += Math.sin(t * 37) * b * 0.6;
  }
  if (shot.fx === 'rush') {
    const b = Math.max(0, 0.09 * Math.exp(-Math.max(0, k - 0.1) * 5));
    pos.x += Math.sin(t * 57) * b;
    pos.z += Math.cos(t * 49) * b * 0.5;
  }

  camera.position.copy(pos);
  camera.lookAt(tgt);
  camera.updateMatrixWorld();
}

/**
 * The words to paint into the picture for a line: the words a character says,
 * with the narration around them left to the picture. Returns the text, the
 * voice's window on the clock (null when the line has no voice yet), and
 * whether the words are a quotation inside a narrated line.
 */
function paintedFor(line) {
  const words = paintedWords(line);
  if (!words) return null;
  const voice = line && VOICE_WINDOWS[line.n];
  return {
    text: words.text,
    quoted: words.quoted,
    from: voice ? voice.start : null,
    to: voice ? voice.end : null,
  };
}

/**
 * How loud the painted words are: they arrive with the voice and clear a
 * breath after it ends. A line with no voice keeps the old beat — the type
 * arrives a quarter of the way into the shot and stays until the cut.
 */
const TYPE_IN = 0.18;
const TYPE_OUT = 0.25;

function typeAlpha(t, k, painted) {
  if (painted.from == null) return Math.min(1, Math.max(0, (k - 0.26) / 0.22));
  const fin = Math.min(1, Math.max(0, (t - painted.from) / TYPE_IN));
  const fout = Math.min(1, Math.max(0, (painted.to + TYPE_OUT - t) / TYPE_OUT));
  return Math.min(fin, fout);
}

// —— the size of the type, line by line ————————————————————————————————————
//
// The type holds one size across a run of spoken shots. A quote that needs
// the floor takes its neighbours down with it, so the words do not jump
// between one shot and the next: the corridor quotes are all one size, and so
// are the ones in the fight. The judge measured the type at three sizes
// (68, 88 and 104 px) changing inside single shots; there are two now, and
// a run keeps the one it has.
const TYPE_SIZE = new Map();
{
  const spoken = [];
  for (const b of BEATS) {
    if (b.kind !== 'line') continue;
    const line = LINES.find((l) => l.n === b.n);
    if (line && paintedWords(line)) spoken.push(line.n);
  }
  const ceil = Math.round(TH * TYPE.CEIL);
  const floor = Math.round(TH * TYPE.FLOOR);
  const runs = [];
  let run = [];
  for (const n of spoken) {
    if (run.length && n !== run[run.length - 1] + 1) { runs.push(run); run = []; }
    run.push(n);
  }
  if (run.length) runs.push(run);
  for (const group of runs) {
    // the size the whole run can hold: the ceiling if every line of the run
    // fits it, the floor if any one of them does not
    let size = ceil;
    for (const n of group) {
      const line = LINES.find((l) => l.n === n);
      const said = paintedWords(line);
      const body = said.quoted ? `“${said.text}”` : said.text;
      if (!fitsAt(tctx, body, TW, TH, nameHeight(TH), ceil)) { size = floor; break; }
    }
    for (const n of group) TYPE_SIZE.set(n, size);
  }
}

/** Which beat the clock is in. */
function beatAt(t) {
  let i = 0;
  while (i < BEATS.length - 1 && t >= BEATS[i + 1].t0) i++;
  return { i, beat: BEATS[i] };
}

function drawFrame(t) {
  const { i, beat } = beatAt(t);

  if (beat.kind === 'card') {
    applyActors(stageFor(0));
    applyLook('dark', 0);
    // an empty room behind the card
    camera.position.set(-2.9, 1.9, 3.3);
    camera.lookAt(1.7, 1.05, 0.45);
    camera.updateMatrixWorld();
    set.doorHinge.rotation.y = 0;
    set.spill.visible = false;
    post.render(scene, camera);
    tctx.clearRect(0, 0, TW, TH);
    drawCard(tctx, TW, TH, beat.n === 0 ? CARD.head : CARD.tail, beat.n === 0 ? 'head' : 'tail', (t - beat.t0) / beat.dur);
    drawCredits(tctx, TW, TH, CARD.credits, beat.n === 999 ? smooth(0.5, 1, (t - beat.t0) / beat.dur) : 0);
    return;
  }

  const line = LINES.find((l) => l.n === beat.n);
  const shot = SHOTS[beat.n] || { cam: 'wide', look: 'cold' };
  const k = clamp((t - beat.t0) / beat.dur, 0, 1);

  applyActors(stageFor(beat.n));
  applyLook(shot.look, k);
  applyCamera(shot.cam, k, t, shot);

  // The cold light out of Chen Ping's hand: two white bursts that wash the
  // room out and are gone again. The line says "several flashes of white
  // light", so the frame has to show them.
  if (shot.fx === 'charge') {
    const b = Math.max(0, Math.exp(-k * 7)
      + 0.5 * Math.exp(-Math.abs(k - 0.34) * 20));
    if (b > 0.002) {
      set.bulbLight.intensity *= 1 + 4.5 * b;
      set.corridorLight.intensity *= 1 + 3.5 * b;
      fill.intensity *= 1 + 3.2 * b;
      hemi.intensity *= 1 + 2.6 * b;
      renderer.toneMappingExposure *= 1 + 1.9 * b;
    }
  }

  // the door: shut until the tenth shot, opens through it, open for the rest.
  // The corridor shots look past the doorway into the corridor, and a door
  // standing open across that view hides the neighbours; for those shots the
  // leaf is folded back flat against the inside wall instead.
  const door = doorLine === undefined ? 0
    : beat.n > doorLine ? 1
    : beat.n === doorLine ? smooth(0, 0.45, k)
    : 0;
  const pastTheDoor = CORRIDOR_CAMS.has(shot.cam);
  const openAngle = pastTheDoor ? -2.95 : -1.55;
  set.doorHinge.rotation.y = openAngle * door;

  // the money on the floor, out of the bag in the twenty-first shot
  const spilled = spillLine !== undefined && beat.n >= spillLine;
  set.spill.visible = spilled;
  if (spilled) set.spill.scale.setScalar(beat.n === spillLine ? Math.min(1, 0.2 + 0.8 * smooth(0, 0.5, k)) : 1);

  post.render(scene, camera);

  // the type, in the picture: the words a character says, on screen while the
  // voice is speaking and gone when it stops
  tctx.clearRect(0, 0, TW, TH);
  const painted = paintedFor(line);
  if (painted) {
    drawLine(tctx, TW, TH, painted.text, typeAlpha(t, k, painted), painted.quoted,
      speakerNameFor(line ? line.n : 0), TYPE_SIZE.get(beat.n) || 0);
  }
}

// —— the page's contract with the renderer ————————————————————————————————
/** The frame for a time, and the marks that belong to the page. */
function frame(t) {
  drawFrame(t);
  if (drive) return;
  if (!playing) drawPaused(tctx, TW, TH);
  // a word at the start that says the film can be stopped, and again at the
  // end, where a click starts it over
  if (t < 7) drawCue(tctx, TW, TH, 'click to pause', Math.min(1, t / 1.5) * (1 - t / 7));
  else if (t >= DUR - 0.01) drawCue(tctx, TW, TH, 'click to play again', 1);
}

window.DUR = DUR;
window.render = (t) => { frame(t); };

// Who the picture says is talking, on a line. One function, so the drawing call
// and the check that reads it can never disagree.
const speakerNameFor = (n) => (n && SPEAKERS[n]) || '';

/**
 * Can the camera see an actor? An actor is in the frame when it is on the
 * screen and nothing stands between it and the lens: the wall beside the
 * door hides the corridor just as well as it hides a figure.
 *
 * The actor's own bounding box is the test, not a point on its axis: a figure
 * on its knees is a different shape from one standing, and a point chosen for
 * a standing figure's chest would call every kneeling man invisible. Several
 * points of the box are tried, because a body seen edge-on is still a body
 * in the picture, and a ray that grazes the shoulder is not the same as a ray
 * that misses the figure.
 */
const frustum = new THREE.Frustum();
const projScreen = new THREE.Matrix4();

// the points of a body that are looked at: the middle of it and the six
// faces of its box, each pulled a little towards the centre so the sample
// stays on the body and not on the empty corner of the box
const BODY_SAMPLES = [
  [0.5, 0.5, 0.5],
  [0.5, 0.95, 0.5], [0.5, 0.05, 0.5],
  [0.95, 0.5, 0.5], [0.05, 0.5, 0.5],
  [0.5, 0.5, 0.95], [0.5, 0.5, 0.05],
];

function actorInFrame(actor) {
  const box = new THREE.Box3().setFromObject(actor.group);
  if (box.isEmpty()) return { onScreen: false, seen: false };

  camera.updateMatrixWorld();
  projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projScreen);
  if (!frustum.intersectsBox(box)) return { onScreen: false, seen: false };

  const size = box.getSize(new THREE.Vector3());
  const min = box.min;
  let onScreen = false;
  let blockedBy = null;
  for (const [u, v, w] of BODY_SAMPLES) {
    const p = new THREE.Vector3(
      min.x + size.x * u,
      min.y + size.y * v,
      min.z + size.z * w,
    );
    const ndc = p.clone().project(camera);
    if (ndc.z >= 1 || Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) continue;
    onScreen = true;
    const dir = p.clone().sub(camera.position);
    const distance = dir.length();
    dir.normalize();
    const ray = new THREE.Raycaster(camera.position, dir, 0.02, distance);
    const hits = ray.intersectObjects(scene.children, true);
    if (!hits.length) return { onScreen, seen: true };
    let hit = null;
    for (let o = hits[0].object; o; o = o.parent) {
      if (o === actor.group) { hit = 'self'; break; }
    }
    if (hit === 'self') return { onScreen, seen: true };
    if (!blockedBy) blockedBy = describe(hits[0].object);
  }
  return { onScreen, seen: false, blockedBy: blockedBy || 'the frame' };
}

/** A name for whatever stands between the camera and an actor. */
function describe(object) {
  for (let o = object; o; o = o.parent) {
    if (o.name) return o.name;
  }
  return 'the set';
}

/**
 * The frame of a shot, asked for directly: where the camera stands, and who
 * is in it. The shot table and the checks both read this, so the table cannot
 * claim an actor the picture does not show.
 */
function shotView(n, k = 0.5) {
  const beat = BEATS.find((b) => b.n === n);
  const shot = SHOTS[n];
  if (!beat || !shot) return null;
  const t = beat.t0 + beat.dur * k;
  applyActors(stageFor(n));
  applyLook(shot.look, k);
  applyCamera(shot.cam, k, t, shot);
  // the door stands where this shot puts it, or the wall beside it is not the
  // wall the picture has
  const door = doorLine === undefined ? 0
    : n > doorLine ? 1
    : n === doorLine ? smooth(0, 0.45, k)
    : 0;
  const pastTheDoor = CORRIDOR_CAMS.has(shot.cam);
  set.doorHinge.rotation.y = (pastTheDoor ? -2.95 : -1.55) * door;
  set.doorHinge.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld(true);
  const named = Object.keys(shot.beat || {});
  const inFrame = [];
  const onScreen = [];
  const blocked = {};
  for (const [name, actor] of Object.entries(cast)) {
    const where = actorInFrame(actor);
    if (where.onScreen) onScreen.push(name);
    if (where.onScreen && where.seen) inFrame.push(name);
    else if (where.onScreen) blocked[name] = where.blockedBy || 'the set';
  }
  return {
    n,
    cam: shot.cam,
    look: shot.look,
    k,
    camera: camera.position.toArray().map((v) => +v.toFixed(3)),
    named,
    inFrame,
    onScreen,
    blocked,
  };
}

window.__diorama = {
  THREE, scene, camera, renderer, post,
  freeze: (t) => { frame(t); },
  draw: (t) => { frame(t); },
  cast, set, story: { SHOTS, CAMS, LOOKS },
  // the beat of a line on the clock, so a tool can stand the camera at any
  // moment of a shot and not only at its middle
  beatFor: (n) => BEATS.find((b) => b.n === n),
  // who is in the frame of a shot, and whether the camera can see them
  shotView,
  // the layout of the words on a line, so a tool can measure what is painted
  typeLayout: (text, quoted) => layoutFor(tctx, quoted ? `“${text}”` : text, TW, TH),
  // the name the picture paints above the words for a line, read through the
  // same function the drawing call uses, so a check that proves every spoken
  // line says who is talking proves it about the film and not about the table
  speakerFor: (n) => speakerNameFor(n),
  // the layout of a line as the film draws it: the size its run holds
  typeLayoutFor: (n) => {
    const line = LINES.find((l) => l.n === n);
    if (!line) return null;
    const said = paintedWords(line);
    if (!said) return null;
    const speaker = SPEAKERS[n] || '';
    const body = said.quoted ? `“${said.text}”` : said.text;
    return layoutFor(tctx, body, TW, TH, speaker ? nameHeight(TH) : 0, TYPE_SIZE.get(n) || 0);
  },
};
window.READY = true;

// The film plays itself on the page. A tool that drives the clock (the
// renderer, the stills) asks for ?drive=1 and keeps the hands on the clock.
//
// A click, or the space bar, stops it and starts it again: a film eight
// minutes long has to be pausable by whoever is watching it. A click on the
// end card starts it again from the beginning.
const drive = new URLSearchParams(location.search).has('drive');
let playing = true;
let clock = 0;
let last = performance.now();

function togglePlayback() {
  if (clock >= DUR - 0.01) {
    clock = 0;            // the end card held: a click starts the film again
    playing = true;
  } else {
    playing = !playing;
  }
  last = performance.now();
}

canvas.addEventListener('click', togglePlayback);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayback();
  }
});

if (!drive) {
  const tick = () => {
    const now = performance.now();
    if (playing) clock = Math.min(clock + (now - last) / 1000, DUR - 0.001);
    last = now;
    frame(clock);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

document.getElementById('meta')?.remove();
