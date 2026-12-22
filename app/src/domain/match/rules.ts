/**
 * How close two tees must be to count as the same fit. Tune matching here, not
 * in matchEngine.ts.
 *
 * Chest limits are for the shirt laid flat (armpit to armpit), because that's how
 * people measure and talk about it. 1 cm flat is 2 cm around the body.
 *
 * These are starting guesses. `npm run fit-test` checks them against real people.
 */

export interface MatchLimits {
  chestFlatCm: number;
  lengthCm: number;
}

export const VERY_CLOSE: MatchLimits = { chestFlatCm: 1, lengthCm: 1.5 };

/** Anything further off than this isn't shown as a match. */
export const CLOSE: MatchLimits = { chestFlatCm: 2, lengthCm: 3 };
