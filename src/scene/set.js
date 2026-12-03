// The set: one room and the corridor outside its door.
//
// The whole chapter happens here. Chen Ping waits in the inner room, the
// mother works the door, Bald Head and his men come in from the corridor, and
// the neighbours watch from it. Nothing is imported and nothing is downloaded:
// every surface is built from boxes, lathes and cylinders.
//
// Metres. +X is the door wall, the corridor runs from x = 3.5 out to x = 6.8,
// the room spans x -3.5..3.5 and z -2.5..2.5, the floor is y = 0.

import * as THREE from 'three';
import { roundedBoxGeometry } from '../core/geometry.js';
import { mat, HEX } from '../core/materials.js';
import { hash } from '../config.js';

/** Where the door opening sits, on the +X wall. */
export const DOOR = { x: 3.5, z0: 0.35, z1: 1.65, h: 2.08 };

/** The marks the cast stands on. */
export const MARK = {
  inner: [-2.45, -1.45],
  innerDoor: [-1.25, -0.55],
  centre: [0.1, 0.15],
  stool: [1.3, 0.15],
  stoolSide: [1.05, 0.95],
  doorIn: [2.62, 1.0],
  doorOut: [3.95, 1.0],
  corner: [2.72, -1.72],
  front: [0.9, 1.65],
  corridor: [4.55, 0.5],
  corridorFar: [5.9, 1.5],
};

function box(parent, w, h, d, material, x, y, z, opts = {}) {
  const geo = roundedBoxGeometry(w, h, d, opts.r ?? 0.012, opts.segments ?? 1);
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (opts.rotation) m.rotation.set(...opts.rotation);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? true;
  parent.add(m);
  return m;
}

function cyl(parent, rTop, rBottom, h, material, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, opts.seg ?? 16), material);
  m.position.set(x, y, z);
  if (opts.rotation) m.rotation.set(...opts.rotation);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? true;
  parent.add(m);
  return m;
}

