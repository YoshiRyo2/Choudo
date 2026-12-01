# Link-fit follow-ups: unit toggles, sold-out one-size, fit words from names, photo cap, closed sections — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Skills to use, whichever execution method you're on:

* `superpowers:test-driven-development` for every task's steps 1–4.
* `superpowers:systematic-debugging` whenever a test fails for a reason the step didn't predict, before changing code.
* `superpowers:verification-before-completion` before ticking a task or the PR done.
* `superpowers:requesting-code-review` after each task (subagent-driven does this itself; with executing-plans, one review of the whole branch in Task 6 before pushing).
* `superpowers:finishing-a-development-branch` for Task 6's push and PR.

**Goal:** Fix the five gaps the 1 Dec re-run found after #93, so Uniqlo-style CM/IN size guides, sold-out one-size tops, fit words in product names, photo-heavy pages and measurements in closed page sections all read correctly by code.

**Architecture:** All number and photo logic stays pure in `app/src/dev/linkFit/` with vitest; only Task 5 touches the Playwright adapter `app/dev/linkFit/openPage.ts`, through a pure helper. No new routes, no changes to the read/tag flow from #93.

**Tech Stack:** TypeScript, Vitest 5, Playwright (existing).

**Spec:** project doc `claude/link-fit-test-run-2026-12-01.md` → "Re-run after the reliability PR" → "Left to fix" (approved by Ryo 1 Dec). Design context: `claude/link-fit-reliability-design.md` (every number from code, with a source). Add this plan to the repo as `docs/superpowers/plans/2026-12-01-link-fit-followups.md` in the first commit.

