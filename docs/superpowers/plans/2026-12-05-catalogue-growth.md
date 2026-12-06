# Catalogue growth: four more size charts and a weekly sync — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Skills to use, whichever execution method you're on:**
> - `superpowers:using-git-worktrees`: branch `claude/catalogue-growth`, never main.
> - `superpowers:test-driven-development` for every task's steps 1–4; `superpowers:systematic-debugging` for surprises.
> - Task 2 changes two lines of copy: read `.ux-profile.md` and `vectorlab-ux-skills:verbs` first.
> - `superpowers:verification-before-completion`, `superpowers:requesting-code-review`, then `superpowers:finishing-a-development-branch` (open a PR, don't merge).
> - Use Graphify (`repository_id: "YoshiRyo2/Choudo"`) to find callers of `BODY_CHARTS`, `BODY_CHART_KEYS`, `readShopifyProduct` and `catalogueMatch` before changing them.

**Goal:** For you gets about 2.5× more brand products, with no hand work after setup. Princess Polly's letter-sized pieces (XS/S–L/XL) join; Alo Yoga, Oh Polly US and White Fox join as body-chart brands (pasted links and the feed); and a GitHub Action syncs the catalogue every Sunday and opens a PR only when it changed.

**Architecture:** A brand can now have more than one chart. Each `BodyChart` gets `brand` (a `BrandKey`), and the brand's **main chart** has `key === brand` and carries the brand's `hosts`; the brand's other charts have `hosts: []`. A product picks its chart by its size option's name and labels. Charts may be printed in cm (`unit: 'cm'`). The sync reads per brand (one store, 200 newest products across its charts). Nothing about answers changes: `bodyChartAnswer`, `MEASURES_FOR` and the trust line (at most Fair) stay as they are.

**Tech stack:** existing. Core (Vitest), `app/scripts/brand-catalogue.mjs` (Node, Vitest tests in `app/`), GitHub Actions.

**Decisions already taken (Ryo, 5 Dec):**
1. Princess Polly's letter chart is built from PP's own two published tables (the US body chart and the letter → US conversion: XS = US 2, S = US 4, M = US 6, L = US 8, XL = US 10). Each dual size spans its two US sizes. No number is guessed. Single letters (XS, S, M, L: 2 products) are not included.
2. Charts printed in cm are stored in cm as printed (`unit: 'cm'`): Oh Polly (both charts) and White Fox.
3. Alo: only the measurements Alo prints decide. `MEASURES_FOR` already does that (top: bust; bottoms: waist, hips; dress: bust, waist, hips), so the Alo chart holds bust, waist and hips from its Bodysuits & Dresses tab (the same numbers as every other tab). No per-category code.
4. White Fox's dual-sized pieces (XS/S, M/L… with garment charts) are skipped in this PR; they fall out as `labelMismatch`.

## Global constraints
- **Copy every chart number exactly as written in the Appendix.** Never round, convert or "fix" one. Each chart keeps `sourceUrl` and `checkedOn: '2026-12-05'`.
- Brand products stay hidden publicly: `BRAND_FEED_ON_WEB` and `BRAND_FEED_IN_APP` stay off. Pasted links for the new brands do work publicly (body-chart mode is public today for PP and Edikted).
- Product ids stay `<brand>:<shopify id>`, so every liked Princess Polly and Edikted product keeps its id.
- Products never enter `seed.json`, the fit engine or the mannequin. Brand photos are shown unchanged.
- The sync stays polite: one request a second, the Choudo User-Agent, `MAX_PER_BRAND = 200`, and a store that fails keeps its previous products.
- Claude Code's cloud can't reach the stores. Test with small hand-written product rows in the shapes the Appendix records (option names, labels, product types, tags); never invent chart numbers for tests beyond the Appendix.
- `npm run check` at the root must pass before every commit.

## Review focus
1. **A Princess Polly letter-sized product** (labels `XS/S, S/M, M/L, L/XL`) reads with the letter chart and gets a letter size; a `US 0…US 12` product still reads with the numeric chart; ids stay `princesspolly:<id>`. Test in Task 2.
2. **A pasted Princess Polly link to a letter-sized piece in the catalogue** gets the letter answer (`catalogueMatch` matches by brand, and the card answers by the matched product's chart). A pasted link not in the catalogue uses the brand's main chart, as today. Test in Task 2.
3. **cm charts:** `chartSizesCm` returns Oh Polly and White Fox numbers unchanged (no inch conversion), and a body that's 88 cm at the bust lands on Oh Polly alpha `S`. Test in Task 1.
4. **Skips:** an Alo `Men:` product, an Alo product tagged `Unisex`, an Oh Polly product with a `Cup Size` option and a White Fox Intimates product are dropped as `skipped`, never sized. Test in Task 2.
5. **The Check tab's brand list names each brand once** (Princess Polly isn't listed twice). Test in Task 2.
6. **The weekly Action never fails because one store said no**, opens no PR when nothing changed, and runs `npm run check` before opening one. Review in Task 4.

---

### Task 1: The charts in core

**Files:**
- Modify: `packages/core/domain/links/bodyCharts.ts` (+ `bodyCharts.test.ts`), `packages/core/domain/links/bodyChartFit.ts` (+ test), `packages/core/domain/links/index.ts` (exports)

**Interfaces:**
- `export type BrandKey = 'princesspolly' | 'edikted' | 'alo' | 'ohpolly' | 'whitefox'`; `BRAND_KEYS` in that order.
- `BodyChartKey` adds `'princesspolly-letters' | 'alo' | 'ohpolly' | 'ohpolly-alpha' | 'whitefox'`. `BODY_CHART_KEYS` lists each brand's main chart before its others: `princesspolly, princesspolly-letters, edikted, alo, ohpolly, ohpolly-alpha, whitefox`.
- `BodyChart` gains:
  - `brand: BrandKey`
  - `unit: 'in' | 'cm'`
  - `currency: string` (moves `STORE_CURRENCY` out of `brandProducts.ts`; all five are `'USD'`)
  - `sizeOption?: string`: the Shopify option holding the size (default `'Size'`, compared case-insensitively). Only Oh Polly's numeric chart sets it, to `'US Size'`.
  - `note?: string`: a one-line source note shown nowhere (for PP letters: "Built from PP's US chart and its letter → US conversion, both on the product page's Size Guide").
- `hosts` only on main charts; other charts `hosts: []`.
- `export const chartsOf = (brand: BrandKey): BodyChart[]` (in `BODY_CHART_KEYS` order) and `export const mainChart = (brand: BrandKey): BodyChart`.
- `chartSizesCm` uses the chart's unit: `'cm'` values pass through as they are; `'in'` converts with `inchesToCm` as today. Its parameter becomes `Pick<BodyChart, 'sizes' | 'unit'>`; update `measureRanges` and any other caller.
- Labels are the **store's** labels (what its size picker shows and what `products.json` variants carry), so the answer matches the button the shopper taps: Oh Polly numeric `'0' … '14'`, Alo `'XXS' … '2XL'` in capitals.
- `ranges`: PP letters `[{ sizes: ['XS/S', 'S/M', 'M/L', 'L/XL'] }]`; Alo every chart size; Oh Polly numeric `'0'…'14'`; Oh Polly alpha every chart size; White Fox `['3XS', 'XXS', 'XS', 'S', 'M', 'L', 'XL']` (XXL is on the chart but nothing is sold in it, as Edikted's XXL).
- `bodyChartFit.ts`: `kindOfWords` also splits on `:` (Alo's product types read `Women:Tops:Tanks`). `bodyChartName` also drops a leading Alo style code (`/^[a-z]\d{3,}[a-z]?-/`, so `w2791r-ribbed-delicate-lounge-tank-taupe` → "Ribbed Delicate Lounge Tank Taupe").

- [ ] **Step 1: Write the failing tests**
  - Every chart: sizes ascend (each measurement's min never goes down from one size to the next); every `ranges` label is on the chart; `checkedOn` is `2026-12-05` for the five new charts; `brand` is in `BRAND_KEYS`; each brand has exactly one main chart (`key === brand`), and only main charts have hosts.
  - `bodyChartForHost`: `us.ohpolly.com` → `ohpolly`; `www.ohpolly.com` (the UK store) → undefined; `www.aloyoga.com` and `aloyoga.com` → `alo`; `whitefoxboutique.com` → `whitefox`; `us.princesspolly.com` → `princesspolly` (never `princesspolly-letters`).
  - `chartSizesCm(ohpolly-alpha)` gives S bust `[88, 88]` and XS bust `[80, 84]` unchanged; `chartSizesCm(whitefox)` gives 3XS bust `[72.5, 75.5]`; Alo XXS bust is `[76.2, 81.3]` (inches converted).
  - `bodyChartAnswer(ohpolly-alpha, …, 'top', { bust: 88 })` → `S`. On PP letters (a top): a 33.5 in bust (85.1 cm) → `XS/S`; a 34 in bust (86.4 cm, the edge XS/S and S/M share) → `S/M` (a shared edge counts as the larger).
  - `pieceKindOf({ handle: 'w2791r-x', collection: 'women:tops:tanks' })` → `top`; `bodyChartName('w2791r-ribbed-delicate-lounge-tank-taupe')` → `Ribbed Delicate Lounge Tank Taupe`.
- [ ] **Step 2: Run** `npx vitest run domain/links` from `packages/core`: FAIL.
- [ ] **Step 3: Implement**, the charts exactly as the Appendix.
- [ ] **Step 4: Run**: PASS, then `npm run check` at the root (the golden test must not move).
- [ ] **Step 5: Commit** `feat(core): body charts for Princess Polly letters, Alo, Oh Polly and White Fox`

### Task 2: Reading a brand's products, the Check tab's brand list, and matching pasted links by brand

**Files:**
- Modify: `packages/core/domain/links/brandProducts.ts` (+ test), `packages/core/ui-logic/state/feed.ts` (+ test), `packages/core/ui-logic/checkText.ts` (+ test), the website's and the phone's check tests whose scope or placeholder text changes, `app/src/ui/screens/check/BodyChartCard.tsx` and `mobile/src/screens/check/body-chart-card.tsx` only if they answer with `link.chart` instead of the piece's `chartKey`.

**Interfaces:**
- `DropReason` adds `'skipped'` (not sized by this brand's charts: men's, unisex, swim, intimates, cup-sized), after `'noKind'` in `DROP_REASONS`.
- `BRAND_SKIPS: Record<BrandKey, { types?: RegExp; tags?: RegExp; options?: RegExp; onlyTypes?: RegExp }>` in `brandProducts.ts`:
  - `alo`: `onlyTypes: /^women:/i`, `tags: /^unisex$/i`
  - `ohpolly`: `options: /^cup size$/i`, `types: /swim|ski|foot|shoe/i`
  - `whitefox`: `types: /intimate|swim|shoe/i`
  - `princesspolly`, `edikted`: none.
  `tags` in `products.json` may be an array or a comma-separated string; handle both.
- `readBrandProduct(brand: BrandKey, raw: unknown): { product } | { dropped }`: unreadable → skipped → noKind are checked once; then each of `chartsOf(brand)` in order is tried with the chart's `sizeOption` and labels (the existing per-chart reading). The first that gives a product wins. When none does, the reason is the furthest any chart got: `soldOut` over `labelMismatch` over `noSize`. The product's `id` is `${brand}:${id}`, `chartKey` the chart that read it, `price.currency` the chart's `currency`. Keep `readShopifyProduct(chart, raw)` (now the per-chart step) and `fromShopifyProduct` working for existing callers and tests.
- `catalogueMatch` / `isPiece`: a product matches a pasted piece when both charts are the same **brand** and the handles are equal. The body-chart card answers by the matched product's `chartKey`, so a matched letter-sized PP piece gets letter sizes.
- `checkText.ts`: `readsText` lists **brands** (main charts only), each once. `CHART_SCOPE` becomes `Record<BrandKey, string>`: `princesspolly: 'Princess Polly US'`, `edikted: 'Edikted'`, `alo: 'Alo Yoga'`, `ohpolly: 'Oh Polly US'`, `whitefox: 'White Fox'`. The main charts' `name`s: `Alo Yoga`, `Oh Polly`, `White Fox`.
- Copy (website and phone, from core):
  - Scope line: `Works with Uniqlo US and Zara US tops for now, and Princess Polly US, Edikted, Alo Yoga, Oh Polly US and White Fox by their body charts.` (the website without Zara: `Uniqlo US` alone, as today).
  - The field's placeholder (`fieldText.field`) becomes `Paste a product link` whenever the body-chart brands are read (seven brand names don't fit a phone's field); the scope line under it names them. Without body charts it stays as today.
  - `noLink` and `unknownBrand` keep listing every brand's site and name (they're sentences, not a field).

- [ ] **Step 1: Write the failing tests** (hand-written rows in each Appendix shape)
  - PP: a row with `Size` = `XS/S, S/M, M/L, L/XL` → `chartKey: 'princesspolly-letters'`, `id: 'princesspolly:<id>'`, sizes in chart order; a `US 0 … US 12` row → `princesspolly`; a belt (`S/M, M/L, L/XL`) → `noKind`; single `XS, S, M, L` → `labelMismatch`.
  - Oh Polly: `US Size` = `0, 2, …, 14` → `ohpolly`; `Size` = `XXS … XXL` → `ohpolly-alpha`; `XS/S, M/L` → `labelMismatch`; a `Cup Size` option → `skipped`; product type `Swim` → `skipped`.
  - Alo: `Women:Tops:Tanks` with `XXS … L` → `alo`, kind `top`; `Men:Tops` → `skipped`; tagged `Unisex` → `skipped`.
  - White Fox: `XXS … XL` dress → `whitefox`; `XS/S, S/M` hoodie → `labelMismatch`; `Intimates` type → `skipped`.
  - A sold-out letter-sized PP row → `soldOut` (not `labelMismatch`).
  - `catalogueMatch({ chartKey: 'princesspolly', handle: h }, [letters product with handle h])` → that product; an Edikted product with the same handle → no match.
  - Scope line and placeholder as above; `readsText` names Princess Polly once.
- [ ] **Step 2: Run** `npx vitest run domain/links ui-logic` from `packages/core`: FAIL.
- [ ] **Step 3: Implement**; update the website's and the phone's tests that assert the old scope line or placeholder (search for `Works with Uniqlo` and `Paste a Uniqlo`).
- [ ] **Step 4: Run**: PASS, then `npm run check` at the root.
- [ ] **Step 5: Commit** `feat(core): read each brand's products with the chart their sizes use`

### Task 3: The sync, per brand

**Files:**
- Modify: `app/scripts/brand-catalogue.mjs` (+ its test), `app/scripts/data-check.mjs` only if it needs the brand list.

**Interfaces:**
- `SYNC_BRANDS = ['princesspolly', 'edikted', 'alo', 'ohpolly', 'whitefox']` (brand keys). The store is `mainChart(brand).store`.
- `pickProducts(brand, rawProducts, readBrandProduct)`: the newest `MAX_PER_BRAND` across the brand's charts; `dropped` counts every `DROP_REASONS` reason, `skipped` included.
- `buildCatalogue`: replaces a brand's products by **brand** (`BODY_CHARTS[p.chartKey].brand`), so PP's letter and numeric products are replaced together. The file's `brands` map stays keyed by brand (today's `princesspolly` and `edikted` entries remain valid) and each entry adds `byChart: { <chartKey>: count }`. Unchanged products still keep the previous `fetchedOn`, so a sync with no change leaves the file byte-identical.
- `reportLines`: per brand, kept (by chart), dropped (by reason), and **how many kept products have a photo on `BRAND_IMAGE_HOSTS`** (from `packages/core/ui-logic/state/brandFeed.ts`; a brand whose photos are elsewhere shows no cards, so this tells Ryo at once).
- `catalogueProblems` (data:check) keeps checking every product's labels against its own chart.

- [ ] **Step 1: Write the failing tests**
  - A PP page with one numeric and one letter product → both kept, `byChart` `{ princesspolly: 1, 'princesspolly-letters': 1 }`.
  - Brand `alo` failing (`HTTP 429`) keeps its previous products while `ohpolly` is replaced.
  - Two syncs with the same answers → byte-identical file.
  - A report line names the photos-on-shown-hosts count.
- [ ] **Step 2: Run** `npx vitest run scripts` from `app/`: FAIL.
- [ ] **Step 3: Implement.** Don't run the real sync (the cloud can't reach the stores); the generated file isn't changed in this PR.
- [ ] **Step 4: Run**: PASS, then `npm run check` at the root.
- [ ] **Step 5: Commit** `feat(app): sync the catalogue per brand, five brands`

### Task 4: The weekly sync Action

**Files:**
- Create: `.github/workflows/catalogue-sync.yml`
- Modify: `CLAUDE.md` (the "Brand feed" hard constraint, Layout, Deploy), `app/scripts/brand-catalogue.mjs` (a `--summary <file>` option: also writes the report lines as Markdown there)

**The workflow:**
- `on: schedule: cron: '17 14 * * 0'` (Sundays 14:17 UTC, 9:17 am New York) and `workflow_dispatch`.
- `permissions: contents: write, pull-requests: write`. `concurrency: { group: catalogue-sync, cancel-in-progress: false }`.
- Steps: checkout; setup-node 24 with the npm cache (as `deploy-pages.yml`); `npm ci --ignore-scripts`; `npm rebuild esbuild`; `npm run catalogue:sync -w app -- --summary "$GITHUB_STEP_SUMMARY"`; each brand that failed becomes a `::warning::` (never an error); if `git diff --quiet -- packages/core/domain/links/brandProducts.generated.json` → stop with "No change". Otherwise `npm run check`; commit the file as `chore(catalogue): weekly sync <date>` (author `github-actions[bot]`) on branch `catalogue/weekly`; `git push --force origin catalogue/weekly`; if no open PR from that branch, `gh pr create --base main --head catalogue/weekly --title "Weekly catalogue sync" --body-file <the summary>`, else `gh pr edit` the body. Use `gh` (preinstalled on runners), no third-party actions. `GH_TOKEN: ${{ github.token }}`.
- A PR opened with the workflow's token doesn't start other workflows; that's fine (nothing runs on pull requests; the deploy runs when Ryo merges).

**CLAUDE.md:** the Brand feed constraint now says the sync runs by hand on a developer's machine **or** by `.github/workflows/catalogue-sync.yml` (weekly, opens a PR, never commits to main), and never by the site, the phone or `worker/`. Add the workflow to Layout and to Deploy (needs Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests"). Update the Body-chart mode line: five brands, more than one chart per brand, `unit: 'cm'`, products pick their chart by size labels.

- [ ] **Step 1:** Test `--summary` in the script's test (writes the report lines to the given file).
- [ ] **Step 2: Run**: FAIL. **Step 3: Implement** the option, the workflow and CLAUDE.md. **Step 4: Run**: PASS; check the YAML with `npx --yes yaml-lint .github/workflows/catalogue-sync.yml` or `actionlint` if available.
- [ ] **Step 5: Commit** `ci: weekly catalogue sync that opens a PR`

### Task 5: Final checks and PR

- [ ] `npm run check` at the root passes; `cd mobile && npx tsc --noEmit` passes.
- [ ] `cd app && npm run build && npm run dist:check` pass (the new stores' hosts are allowed through `BODY_CHARTS`' `store`).
- [ ] `git diff --stat origin/main -- packages/core/domain/fit packages/core/domain/garments packages/core/domain/links/brandProducts.generated.json` is empty.
- [ ] Every chart number in `bodyCharts.ts` matches the Appendix (read them side by side, row by row).
- [ ] If run with executing-plans, one whole-branch review with `superpowers:requesting-code-review` before pushing.
- [ ] Push, open a PR into main: "Catalogue growth: four more charts and a weekly sync". Body: the five charts and where each came from, PP letters built from PP's two tables, cm charts, skips, the Check tab's new scope line and placeholder, the weekly Action and the repo setting it needs, and that brand products stay hidden publicly.

## Ryo, after merging
1. GitHub → Settings → Actions → General → Workflow permissions → tick **Allow GitHub Actions to create and approve pull requests** → Save.
2. Actions → **Catalogue sync** → Run workflow (main). When it finishes, open its summary: each brand's kept and dropped counts and photos on `cdn.shopify.com`. A brand with "HTTP 403/429" or 0 photos: send the summary to a chat.
3. Open the PR it made ("Weekly catalogue sync"), skim the summary, Squash and merge.
4. `git pull`, `cd app && npm run dev`, Test mode on: For you shows Alo, Oh Polly and White Fox cards with hang tags. Paste an Oh Polly dress link in Check a link.
5. From then on, a PR appears on Sundays when something changed. Merge it when its summary looks right.

## Appendix: the charts (copied 5 Dec 2026; every number as printed)

Value format: one number = a point; `[a, b]` = a range.

**princesspolly-letters** (brand `princesspolly`, unit in, `hosts: []`, sourceUrl `https://us.princesspolly.com/pages/sizing`). Built from PP's US chart and its conversion XS = US 2, S = US 4, M = US 6, L = US 8, XL = US 10:

| label | bust | waist | hips |
|---|---|---|---|
| XS/S | [32, 34] | [25, 27] | [35, 37] |
| S/M | [34, 36] | [27, 29] | [37, 39] |
| M/L | [36, 38] | [29, 31] | [39, 41] |
| L/XL | [38, 40] | [31, 33] | [41, 43] |

**alo** (main, unit in, store `https://www.aloyoga.com`, hosts `www.aloyoga.com`, `aloyoga.com`, sourceUrl `https://www.aloyoga.com/pages/size-chart`, Women, United States, the Bodysuits & Dresses tab):

| label | bust | waist | hips |
|---|---|---|---|
| XXS | [30, 32] | [23.5, 24.5] | [33, 34] |
| XS | [32, 34] | [25, 26.5] | [34.5, 36] |
| S | [34, 36] | [27, 28.5] | [36.5, 38] |
| M | [36, 38] | [29, 30.5] | [38.5, 40] |
| L | [38, 40] | [31, 33.5] | [40.5, 42.5] |
| XL | [40, 42.5] | [34, 36.5] | [43, 45.5] |
| 2XL | [42.5, 45.5] | [37, 40] | [46, 49] |

**ohpolly** (main, unit cm, `sizeOption: 'US Size'`, store `https://us.ohpolly.com`, host `us.ohpolly.com`, sourceUrl `https://us.ohpolly.com/pages/us-size-guide`, Numerical Single Sizing):

| label | bust | waist | hips |
|---|---|---|---|
| 0 | 80 | 60 | 88 |
| 2 | 84 | 64 | 92 |
| 4 | 88 | 68 | 96 |
| 6 | 92 | 72 | 100 |
| 8 | 96 | 76 | 104 |
| 10 | 100 | 80 | 108 |
| 12 | 104 | 84 | 112 |
| 14 | 110 | 92 | 117 |

**ohpolly-alpha** (brand `ohpolly`, unit cm, `hosts: []`, same sourceUrl, Alpha Dual Sizing, printed in cm only):

| label | bust | waist | hips |
|---|---|---|---|
| XXS | [76, 80] | [56, 60] | [84, 88] |
| XS | [80, 84] | [60, 64] | [88, 92] |
| S | 88 | 68 | 96 |
| M | [92, 96] | [72, 76] | [100, 104] |
| L | 100 | 80 | 108 |
| XL | [104, 110] | [84, 92] | [112, 117] |
| XXL | 116 | 98 | 123 |

**whitefox** (main, unit cm, store `https://whitefoxboutique.com`, hosts `whitefoxboutique.com`, `www.whitefoxboutique.com`, sourceUrl `https://whitefoxboutique.com/pages/size-guide?category=clothing`; waist is the chart's "True waist"):

| label | bust | waist | hips |
|---|---|---|---|
| 3XS | [72.5, 75.5] | [57, 59.5] | [82.5, 85.5] |
| XXS | [76, 78.5] | [60, 62.5] | [86, 88.5] |
| XS | [79, 83.5] | [63, 67.5] | [89, 93.5] |
| S | [84, 88.5] | [68, 72.5] | [94, 98.5] |
| M | [89, 93.5] | [73, 77.5] | [99, 103.5] |
| L | [94, 98.5] | [78, 82.5] | [104, 108.5] |
| XL | [99, 103.5] | [83, 87.5] | [109, 113.5] |
| XXL | [104, 109] | [88, 93] | [114, 119] |

Known gaps, not in this PR: a pasted link to a PP or Oh Polly piece that isn't in the catalogue is answered with the brand's main chart (PP: US sizes; Oh Polly: 0–14), even if the piece is sold in letters. A pasted Alo men's link (handles starting `m` + digits) is answered with the women's chart. White Fox's dual-sized pieces wait for a garment-chart PR.
