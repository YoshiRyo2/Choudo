# Phone redesign 1 of 3: the editorial look, the new tabs, and Your size — Implementation Plan

Run in Claude Code, in ~/Desktop/Nimbus/Choudo, on a fresh branch from main (at or after `479b512`, #107). Parts 2 (For you with brand products, swiping, the item page) and 3 (Check a link) follow as their own plans.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Skills to use, whichever execution method you're on:

- `expo:expo-overview` first (Expo SDK 58, expo-router native tabs), then `expo:expo-native-ui` and `expo:expo-design-system` for Tasks 1–2, `expo:expo-router` for Task 3.
- `superpowers:using-git-worktrees`: branch `claude/phone-redesign-1`, never main.
- `superpowers:test-driven-development` for every task's steps 1–4; `superpowers:systematic-debugging` for surprises.
- Read `.ux-profile.md` first; `vectorlab-ux-skills:page-patterns` (Your size is a form), `vectorlab-ux-skills:forms`, `vectorlab-ux-skills:labels`, `vectorlab-ux-skills:verbs`; `vectorlab-ux-skills:ux-audit` before Task 5's PR.
- `superpowers:verification-before-completion`, `superpowers:requesting-code-review`, then `superpowers:finishing-a-development-branch` (open a PR, don't merge).

**Goal:** The iPhone app takes the website's editorial look (Bodoni Moda + Hanken Grotesk, the new colours and corners), its tab bar becomes Check a link / For you / Saved / Your size with the Fitting room off it, and its body screen becomes the Your size screen with the website's copy and layout.

**Architecture:** Theme tokens in `mobile/src/theme/` mirror `app/src/ui/styles.css` (the source of truth). The Your size copy moves to `packages/core/ui-logic` so the website and the phone share it. Routing changes stay in `mobile/src/app/`. No fit logic changes.

**Tech Stack:** Expo SDK 58, React Native 0.88, expo-router native tabs, expo-font, Jest + React Native Testing Library (existing).

**Spec:** Choudo design brief (project doc `claude/ui-design-brief.md`, Option A) and what the website already does since #99–#106 (`app/src/ui/styles.css`, `app/src/ui/screens/BodyScreen.tsx`, `app/src/ui/components/TabBar.tsx`).

## Global Constraints

- Phone (`mobile/`) plus one shared copy module in `packages/core/ui-logic`. `app/` changes only to import that shared copy (same strings, so its tests don't change). `packages/core/domain/`, golden files and `seed.json` unchanged. Fit wording unchanged.
- Colours exactly as `styles.css :root` today: `bg #fdfaf9`, `surface #ffffff`, `ink #2a2140`, `muted #6b5f73`, `brand #ffb59e`, `tintStrong #efe8e5`, `tint #f6f1ef`, `line #ece3e4`, `blush #ff9c86`, `stamp #c8372d`, `tape #f2c12e`, `form #fff7f2`, `fitGood #2b7353`, `fitWarn #a0571a`, `fitBad #c8372d`; keep `inkDisabled`, `fieldEdge`, `placeholder`, recomputed the same way (`fieldEdge` = ink and line half and half). `peachSoft` and `peachTint` go: their uses become `tintStrong` and `tint`.
- Corners: `radius = { s: 4, m: 6, card: 4, sheet: 6, pill: 999 }`.
- Type: Bodoni Moda (display) for the wordmark, page titles and product names; Hanken Grotesk for everything else. `type.headline` Bodoni 36/500 (line height 40), `type.title` Bodoni 22/500 (26), `type.body` Hanken 16/500 (23), `type.small` Hanken 13/500 (19). Font files are Latin subsets made by `npm run fonts` (`mobile/scripts/subset-fonts.mjs`), static weights only: Bodoni Moda 500, 600, 700 (the display optical size where the source offers it); Hanken Grotesk 500, 600, 700, 800. M PLUS Rounded 1c files and its package are removed.
- Tab bar, in this order (native tabs, SF Symbols): `Check a link` (route `check`, `link`), `For you` (route `discover`, `square.grid.2x2`), `Saved` (route `closet`, `heart`), `Your size` (new route `your-size`, `ruler`). The app still opens on Check a link (`app/index.tsx`): the phone has no brand products until part 2. The Fitting room is no longer a tab; it opens from Try it on, with a Back button.
- Your size copy is the website's `COPY` (moved to core): first run on the phone uses the check variant (`Know your size before you buy.` / `Tell us your size once. Then paste a product link to see which size to buy.` / `Start checking sizes`); editing uses `Your size` / `Change anything here and every answer updates.` / `Save`. The girth heading, note, `More measurements …` disclosure and `est.` behaviour are as on the website.
- 44 pt touch targets; text contrast ≥ 4.5:1; no emoji; sentence case; verb-first buttons.

## Review Focus

1. Every screen still renders with the new tokens: no reference to a removed colour (`peachSoft`, `peachTint`) or font name survives; TypeScript catches the colours, a test catches the fonts. Test in Task 1.
2. Fonts fail to load (a missing file): the splash still hides and text falls back to the system font (existing behaviour kept). Test in Task 1.
3. First run goes Your size → Check a link, never the fit-reference step; the fit reference stays reachable from Your size when editing. Test in Task 4.
4. Back from the Fitting room returns to the screen that opened it (Check a link's Try it on, a saved outfit, Fit details); after a save-outfit or folder flow that used `dismissTo('/fitting-room')`, Back still leads somewhere sensible (the tabs). Test in Task 3.
5. Your size as a tab saves without leaving the tab bar, and Cancel/back doesn't strand the user on a screen with no tabs. Test in Task 4.

### Task 1: Tokens and fonts

**Files:**

- Modify: `mobile/src/theme/colors.ts`, `mobile/src/theme/radius.ts`, `mobile/src/theme/typography.ts` (`fonts.display*`, `fonts.text*`; `type` per Global Constraints), `mobile/src/app/_layout.tsx` (`useFonts` keys and files), `mobile/scripts/subset-fonts.mjs`, `mobile/package.json` (font source packages as devDependencies: `@expo-google-fonts/bodoni-moda`, `@expo-google-fonts/hanken-grotesk`; remove `@expo-google-fonts/m-plus-rounded-1c`), `mobile/assets/fonts/` (new subsets in, old out), `mobile/src/components/wordmark.tsx` (Bodoni 600, lowercase "choudo"), every file using `colors.peachSoft` / `colors.peachTint`
- Test: `mobile/src/components/themed-text.test.tsx`, a new `mobile/src/theme/theme.test.ts`

**Interfaces:**

- `fonts = { display: 'BodoniModa_500Medium', displaySemiBold: 'BodoniModa_600SemiBold', displayBold: 'BodoniModa_700Bold', text: 'HankenGrotesk_500Medium', textSemiBold: 'HankenGrotesk_600SemiBold', textBold: 'HankenGrotesk_700Bold', textExtraBold: 'HankenGrotesk_800ExtraBold' }` (keys are the `useFonts` family names; use the names the subset files are registered under).
- The old keys `fonts.medium`/`bold`/`extraBold` are replaced across `mobile/src` (61 uses): medium → `text`, bold → `textBold`, extraBold → `textExtraBold`, except headings that become `display` via `type.headline`/`type.title`.

- [ ] **Step 1: Write the failing tests**
  - `theme.test.ts`: `colors` equals the Global Constraints values (and has no `peachSoft`/`peachTint`); `radius` equals `{ s: 4, m: 6, card: 4, sheet: 6, pill: 999 }`; every `fonts` value is a key passed to `useFonts` in `_layout.tsx` (import the map the layout uses, exported as `FONT_FILES`); `type.headline.fontFamily === fonts.display`, `type.body.fontFamily === fonts.text`.
  - `themed-text.test.tsx`: `<ThemedText variant="headline">` renders with `fonts.display`, size 36.
  - Layout test (existing or new): when `useFonts` returns an error, the splash hides (Review Focus 2).
- [ ] **Step 2:** Run `cd mobile && npx jest src/theme src/components/themed-text.test.tsx`: FAIL.
- [ ] **Step 3:** Implement. Run `npm run fonts` to produce the subsets; commit them. `npx tsc --noEmit` must pass (it finds every removed colour).
- [ ] **Step 4:** Run `cd mobile && npx jest` and `npx tsc --noEmit`: PASS.
- [ ] **Step 5:** Commit `feat(mobile): the editorial look: Bodoni Moda, Hanken Grotesk, new colours and corners`

### Task 2: Shared Your size copy (core)

**Files:**

- Create: `packages/core/ui-logic/screens/bodyText.ts` (+ `bodyText.test.ts`)
- Modify: `app/src/ui/screens/BodyScreen.tsx` (import `BODY_COPY` instead of its local `COPY`, plus the girth heading, note and disclosure strings it has inline)

**Interfaces:**

- `BODY_COPY: { editing; feed; check }`, each `{ title: string; lede: string; submit: string }`, the website's exact strings.
- `girthHeading(bodyType: BodyType): string` (`Bust, waist and hips` / `Chest, waist and hips`), `GIRTH_NOTE: string`, `moreMeasurementsLabel(bodyType: BodyType): string`, `estimateNote(value: string, unit: string): string` (`Our estimate: <value> <unit>. Leave blank to use it.`): all moved from the website unchanged.

- [ ] **Step 1: Write the failing tests:** each string equals the website's current text (copy them from `BodyScreen.tsx` before moving).
- [ ] **Step 2:** Run `npx vitest run packages/core/ui-logic/screens/bodyText.test.ts`: FAIL.
- [ ] **Step 3:** Implement; the website imports them.
- [ ] **Step 4:** Run `npm run check` at the root: PASS (the website's tests unchanged).
- [ ] **Step 5:** Commit `refactor: Your size copy lives in core, shared by web and phone`

### Task 3: The new tab bar; the Fitting room as a pushed screen

**Files:**

- Modify: `mobile/src/app/(tabs)/_layout.tsx`, `mobile/src/app/_layout.tsx` (Stack screen `fitting-room`)
- Move: `mobile/src/app/(tabs)/fitting-room.tsx` → `mobile/src/app/fitting-room.tsx`
- Create: `mobile/src/app/(tabs)/your-size.tsx`
- Modify: callers that navigate to the Fitting room (`router.push('/fitting-room')` from Try it on; `save-outfit.tsx`, `fit-details.tsx`, `folder/[id].tsx`, `dev/mannequin.tsx` keep working with the new route), `mobile/src/screens/fitting-room/` (a Back button at the top: `router.canGoBack() ? router.back() : router.replace('/')`, accessibility label `Back`), `mobile/src/screens/closet/` (visible title `Saved`)
- Test: `mobile/src/tests/` route tests (tabs, fitting room, closet)

**Interfaces:**

- Tabs per Global Constraints. `your-size.tsx` renders the body screen in editing mode (Task 4) inside the tab.

- [ ] **Step 1: Write the failing tests**
  - The tab layout renders four triggers in the order `Check a link`, `For you`, `Saved`, `Your size`; no `Fitting room` trigger.
  - From Check a link, Try it on opens the Fitting room; its `Back` returns to Check a link (Review Focus 4). From a saved outfit, `Back` returns to Saved.
  - Saved shows the title `Saved`.
- [ ] **Step 2:** Run `cd mobile && npx jest src/tests`: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `cd mobile && npx jest`: PASS (re-run `src/tests/check-route.test.tsx` alone if its first test times out).
- [ ] **Step 5:** Commit `feat(mobile): Check a link, For you, Saved, Your size; the Fitting room opens from Try it on`

### Task 4: The Your size screen

Pattern (`page-patterns`): form.

**Files:**

- Modify: `mobile/src/screens/body/index.tsx`, `mobile/src/app/body.tsx` (first run only), `mobile/src/app/(tabs)/your-size.tsx`, `mobile/src/components/number-field.tsx` (`estimateNote`, as the website's `NumberInput`)
- Test: `mobile/src/screens/body/body-screen.test.tsx`, `mobile/src/tests/` (first-run route)

**Interfaces:**

- Consumes: `BODY_COPY`, `girthHeading`, `GIRTH_NOTE`, `moreMeasurementsLabel`, `estimateNote` (Task 2).
- Layout as the website's Your size: Wordmark; title (`type.headline`) and lede; on first run a small decorative hang tag `?` / `your size` beside the title (peach `brand` fill, ink text, rotated 6°, `accessibilityElementsHidden`); units and "Size me in" controls; height; weight; the girth fieldset (bust or chest, waist, hips) always shown with its heading and note, `est.` beside each empty estimate; the `More measurements …` disclosure (inseam, and bra size for women's), open when one of them has a value; fit reference (editing only); submit; privacy line. The mannequin preview is removed; the estimate list stays below the form.
- First run (`app/body.tsx`): submit saves and goes to `/` (Check a link); it no longer routes to `/fit-reference?first=1` (Review Focus 3).
- Editing (the `Your size` tab): submit `Save` saves and stays on the tab with a brief confirmation (an accessible announcement `Saved`); no Cancel button in the tab (Review Focus 5).

- [ ] **Step 1: Write the failing tests**
  - First run: title `Know your size before you buy.`, submit `Start checking sizes`; Women's clothes and ft, lb selected by default; `Full bust`, `Waist`, `Hips` visible without opening anything; `Inseam` hidden until `More measurements (inseam, bra size)` is pressed; no mannequin preview.
  - Men's clothes: heading `Chest, waist and hips`; disclosure `More measurements (inseam)`; no bra size.
  - An empty bust with height and weight entered shows `est.`; typing hides it.
  - First run submit lands on Check a link and never on the fit-reference screen (Review Focus 3).
  - The `Your size` tab: title `Your size`, `Save` keeps the tab bar on screen and announces `Saved`; the fit reference section is there (Review Focus 5).
- [ ] **Step 2:** Run `cd mobile && npx jest src/screens/body src/tests`: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `cd mobile && npx jest` and `npx tsc --noEmit`: PASS.
- [ ] **Step 5:** Commit `feat(mobile): Your size, as on the website`

### Task 5: Final checks and PR

- [ ] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out).
- [ ] `cd app && npm run build && npm run dist:check` pass (the website only changed its imports).
- [ ] `git diff --stat origin/main -- packages/core/domain/` is empty; golden files untouched.
- [ ] `grep -rn "MPLUSRounded\|peachSoft\|peachTint" mobile/src` finds nothing.
- [ ] Expo Go check on Ryo's iPhone is his (below); in the cloud, render each tab's root screen in a Jest snapshot-free smoke test so nothing crashes on mount.
- [ ] `vectorlab-ux-skills:ux-audit` on Your size (first run and tab) and the tab bar; fix what it finds.
- [ ] If run with executing-plans, one whole-branch review with `superpowers:requesting-code-review` before pushing.
- [ ] Push, open a PR into main: "Phone redesign 1: the editorial look, new tabs, Your size". Body: the new tokens and fonts, the tabs, the Fitting room from Try it on, Your size, the shared copy, and that For you (brand products, swiping, the item page) and Check a link come in parts 2 and 3.

## Ryo, after merging

Pull. `cd mobile && npx expo start --tunnel`, scan the QR with the iPhone Camera (Expo Go). Delete the app's data first (Expo Go: shake → reload; or long-press the project in Expo Go → Clear data) to see the first run: Your size → Check a link. Look through each tab: new fonts and colours everywhere, the tab bar, Saved, the Fitting room from Try it on with Back.