**Start from:** `main` at or after `ff42b57` (#93).

## Global Constraints

* Same as #93: no paid AI, no local-model numbers, dev-only (`dist:check` passes; new page text into `DEV_ONLY_TEXT`), no changes under `packages/core/`, requests carry no body data, nothing under `app/photo-sources/` committed.
* A unit is never guessed when the numbers could be either: below the magnitude rule's thresholds the table stays `unit unknown`.
* Fixtures are trimmed text/JSON from `app/photo-sources/link-fit/*/page-data.json` (named below), no photos.

## Review Focus

1. Plus-size body charts in inches (busts 44–60 in): the magnitude rule must not read them as cm. Test in Task 1.
2. A product with several sizes where all but one are sold out (S, L sold out; M available): not a one-size product; `sizesSold` is `['M']` and the one-size rule doesn't fire. Test in Task 2.
3. A product name with no fit word adds no fit word (no empty or whole-name entry). Test in Task 3.
4. Opening closed sections never follows a link or adds to bag: only `<summary>` and `aria-expanded="false"` buttons with a matching label are clicked, never an `<a href>`. Test in Task 5.
5. The photo cap keeps reader-classified photos (Uniqlo's shirt-alone ones) even when they come after 40 others. Test in Task 4.

## Task 1: Units for CM/IN toggles

**Files:**

* Modify: `app/src/dev/linkFit/tableChart.ts` (`numbersIn`, `chartFromTable`'s unit choice)
* Create fixture: `app/src/dev/linkFit/__fixtures__/uniqlo-E482766-tables.json` (the last three tables of `69cdf53300e044e6/page-data.json` plus the two of `e99d4717c057a02f/page-data.json`, each `{ cells, context, where }`, context trimmed to its first 200 chars)
* Test: `app/src/dev/linkFit/tableChart.test.ts`

**Interfaces:**

* `numbersIn(cell)` reads every number in a cell the way `parseMeasure` does (`25 ¾` → 25.75, `19 1/2` → 19.5, `86 - 90` → 86 and 90), so `twinUnits` pairs Uniqlo's inch and cm tables.
* `unitByMagnitude(kind: 'garment' | 'body', rows: { values: Partial<Record<ChartKey, number>> }[]): 'cm' | 'in' | null` (exported): used only when the header, the cell values and a single-unit context give no unit (context `'both'` or none).
   * garment: smallest length ≥ 40 → `cm`; largest length ≤ 38 → `in`; without length, smallest chest/bust ≥ 40 → `cm`, largest ≤ 30 → `in`; else `null`.
   * body: smallest bust/chest/hips ≥ 66 → `cm`; largest ≤ 62 → `in`; else `null`.

- [ ] Step 1: Write the failing tests
   * `twinUnits` on the fixture's inch table (`25 ¾`, `14 ¾`, `18 ¾`…) and cm table (`65.5`, `37.5`, `47.5`…) → inch index `'in'`, cm index `'cm'`.
   * `chartFromTable` on the cm-only Uniqlo table with context containing `CM IN` → `unit: 'cm'`, chest XXS `47.5`.
   * `bestChart` on the 3-table fixture → a garment chart in `cm`.
   * `unitByMagnitude('body', rows with bust 44…60)` → `'in'`; bust 80…140 → `'cm'`; bust 58…70 → `null`.
   * `unitByMagnitude('garment', rows with length 20…30)` → `'in'`.
   * The answer-key comparison (`compareSizes`) of the code read from the fixture vs the Uniqlo reader garment (`uniqlo-E482766.json` from #93) → no mismatch rows.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/tableChart.test.ts src/dev/linkFit/compare.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `fix(dev): link-fit reads CM/IN size guides (fractions pair; magnitude decides)`

## Task 2: A one-size product whose size is sold out

**Files:**

* Modify: `app/src/dev/linkFit/productData.ts` (`fromShopify`, `fromJsonLd` sizes)
* Create fixture: `app/src/dev/linkFit/__fixtures__/brandy-ava-shopify.json` (the `shopify` object of `ae57dd89e8c7f78f/page-data.json`, images trimmed to 1)
* Test: `app/src/dev/linkFit/productData.test.ts`, `app/src/dev/linkFit/mergeRead.test.ts`

**Interfaces:**

* `fromShopify`: when no variant of the size option is available and the size option has exactly one value, `sizesSold = [that value]`. Several values with none available → no `sizesSold` (unchanged). Same rule in `fromJsonLd` for a single distinct size.

- [ ] Step 1: Write the failing tests
   * `fromShopify(brandy fixture, 'https://us.brandymelville.com/products/ava-stay-weird-top')` → `sizesSold: ['XS/S']`, `oneSize.unit: 'cm'`, length `52`, bust `39`.
   * `mergeRead([{ by: 'code', part: <that> }])` → chart `garment`, `cm`, one row `XS/S` with length 52 and bust 39.
   * A Shopify product with sizes S/M/L where only M is available → `sizesSold: ['M']`; none available → `sizesSold` absent.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/productData.test.ts src/dev/linkFit/mergeRead.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `fix(dev): link-fit reads a sold-out one-size top`

## Task 3: Fit words from the product name

**Files:**

* Modify: `app/src/dev/linkFit/readLinkOrder.ts` (`planRead`)
* Test: `app/src/dev/linkFit/readLinkOrder.test.ts`

**Interfaces:**

* `planRead`: after the name is known, if it matches any fit word (`FIT_WORDS` in `productData.ts`, export it), add a part `{ fitWords: [{ raw: name, source: 'product name › "<name>"', from: 'data' }] }`. Merged with description fit words (both kept).

- [ ] Step 1: Write the failing tests
   * Capture with a Shopify product titled `So Sweet Baby T Shirt`, no description fit words → merged `fitWords` includes `{ raw: 'So Sweet Baby T Shirt', source: 'product name › "So Sweet Baby T Shirt"' }`; `fitIntentFromWords(fitWords.map((w) => w.raw))` → `'slim'`.
   * A title `Organic Cotton VintageSoft T-Shirt` → no fit word added.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/readLinkOrder.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `fix(dev): link-fit takes fit words from the product name`

## Task 4: Cap the reader's own photo list

**Files:**

* Modify: `app/src/dev/linkFit/mergeRead.ts` (new `capPhotos`), `app/dev/linkFitServer.ts` (use it; `MAX_READ_PHOTOS` moves to `mergeRead.ts`)
* Test: `app/src/dev/linkFit/mergeRead.test.ts`

**Interfaces:**

* `MAX_READ_PHOTOS = 40`; `capPhotos(raw: ReaderOutput, max = MAX_READ_PHOTOS): ReaderOutput`: keeps every photo whose `shows` isn't `'other'` first (in order), then `'other'` ones, up to `max` in all; each colour's `photoUrls` keeps only URLs still in the list or not in `photos` at all, capped at `max`. The server applies it to `raw` before saving, as well as the existing slice of the page-photo list.

- [ ] Step 1: Write the failing tests
   * 115 `'other'` photos → 40 kept.
   * 50 `'other'` then 3 `'shirt-alone'` → the 3 shirt-alone kept, 37 others.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/mergeRead.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `fix(dev): link-fit caps a read's photos, reader-tagged ones first`

## Task 5: Open closed sections before capturing; record size-guide tries

**Files:**

* Create: `app/src/dev/linkFit/sections.ts`
* Modify: `app/dev/linkFit/openPage.ts` (open sections, then capture; record tries), `app/src/dev/linkFit/readLinkOrder.ts` (`CodeCapture.sizeGuideTried?`), `app/dev/linkFitServer.ts` (save `sizeGuideTried` in `page-data.json` and `RawRead`), `app/src/dev/linkFit/LinkFitPage.tsx` (list tries under `No size chart found on this page.`), `app/scripts/distCheck.mjs`
* Test: `app/src/dev/linkFit/sections.test.ts`, `app/src/dev/linkFit/LinkFitPage.test.tsx`

**Interfaces:**

* `SECTION_LABEL = /^(details|product details|fit information|fit|size & fit|size and fit|fit & size|measurements|garment measurements|description)$/i`
* `sectionsToOpen(controls: { tag: string; text: string; expanded: string | null; href: string | null }[]): number[]`: indexes of controls whose tidied text matches `SECTION_LABEL` and that are a `summary` (any `expanded`) or have `expanded === 'false'`; never one with an `href`. openPage evaluates the candidates (`summary, button[aria-expanded], [role="button"][aria-expanded]`), clicks the chosen ones (3 s timeout each, errors ignored), waits 500 ms, then captures text as now.
* `sizeGuideTried: { text: string; kept: boolean }[]` on the capture: every control openPage clicked for the size guide and whether `looksLikeSizeGuide` kept it. Page copy under the no-chart line: `Size-guide buttons tried: <text> (not a size guide), …` (only when the list is non-empty).

- [ ] Step 1: Write the failing tests
   * `sectionsToOpen` on `[{summary,'Fit Information',null,null}, {button,'Add to Bag','false',null}, {a,'Details','false','/x'}, {button,'Size & Fit','false',null}, {button,'Description','true',null}]` → `[0, 3]`.
   * Page (mocked read with `chart: null` and `sizeGuideTried: [{ text: 'Related items', kept: false }]`) shows `Size-guide buttons tried: Related items (not a size guide)`.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/sections.test.ts src/dev/linkFit/LinkFitPage.test.tsx` — FAIL.
- [ ] Step 3: Implement. Add `Size-guide buttons tried` to `DEV_ONLY_TEXT`.
- [ ] Step 4: Run — PASS. Manual: `https://www.abercrombie.com/shop/us/p/essential-everyday-easy-tee-63260821` with Read again shows `Measured by Abercrombie (size S only)` if the page has garment measurements; the Gap link shows which buttons were tried.
- [ ] Step 5: Commit `feat(dev): link-fit opens closed sections and lists size-guide tries`

## Task 6: Final checks and PR

Use `superpowers:verification-before-completion` for every check and `superpowers:finishing-a-development-branch` for the push and PR.

- [ ] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out).
- [ ] `cd app && npm run build && npm run dist:check` pass; `grep -r "Size-guide buttons tried\|link-fit" app/dist` finds nothing.
- [ ] `git diff --stat origin/main -- packages/` empty; nothing under `app/photo-sources/` in `git status`.
- [ ] If run with executing-plans, one whole-branch review with `superpowers:requesting-code-review` before pushing.
- [ ] Push, open a PR into main: "Link-fit follow-ups: CM/IN guides, sold-out one-size, name fit words, photo cap, closed sections". Body: one line per task and the re-run checklist below.

## Ryo, after merging

Pull, stop every `npm run dev` (5173–5175), start one, open `/dev/link-fit`, then ask a chat to re-run the 12 links with Read again. Expected: the Uniqlo answer key matches the Uniqlo reader; Brandy Melville shows one size `XS/S` with length 52 cm and bust 39 cm; Edikted reads slim; Gap has at most 40 photos and lists its size-guide tries.
