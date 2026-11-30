# Link-fit test: free reader, worn-photo rule, free re-checks — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The `/dev/link-fit` page reads product pages with plain code (brand readers, Shopify product JSON, JSON-LD, size-chart tables, description lines), falls back to a free local model (Ollama) only when code can't, never warps a photo that isn't the shirt by itself unless Ryo forces it, and re-runs its checks on saved reads for free. The paid Claude API reader is removed.

**Architecture:** Every reader produces the existing `ReaderOutput`, so `checkSources` → `toGarment` → photo → warp → page stay as they are. New pure modules in `app/src/dev/linkFit/` turn captured page data into `ReaderOutput` parts and merge them; `app/dev/linkFit/openPage.ts` captures tables, JSON-LD and Shopify JSON in the browser; `app/dev/linkFit/localModel.ts` talks to Ollama on `127.0.0.1:11434`. The server saves the raw read plus the text it was checked against, and re-checks on every load.

**Tech Stack:** TypeScript, React 19, Vite 8 dev server, Vitest 5, Playwright (already installed), Ollama HTTP API (optional, local), `@choudo/core` link readers.

**Spec:** project doc `claude/link-photo-fit-test.md`, "Revision 2" (approved 30 Nov 2026). Read it first.

**Start from:** `main` after `claude/link-fit-reader-schema` is merged (it carries `inferFlatChest` in `sources.ts`, which this plan relies on). If it isn't merged, branch from it.

## Global Constraints

- **No paid AI.** Delete `app/dev/linkFit/readPage.ts`, remove `@anthropic-ai/sdk` from `app/package.json`, remove `ANTHROPIC_API_KEY` loading and the `no-key` reply from `app/dev/linkFitServer.ts` and `replies.ts`, and remove the key steps from CLAUDE.md's link-fit section. `grep -ri anthropic app --exclude-dir=node_modules` finds nothing but old saved reads under `photo-sources/`.
- The local model is optional: with Ollama not running, everything except the backup works and the page says `Local model off (Ollama isn't running)`.
- Default local model `qwen2.5vl:7b`, overridable with `LINKFIT_OLLAMA_MODEL` in `app/.env.local` (read by the server only, never a `VITE_` name).
- Only page screenshots, page text and product photos go to the local model. Never the body. It runs on the laptop; nothing leaves it.
- No changes under `packages/core/`. Read raw Uniqlo JSON in dev code where core doesn't expose a field (the photo `model` flag).
- Everything stays dev-only: `dist:check` passes; new page text goes into `DEV_ONLY_TEXT`.
- Every value keeps a non-empty source. Code-read values use `from: 'data'` and a source naming where they came from (`size guide table › M › Chest`, `Shopify product JSON › variants`, `description › "Length: 22 in"`, `Uniqlo size chart › M › Chest`).
- Exact copy on the page:
  - `Read by code` / `Read by Choudo's Uniqlo reader` / `Read by Choudo's Zara reader` / `Read by the local model` / `Read by Claude (saved before the free reader)`
  - `Local model off (Ollama isn't running)`
  - `This photo isn't the shirt by itself, so it isn't warped (step b will redraw one).`
  - Buttons `This is the shirt by itself`, `Warp it anyway`
  - `No size chart found on this page.`

## Review Focus

