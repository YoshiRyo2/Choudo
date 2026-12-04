# Redesign PR 4: Check a link in the editorial look, "These fit you better", and two item-page fixes — Implementation Plan

**For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
Skills to use, whichever execution method you're on:

* `superpowers:using-git-worktrees`: branch `claude/check-redesign`, never main.
* `superpowers:test-driven-development` for every task's steps 1–4; `superpowers:systematic-debugging` for surprises.
* Read `.ux-profile.md` first. `vectorlab-ux-skills:page-patterns` (Check is a form with a detail result; name both before markup), `vectorlab-ux-skills:forms`, `vectorlab-ux-skills:errors`, `vectorlab-ux-skills:loaders`, `vectorlab-ux-skills:verbs`, `vectorlab-ux-skills:viewports` (375 px and 1280 px), and `vectorlab-ux-skills:ux-audit` before Task 6's PR.
* `superpowers:verification-before-completion`, `superpowers:requesting-code-review`, then `superpowers:finishing-a-development-branch` (open a PR, don't merge).

**Goal:** The Check a link tab gets the item page's editorial look (no mannequin preview, size tabs, a sentence for every size, the hang tag on the brand's photo), and a pasted body-chart piece whose answer is loose, split or too big shows up to four similar pieces that fit you in one size. Two fixes from the item-page review ride along.

**Architecture:** Two small pure functions in `packages/core/ui-logic` (Vitest); the Check screen and its two result cards reuse the item page's parts (`SizeTabs`, `SizeTape`, `HangTag`, `ShopLink`, `brandSizeLine`) and its CSS patterns. App passes Check the same brand candidates and item opener it gives For you.

**Tech Stack:** TypeScript, React 19, Vitest + Testing Library (existing).

**Spec:** Choudo design brief (project doc `claude/ui-design-brief.md`, Option A, 3 Dec 2026): "Check a link" screen; and the chat review of Redesign PR 3 (4 Dec 2026), which found the two fixes in Task 1. The parts needed are copied below. Add this plan to the repo as `docs/superpowers/plans/2026-12-04-check-redesign.md` in the first commit.

## Global Constraints

* Website only (`app/`, `packages/core/ui-logic`). `mobile/`, `packages/core/domain/`, golden files and `seed.json` unchanged. Existing answer wording reused (`FitAnswer`, `bodyChartWhy`, `bodyChartTrust`, `brandSizeLine`, error texts); new copy only where listed below.
* Never guess a number. "These fit you better" uses only `bodyChartAnswer` on catalogue products already in `brandProductsFor(...)`; nothing is fetched to build it.
* Brand photos shown unchanged (`object-fit: cover` only), credited as today (`brandText(...).photoCredit`). The mannequin "On you" preview leaves the Check result; Try it on stays (it still opens the Fitting room).
* Look as on the item page: ground `#fdfaf9`, ink `#2a2140`, muted `#6b5f73`, hairline `#ece3e4`, peach only on the hang tag; Bodoni Moda for the page title, product name and the size sentence; Hanken Grotesk for the rest; no card boxes; 44 px targets. The tape shows only when `showTape` (Test mode), as on the item page.
* Analytics unchanged except that opening a "These fit you better" tile goes through the existing item-page path (`item-opened`).
* Exact copy:
   * Page title (h1, Bodoni): `What size should I buy?` (existing `CHECK_TEXT.title`).
   * Field: a visible label `Product link` above a 1.5 px ink-underlined input (placeholder stays `fieldText.field`); the submit is a text button `Check size` at the field's right end.
   * "These fit you better" heading (h2): `These fit you better`; under it, muted: `Similar <kind plural> where your measurements land in one size` with kind plurals `tops`, `dresses`, `bottoms`.
   * Tiles: photo, brand (muted), name (Bodoni 15), `<size> for you`.
   * Shop for a garment result (Uniqlo/Zara): `Shop the <size> at <brand>` when the picked size is your size or another size the garment comes in; `Open at <brand>` (existing `openAt`) when there's no recommended size.
   * Fix 1 (item page and Check): the Shop button names the picked size only when that size is in stock (`sizesInStock`, or for a link not in the catalogue, any size it comes in); otherwise `Shop at <brand>`.
   * Fix 2: `fitText.ts`'s `Tell us how you like tees under Edit body.` → `Tell us how you like tees under Your size.`; the Fitting room's `Edit body` button → `Your size`.

## Review Focus