export function buildSet(scene) {
  const root = new THREE.Group();
  root.name = 'set';
  scene.add(root);

  const M = {
    floor: mat(HEX.stoneDark, { roughness: 0.95 }),
    board: mat('#6b6152', { roughness: 0.95 }),
    wall: mat('#a89c88', { roughness: 0.95 }),
    wallLow: mat('#908574', { roughness: 0.95 }),
    plaster: mat('#c9bda9', { roughness: 0.95 }),
    corridorWall: mat('#7b8287', { roughness: 0.95 }),
    wood: mat('#7f6b52', { roughness: 0.9 }),
    woodDark: mat('#5e4c3a', { roughness: 0.9 }),
    metal: mat(HEX.steelDeep, { metalness: 0.4, roughness: 0.6 }),
    bulb: mat('#fff3d0', { emissive: '#ffd9a0', emissiveIntensity: 1 }),
    sack: mat('#a89478', { roughness: 0.98 }),
    paper: mat(HEX.paper),
    coin: mat(HEX.steel, { metalness: 0.6, roughness: 0.4 }),
  };

  // —— the room floor ————————————————————————————————————————————————
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // floorboards: thin darker strips, deterministic, no randomness
  for (let i = 0; i < 9; i++) {
    const z = -2.4 + i * 0.55;
    const b = box(root, 6.98, 0.012, 0.03, M.board, 0, 0.006, z, { castShadow: false });
    b.receiveShadow = false;
  }

  // —— walls ————————————————————————————————————————————————————————————
  // back wall (behind the actors, z = -2.5) with a skirting board
  const back = box(root, 7.1, 3.0, 0.12, M.wall, 0, 1.5, -2.56, { r: 0.01 });
  back.receiveShadow = true;
  box(root, 7.1, 0.14, 0.06, M.wallLow, 0, 0.07, -2.47, { castShadow: false });

  // —— the photograph on the wall of Chen Ping's room ————————————————————
  // Him and Geng Shanshan, before he went inside. She is the woman the first
  // three lines are about and she is not in the room, so the only picture of
  // her in the film is this one on the wall behind him.
  const photo = new THREE.Group();
  photo.position.set(-1.5, 1.42, -2.47);
  root.add(photo);
  const photoPaper = mat('#e6dfd0', { roughness: 0.95, emissive: '#7d7666', emissiveIntensity: 0.7 });
  const photoFrame = mat('#4f4032', { roughness: 0.9 });
  const photoHim = mat(HEX.steelBlue, { roughness: 0.9, emissive: '#3d6b8f', emissiveIntensity: 0.75 });
  const photoHer = mat(HEX.redDeep, { roughness: 0.9, emissive: '#8e3326', emissiveIntensity: 0.75 });
  const flat = { r: 0.004, castShadow: false };
  box(photo, 0.46, 0.36, 0.012, photoPaper, 0, 0, 0, flat);
  box(photo, 0.50, 0.032, 0.032, photoFrame, 0, 0.186, 0.012, flat);
  box(photo, 0.50, 0.032, 0.032, photoFrame, 0, -0.186, 0.012, flat);
  box(photo, 0.032, 0.40, 0.032, photoFrame, -0.234, 0, 0.012, flat);
  box(photo, 0.032, 0.40, 0.032, photoFrame, 0.234, 0, 0.012, flat);
  // the two of them, close together
  box(photo, 0.072, 0.15, 0.01, photoHim, -0.055, -0.075, 0.014, flat);
  box(photo, 0.056, 0.056, 0.01, photoHim, -0.055, 0.03, 0.014, flat);
  box(photo, 0.07, 0.145, 0.01, photoHer, 0.055, -0.078, 0.014, flat);
  box(photo, 0.052, 0.052, 0.01, photoHer, 0.055, 0.026, 0.014, flat);

  // left wall (x = -3.5), the inner-room side
  const left = box(root, 0.12, 3.0, 5.1, M.plaster, -3.56, 1.5, 0, { r: 0.01 });
  left.receiveShadow = true;
  box(root, 0.06, 0.14, 5.1, M.wallLow, -3.47, 0.07, 0, { castShadow: false });

  // right wall (x = +3.5) in two pieces, with the door opening between them.
  // The front piece starts at the far side of the opening (DOOR.z1) and the
  // back piece ends at its near side (DOOR.z0): the gap between them is the
  // doorway, and it is a hole in the wall, not a panel on it.
  const frontPiece = box(root, 0.12, 3.0, 2.5 - DOOR.z1, M.wall, 3.56, 1.5, (DOOR.z1 + 2.5) / 2, { r: 0.01 });
  frontPiece.receiveShadow = true;
  const backPiece = box(root, 0.12, 3.0, DOOR.z0 + 2.5, M.wall, 3.56, 1.5, (DOOR.z0 - 2.5) / 2, { r: 0.01 });
  backPiece.receiveShadow = true;
  // the lintel over the door
  box(root, 0.12, 3.0 - DOOR.h, DOOR.z1 - DOOR.z0, M.wall, 3.56, DOOR.h + (3.0 - DOOR.h) / 2, (DOOR.z0 + DOOR.z1) / 2, { r: 0.01 });
  // skirting on the room side of the wall, stopping at the opening
  box(root, 0.06, 0.14, 2.5 - DOOR.z1, M.wallLow, 3.47, 0.07, (DOOR.z1 + 2.5) / 2, { castShadow: false });
  box(root, 0.06, 0.14, DOOR.z0 + 2.5, M.wallLow, 3.47, 0.07, (DOOR.z0 - 2.5) / 2, { castShadow: false });

  // the door frame
  box(root, 0.2, DOOR.h + 0.1, 0.09, M.woodDark, 3.5, (DOOR.h + 0.1) / 2, DOOR.z0 - 0.04, { r: 0.008 });
  box(root, 0.2, DOOR.h + 0.1, 0.09, M.woodDark, 3.5, (DOOR.h + 0.1) / 2, DOOR.z1 + 0.04, { r: 0.008 });
  box(root, 0.2, 0.1, DOOR.z1 - DOOR.z0 + 0.18, M.woodDark, 3.5, DOOR.h + 0.04, (DOOR.z0 + DOOR.z1) / 2, { r: 0.008 });

  // —— the door leaf, hinged on the z0 side ————————————————————————————
  const doorHinge = new THREE.Group();
  doorHinge.position.set(3.5, 0, DOOR.z0);
  root.add(doorHinge);
  const leafW = DOOR.z1 - DOOR.z0 - 0.04;
  const leaf = box(doorHinge, 0.07, DOOR.h - 0.06, leafW, M.wood, 0, (DOOR.h - 0.06) / 2, leafW / 2, { r: 0.006 });
  leaf.receiveShadow = true;
  // panels and a handle, so the door reads as a door and not a slab
  box(doorHinge, 0.02, 0.72, leafW - 0.22, M.woodDark, -0.045, 0.62, leafW / 2, { r: 0.01, castShadow: false });
  box(doorHinge, 0.02, 0.72, leafW - 0.22, M.woodDark, -0.045, 1.52, leafW / 2, { r: 0.01, castShadow: false });
  const handle = cyl(doorHinge, 0.022, 0.022, 0.1, M.metal, -0.07, 1.0, leafW - 0.14, { rotation: [0, 0, Math.PI / 2], seg: 10 });
  handle.castShadow = true;

  // —— the corridor ————————————————————————————————————————————————————
  const corrFloor = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 5), M.concreteMid);
  corrFloor.rotation.x = -Math.PI / 2;
  corrFloor.position.set(5.15, 0.002, 0);
  corrFloor.receiveShadow = true;
  root.add(corrFloor);
  // corridor far wall and a low ceiling so the space has a lid
  box(root, 0.12, 3.0, 5.1, M.corridorWall, 6.76, 1.5, 0, { r: 0.01 });
  box(root, 3.4, 0.1, 5.1, M.concreteDark, 5.15, 2.95, 0, { castShadow: false });
  // and its two sides, so the corridor is a tube: looking through the doorway
  // past the neighbours, the frame ends at a wall and not at nothing
  box(root, 3.4, 3.0, 0.12, M.corridorWall, 5.15, 1.5, 2.56, { r: 0.01 });
  box(root, 3.4, 3.0, 0.12, M.corridorWall, 5.15, 1.5, -2.56, { r: 0.01 });
  // a corridor window: a cold slab of glass on the far wall
  box(root, 0.03, 0.9, 1.3, M.paper, 6.68, 1.65, -1.1, { castShadow: false });

  // —— the furniture ———————————————————————————————————————————————————
  // the stool the mother is pushed onto
  const stool = new THREE.Group();
  stool.position.set(MARK.stool[0], 0, MARK.stool[1]);
  root.add(stool);
  box(stool, 0.42, 0.05, 0.36, M.wood, 0, 0.45, 0, { r: 0.008 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(stool, 0.045, 0.45, 0.045, M.woodDark, sx * 0.16, 0.225, sz * 0.13, { r: 0.006 });
  }

  // a low cupboard against the back wall
  const cupboard = new THREE.Group();
  cupboard.position.set(-1.35, 0, -2.1);
  root.add(cupboard);
  box(cupboard, 1.5, 0.78, 0.5, M.wood, 0, 0.39, 0, { r: 0.01 });
  box(cupboard, 1.54, 0.04, 0.54, M.woodDark, 0, 0.8, 0, { r: 0.008 });
  box(cupboard, 0.05, 0.16, 0.03, M.metal, -0.35, 0.5, 0.26, { r: 0.008 });
  box(cupboard, 0.05, 0.16, 0.03, M.metal, 0.35, 0.5, 0.26, { r: 0.008 });

  // a small table with a kettle — the room's life, not just its walls
  const table = new THREE.Group();
  table.position.set(-2.5, 0, 0.85);
  root.add(table);
  box(table, 0.78, 0.05, 0.6, M.wood, 0, 0.72, 0, { r: 0.008 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(table, 0.05, 0.72, 0.05, M.woodDark, sx * 0.33, 0.36, sz * 0.24, { r: 0.006 });
  }
  cyl(table, 0.11, 0.13, 0.22, M.metal, 0.06, 0.86, 0.02, { seg: 14 });
  cyl(table, 0.015, 0.015, 0.12, M.metal, 0.06, 1.02, 0.02, { seg: 8 });

  // the corner where the money bag lives
  const corner = new THREE.Group();
  corner.position.set(MARK.corner[0], 0, MARK.corner[1]);
  root.add(corner);
  box(corner, 0.62, 0.42, 0.62, M.woodDark, 0, 0.21, 0, { r: 0.01 });
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), M.sack);
  sack.position.set(0.02, 0.5, 0.02);
  sack.scale.set(1, 0.78, 1);
  sack.castShadow = true;
  sack.receiveShadow = true;
  corner.add(sack);
  const sackTie = cyl(corner, 0.05, 0.09, 0.1, M.sack, 0.02, 0.66, 0.02, { seg: 10 });
  sackTie.castShadow = true;

  // the pile of banknotes and coins that spill out of the bag. The notes are
  // drawn a little larger than life and the heap is kept tight: scattered
  // over two metres they read as a smear on the floor, and the chapter gives
  // the money a whole line of its own.
  const spill = new THREE.Group();
  spill.position.set(2.15, 0.012, -1.05);
  spill.visible = false;
  root.add(spill);
  for (let i = 0; i < 16; i++) {
    const h = hash(i * 3.3);
    const h2 = hash(i * 7.7 + 2);
    const note = box(spill, 0.32, 0.005, 0.16, hash(i) > 0.35 ? mat('#e2e6e2', { roughness: 0.9 }) : M.paper, (h - 0.5) * 1.9, i * 0.002, (h2 - 0.5) * 1.2, { r: 0.001, castShadow: false });
    note.rotation.y = h2 * 3.14;
    note.receiveShadow = false;
  }
  for (let i = 0; i < 10; i++) {
    const h = hash(i * 5.1 + 1);
    const h2 = hash(i * 2.9 + 4);
    const coin = cyl(spill, 0.042, 0.042, 0.006, M.coin, (h - 0.5) * 1.7, 0.005, (h2 - 0.5) * 1.1, { seg: 8, castShadow: false });
    coin.rotation.x = Math.PI / 2;
  }

  // the hanging bulb: the room's key light, and a hard shadow source
  const bulbRig = new THREE.Group();
  bulbRig.position.set(0.55, 2.52, 0.15);
  root.add(bulbRig);
  cyl(bulbRig, 0.006, 0.006, 0.44, M.metal, 0, 0.22, 0, { seg: 6, castShadow: false });
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.16, 14, 1, true), M.paper);
  shade.position.y = 0.04;
  shade.rotation.x = Math.PI;
  shade.castShadow = true;
  bulbRig.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), M.bulb);
  bulb.position.y = -0.06;
  bulbRig.add(bulb);

  const bulbLight = new THREE.PointLight(0xffd9a0, 14, 9, 1.9);
  bulbLight.position.set(0.55, 2.4, 0.15);
  bulbLight.castShadow = true;
  bulbLight.shadow.mapSize.set(1024, 1024);
  bulbLight.shadow.bias = -0.0016;
  bulbLight.shadow.camera.near = 0.12;
  bulbLight.shadow.camera.far = 12;
  scene.add(bulbLight);

  // corridor light: cold, from the far window, falling across the doorway
  const corridorLight = new THREE.DirectionalLight(0xb9cfe0, 0.5);
  corridorLight.position.set(7.4, 3.2, -2.6);
  corridorLight.target.position.set(2.4, 0.6, 0.9);
  scene.add(corridorLight);
  scene.add(corridorLight.target);

  // a low winter fill so the shadow side is not black is driven from the page,
  // where the look for each shot decides how strong it is

  return {
    root,
    doorHinge,
    doorLeaf: leaf,
    bulb,
    bulbLight,
    corridorLight,
    spill,
    sack,
    stool,
    marks: MARK,
  };
}