1. A size-guide table with both cm and inch columns (Uniqlo's drawer): one unit is picked (cm), never both mixed in one row.
2. A table with sizes as columns, not rows (common: sizes across the top, measurements down the side): read the same as the row layout.
3. No unit anywhere in the table or its heading: the chart isn't guessed; it goes to the local model, and with the model off the page says `No size chart found on this page.` and lists the table as skipped (`unit unknown`).
4. A worn photo the local model wrongly tags as shirt-alone: Ryo's own mark wins over every tag, in both directions.
5. An old saved read from the Claude reader (`read.json` + `reader-output.json`, no `raw.json`): still opens, is re-checked from `reader-output.json` and `page.txt`/`size-guide.txt`, and is labelled `Read by Claude (saved before the free reader)`.

### Task 1: Raw reads saved, re-checked on every load

**Files:**
- Modify: `app/src/dev/linkFit/types.ts` (`Sourced.from: 'text' | 'image' | 'data'`; `CheckedValue.from` likewise; `ReadBy` type; `ReaderOutput.readBy?: ReadBy`), `app/src/dev/linkFit/sources.ts` (keep `'data'` values like `'image'` ones: no page-text test, source must be non-empty), `app/dev/linkFitServer.ts` (save and load `raw.json`)
- Create: `app/src/dev/linkFit/recheck.ts`
- Test: `app/src/dev/linkFit/recheck.test.ts`, `app/src/dev/linkFit/sources.test.ts` (extend)

**Interfaces:**
- Produces: `type ReadBy = 'code' | 'uniqlo' | 'zara' | 'local-model' | 'claude-saved'`.
- `interface RawRead { raw: ReaderOutput; checkText: string; photos: string[]; readBy: ReadBy; localModel: 'used' | 'off' | 'not-needed' }`.
- `recheck(saved: RawRead): CheckedRead` = `checkSources(saved.raw, saved.checkText)` with `readBy` carried onto the result.
- `rawFromOldCache(readerOutput: unknown, pageTxt: string, sizeGuideTxt: string | null, photos: string[]): RawRead`: `normaliseRead(readerOutput)`, `checkText` = `pageTxt` without its first 4 header lines (url, status, title, blank) + `\n` + size guide text, `readBy: 'claude-saved'`.
- Server: a read writes `raw.json` (a `RawRead`); a load with `raw.json` returns `recheck(...)`; without it but with `reader-output.json`, `rawFromOldCache`; `read.json` is no longer written or read.

- [ ] Step 1: Write the failing tests
  - `checkSources` keeps a `from: 'data'` value whose source isn't in the page text, and drops one with an empty source (`no-source`).
  - `recheck` on a saved garment read whose chest is "18" with `girth: 'unknown'` returns `girth: 'flat'` (proves a code fix applies to a saved read).
  - `rawFromOldCache` strips the 4 header lines and sets `readBy: 'claude-saved'`.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/recheck.test.ts src/dev/linkFit/sources.test.ts` — FAIL.
- [ ] Step 3: Implement, then change the server's `readLink` to save/load `RawRead` as above.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `feat(dev): link-fit re-checks saved reads on every load`

### Task 2: Size charts from tables (pure)

**Files:**
- Create: `app/src/dev/linkFit/tableChart.ts`
- Test: `app/src/dev/linkFit/tableChart.test.ts`

**Interfaces:**
- Consumes: `ReaderChart`, `Sourced`, `ChartKey` (Task 1 types).
- Produces:
  - `interface PageTable { cells: string[][]; context: string; where: 'page' | 'size-guide' }` (`context`: the nearest heading/caption and surrounding text, ≤ 300 chars).
  - `type TableSkip = { where: PageTable['where']; reason: 'not-a-size-chart' | 'unit unknown' | 'no measurements' }`.
  - `chartFromTable(t: PageTable): { chart: ReaderChart<Sourced> } | { skip: TableSkip }`.
  - `bestChart(tables: PageTable[]): { chart: ReaderChart<Sourced> | null; skipped: TableSkip[] }`: size-guide tables before page tables; garment charts before body charts; most rows wins.
- Rules (all case-insensitive):
  - Size label: `^(US |UK |EU |AU )?(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL|OS|ONE SIZE|\d{1,2}(\/\d{1,2})?)$`. A table is a size chart when one header row or column has ≥ 2 size labels and another names ≥ 1 measurement. Sizes may be rows or columns.
  - Measurement words → `ChartKey`: `bust` → bust; `chest|pit to pit|p2p|armpit to armpit|body width|width` → chest; `waist` → waist; `hip` → hips; `sleeve` → sleeve; `shoulder` → shoulder; `length` (not sleeve) → length.
  - Unit: a header or `context` with `cm|centimet` → cm; with `in\b|inch|"` → in. A table with separate cm and inch columns or rows for the same measurement: use cm. Neither → skip `unit unknown`.
  - Kind: `body measurements|to fit|fits bust|your measurements|body size` in context/headers, or bust + hips present with no length → `body`; otherwise `garment`.
  - Girth: `pit to pit|p2p|width|laid flat|flat|across|1/2` → flat; `around|circumference` or kind body → circumference; else unknown (left to `inferFlatChest`).
  - Length from: `back|center back|centre back|cb` → `center_back`; `hps|high point|from shoulder` → `hps`; else `unknown`. Sleeve from: `center back|centre back|cb` → `center_back_to_cuff`; `shoulder` → `shoulder_to_cuff`; else `unknown`.
  - Each value: `raw` = the cell text, `source` = `size guide table › <size> › <header cell>` (or `page table › …`), `from: 'data'`.

- [ ] Step 1: Write the failing tests with hand-built tables:
  - Uniqlo-style: sizes as rows; headers `Length (back)`, `Shoulder width`, `Chest`, `Sleeve Length (center back)`, each with a cm and an inch column → garment, cm only, `lengthFrom: 'center_back'`, `sleeveFrom: 'center_back_to_cuff'`, girth unknown.
  - Princess Polly-style: sizes `US 0 … US 12` as columns; rows `Bust (in)`, `Waist (in)`, `Hips (in)`, context "Body measurements" → body, in, circumference.
  - Pit-to-pit garment table in inches, sizes as rows → garment, in, flat.
  - Same table with no unit anywhere → `{ skip: { reason: 'unit unknown' } }`.
  - A shipping-rates table with no size labels → `not-a-size-chart`.
  - `bestChart` picks the size-guide garment chart over a page body chart.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/tableChart.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `feat(dev): link-fit reads size charts from tables`

### Task 3: Product data, brand readers, and merging (pure)

**Files:**
- Create: `app/src/dev/linkFit/productData.ts`, `app/src/dev/linkFit/brandReads.ts`, `app/src/dev/linkFit/mergeRead.ts`
- Test: `app/src/dev/linkFit/productData.test.ts`, `app/src/dev/linkFit/brandReads.test.ts`, `app/src/dev/linkFit/mergeRead.test.ts`

**Interfaces:**
- Consumes: Task 2; `fitIntentFromWords` keyword list from `toGarment.ts` (reuse its words for `fitWords`); `uniqloToSeedGarment`, `zaraToSeedGarment` and fixtures from `@choudo/core/domain/links` (`packages/core/domain/links/__fixtures__/`).
- Produces:
  - `type ReadPart = Partial<Omit<ReaderOutput, 'found'>>`.
  - `fromShopify(product: unknown, pageUrl: string): ReadPart`: `title` → name, `vendor` → brand, option named `Size` → `sizesSold` (available variants only), option named `Colo(u)r` → colours, `images[]` + each variant's `featured_image` → photos (`shows: 'other'`, colour from the variant), and `description` HTML → `descriptionLines(text)`.
  - `fromJsonLd(nodes: unknown[]): ReadPart`: the first `@type` `Product` (or `ProductGroup` with `hasVariant`): name, brand, image(s), `size`/`color` from offers or variants.
  - `descriptionLines(text: string): { fitWords: Sourced[]; oneSizeValues: Partial<Record<ChartKey, Sourced>>; unit: 'cm' | 'in' | null }`: lines like `Length: 22"`, `Bust 16 in`, `Pit to pit: 20 cm`; fit words from the same keyword list as `fitIntentFromWords` plus `cropped|longline`. Source = `description › "<the line>"`.
  - `textFacts(name: string, text: string): Pick<ReaderOutput, 'isTop' | 'garmentType' | 'sleeve'>`: top if name/breadcrumb text matches `tee|t-shirt|top|shirt|blouse|polo|sweater|sweatshirt|hoodie|cardigan|jacket|tank|cami|crop` and not `dress|skirt|pant|jean|short|legging`; sleeve `long sleeve|long-sleeve|ls\b` → long, `short sleeve|tee` → short; type mapped to the nearest `GarmentType` (`tee`, `long-sleeve-tee`, `polo`, `hoodie`, …, from core's list).
  - `fromUniqlo(details: unknown, sizeChart: unknown, url: string): ReadPart`: chart rows from `uniqloToSeedGarment(...).garment` (cm, `girth`/definitions from its `chart`), sources `Uniqlo size chart › <size> › <key>`, `from: 'data'`; photos from raw `images.main[colour]` and `images.sub[]`: `model` array empty → `shows: 'shirt-alone'`, non-empty → `'worn'`.
  - `fromZara(search: unknown, guide: unknown, url: string): ReadPart`: the same from `zaraToSeedGarment`; photos `shows: 'other'`.
  - `mergeRead(parts: { by: ReadBy; part: ReadPart }[]): ReaderOutput & { readBy: ReadBy }`: brand readers (`uniqlo`, `zara`) win every field they set; then `code`; then `local-model` fills only what's still empty. `chart.readBy` is whoever supplied the chart. `found: 'product'` when there is a name; else `'not-a-product'`. A description's `oneSizeValues` become the only chart row when the product sells exactly one size and no table chart was found.

- [ ] Step 1: Write the failing tests
  - `fromShopify` on a hand-built product JSON (sizes S/M/L, one sold out; two colours with images; description with `Length: 22"` and `Relaxed fit`) → sizesSold `['S','M']`, two colours, photos with colours, fit word `Relaxed fit`.
  - `fromJsonLd` on a `Product` with an `offers` array and an image array.
  - `fromUniqlo` on the E424873 fixtures: rows match `uniqloToSeedGarment`'s sizes exactly; a `model: []` photo is `shirt-alone`, a `model: [{…}]` photo is `worn`.
  - `textFacts('Oversized Long Sleeve Polo Shirt', '')` → top, long, `polo`; `'Midi Dress'` → not a top.
  - `mergeRead`: a Uniqlo chart beats a code table chart; a local-model chart only fills when no other chart exists.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/productData.test.ts src/dev/linkFit/brandReads.test.ts src/dev/linkFit/mergeRead.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `feat(dev): link-fit reads product data and brand readers by code`

### Task 4: Capture the data, wire the free reader, remove the Claude API

**Files:**
- Modify: `app/dev/linkFit/openPage.ts` (capture `tables`, `jsonLd`, `shopify`), `app/dev/linkFitServer.ts` (the new `readLink`), `app/dev/linkFit/answerKey.ts` (export the raw-JSON fetches for `brandReads`), `app/package.json`, `CLAUDE.md`, `app/src/dev/linkFit/replies.ts` (drop `no-key`)
- Delete: `app/dev/linkFit/readPage.ts`
- Test: `app/src/dev/linkFit/readLinkOrder.test.ts`

**Interfaces:**
- `PageCapture` gains `tables: PageTable[]` (every `<table>` in the page and in the marked size-guide overlay, cell `innerText`s; plus `role="table"`/`role="row"` grids), `jsonLd: unknown[]`, `shopify: unknown | null` (in the page: `fetch(location.pathname.replace(/\/$/, '') + '.js')` when `window.Shopify` exists, JSON or null).
- `planRead(capture: Pick<PageCapture, 'tables' | 'jsonLd' | 'shopify' | 'text'>, link: ProductLink | null): { parts: { by: ReadBy; part: ReadPart }[]; needsModel: boolean; skipped: TableSkip[] }` in `app/src/dev/linkFit/readLinkOrder.ts` (pure; brand readers are added by the server before it). `needsModel` when there's no chart, or no name.
- Server order: `parseProductLink` → Uniqlo/Zara readers (as `answerKey.ts` fetches today) when the brand matches (their JSON already has the photos, so the browser is skipped for them unless the brand reader fails) → otherwise open the page → `looksBlocked` → `planRead` → local model if `needsModel` and Ollama is up (Task 5) → `mergeRead` → save `RawRead` (`checkText` = page text + size-guide text + every table's cells joined) → `recheck`.
- Reply: `{ ok: true; read: CheckedRead; photos: string[]; skipped: TableSkip[]; localModel: RawRead['localModel'] }` or `{ ok: false; reason: 'blocked' | 'not-a-product' | 'error'; message }`.

- [ ] Step 1: Write the failing tests for `planRead`: a capture with a Shopify product and a size-guide garment table → `needsModel: false`, parts from code; a capture with only JSON-LD and no table → `needsModel: true`; skipped tables reported.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/readLinkOrder.test.ts` — FAIL.
- [ ] Step 3: Implement; remove the Claude reader, its dependency and key handling; update CLAUDE.md (no key; optional Ollama: `brew install ollama` or the installer, `ollama pull qwen2.5vl:7b`).
- [ ] Step 4: Run — PASS; `cd app && npm run typecheck` passes; manual: a Uniqlo link reads with no key set and says `Read by Choudo's Uniqlo reader`.
- [ ] Step 5: Commit `feat(dev): link-fit reads pages for free; Claude API reader removed`

### Task 5: Local model backup (Ollama)

**Files:**
- Create: `app/dev/linkFit/localModel.ts`
- Modify: `app/dev/linkFitServer.ts`, `app/src/dev/linkFit/readerPrompt.ts` (rename nothing; reuse `READER_SCHEMA`, `readerInstructions`, `normaliseRead`)
- Test: `app/src/dev/linkFit/localModel.test.ts` (pure parts only)

**Interfaces:**
- `ollamaUp(): Promise<boolean>` (`GET http://127.0.0.1:11434/api/tags`, 1 s timeout; true only if the configured model is listed).
- `localRead(capture: PageCapture, model: string): Promise<ReadPart>`: `POST /api/chat`, `stream: false`, `format: READER_SCHEMA`, the system prompt `readerInstructions()`, page text (truncated to 20k chars), size-guide text, up to 4 screenshots as base64 `images`; result through `normaliseRead`; values keep `from: 'text' | 'image'` so `checkSources` still tests text snippets against the page.
- `PHOTO_TAG_SCHEMA` and `photoTagPrompt(): string` (pure, in `app/src/dev/linkFit/photoTags.ts`): answer `{"shows":"shirt-alone"|"worn"|"other"}`.
- `tagPhotos(urls: string[], model: string): Promise<Record<string, 'shirt-alone' | 'worn' | 'other'>>`: up to 12 photos, downloaded by the server, one chat call each; saved in the link's cache as `photo-tags.json` and reused.
- Server: tags fill only photos still `'other'` after the code/brand reads.

- [ ] Step 1: Write the failing tests: `photoTagPrompt()` names flat lay and ghost mannequin as shirt-alone; a model reply `{"shows":"worn"}` parses; garbage parses to `'other'`.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/localModel.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS. Manual (if Ollama is installed): a page whose size chart is an image gets a chart `Read by the local model`; without Ollama the page shows `Local model off (Ollama isn't running)`.
- [ ] Step 5: Commit `feat(dev): link-fit local model backup and photo tags`

### Task 6: The page: who read it, the worn-photo rule, run log

**Files:**
- Modify: `app/src/dev/linkFit/LinkFitPage.tsx`, `app/src/dev/linkFit/gallery.ts`, `app/src/dev/linkFit/labels.ts`, `app/src/dev/linkFit/replies.ts`, `app/src/dev/linkFit/requests.ts`, `app/scripts/distCheck.mjs`
- Test: `app/src/dev/linkFit/gallery.test.ts`, `app/src/dev/linkFit/labels.test.ts`, `app/src/dev/linkFit/LinkFitPage.test.tsx`, `app/src/dev/linkFit/requests.test.ts` (extend each)

**Interfaces:**
- `labels.ts`: `readByLabel(by: ReadBy): string` (exact copy in Global Constraints), `LOCAL_MODEL_OFF`, `NOT_ALONE_PHOTO`, `NO_CHART`.
- `gallery.ts`: `photoTag(read: CheckedRead, url: string, marks: Record<string, 'shirt-alone' | 'worn'>): 'shirt-alone' | 'worn' | 'other'` (Ryo's mark first, then the read's tag); `pickPhoto` uses it and only returns `shirt-alone` photos; marks kept in localStorage `choudo.linkfit.alone.v1` (url → tag).
- Page: the shape label line gains `readByLabel(chart.readBy)`; skipped tables listed under the chart; `NO_CHART` when there's none; `LOCAL_MODEL_OFF` when the reply says `off`. A selected photo whose tag isn't `shirt-alone` is not cut out or warped: the page shows `NOT_ALONE_PHOTO` and two buttons, `This is the shirt by itself` (marks it, then warps) and `Warp it anyway` (warps this once, flagged forced); the mannequins meanwhile wear the drawn colour.
- Run log: `RunEntry.photo: 'shirt-alone' | 'forced' | 'none'`; new field `readBy: ReadBy | null`; `RUN_ENTRY_KEYS` and `RUN_ENTRY_CHECKS` updated; old lines without `readBy` still draw (treated as null).

- [ ] Step 1: Write the failing tests
  - `photoTag`: a mark beats the read's tag both ways.
  - `pickPhoto` never returns a `worn` or `other` photo.
  - Page (mocked api): choosing a worn photo shows `This photo isn't the shirt by itself, so it isn't warped (step b will redraw one).` and does not call `api.cutOut`; clicking `Warp it anyway` calls it once; the logged run has `photo: 'forced'`.
  - `checkRequest('log', …)` accepts `photo: 'forced'` and `readBy: 'code'`.
  - distCheck: `Warp it anyway` in a built script is reported.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit scripts/distCheck.test.mjs` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `feat(dev): link-fit never warps a worn photo unless forced`

### Task 7: Answer key on the generic reader, final checks

**Files:**
- Modify: `app/dev/linkFitServer.ts` (answer-key route), `app/src/dev/linkFit/LinkFitPage.tsx` (answer-key panel text)

**Interfaces:**
- Answer key now compares the generic code reader (tables/JSON-LD only, brand readers skipped: `planRead(capture, null)`) against Choudo's Uniqlo/Zara reader for the same link, with the existing `compareSizes`. Panel text: `Code reader vs Choudo's Uniqlo reader: matches` or the mismatch rows. This is how Ryo sees how well the generic table reader would do on brands without their own reader.

- [ ] Implement; manual: a Uniqlo tee link shows the comparison.
- [ ] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out).
- [ ] `cd app && npm run build && npm run dist:check` pass; `grep -r "link-fit\|Warp it anyway\|ollama" app/dist` finds nothing.
- [ ] `git diff --stat origin/main -- packages/` is empty; `git status` shows nothing under `app/photo-sources/`.
- [ ] Commit `feat(dev): link-fit answer key checks the generic reader`, push, open a PR into main: "Link-fit: free reader, worn-photo rule, free re-checks". Body: what changed, that no API key is needed, how to turn on the optional local model, and that nothing ships.

## Ryo, after merging

1. Remove `ANTHROPIC_API_KEY` from `app/.env.local` (no longer used). Optional: install Ollama and `ollama pull qwen2.5vl:7b` (a few GB) for picture-only charts and photo tags.
2. `npm run dev`, open `/dev/link-fit`, re-open the JW Anderson polo: it should re-check for free, and sizes should now widen from XXS up.
3. Run the ~12 brand links again and log each. The run log now says who read each one.
