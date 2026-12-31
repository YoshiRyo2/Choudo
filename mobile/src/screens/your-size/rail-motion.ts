/** From one tag's drop to the next. */
const APART = 230;
/** From this one on they come down together: a long rail isn't a long wait. */
export const LAST_APART = 5;

/** When each part of one tag's drop happens, in ms from its start: it falls, lands, turns to its size, and its name shows. */
export function dropTimes(index: number): { start: number; lands: number; turn: number; name: number; end: number } {
  const start = Math.min(index, LAST_APART) * APART;
  return { start, lands: start + 410, turn: start + 480, name: start + 900, end: start + 1130 };
}
