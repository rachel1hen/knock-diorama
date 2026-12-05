// Every material in the diorama, drawn from the 64-colour palette.
//
// The pixel post pass quantises the finished frame to this palette, so a
// colour that is not on the list still renders — it snaps to the nearest
// entry, which is how a stray value becomes a visible band. Author with the
// list, not around it.

import * as THREE from 'three';
import { PALETTE_HEX } from './palette.js';

export const HEX = {
  paper: '#ffffff',
  plaster: '#f3eddf',
  stone: '#e1d7c5',
  stoneMid: '#d6cbb8',
  stoneDark: '#baae9a',
  concrete: '#8b9195',
  concreteMid: '#7b8287',
  concreteDark: '#6c7378',
  slate: '#5e656a',
  slateDark: '#51575c',
  graphite: '#444a4f',
  charcoal: '#383e43',
  ink: '#2c3237',
  coral: '#ef6a52',
  redDeep: '#d9503c',
  ash: '#918c80',
  ashDark: '#857f74',
  teal: '#3aa39a',
  tealDeep: '#267e78',
  olive: '#6d685f',
  steelBlue: '#6fa0c9',
  bone: '#efe7d6',
  taupe: '#79746a',
  // the cast colours that the legibility check demanded: every pair of the
  // ten at least 40 apart on one channel, checked in verify/check.mjs
  castMother: '#c8b496',
  castBrown: '#6b4230',
  castOlive: '#567a3a',
  castGrey: '#6a6368',
  umber: '#615d55',
  pale: '#c7d3d8',
  boneMetal: '#b9c5c9',
  steel: '#9ba7ab',
  steelMid: '#7f8b90',
  steelDeep: '#606b70',
  gunmetal: '#3b4449',
  nearBlack: '#20282c',
  skinLight: '#f4d5b8',
  skin: '#eac09d',
  skinMid: '#dfab82',
  skinDeep: '#d0966b',
  skinDark: '#b97d55',
  skinDarker: '#9c6440',
  skinDeepest: '#71452e',
  hairBlack: '#2c231e',
  hairBrown: '#463128',
  hairAuburn: '#62452f',
  hairBlond: '#a87b4a',
  hairGold: '#d8b878',
};

/** A flat-shaded standard material, so the low-poly facets stay readable. */
export function mat(hex, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: opts.roughness ?? 0.88,
    metalness: opts.metalness ?? 0.0,
    flatShading: opts.flatShading ?? true,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    emissive: new THREE.Color(opts.emissive ?? '#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    depthWrite: opts.depthWrite ?? true,
  });
}

/** The material set the street rig expects: skin and hair are materials. */
export const mats = {
  skinTones: [
    mat(HEX.skinLight), mat(HEX.skin), mat(HEX.skinMid),
    mat(HEX.skinDeep), mat(HEX.skinDark), mat(HEX.skinDarker),
  ],
  hair: [mat(HEX.hairBlack), mat(HEX.hairBrown), mat(HEX.hairAuburn), mat(HEX.hairBlond)],
  eye: mat(HEX.hairBlack),
  mouth: mat('#7a3a34'),
  leather: mat(HEX.nearBlack, { roughness: 0.7 }),
  steelDark: mat(HEX.gunmetal, { metalness: 0.5, roughness: 0.55 }),
  chrome: mat(HEX.boneMetal, { metalness: 0.7, roughness: 0.35 }),
  bone: mat(HEX.bone),
  paper: mat(HEX.paper),
  glass: mat(HEX.pale, { roughness: 0.2, metalness: 0.1 }),
  ink: mat(HEX.ink),
  rust: mat(HEX.redDeep),
  rustLight: mat(HEX.coral),
  roseDeep: mat('#8a4a4a'),
  cloth: {
    navy: mat(HEX.steelDark),
    coral: mat(HEX.coral),
    charcoal: mat(HEX.charcoal),
    rust: mat(HEX.redDeep),
    rose: mat('#a8697a'),
    teal: mat(HEX.teal),
    tealDeep: mat(HEX.tealDeep),
    cream: mat(HEX.bone),
  },
  suits: {},
};

export { PALETTE_HEX };
