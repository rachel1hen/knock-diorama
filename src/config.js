// Small numeric helpers shared by the scene, the cast and the story clock.
// Scenes use metres, seconds and radians. Nothing here touches Three.js.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Linear blend. */
export const lerp = (a, b, k) => a + (b - a) * k;

/** Hermite smoothstep from 0 at a to 1 at b. */
export const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a || 1), 0, 1);
  return k * k * (3 - 2 * k);
};

/** A value that ramps in over [a,b], holds, then ramps out over [c,d]. */
export const seg = (x, a, b, c, d) => smooth(a, b, x) * (1 - smooth(c, d, x));

/** Deterministic hash → 0..1. No Math.random anywhere in this project. */
export const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

/** A slow breathing pulse, 0..1, phase in turns. */
export const pulse = (t, period, phase = 0) => 0.5 + 0.5 * Math.sin((t / period + phase) * Math.PI * 2);

/** Ease choices for beats. */
export const EASE = {
  linear: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  inout: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
};
