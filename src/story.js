// Chapter two, shot by shot.
//
// Every line of the chapter is one shot. The shot table below has one entry
// for each of the seventy-one lines, plus the title and end cards, and
// tools/check_story.mjs fails the build if a line has no shot.
//
// A shot names:
//   cam   the camera key below
//   look  the light: cold | warm | blood | dark | flash
//   fx    an optional effect fired as the shot comes in
//   beat  where the named actors are and what pose they hold. An actor that
//         is not named keeps the pose and the place of the last shot.
//
// The story in one line: a woman opens her door to a man who wants money,
// her son comes out of the inner room, the man takes the money anyway,
// hits her, and the son puts nine people on their knees.

export const CAMS = {
  wide:        { pos: [-2.95, 1.9, 3.3],  tgt: [1.75, 1.05, 0.45] },
  wideLow:     { pos: [-2.6, 1.25, 2.7],  tgt: [1.9, 0.95, 0.5] },
  door:        { pos: [0.25, 1.5, 2.8],   tgt: [3.25, 1.2, 0.95] },
  doorTight:   { pos: [1.45, 1.45, 2.4],  tgt: [3.35, 1.25, 1.0] },
  mother:      { pos: [1.15, 1.4, 2.35],  tgt: [2.72, 1.25, 0.95] },
  chen:        { pos: [-0.35, 1.45, 1.3], tgt: [-2.35, 1.2, -1.25] },
  chenFace:    { pos: [-0.7, 1.55, 0.4],  tgt: [-2.4, 1.42, -1.3] },
  // a step further back and higher, so the opening does not spend three
  // shots on the same framing
  chenWide:    { pos: [-1.25, 1.95, 2.6], tgt: [-2.25, 1.05, -1.05] },
  // Chen Ping's shots after he comes out of the inner room, where he stands
  // in the room itself. The two cameras above still look into the inner room
  // and would show nobody.
  chenRoom:    { pos: [1.5, 1.5, 3.25],   tgt: [1.62, 1.12, 0.6] },
  chenRoomFace:{ pos: [1.5, 1.58, 2.45],  tgt: [1.68, 1.34, 0.52] },
  // the bag turned over and the money on the floor: the man who is complaining
  // about it and the pile he is complaining about are both in the frame
  bag:         { pos: [1.05, 1.25, 0.55], tgt: [2.35, 0.45, -0.95] },
  // over the notes themselves: from the `bag` camera the mother and the bag
  // stood between the lens and the floor, and the money the chapter spends a
  // whole line on was a pink shape at the edge of the frame. This camera is
  // above the room's own clutter and looks down onto the heap
  spill:       { pos: [-0.30, 1.35, 0.90], tgt: [2.15, 0.50, -1.05] },
  // Bald Head down on the floor after the kick, seen from the floor beside
  // him: the chapter's beat is that the big man doubles over and clutches
  // himself, and from the doorway camera he was standing at the frame's edge
  downed:      { pos: [0.95, 0.62, 1.95], tgt: [2.25, 0.30, 0.60] },
  bald:        { pos: [1.45, 1.55, 2.9],  tgt: [2.8, 1.3, 0.95] },
  // the men in the room by the door, seen from the room
  crowd:       { pos: [0.55, 1.72, 2.55], tgt: [2.95, 1.25, 1.35] },
  // the same men, on their knees
  crowdKneel:  { pos: [0.65, 1.35, 2.45], tgt: [2.70, 0.85, 1.25] },
  twoshot:     { pos: [0.10, 1.75, 3.20], tgt: [2.50, 0.95, -0.20] },
  low:         { pos: [2.1, 0.6, 2.4],    tgt: [1.15, 1.2, 0.25] },
  floor:       { pos: [1.10, 0.60, 2.50], tgt: [2.35, 0.70, 0.75] },
  stool:       { pos: [0.3, 1.25, 2.15],  tgt: [1.4, 0.95, 0.2] },
  // the money on the floor, and the two of them over it
  money:       { pos: [1.05, 1.40, 0.35], tgt: [2.45, 0.85, -1.30] },
  moneyFace:   { pos: [1.60, 1.48, -0.20], tgt: [2.50, 1.15, -1.45] },
  corridor:    { pos: [3.0, 1.55, 2.45],  tgt: [5.4, 1.35, 0.4] },
  // The corridor cameras stand in the corridor, just past the door, and look
  // down it: from inside the room they stood in the doorway itself, where
  // Bald Head's men have to stand when they come in, and a man half a metre
  // from the lens fills the frame. The neighbours stand further down the
  // corridor, spread along its depth, and each of them gets a camera of its
  // own. The door leaf is folded back for these shots.
  neighAll:    { pos: [3.95, 1.55, 1.45], tgt: [5.30, 1.05, 1.15] },
  neigh:       { pos: [3.90, 1.45, 1.25], tgt: [4.90, 1.05, 0.90] },
  neigh2:      { pos: [4.00, 1.50, 1.40], tgt: [5.60, 1.10, 1.20] },
  neigh3:      { pos: [3.95, 1.52, 1.50], tgt: [6.20, 1.15, 1.55] },
  // a close view of Bald Head at the door: the man who is speaking, and the
  // sneer that the words say
  baldFace:   { pos: [1.95, 1.6, 2.35],  tgt: [2.78, 1.40, 0.92] },
  // Bald Head down on the floor after the kick, seen from above his shoulder
  // as he roars up at Chen Ping
  baldFloor:  { pos: [1.85, 1.05, 2.15], tgt: [2.32, 0.52, 0.58] },

  // low and near: Chen Ping helping his mother up off the floor
  help:       { pos: [0.55, 1.20, 2.20],  tgt: [1.95, 0.75, 0.35] },
  // the mother close by the door
  motherFace: { pos: [1.75, 1.5, 2.0],    tgt: [2.62, 1.34, 0.98] },
  // the mother on the stool, calling across the room: the lines where she is
  // there and the camera called `mother` is still aimed at the door
  call:       { pos: [1.20, 1.50, 1.20],  tgt: [1.35, 1.05, 0.20] },
  // the mother close on the stool, where she sits after the beating
  stoolFace:  { pos: [1.7, 1.4, 1.9],     tgt: [1.32, 1.12, 0.25] },
  // the mother shoving Chen Ping back towards the inner room
  push:       { pos: [0.60, 1.55, 3.00],  tgt: [2.00, 1.05, 0.60] },
  // Chen Ping and the men dropping to their knees
  kneel:      { pos: [0.35, 1.58, 3.15],  tgt: [2.05, 1.05, 0.95] },
  // Bald Head on his knees, bowed
  kneelFace:  { pos: [1.15, 0.95, 2.35],  tgt: [2.35, 0.80, 0.78] },
  // Bald Head limping out through the door with his men
  leave:      { pos: [1.30, 1.50, 2.60],  tgt: [3.35, 1.10, 1.10] },
  // the framed photograph on the wall of Chen Ping's room, and him beside it
  photo:      { pos: [0.2, 1.45, 0.9],    tgt: [-1.9, 1.3, -2.0] },
  // the mother pushing Chen Ping back into the inner room: the two of them
  // at the inner door, with the room's own door behind the camera, so the
  // corridor and the men waiting in it are nowhere in the shot
  shove:      { pos: [2.55, 1.50, 1.40],  tgt: [-0.85, 1.10, -0.72] },
};

