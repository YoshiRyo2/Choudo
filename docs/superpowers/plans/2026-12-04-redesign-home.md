# Redesign PR 2: For you as home, the new tab bar, and the Your size screen — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Skills to use, whichever execution method you're on:**

- `superpowers:using-git-worktrees`: branch `claude/redesign-home`, never main.
- `superpowers:test-driven-development` for every task's steps 1–4.
- `superpowers:systematic-debugging` when a test fails for a reason the step didn't predict.
- Read `.ux-profile.md` first. `vectorlab-ux-skills:page-patterns` (Task 3 is a form pattern; name it before markup), `vectorlab-ux-skills:forms`, `vectorlab-ux-skills:labels`, `vectorlab-ux-skills:verbs`, `vectorlab-ux-skills:viewports` (375 px and 1280 px), and `vectorlab-ux-skills:ux-audit` before Task 4's PR.
- `superpowers:verification-before-completion` before ticking a task or the PR done.
- `superpowers:requesting-code-review`, then `superpowers:finishing-a-development-branch` (open a PR, don't merge).

**Goal:** On the website, For you becomes home (when it has brand products), the tab bar becomes For you / Check a link / Saved / Your size with the Fitting room off it, and the body form becomes the editorial "Your size" screen that goes straight to For you and makes bust, waist and hips easy to add.

**Architecture:** App-level routing only (`app/src/App.tsx`, `TabBar`), one copy-and-layout pass on `BodyScreen`, and one small prop on `FittingRoom` and `HangTag`. No fit logic, no `packages/core/domain` change, no phone change.

**Tech Stack:** React 19, TypeScript, Vite, Vitest + Testing Library (existing).

**Spec:** Choudo design brief (project doc `claude/ui-design-brief.md`, Option A "editorial hang tag", 3 Dec 2026) and `.ux-profile.md`. The parts this PR needs are copied into Global Constraints. Add this plan to the repo as `docs/superpowers/plans/2026-12-04-redesign-home.md` in the first commit.

## Global Constraints

- Website only (`app/`). `mobile/` and `packages/core/domain/` unchanged; golden tests and `seed.json` untouched; fit wording unchanged.
- Follow `.ux-profile.md`: tokens already in `app/src/ui/styles.css` from #99 (ground `#fdfaf9`, ink `#2a2140`, muted `#6b5f73`, hairline `#ece3e4`, peach `#ffb59e` for the hang tag only, Bodoni Moda + Hanken Grotesk). No new colours or fonts. 44 px targets, visible ink focus ring, WCAG 2.1 AA.
- Sentence case, verb-first buttons, no arrows on buttons, no emoji.
- Opening tab: For you when the app has brand products to show (`brandProducts.length > 0`: dev, Test mode, or `BRAND_FEED_ON_WEB`); otherwise Check. The public site keeps opening on Check until the flag is on (a For you of ~13 garments would undersell the demand test).
- Tab bar, in this order: `For you` (tab `discover`), `Check a link` (tab `check`), `Saved` (tab `closet`), `Your size` (opens the body screen; not a tab). The Fitting room is no longer in the bar.
- Analytics: add one fixed event `check-opened` to `STEP_EVENTS`; `TAB_EVENTS` counts `check`, `discover`, `closet` and `fitting` each once per session (tracker's existing de-dup). Update the event list in CLAUDE.md. No new data in any event.
- Exact copy:
  - Your size, first run: h1 `Clothes from every brand, in your size.`; lede `Tell us your size once. Every piece then says which size to buy.`; submit `Show me clothes that fit`. Without a brand feed (the public site for now; added in review): h1 `Know your size before you buy.`; lede `Tell us your size once. Then paste a product link to see which size to buy.`; submit `Start checking sizes`.
  - Your size, editing: h1 `Your size`; lede `Change anything here and every answer updates.`; submit `Save`; cancel `Cancel` (existing).
  - Measurements heading (h2): `Bust, waist and hips` (women's) / `Chest, waist and hips` (men's). Note under it: `Optional. With your own numbers, most answers go from a rough guess to Fair or Good. A soft tape over light clothing is enough.`
  - Disclosure: `More measurements (inseam, bra size)` (women's) / `More measurements (inseam)` (men's).
  - Fitting room back button: `Back` (with a left chevron icon).
  - Closet screen's visible h1: `Saved`.

## Review Focus

1. Public build, flag off: opens on Check, and the bar still shows all four items (For you holds the catalogue garments). Test in Task 1.
2. Back from the Fitting room goes where you came from: "Try it on" from Check returns to Check; wearing an outfit from Saved returns to Saved; from For you's Fit details returns to For you. Test in Task 1.
3. A returning visitor with a saved body lands on the opening tab, never on the body screen or the fit-reference step. Test in Task 2.
4. Men's body type: heading `Chest, waist and hips`, disclosure without "bra size", no bra field anywhere. Test in Task 3.
5. Typed bust survives: a bust typed on first run, then edited via Your size → Cancel, is unchanged; Cancel returns to the tab you were on. Test in Task 3.

### Task 1: Opening tab, the new tab bar, and the Fitting room as a screen with Back

**Files:**

- Modify: `app/src/ui/components/TabBar.tsx` (+ `TabBar.css` if spacing needs it), `app/src/App.tsx`, `app/src/ui/analytics.ts`, `app/src/ui/screens/FittingRoom.tsx`, `app/src/ui/screens/Closet.tsx` (h1 text), `CLAUDE.md` (tabs and analytics list)
- Create: `app/src/ui/components/TabBar.test.tsx`
- Test: update `app/src/App.test.tsx`, `App.check.test.tsx`, `App.measured.test.tsx`, `App.public.test.tsx`, `App.brandFeed.test.tsx`, `analytics.test.ts` where they click `Fitting room` / `Closet` tabs or expect Check to be current on open

**Interfaces:**

- Produces: `openingTab(hasBrandFeed: boolean): Tab` exported from `TabBar.tsx` (`'discover'` when true, else `'check'`). `TabBar` props become `{ current: Tab; onChange: (tab: Tab) => void; onYourSize: () => void }`; `Tab` stays `'check' | 'fitting' | 'discover' | 'closet'`. When `current === 'fitting'`, no item has `aria-current`.
- Produces: `FittingRoom` gains `onBack: () => void`, rendered as a `Back` button at the start of `fitting__bar`.
- App: `tab` starts at `openingTab(brandProducts.length > 0)`; new state `fittingReturn: Tab` set to the current tab whenever `wear`/`tryOn` moves to `'fitting'`; `onBack={() => setTab(fittingReturn)}`; `onYourSize={editBody}`.

- [x] **Step 1: Write the failing tests**
  - `TabBar.test.tsx`: buttons in order `For you`, `Check a link`, `Saved`, `Your size`; no `Fitting room` button; `current="discover"` marks only For you `aria-current="page"`; `current="fitting"` marks none; clicking `Your size` calls `onYourSize` and not `onChange`; `openingTab(true) === 'discover'`, `openingTab(false) === 'check'`.
  - App (dev, brand products present): with a saved body, the `For you` tab is current on open.
  - `App.public.test.tsx` (public build, flag off): with a saved body, `Check a link` is current on open (Review Focus 1).
  - App: on Check, "Try it on" opens the Fitting room (its heading), no tab is current, and `Back` returns to Check with `Check a link` current; wearing an outfit from Saved, then `Back`, returns to Saved (Review Focus 2).
  - `analytics.test.ts`: `TRACK_EVENTS` includes `check-opened`.
- [x] **Step 2:** Run `cd app && npx vitest run src/ui/components/TabBar.test.tsx src/App.test.tsx src/App.check.test.tsx src/App.public.test.tsx src/ui/analytics.test.ts`: expect FAIL.
- [x] **Step 3: Implement.** Icons: keep the grid (For you), the chain link (Check a link), a heart for Saved (the save icon's path from `FeedCard.tsx`), and a tape-measure-like icon for Your size (`M6 3h12M6 3v18M18 3v18M6 9h4M6 15h4`). Update the other App tests that clicked the old tabs. CLAUDE.md: the tab list, the opening-tab rule, `check-opened`.
- [x] **Step 4:** Run the tests again, then `npm run check` at the root: PASS.
- [x] **Step 5:** Commit `feat(app): For you opens first when it has brand products; new tab bar; Fitting room with Back`

### Task 2: First run goes straight to the app

**Files:**

- Modify: `app/src/App.tsx` (the `BodyScreen` `onDone` branch)
- Test: `app/src/App.test.tsx`

**Interfaces:**

- Consumes: `openingTab` (Task 1).
- Behaviour: `onDone` on first run sets the body and goes to `'tabs'` at `openingTab(...)`; it no longer opens the fit-reference step (`AnchorScreen`). The fit reference stays reachable from the body screen when editing (existing `fitReference` section).

- [x] **Step 1: Write the failing tests**
  - Fresh visitor (no stored body): fill height and weight, press `Show me clothes that fit` → the opening tab is shown and no fit-reference heading appears.
  - Stored body: the app opens on the opening tab, not the body screen (Review Focus 3).
- [x] **Step 2:** Run `cd app && npx vitest run src/App.test.tsx`: FAIL.
- [x] **Step 3: Implement.**
- [x] **Step 4:** Run: PASS.
- [x] **Step 5:** Commit `feat(app): first run goes straight to the app; fit reference stays in Your size`

### Task 3: The Your size screen

**Pattern** (`page-patterns`): form.

**Files:**

- Modify: `app/src/ui/screens/BodyScreen.tsx`, `app/src/ui/screens/BodyScreen.css`, `app/src/ui/components/HangTag.tsx`
- Create: `app/src/ui/screens/BodyScreen.test.tsx`

**Interfaces:**

- Produces: `HangTag({ size, note = 'for you' }: { size: string; note?: string })`; `note` replaces the "for you" text. Existing callers unchanged.
- BodyScreen: first run (`initial === null`) vs editing, per the copy in Global Constraints. Layout: header (Wordmark; h1; lede; on first run only, `<span aria-hidden="true"><HangTag size="?" note="your size" /></span>` beside the h1, rotated +6° in CSS); units and "Size me in" controls (existing); height; weight; the Bust/Chest, waist and hips fieldset always open (the three `OVERRIDE_FIELDS` except `inseam`, existing placeholders showing the estimate); a disclosure (the existing `tape-section__toggle` pattern, collapsed unless one of its fields has a value) holding inseam and, for women's, bra size; fit reference (editing only, existing); submit; privacy line (existing). The Mannequin preview figure is removed; `EstimateList` stays (below the form on narrow screens, beside it at ≥ 768 px). Measurement inputs use Bodoni for the typed value, labels in Hanken 12–13 px muted, a 1.5 px bottom border at ≥ 3:1 (`--field-edge`), per the brief.

- [x] **Step 1: Write the failing tests** (`BodyScreen.test.tsx`)
  - First run: h1 `Clothes from every brand, in your size.`, submit `Show me clothes that fit`, the `?` hang tag is present and `aria-hidden`.
  - Editing (`initial` given): h1 `Your size`, submit `Save`, `Cancel` calls `onCancel`.
  - Women's: `Full bust`, `Waist`, `Hips` inputs visible without opening anything; heading `Bust, waist and hips`; `Inseam` and `Bra size` hidden until `More measurements (inseam, bra size)` is pressed; the disclosure starts open when `initial.overrides.inseamCm` is set.
  - Men's: heading `Chest, waist and hips`; disclosure `More measurements (inseam)`; no bra size field (Review Focus 4).
  - No element with the accessible name `Mannequin preview…`.
  - App-level (in `App.test.tsx`): type a bust on first run, open `Your size`, press `Cancel` → back on the same tab, and reopening `Your size` shows the bust unchanged (Review Focus 5).
- [x] **Step 2:** Run `cd app && npx vitest run src/ui/screens/BodyScreen.test.tsx src/App.test.tsx`: FAIL.
- [x] **Step 3: Implement.** Keep validation, units switching, bra-size rules and error behaviour exactly as they are; this task moves and relabels fields, it doesn't change them.
- [x] **Step 4:** Run: PASS. Then `npm run dev`, check the screen at 375 px and 1280 px (`viewports`) for first run and editing, women's and men's.
- [x] **Step 5:** Commit `feat(app): Your size, the editorial body screen with bust, waist and hips up front`

### Task 4: Final checks and PR

- [x] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out).
- [x] `cd app && npm run build && npm run dist:check` pass.
- [x] `git diff --stat origin/main -- mobile/ packages/core/domain/` is empty.
- [x] `vectorlab-ux-skills:ux-audit` on For you (tab bar), Check (tab bar), the Fitting room (Back) and Your size (first run and editing); fix what it finds.
- [x] If run with executing-plans, one whole-branch review with `superpowers:requesting-code-review` before pushing.
- [x] Push, open a PR into main: "Redesign PR 2: For you as home, new tab bar, Your size". Body: the opening-tab rule (and that the public site still opens on Check until `BRAND_FEED_ON_WEB`), the new bar, Fitting room with Back, first run skipping the fit-reference step, the Your size screen, the new `check-opened` event, and what's next (item page with size tabs and the optional measuring tape; Check restyle with "These fit you better"; the phone app).

## Ryo, after merging

Pull, stop every `npm run dev`, start one. In a private window (no saved body): fill height and weight → you land on For you. Tap a card's Try it on (a catalogue garment) → Fitting room → Back. Open Your size, add a bust, Save → brand cards move from Rough guess to Fair.
