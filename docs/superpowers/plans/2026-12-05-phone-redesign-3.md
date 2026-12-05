# Phone redesign 3 of 3: Check a link in the editorial look, with "These fit you better" — Implementation Plan

Run in Claude Code, in ~/Desktop/Nimbus/Choudo, on a fresh branch from main after `claude/phone-redesign-2` is merged.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Skills to use, whichever execution method you're on:

- `expo:expo-overview` first; `expo:expo-native-ui`, `expo:expo-router` (Task 3's tile navigation).
- `superpowers:using-git-worktrees`: branch `claude/phone-redesign-3`, never main.
- `superpowers:test-driven-development` for every task's steps 1–4; `superpowers:systematic-debugging` for surprises.
- Read `.ux-profile.md` first; `vectorlab-ux-skills:page-patterns` (Check a link is a form with a detail result; name both before markup), `vectorlab-ux-skills:forms`, `vectorlab-ux-skills:errors`, `vectorlab-ux-skills:loaders`, `vectorlab-ux-skills:verbs`; `vectorlab-ux-skills:ux-audit` before Task 4's PR.
- `superpowers:verification-before-completion`, `superpowers:requesting-code-review`, then `superpowers:finishing-a-development-branch` (open a PR, don't merge).

**Goal:** The iPhone app's Check a link matches the website's (#104–#106): an editorial screen with a labelled, underlined link field and "Check size"; Uniqlo and Zara results with the brand's photo and your size on a hang tag, size tabs and no mannequin preview; Princess Polly and Edikted results with size tabs, a sentence for every size and, when the answer is loose, split or too big, "These fit you better".

**Architecture:** All logic already lives in `packages/core/ui-logic` (`needsBetterFit`, `betterFits`, `catalogueMatch`, `brandSizeLine`, `tapeMarks`, `shopSize`, `garmentShopText`, `CHECK_TEXT`, `fieldText`). The phone's `screens/check/` reuses part 2's components (`hang-tag`, `brand-photo`, `size-tabs`, `size-tape`, `shop-button`). No core or website change except moving any check-screen copy that is still inline on the website into core.

**Tech Stack:** Expo SDK 58, React Native 0.88, expo-router, expo-image, Jest + RNTL (existing).

**Spec:** the website as built: `app/src/ui/screens/Check.tsx`, `check/ResultCard.tsx`, `check/BodyChartCard.tsx`, `check/BetterFits.tsx` (#104–#106), and the design brief (project doc `claude/ui-design-brief.md`, "Check a link"). Add this plan to the repo as `docs/superpowers/plans/2026-12-05-phone-redesign-3.md` in the first commit.

## Global Constraints

- Phone (`mobile/`) only, plus moving inline website copy into core where the phone needs the same string (the website's tests unchanged). `packages/core/domain/`, golden files, `seed.json`, answer wording and the link readers (`mobile/src/links/`) unchanged.
- Copy exactly as the website: the title `What size should I buy?` (`CHECK_TEXT.title`, Bodoni via `type.headline`); a visible label `Product link` above the underlined field (placeholder `fieldText.field`); the submit `Check size` as a text button at the field's right end, also triggered by the keyboard's Go key (`returnKeyType="go"`); `These fit you better` and its sub-line `Similar <tops|dresses|bottoms> where your measurements land in one size`; tiles `<size> for you`; Shop labels from `garmentShopText` / `shopSize`.
- Zara links keep working on the phone (they don't on the website); the Zara result gets the same layout as Uniqlo.
- "These fit you better" candidates: `brandProductsFor(useBrandProducts(), body.bodyType, catalogue)`: empty in a store build while `BRAND_FEED_IN_APP` is off, and then the section never shows (and a pasted Princess Polly link has no catalogue photo, as for any link not in the catalogue).
- The mannequin "On you" preview leaves the Check result; Try it on stays and opens the Fitting room.
- The tape shows only in Test mode, as on the item page.
- Look: as part 2 (ground, plum ink, hairlines, Bodoni for the name and the size sentence, Hanken for the rest, `radius.s` photos, no card boxes, 44 pt targets).

## Review Focus

1. A pasted Princess Polly or Edikted link not in the catalogue (or any, in a store build with the flag off): the answer works with no photo, size tabs over the chart's sizes, nothing marked sold out, `Open at <brand>` to the pasted link. Test in Task 2.
2. No better fits (all candidates also split, or no candidates): no `These fit you better` heading at all. Test in Task 2.
3. Changing the piece's kind (`Not a dress?`) updates the sentences, the tape and the better fits. Test in Task 2.
4. A Uniqlo or Zara garment with no recommended size: no hang tag, tabs still work, the link reads `Open at <brand>`. Test in Task 3.
5. The keyboard: submitting with the Go key checks the link and dismisses the keyboard; an error is announced (`accessibilityLiveRegion="polite"` / `announceForAccessibility`) and Retry works; Recent checks still open. Test in Task 1 and Task 3.

### Task 1: The Check a link frame

**Files:**

- Modify: `mobile/src/screens/check/index.tsx`, `mobile/src/app/(tabs)/check.tsx` (new props: `candidates`, `onOpenItem`, `testing`)
- Test: `mobile/src/tests/check-route.test.tsx` (keep its existing cases), a new `mobile/src/screens/check/check-screen.test.tsx`

**Interfaces:**

- `CheckScreen` gains `candidates: readonly BrandProduct[]`, `onOpenItem: (product: BrandProduct) => void` (`router.push('/item/<id>')`), `testing: boolean`.
- Layout top to bottom: Wordmark row with the Beta tag (if the phone shows one today; otherwise none); title; the form (label, underlined input with `Check size` inside its right end, the scope line in `muted` 12 under it); status (loading text; errors as today with Retry as an outline button, announced); the result; Recent checks as a plain list (64 pt `GarmentIcon` thumb, Hanken 15 name, `muted` brand and price, hairline between rows, no boxes).

- [ ] **Step 1: Write the failing tests**
  - The input has the accessible label `Product link`; a button named `Check size` checks the link; the Go key does too and dismisses the keyboard (Review Focus 5).
  - An error shows its existing text and is announced; Retry retries.
  - A recent check opens that result.
- [ ] **Step 2: Run** `cd mobile && npx jest src/screens/check src/tests/check-route.test.tsx`: FAIL (re-run `check-route.test.tsx` alone if its first test times out).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run:** PASS.
- [ ] **Step 5: Commit** `feat(mobile): Check a link in the editorial look`

### Task 2: Princess Polly and Edikted results, with "These fit you better"

**Files:**

- Modify: `mobile/src/screens/check/body-chart-card.tsx` (+ test)
- Create: `mobile/src/screens/check/better-fits.tsx` (+ test)

**Interfaces:**

- Consumes: `catalogueMatch`, `betterFits`, `needsBetterFit`, `brandSizeLine`, `tapeMarks`, `shopSize`, `brandChartAnswer`; `HangTag`, `BrandPhoto`, `SizeTabs`, `SizeTape`, `ShopButton`.
- As the website's `BodyChartCard`: the piece is `catalogueMatch(...) ?? { chartKey, handle, kind, sizes: soldSizes(chart, handle).sizes, sizesInStock: <the same sizes> }`. With a match: the brand photo (4:5, max 360 pt tall) with the `item`-scale hang tag and the credit; brand and price. Always: name (Bodoni 26); the kind line with `Not a dress?` (existing behaviour); `SizeTabs` (open on the recommended size, else the first); the tape in Test mode; the size's sentence (Bodoni 21); notes for the recommended size; the trust word and line with `Add your measurement`; Shop (`ShopButton` with `shopSize` when matched, else the existing `Open at <brand>` to `link.url`); the follow-up link if the phone has one. Then `<BetterFits>` when `needsBetterFit(answer)` and `betterFits(...)` is non-empty.
- `BetterFits({ items, kind, model, onOpenItem })`: heading and sub-line from Global Constraints; a two-column grid of tiles (photo 4:5, brand in `muted`, name in Bodoni 15, `<size> for you`), each a button calling `onOpenItem`.

- [ ] **Step 1: Write the failing tests**
  - A FAKE Edikted link in `candidates`: photo with credit, hang tag `M, your size`, tabs, the M sentence; picking `L` changes the sentence and the tag to `L, trying on`.
  - A link not in `candidates`: no photo or tag, tabs over the chart's sizes, none sold out, `Open at Edikted` (Review Focus 1).
  - A split body (bust M, hips L, a dress): `These fit you better`, at most 4 tiles, a tile calls `onOpenItem` with its product.
  - All measurements in M, or `candidates` empty: no `These fit you better` (Review Focus 2).
  - Changing the kind from dress to top updates the sentence and the better fits (Review Focus 3).
  - Test mode on → the tape; off → none.
- [ ] **Step 2: Run** `cd mobile && npx jest src/screens/check`: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run:** PASS.
- [ ] **Step 5: Commit** `feat(mobile): body-chart results with size tabs, and These fit you better`

### Task 3: Uniqlo and Zara results, without the mannequin preview

**Files:**

- Modify: `mobile/src/screens/check/result-card.tsx` (+ a new `result-card.test.tsx`)

**Interfaces:**

- As the website's `ResultCard`: the brand's photo large (contained, as today) with the `item`-scale hang tag (`odds.recommended` → `your size` on it, `trying on` on others; none without a recommendation) and the credit; brand (`muted`); name (Bodoni 26); price, colour and cut (`muted`); `SizeTabs` over the garment's sizes (replaces `SizePicker` here; opens on `odds.recommended ?? middleSize(garment)`); `FitAnswer` for the picked size (unchanged); colour swatches restyled as 32 pt circles with a 2 pt `ink` ring when selected (44 pt hit area); the other-sleeve note; actions: primary `garmentShopText(brand, recommended ? size : undefined)` opening `product.productUrl` (in-app browser), secondary `Try it on` (`CHECK_TEXT.tryOn`) opening the Fitting room; the follow-up link if present. The `Mannequin` preview is removed from this card.

- [ ] **Step 1: Write the failing tests**
  - A Uniqlo fixture result: a hang tag with the recommended size and `your size`, size tabs, no `On you` mannequin; picking another size updates `FitAnswer` and the tag; the shop button reads `Shop the <size> at Uniqlo` and opens the product URL; `Try it on` opens the Fitting room.
  - A Zara fixture result: the same layout with `Zara`.
  - No recommended size: no hang tag; `Open at Uniqlo` (Review Focus 4).
  - A colour swatch changes the stored colour (existing behaviour).
- [ ] **Step 2: Run** `cd mobile && npx jest src/screens/check src/tests/check-route.test.tsx`: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run:** PASS.
- [ ] **Step 5: Commit** `feat(mobile): Uniqlo and Zara results in the editorial look, without the mannequin preview`

### Task 4: Final checks and PR

- [ ] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out); `cd mobile && npx tsc --noEmit` passes.
- [ ] `cd app && npm run build && npm run dist:check` pass (the website changes only if copy moved into core).
- [ ] `git diff --stat origin/main -- packages/core/domain/ mobile/src/links/` is empty; golden files untouched.
- [ ] `grep -rn "Mannequin" mobile/src/screens/check` finds nothing.
- [ ] `vectorlab-ux-skills:ux-audit` on Check a link (empty, loading, error, each result kind); fix what it finds.
- [ ] If run with executing-plans, one whole-branch review with `superpowers:requesting-code-review` before pushing.
- [ ] Push, open a PR into main: "Phone redesign 3: Check a link". Body: the new layout, both result kinds with size tabs and hang tags, no mannequin preview (Try it on kept), "These fit you better" and when it shows (never in a store build until `BRAND_FEED_IN_APP`), and that the phone now matches the website.

## Ryo, after merging

Pull. `cd mobile && npx expo start --tunnel`, Expo Go. In Check a link paste: a Uniqlo tee, a Zara tee, an Edikted top from For you, and a Princess Polly dress. Look for the hang tag on each photo, flip the size tabs, and on a dress where your bust and hips land in different sizes, look for "These fit you better" (it only shows when some dress fits you in one size).