1. A pasted Princess Polly or Edikted link that isn't in Choudo's catalogue (old product, other region): the answer works as today with no photo, size tabs over the piece's chart sizes, no sold-out marks, and "These fit you better" still appears when it should. Test in Task 4.
2. Every candidate is a worse fit (or the kind has no catalogue products): no "These fit you better" section at all, never an empty heading. Test in Task 2 (function) and Task 4 (page).
3. Changing the piece's kind ("Not a dress?") recomputes the sentences, the tape and "These fit you better" for the new kind. Test in Task 4.
4. A Uniqlo garment with no recommended size (every size too small, or Choudo couldn't pick): no hang tag, tabs still work, Shop reads `Open at Uniqlo`. Test in Task 5.
5. Recent checks still open, and a colour chip still changes the stored colour with the new layout. Test in Task 5.

### Task 1: Shop names a size only when you can buy it; "Your size" wording

**Files:**

* Modify: `app/src/ui/screens/ItemPage.tsx` (the `ShopLink` size), `packages/core/ui-logic/fitText.ts:730`, `app/src/ui/screens/FittingRoom.tsx:235`
* Test: `app/src/ui/screens/ItemPage.test.tsx`, `packages/core/ui-logic/fitText.test.ts` (or the test that pins that line), `app/src/ui/screens/FittingRoom.test.tsx`

**Interfaces:**

* Produces: `shopSize(picked: string, inStock: readonly string[]): string | undefined` in `packages/core/ui-logic/itemText.ts`: `picked` when it's in `inStock`, else `undefined`. ItemPage passes `size={yours === null ? undefined : shopSize(size, product.sizesInStock)}`.
- [ ] Step 1: Write the failing tests
   * `shopSize('M', ['S', 'M']) === 'M'`; `shopSize('XS', ['S', 'M']) === undefined`.
   * ItemPage, a FAKE product with `XS` sold out: pick `XS` → the link reads `Shop at Edikted`; pick `M` → `Shop the M at Edikted`.
   * The no-fit-reference line reads `Assuming you like a regular fit. Tell us how you like tees under Your size.`; the Fitting room has a `Your size` button and no `Edit body`.
- [ ] Step 2: Run `npx vitest run packages/core/ui-logic/itemText.test.ts packages/core/ui-logic/fitText.test.ts` and `cd app && npx vitest run src/ui/screens/ItemPage.test.tsx src/ui/screens/FittingRoom.test.tsx`: FAIL.
- [ ] Step 3: Implement, and update any other test that pinned the two old strings.
- [ ] Step 4: Run: PASS.
- [ ] Step 5: Commit `fix(app): Shop names a size only when it's in stock; "Your size" wording`

### Task 2: When to look for better fits, and which (core)

**Files:**

* Modify: `packages/core/ui-logic/state/feed.ts` (+ `feed.test.ts`), `packages/core/ui-logic/itemText.ts` (+ `itemText.test.ts`)

**Interfaces:**

* `needsBetterFit(answer: BodyChartAnswer): boolean` in `itemText.ts`: true when `answer.kind === 'too-big'`, or `answer.loose`, or the places that aren't `unused` count toward more than one size (`countsToward`; `above`/`below` count as their own values).
* `betterFits(piece: { chartKey: BodyChartKey; handle: string; kind: PieceKind }, candidates: readonly BrandProduct[], model: BodyModel, n = 4): BrandProduct[]` in `state/feed.ts`: candidates of the same `kind`, not the same `chartKey` + `handle`, whose `brandChartAnswer` is a `size` answer, not loose, in stock, and whose used places all count toward that one size; in candidate order; first `n`.
* `catalogueMatch(piece: { chartKey: BodyChartKey; handle: string }, candidates: readonly BrandProduct[]): BrandProduct | null` in `state/feed.ts`: the candidate with the same `chartKey` and `handle`, else null.
- [ ] Step 1: Write the failing tests (Edikted's real chart; bodies from `estimateBody` with typed overrides as in `itemText.test.ts`)
   * `needsBetterFit`: bust and hips both in M → false; bust M, hips L → true; a body below the smallest size (loose) → true; above the largest (`too-big`) → true; an `unused` estimated waist in another size doesn't make it true.
   * `betterFits`: keeps only one-size fits of the same kind, in order, at most 4; drops the pasted piece itself (same chart and handle); drops sold-out and loose ones; returns `[]` when none fit in one size (Review Focus 2).
   * `catalogueMatch`: finds by chart and handle; a handle not in the candidates → null.
- [ ] Step 2: Run `npx vitest run packages/core/ui-logic/itemText.test.ts packages/core/ui-logic/state/feed.test.ts`: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run: PASS.
- [ ] Step 5: Commit `feat(core): when a pasted piece needs better fits, and which`

### Task 3: The Check screen's frame in the editorial look

**Files:**

* Modify: `app/src/ui/screens/Check.tsx`, `app/src/ui/screens/Check.css`, `app/src/App.tsx` (new Check props)
* Test: `app/src/App.check.test.tsx`

**Interfaces:**

* `CheckProps` gains `candidates: readonly BrandProduct[]` (App: `brandProductsFor(brandProducts, body.bodyType, catalogue)`, the same list the item page gets), `onOpenItem: (item: Garment | BrandProduct) => void` (App's item opener), and `showTape: boolean`.
* Layout, top to bottom: Wordmark row with the Beta tag; h1 (Bodoni 36/500, -0.5 px); the form (label `Product link`, underlined input, `Check size` text button inside the underline's right end; the scope line in muted 12 px under it); the waitlist link; the status region (loading text; errors as today, `role="alert"`, Retry as an outline button); the result; Recent checks as a plain list (Hanken 15 name, muted brand and price, 64 px `GarmentIcon` thumb, hairline between rows, no boxes). Max content width 560 px at desktop, centred.
- [ ] Step 1: Write the failing tests
   * Check renders a visible `Product link` label tied to the input; the submit button is named `Check size`; pressing Enter still checks (existing test kept).
   * Errors still use `role="alert"` with the same text; Retry still retries (existing tests kept).
- [ ] Step 2: Run `cd app && npx vitest run src/App.check.test.tsx`: FAIL.
- [ ] Step 3: Implement. Remove CSS the new markup no longer uses.
- [ ] Step 4: Run, then `npm run check`: PASS.
- [ ] Step 5: Commit `feat(app): Check a link in the editorial look`

### Task 4: The body-chart result, with "These fit you better"

**Files:**

* Modify: `app/src/ui/screens/check/BodyChartCard.tsx` (+ its CSS in `Check.css`, or a new `BodyChartCard.css`)
* Create: `app/src/ui/screens/check/BetterFits.tsx` (+ css, + test)
* Test: `app/src/App.bodyChart.test.tsx`

**Interfaces:**

* Consumes: `catalogueMatch`, `betterFits`, `needsBetterFit` (Task 2); `brandSizeLine`, `tapeMarks`, `shopSize` (item page, Task 1); `SizeTabs`, `SizeTape`, `HangTag`, `BrandPhoto`, `ShopLink`.
* `BodyChartCardProps` gains `candidates`, `onOpenItem`, `showTape`.
* The piece: `const match = catalogueMatch({ chartKey: link.chart, handle: link.handle }, candidates)`; the product used for sentences is `match ?? { chartKey: link.chart, handle: link.handle, kind, sizes: soldSizes(chart, link.handle).sizes, sizesInStock: <same sizes> }` (no stock data for an unmatched link: nothing is marked sold out).
* Layout: with a match, the brand's photo (`BrandPhoto`, 4:5, max 360 px tall on phone) with the hang tag (recommended size, `your size` / `trying on`) and the credit; without one, no photo. Then brand (muted) and price if matched; name (h2, Bodoni 26/500); the kind line with `Not a dress?` (existing behaviour); `SizeTabs` over the sizes (opens on the recommended size, else the first); the tape when `showTape`; the size's sentence (`brandSizeLine`, Bodoni 21/500); for the recommended size, the existing notes (loose, other range); the trust word and line (existing `ChartAnswer` text, with `Add your measurement`); Shop: matched → `ShopLink` with `shopSize`; unmatched → the existing `Open at <brand>` link to `link.url`; the follow-up link (existing). Then `<BetterFits>` when `needsBetterFit(answer)` and `betterFits(...)` is non-empty.
* `BetterFits({ items, kind, model, onOpenItem })`: the heading and sub-line from Global Constraints; a 2-column grid (4 columns at ≥ 768 px) of tiles, each a button opening `onOpenItem(product)`.
- [ ] Step 1: Write the failing tests
   * A FAKE Edikted link whose handle is in `candidates`: the photo with credit, a hang tag `M your size`, size tabs, the M sentence; picking `L` changes the sentence and the tag (`L trying on`).
   * A link not in `candidates`: no photo, no hang tag, tabs over the chart's sizes, none marked sold out, `Open at Edikted` (Review Focus 1).
   * A split body (bust M, hips L, a dress): `These fit you better` with at most 4 tiles; clicking one calls `onOpenItem` with that product.
   * A body whose measurements all land in M: no `These fit you better`; also none when `candidates` is empty (Review Focus 2).
   * Changing the kind from dress to top: the sentence and the better-fits list follow the new kind (Review Focus 3).
   * `showTape` true → the tape; false → none.
- [ ] Step 2: Run `cd app && npx vitest run src/ui/screens/check/BetterFits.test.tsx src/App.bodyChart.test.tsx`: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run, then `npm run check`: PASS.
- [ ] Step 5: Commit `feat(app): body-chart results with size tabs, and These fit you better`

### Task 5: The Uniqlo and Zara result, without the mannequin preview

**Files:**

* Modify: `app/src/ui/screens/check/ResultCard.tsx` (+ its CSS)
* Test: `app/src/App.check.test.tsx`, `app/src/App.checkZara.test.tsx`

**Interfaces:**

* Consumes: `SizeTabs`, `HangTag`, `FitAnswer` (unchanged), `shopAtText`-style wording for garments: add `garmentShopText(brand: string, size?: string): string` to `checkText.ts` (`Shop the <size> at <brand>`, or `Open at <brand>` without a size).
* Layout: the brand's photo (`ProductPhoto`, as now) large, with the hang tag (`odds.recommended` → `your size` on it, `trying on` on others; none without a recommendation) and the credit; brand (muted); name (h2, Bodoni 26/500); price, colour and cut (muted, existing meta); `SizeTabs` over the garment's sizes (replaces `SizePicker` here; opens on `odds.recommended ?? middleSize(garment)`); `FitAnswer` for the picked size (unchanged); colour swatches (existing, restyled as 32 px circles with a 2 px ink ring when selected); the other-sleeve note; actions: primary link `garmentShopText(brand, recommended ? size : undefined)` to `product.productUrl` (new tab, `rel="noopener noreferrer"`), secondary button `Try it on` (existing `CHECK_TEXT.tryOn`, opens the Fitting room); the follow-up link. The `Mannequin` preview figure and `CHECK_TEXT.onYou` usage are removed from this card.
- [ ] Step 1: Write the failing tests
   * Uniqlo fixture result: a hang tag `M your size` (or the fixture's recommended size), size tabs, no element named `On you…`; picking another size updates `FitAnswer` and the hang tag; the shop link reads `Shop the <size> at Uniqlo` with the product URL; `Try it on` still opens the Fitting room.
   * A garment with no recommended size: no hang tag; the link reads `Open at Uniqlo` (Review Focus 4).
   * Recent checks: tapping a recent row shows that product; a colour chip still changes the colour (Review Focus 5).
   * Zara result on the phone path untouched; on the web with `ZARA_ON_WEB` off, the existing message (existing test kept).
- [ ] Step 2: Run `cd app && npx vitest run src/App.check.test.tsx src/App.checkZara.test.tsx`: FAIL.
- [ ] Step 3: Implement. Remove `CHECK_TEXT.onYou` only if nothing else uses it.
- [ ] Step 4: Run, then `npm run check`: PASS.
- [ ] Step 5: Commit `feat(app): Uniqlo and Zara results in the editorial look, without the mannequin preview`

### Task 6: Final checks and PR

- [ ] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out).
- [ ] `cd app && npm run build && npm run dist:check` pass.
- [ ] `git diff --stat origin/main -- mobile/ packages/core/domain/` is empty; golden files untouched.
- [ ] `npm run dev`: Check at 375 px and 1280 px with a Uniqlo link, an Edikted link in the catalogue, an Edikted link not in it, and a split-answer Princess Polly dress (`viewports`); then `vectorlab-ux-skills:ux-audit` and fix what it finds.
- [ ] If run with executing-plans, one whole-branch review with `superpowers:requesting-code-review` before pushing.
- [ ] Push, open a PR into main: "Redesign PR 4: Check a link". Body: the new layout, the mannequin preview gone from Check (Try it on kept), size tabs and per-size sentences on both result kinds, "These fit you better" and when it shows, the two fixes, and what's next (the phone app catches up with the redesign).

## Ryo, after merging

Pull, restart `npm run dev`. Paste an Edikted product link (one from For you) and one that isn't (an old one). Paste a Princess Polly dress with your bust and hips in different sizes: "These fit you better" should list dresses that fit in one size. Paste a Uniqlo tee: photo with your size tag, no mannequin, Shop and Try it on.