/**
 * The light each look carries. The fill is one light: its colour and strength
 * here are the sum of the look's own fill and the winter fill that used to
 * sit behind it, so removing the second light changed nothing in the picture.
 */
export const LOOKS = {
  cold:  { bulb: '#dce9f4', bulbI: 13.0, corridor: '#a8c4dc', corridorI: 0.9,  fill: '#90a6b9', fillI: 0.90, hemi: 0.42, exposure: 1.04 },
  warm:  { bulb: '#ffc98a', bulbI: 19.0, corridor: '#b9cfe0', corridorI: 0.8,  fill: '#9c9692', fillI: 0.83, hemi: 0.46, exposure: 1.08 },
  blood: { bulb: '#ff9a72', bulbI: 16.0, corridor: '#c06a5a', corridorI: 0.75, fill: '#847d82', fillI: 0.78, hemi: 0.4,  exposure: 1.06 },
  dark:  { bulb: '#bfd0e0', bulbI: 10.0, corridor: '#8fa6bb', corridorI: 0.6,  fill: '#758794', fillI: 0.70, hemi: 0.34, exposure: 1.0 },
  flash: { bulb: '#dcefff', bulbI: 26.0, corridor: '#cfe6ff', corridorI: 1.3,  fill: '#a4bfd4', fillI: 1.13, hemi: 0.55, exposure: 1.18 },
  // the corridor with the light turned up on it, so the three neighbours who
  // are watching from it are figures in the picture and not marks on the floor
  watch: { bulb: '#cfdcec', bulbI: 12.0, corridor: '#e4eefa', corridorI: 2.8,  fill: '#93a7ba', fillI: 0.95, hemi: 0.5,  exposure: 1.05 },
};

