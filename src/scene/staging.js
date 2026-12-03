// The stage rule, as a function of its inputs.
//
// A shot names what it changes; every other actor keeps the place and the pose
// the last shot gave it. The rule lives here, apart from the renderer, for two
// reasons: the checker can call it without a browser, and the stage for a given
// line is the same however many times it has been asked for — so the frame for
// a time on the clock does not depend on the frames that came before it.

/** The stage as the cast stands before the first shot. */
export function stageFrom(cast) {
  const state = {};
  for (const [name, a] of Object.entries(cast)) {
    state[name] = { x: a.group.position.x, z: a.group.position.z, yaw: a.group.rotation.y, pose: 'stand' };
  }
  return state;
}

/** One shot's change to the stage. Actors the shot does not name are left alone. */
export function applyShot(state, shot) {
  for (const [who, spec] of Object.entries((shot && shot.beat) || {})) {
    const s = state[who];
    if (!s) continue;
    const [mark, pose] = spec;
    if (mark) {
      s.x = mark[0];
      s.z = mark[1];
      // a figure faces the other half of the room unless it is told otherwise
      s.yaw = Math.atan2(1.6 - mark[0], 0.6 - mark[1]);
    }
    if (pose) s.pose = pose;
  }
  return state;
}

/**
 * The stage for the shot of line `n`: the table read from the first line up to
 * `n`, and nothing else. The same `n` always gives the same stage.
 */
export function stageAt(base, shots, n) {
  const state = {};
  for (const [name, s] of Object.entries(base)) state[name] = { ...s };
  for (let i = 1; i <= n; i++) applyShot(state, shots[i]);
  return state;
}
