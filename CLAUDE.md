# Choudo — CLAUDE.md

Choudo finds you **the fit you love, for less**. Give it a tee that fits you perfectly, and
it shows cheaper tees that fit the same way, with the exact size to buy. It compares real
garment measurements (from brands' size charts), not size labels.

Product plan and source of truth for scope:
`docs/superpowers/specs/2026-12-21-same-fit-for-less-design.md`. We're on step 1, proving
the matching. The app on screen is still the earlier version: called Nimbus, a virtual
try-on with a mannequin. That changes when the new home screen is built.

Team of two: Ryo (data + fit engine), Derek (interface). Keep code readable; prefer small,
well-named modules over clever ones.

## Hard constraints (v1)
- **Guest only.** No accounts, no login, no backend user data. Anything stored stays on
  the device (`localStorage`).
- **No face, no photo, no camera.** Body input = height + weight, plus optional
  chest / waist / hips / inseam overrides.
- **No AR, body scanning, or photo avatars yet.** Keep the mannequin behind one component
  so a 3D/SMPL renderer can replace it later — but don't build it.
- **No scraping.** Garment data comes from the hand-made seed file
  `app/src/domain/garments/seed.json`. Rows not taken from a real, cited size chart are
  marked `"placeholder": true`.

## Stack
- React + TypeScript + Vite (web app, mobile-first), in `app/`.
- Vitest for unit tests (`*.test.ts` next to the code they test).
- Mannequin is a 2D parametric SVG — no Three.js until a real body model is worth it.
- No state library, no UI kit. Plain React state, a small `localStorage` hook, plain CSS.

## Layout
```
app/src/
  domain/        pure TypeScript, no React, never imports from ui/
    units.ts     cm/in, kg/lb conversion. Everything internal is cm and kg.
    body/        estimateBody(input) -> BodyMeasurements
    garments/    schema types, seed.json, validator
    fit/         fitGarment(body, garment, size) -> per-zone fit results
    match/       findMatches(tee, garments) -> tees that fit the same, and in which size.
                 rules.ts = limits; fitTest.ts = scores them against testers' answers
    csv.ts       reads spreadsheet exports
  ui/            React
    screens/     BodyScreen (input), FittingRoom (browse + size + fit)
    components/  Mannequin/ (pure geometry.ts, topShape.ts, photoWarp.ts + SVG), GarmentCarousel, SizePicker,
                 FitReadout, TapeScale, SegmentedControl
    state/       usePersistentState (localStorage), stored.ts (keys + guards), outfit.ts
    fitText.ts   all user-facing fit wording
    styles.css   design tokens (colours, type scale)
data/fit-test/        tester instructions and answer sheets (codes like T01, never names)
src/, tests/, data/   (repo root) original Python chest-fit engine + real tee CSV.
                      Kept as the reference spec; the app's engine is the TS port.
```
Rule: **body estimation, the fit engine, and garment data stay in `domain/`** with clear
inputs/outputs and unit tests. UI only calls their public functions.

## Fit rules (summary — source of truth is `domain/fit/`)
- Girth zones (chest, waist, hips): ease = garment − body (cm).
  Labels: tight / fitted / relaxed / loose (ported from `src/fit.py`, converted to cm).
- Length zones (top length, sleeve, inseam): garment − target length derived from body.
  Labels: short / good / long.
- Missing or unverified garment measurements give `unknown`, never a guess
  (same rule as `src/report.py`'s "Method unverified").
- Flat (half-chest) chart values are doubled to full circumference.
- A size's overall result is never "good" when a girth couldn't be checked; it's "unknown"
  (unless something is definitely bad). `recommendSize` never picks a size on length alone.
- Stretch fabric moves the "tight" boundary (`STRETCH_ALLOWANCE` in `rules.ts`).
- Woven shirts currently use the tee chest thresholds — likely too strict; tune in `rules.ts`.

## Matching rules (summary — source of truth is `domain/match/rules.ts`)
- Compares garment to garment: chest (measured flat) and length. No body needed.
- Very close: chest within 1 cm, length within 1.5 cm. Close: within 2 cm and 3 cm.
  Anything further off isn't shown. These are starting guesses. `npm run fit-test` checks
  "close" against real people; "very close" is our own call and must stay the tighter one.
- One size per tee: the closest. Tees only, and never placeholder garments.
- No chest, no length, or an unverified chest method means no match, never a guess.

## Commands (run from `app/`)
```bash
npm install        # install
npm run dev        # dev server at http://localhost:5173 (also on your LAN for phones)
npm test           # unit tests, once
npm run test:watch # unit tests, watch mode
npm run check      # typecheck + tests — gate every commit on this exiting 0
npm run build      # typecheck + production build
npm run fit-test   # how well the matching limits agree with testers' answers
```
Logic that can be pure (geometry, form parsing, wording) lives in its own `.ts` file with
tests; components stay thin. localStorage keys are versioned (`nimbus.body.v1`): bump the
version when a stored shape changes.
Python reference (repo root): `python -m pytest`, `python -m src.report --chest 38`.

## Working agreements
- Small steps, one commit per working piece; `npm run check` must pass before committing.
- If something is ambiguous, ask rather than guess.