// Mark shorthand for the shot table.
const INNER = [-2.45, -1.45];
const INNER_DOOR = [-1.3, -0.5];
const DOOR_IN = [2.62, 1.0];
const DOOR_OUT = [3.95, 1.0];
const CORNER = [2.72, -1.72];
const STOOL = [1.3, 0.15];
const CENTRE = [0.1, 0.15];
// where the mother stands when she has just pushed Chen Ping into the inner
// room: close behind him, on the room side of the inner door
const PUSHED = [-0.45, -0.90];
// and where Chen Ping ends up, one step further into the inner room
const PUSHED_IN = [-1.25, -0.55];

const MEN_CORRIDOR = {
  man1: [4.25, 0.45], man2: [4.6, 1.35], man3: [4.45, 2.05], man4: [5.05, 1.9],
};
// The neighbours stand down the corridor, spread along its depth so that the
// camera at the door can see all three of them.
const NEIGH_CORRIDOR = { neigh1: [4.90, 0.90], neigh2: [5.60, 1.20], neigh3: [6.20, 1.55] };

/** One entry per line of the chapter. */
const RAW = {
  1:  { cam: 'chen', look: 'cold', beat: { chen: [INNER, 'stand'] } },
  2:  { cam: 'photo', look: 'cold', beat: { chen: [INNER, 'folded'] } },
  3:  { cam: 'chenWide', look: 'cold', beat: { chen: [-2.0, -0.9, 'stand'] } },

  4:  { cam: 'door', look: 'cold', fx: 'knock', beat: { mother: [DOOR_IN, 'plead'] } },
  5:  { cam: 'mother', look: 'warm', beat: { mother: [DOOR_IN, 'plead'] } },
  6:  { cam: 'chen', look: 'warm', beat: { chen: [INNER_DOOR, 'stand'] } },
  7:  { cam: 'chenFace', look: 'warm', beat: { chen: [INNER_DOOR, 'folded'] } },
  8:  { cam: 'mother', look: 'warm', beat: { mother: [DOOR_IN, 'stop'] } },
  9:  { cam: 'shove', look: 'warm', fx: 'push', beat: { chen: [PUSHED_IN, 'stand'], mother: [PUSHED, 'stop'] } },
  10: { cam: 'door', look: 'warm', fx: 'door',
       beat: { bald: [DOOR_OUT, 'stop'], mother: [DOOR_IN, 'plead'],
               man1: [3.05, 0.45, 'stand'], man2: [3.25, 0.95, 'stand'],
               man3: [3.00, 1.55, 'stand'], man4: [2.55, 1.75, 'stand'] } },
  11: { cam: 'bald', look: 'warm', beat: { bald: [DOOR_IN, 'stop'] } },
  12: { cam: 'twoshot', look: 'warm', beat: { bald: [DOOR_IN, 'stop'], mother: [DOOR_IN, 'plead'] } },
  13: { cam: 'mother', look: 'warm', beat: { mother: [DOOR_IN, 'plead'] } },
  14: { cam: 'bag', look: 'warm', fx: 'toBag', beat: { mother: [CORNER, 'carry'] } },

  15: { cam: 'neighAll', look: 'watch', beat: { ...NEIGH_CORRIDOR } },
  16: { cam: 'neigh', look: 'watch', beat: { neigh1: [4.90, 0.90, 'edge'] } },
  17: { cam: 'neigh2', look: 'watch', beat: { neigh2: [5.60, 1.20, 'edge'] } },
  18: { cam: 'neigh3', look: 'watch', beat: { neigh3: [6.20, 1.55, 'edge'] } },
  19: { cam: 'neighAll', look: 'watch',
       beat: { neigh1: [4.90, 0.90, "edge"], neigh2: [5.60, 1.20, "edge"], neigh3: [6.20, 1.55, "edge"] } },

  20: { cam: 'twoshot', look: 'warm', beat: { bald: [2.45, 0.95, 'reach'], mother: [CORNER, 'carry'] } },
  21: { cam: 'spill', look: 'warm', fx: 'spill', beat: { bald: [2.62, -1.50, 'rummage'] } },
  22: { cam: 'bald', look: 'warm', beat: { bald: [2.45, 0.95, 'stop'] } },
  23: { cam: 'twoshot', look: 'warm', beat: { bald: [2.45, 0.95, 'reach'] } },
  24: { cam: 'mother', look: 'warm', beat: { mother: [2.5, 0.9, 'plead'] } },
  25: { cam: 'motherFace', look: 'warm', beat: { mother: [2.5, 0.9, 'stand'] } },

  26: { cam: 'twoshot', look: 'blood', fx: 'kick', beat: { bald: [2.3, 0.9, 'reach'], mother: [2.35, 0.42, 'doubled'] } },
  27: { cam: 'help', look: 'blood', beat: { chen: [1.75, 0.3, 'rush'], mother: [2.35, 0.42, 'doubled'] } },
  28: { cam: 'low', look: 'blood', fx: 'rush', beat: { chen: [1.55, 0.35, 'rush'], mother: [2.35, 0.42, 'doubled'] } },
  29: { cam: 'crowd', look: 'blood', beat: { man1: [2.95, 0.9, 'flinch'], man2: [3.25, 1.35, 'flinch'], man3: [3.1, 1.85, 'flinch'] } },
  30: { cam: 'twoshot', look: 'blood', beat: { mother: [2.2, 0.7, 'stop'], chen: [1.5, 0.5, 'stop'] } },
  31: { cam: 'mother', look: 'blood', beat: { mother: [2.4, 0.55, 'plead'] } },
  32: { cam: 'twoshot', look: 'blood', beat: { chen: [1.45, 0.6, 'stand'], mother: [2.4, 0.55, 'plead'] } },
  33: { cam: 'chenRoom', look: 'blood', beat: { chen: [1.45, 0.6, 'stop'], mother: [STOOL, 'seated'] } },
  34: { cam: 'baldFace', look: 'blood', beat: { bald: [2.45, 1.0, 'point'] } },

  35: { cam: 'bald', look: 'blood', beat: { bald: [2.45, 1.0, 'folded'] } },
  36: { cam: 'twoshot', look: 'blood', beat: { bald: [2.45, 1.0, 'point'] } },
  37: { cam: 'bald', look: 'blood', beat: { bald: [2.45, 1.0, 'folded'] } },
  38: { cam: 'crowd', look: 'blood', beat: { man1: [2.95, 0.9, 'folded'], man2: [3.25, 1.35, 'folded'], man3: [3.1, 1.85, 'folded'] } },
  39: { cam: 'chenRoomFace', look: 'blood', fx: 'laugh', beat: { chen: [1.6, 0.55, 'folded'] } },
  40: { cam: 'chenRoom', look: 'blood', beat: { chen: [1.6, 0.55, 'stop'] } },
  41: { cam: 'baldFace', look: 'blood', beat: { bald: [2.45, 1.0, 'point'] } },
  42: { cam: 'bald', look: 'blood', beat: { bald: [2.45, 1.0, 'point'] } },
  43: { cam: 'chenRoomFace', look: 'blood', beat: { chen: [1.6, 0.55, 'folded'] } },
  44: { cam: 'stool', look: 'blood', beat: { mother: [STOOL, 'bristle'], chen: [1.5, 0.5, 'stop'] } },
  45: { cam: 'stoolFace', look: 'blood', beat: { mother: [STOOL, 'bristle'] } },
  46: { cam: 'chenRoomFace', look: 'dark', beat: { chen: [1.6, 0.55, 'point'] } },

  47: { cam: 'low', look: 'dark', fx: 'cold', beat: { chen: [1.75, 0.75, 'point'] } },
  48: { cam: 'crowd', look: 'dark', beat: { man1: [2.95, 0.9, 'folded'], man2: [3.25, 1.35, 'folded'], man3: [3.1, 1.85, 'folded'] } },
  49: { cam: 'wide', look: 'dark', fx: 'hush' },
  50: { cam: 'bald', look: 'dark', beat: { bald: [2.45, 1.0, 'stop'] } },
  51: { cam: 'twoshot', look: 'dark', fx: 'punch', beat: { bald: [2.2, 0.95, 'reach'] } },
  52: { cam: 'chenRoomFace', look: 'dark', fx: 'punch', beat: { chen: [1.75, 0.75, 'recoil'] } },
  53: { cam: 'twoshot', look: 'flash', fx: 'boom' },
  54: { cam: 'downed', look: 'flash', fx: 'kick', beat: { chen: [1.60, 1.10, 'point'], bald: [2.20, 0.70, 'downed'] } },
  55: { cam: 'stool', look: 'blood', beat: { mother: [STOOL, 'plead'], chen: [1.7, 0.7, 'point'] } },
  56: { cam: 'call', look: 'blood', beat: { mother: [STOOL, 'plead'] } },
  57: { cam: 'stool', look: 'blood', beat: { mother: [STOOL, 'bristle'], chen: [1.7, 0.7, 'stop'] } },
  58: { cam: 'baldFloor', look: 'dark', beat: { bald: [2.30, 0.50, 'downed'] } },
  59: { cam: 'floor', look: 'blood', beat: { bald: [2.30, 0.50, 'downed'] } },
  60: { cam: 'twoshot', look: 'blood', fx: 'rush',
       beat: { chen: [1.6, 0.6, 'stop'],
               man1: [2.4, 0.85, 'rush'], man2: [2.65, 1.3, 'rush'],
               man3: [2.5, 1.75, 'rush'], man4: [2.85, 1.5, 'rush'] } },
  61: { cam: 'chenRoom', look: 'flash', fx: 'charge',
       beat: { chen: [1.6, 0.6, 'point'],
               man1: [2.4, 0.85, 'kneel'], man2: [2.65, 1.3, 'kneel'],
               man3: [2.5, 1.75, 'kneel'], man4: [2.85, 1.5, 'kneel'] } },
  62: { cam: 'bald', look: 'flash', beat: { bald: [2.45, 0.85, 'recoil'] } },
  63: { cam: 'neighAll', look: 'watch',
       beat: { neigh1: [4.90, 0.90, "edge"], neigh2: [5.60, 1.20, "edge"], neigh3: [6.20, 1.55, "edge"] } },
  64: { cam: 'chenRoom', look: 'dark', beat: { chen: [1.8, 0.8, 'point'] } },

  65: { cam: 'chenRoomFace', look: 'dark', beat: { chen: [1.8, 0.8, 'point'] } },
  66: { cam: 'bald', look: 'dark', beat: { bald: [2.45, 0.85, 'kneel'] } },
  67: { cam: 'floor', look: 'dark', beat: { bald: [2.30, 0.85, 'kneel'] } },
  68: { cam: 'crowd', look: 'dark',
       beat: { bald: [2.3, 0.7, 'kneel'], man1: [2.5, 0.8, 'kneel'], man2: [2.7, 1.3, 'kneel'],
               man3: [2.6, 1.8, 'kneel'], man4: [2.9, 1.5, 'kneel'] } },
  69: { cam: 'chenRoom', look: 'dark', beat: { chen: [1.8, 0.8, 'point'] } },
  70: { cam: 'low', look: 'dark', beat: { chen: [1.8, 0.8, 'stop'] } },
  71: { cam: 'leave', look: 'dark', fx: 'leave',
       beat: { bald: [3.35, 1.0, 'folded'], man1: [3.85, 0.55, 'stand'], man2: [3.95, 1.15, 'stand'], man3: [4.05, 1.60, 'stand'], man4: [4.15, 1.35, 'stand'] } },
};

export const CARD = {
  head: { title: 'THE KNOCK', sub: 'chapter two' },
  tail: { title: 'THE KNOCK', sub: 'a diorama in seventy-one shots' },
  credits: 'built in code · chapter two of the story',
};

// A placement in the table is written flat — [x, z] or [x, z, pose] — and is
// normalised here to [mark, pose], which is what the stage reads.
const norm = (spec) => (Array.isArray(spec[0]) ? spec : [[spec[0], spec[1]], spec[2]]);

export const SHOTS = Object.fromEntries(
  Object.entries(RAW).map(([n, shot]) => [
    n,
    {
      ...shot,
      beat: Object.fromEntries(Object.entries(shot.beat || {}).map(([who, spec]) => [who, norm(spec)])),
    },
  ])
);
