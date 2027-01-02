/**
 * How the tag moves on its string: under her finger, and by itself once she lets go. Worklets, as they run
 * every frame on the UI thread. Lengths in pt, the lean in degrees (to her left is more than 0).
 */

/** The string, at rest. */
export const REST = 74;
/** Stretched this far past it, it snaps. */
export const SNAP = 84;
/** What's left of it. */
export const TORN = 26;

/** How much of a pull past its length the string gives. */
const GIVE = 0.8;
const SHORTEST = 8;
const MOST_LEAN = 75;
const DEGREES = 180 / Math.PI;
/** The longest step between two frames (s): a stall is no leap. */
const MAX_DT = 0.032;

/**
 * The string while she holds the tag: `dx`, `dy` from where it's fixed to her finger, and `grip`, how far
 * below the string's end she took hold.
 */
export function pulled(dx: number, dy: number, grip: number): { length: number; lean: number; snaps: boolean } {
  'worklet';
  const away = Math.hypot(dx, dy) - grip;
  const length = Math.max(SHORTEST, away < REST ? away : REST + (away - REST) * GIVE);
  const lean = Math.atan2(-dx, Math.max(1, dy)) * DEGREES;
  return { length, lean: Math.max(-MOST_LEAN, Math.min(MOST_LEAN, lean)), snaps: length - REST > SNAP };
}

/** The tag in motion: its lean and how fast that changes (a second), the string's length and how fast that does. */
export interface Swing {
  lean: number;
  speed: number;
  length: number;
  pull: number;
}

/** The tag `dt` seconds on: it swings towards straight down, and the string springs towards `to`. */
export function swing(s: Swing, to: number, dt: number): Swing {
  'worklet';
  const t = Math.min(MAX_DT, dt);
  const speed = s.speed + (-46 * Math.sin(s.lean / DEGREES) * DEGREES - 2.1 * s.speed) * t;
  const pull = s.pull + (-420 * (s.length - to) - 17 * s.pull) * t;
  return { lean: s.lean + speed * t, speed, length: s.length + pull * t, pull };
}

/** Too little left to see. */
export function isStill(s: Swing, to: number): boolean {
  'worklet';
  return Math.abs(s.lean) + Math.abs(s.speed) < 0.25 && Math.abs(s.length - to) + Math.abs(s.pull) < 0.3;
}
