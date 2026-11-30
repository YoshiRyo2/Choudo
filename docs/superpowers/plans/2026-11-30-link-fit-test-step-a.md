# Link-fit test, step (a): universal reader, real or estimated shape, gallery photos — Implementation Plan

> For agentic workers: REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A private dev page (`/dev/link-fit`, `npm run dev` only) where Ryo pastes almost any brand's product link for a top and sees that shirt's own photo warped onto the mannequin at every size sold, with each size's shape taken from the brand's garment measurements when the page has them, or estimated from its body chart (and labelled so) when it doesn't.

**Architecture:** A Vite `apply: 'serve'` plugin (like `app/dev/landmarksServer.ts`) opens the link in a real Chromium on the laptop (Playwright), sends the page's text and screenshots to Claude for a structured read, checks every number against its quoted source in plain code, and turns the read into a `SeedGarment` (tier D for garment charts, tier F for body-chart estimates). A chosen gallery photo is cut out with the existing BiRefNet pipeline, its 13 points guessed by `suggestLandmarks`, nudged by Ryo, and drawn with the existing `Mannequin` + `photoWarp`. Pure logic lives in `app/src/dev/linkFit/` (vitest); Node-only adapters (Playwright, Anthropic SDK, onnx, sharp) live in `app/dev/linkFit/` and are loaded inside request handlers only.

**Tech Stack:** TypeScript, React 19, Vite 8 dev server, Vitest 5, Playwright (Chromium), `@anthropic-ai/sdk` (model `claude-sonnet-5-5`), existing `onnxruntime-node` + `sharp` cut-out, `@choudo/core` fit engine.

**Spec:** project doc `claude/link-photo-fit-test.md` (approved 30 Nov 2026).

## Global Constraints

- Dev-only: nothing from this plan in `npm run build` output. `dist:check` must pass, and the page's text is added to its `DEV_ONLY_TEXT`.
- Playwright and `@anthropic-ai/sdk` are devDependencies of `app/`. They're imported only inside request handlers (dynamic `import()`), so `vite.config.ts` stays plain Node-loadable.
- The API key is read from `app/.env.local` as `ANTHROPIC_API_KEY` (never a `VITE_` name). `app/.gitignore` gains `.env.local`.
- Downloaded pages, photos, cut-outs, reads and the run log go under `app/photo-sources/link-fit/` (git-ignored by `/photo-sources/*`). Nothing there is ever committed.
- The body never leaves the laptop. Requests to `/__dev/link-fit/*` carry only links, photo URLs, colour names and landmark points; the server rejects any other key.
- No changes under `packages/core/`. If `readyFetchedGarment` rejects a garment this plan builds, fix the garment, not core.
- Every measurement shown carries its source snippet. A number with no source, or a text-sourced number whose snippet isn't in the page text, is dropped and listed as dropped. Never guessed.
- Labels, exact copy: `Measured by <brand>` (tier D), `Estimated from <brand>'s body chart` (tier F), photo credit `Photo: <brand>, shown unchanged` next to the original.
- Tops only (`category: 'top'`). A non-top link ends with `Tops only in this test.`
- The photo never changes the outline: sizes come from the numbers only.

## Review Focus

1. A blocked or broken page (captcha, "Access denied", 403, empty product page, a link that isn't a product): the page shows `Blocked by <brand>` or `Couldn't find a product on this page` and logs it; no crash, no half-built garment.
2. Units and girths mixed up: an inch chart, or a chart in circumferences read as flat, doubles or shrinks every size. The garment must carry the chart's own `unit` and `girth` so core converts once.
3. Chart sizes ≠ sizes sold: only sizes sold are drawn when the page says which; otherwise every chart size.
4. Ranges and fractions ("34–35", "34-35", "19 1/2", "19½", "86 - 90"): body ranges use the midpoint; garment values that are ranges use the midpoint and say so in the source line.
5. No shirt-alone photo for the chosen colour: the numbers and fit still show with the drawn colour, and the page says `No shirt-alone photo for this colour (step b will redraw one).`

## Task 1: Dev page shell, plugin route, guards

Files: create `app/dev/link-fit.html`, `app/dev/linkFitServer.ts`, `app/src/dev/linkFit/{main.tsx,LinkFitPage.tsx,linkFit.css,requests.ts}`; modify `app/vite.config.ts` (add `linkFitDevServer()` after `landmarksDevServer()`), `app/package.json` (devDeps `playwright`, `@anthropic-ai/sdk`; script `"link-fit:setup": "playwright install chromium"`), `app/.gitignore` (`.env.local`), `app/scripts/distCheck.mjs` (`DEV_ONLY_TEXT` += `'Paste a product link'`, `'Estimated from'`, `'Blocked by'`), `CLAUDE.md` (a "Link-fit test page" section). Tests: `app/src/dev/linkFit/requests.test.ts`, `app/scripts/distCheck.test.mjs` (extend).

Interfaces: `linkFitDevServer(): Plugin` (`apply: 'serve'`; `GET /dev/link-fit` → `dev/link-fit.html`). `ALLOWED_KEYS: Record<Route, readonly string[]>` and `checkRequest(route, body): { ok: true; body } | { ok: false; error }` in `requests.ts`, `type Route = 'read' | 'photo' | 'log' | 'answer-key'`. Allowed keys: read `['url']`, photo `['url', 'photoUrl']`, log `['entry']`, answer-key `['url']`.

- [ ] Step 1: failing tests: `checkRequest('read', { url: 'https://x.com/p' })` → ok; with `height: 170` → not ok, error names `height`; `checkRequest('photo', { url })` → not ok (missing `photoUrl`); a non-`https:` URL → not ok; distCheck: a script containing `'Paste a product link'` is reported.
- [ ] Step 2: `cd app && npx vitest run src/dev/linkFit/requests.test.ts scripts/distCheck.test.mjs` — expect FAIL.
- [ ] Step 3: implement; page shell = heading + link box with placeholder `Paste a product link`; imports `../../ui/styles.css`.
- [ ] Step 4: tests PASS; `npm run dev` shows the shell; `npm run build && npm run dist:check` pass.
- [ ] Step 5: commit `feat(dev): link-fit test page shell and guards`

## Task 2: Reading measurements and checking sources (pure)

Files: `app/src/dev/linkFit/types.ts`, `sources.ts`, test `sources.test.ts`.

Interfaces (types.ts): `Sourced { raw; source; from: 'text' | 'image' }`; `ChartKey = 'chest' | 'waist' | 'hips' | 'length' | 'sleeve' | 'shoulder' | 'bust'`; `ReaderOutput { found: 'product' | 'not-a-product' | 'blocked'; brand; name; isTop; garmentType: GarmentType | null; sleeve: 'short' | 'long' | null; neckline: Neckline | null; colours: { name; photoUrls: string[] }[]; photos: { url; shows: 'shirt-alone' | 'worn' | 'other'; view: 'front' | 'back' | 'other'; colour: string | null }[]; sizesSold: string[] | null; fitWords: Sourced[]; chart: null | { kind: 'garment' | 'body'; unit: 'cm' | 'in'; girth: GirthMethod; lengthFrom: LengthDefinition; sleeveFrom: SleeveDefinition | 'unknown'; rows: { size; values: Partial<Record<ChartKey, Sourced>> }[] } }`; `CheckedValue { value; range: [number, number] | null; source; from }`; `CheckedRead` = ReaderOutput with checked rows + `dropped: { size; key; raw; reason: 'no-source' | 'not-in-page' | 'not-a-number' }[]`.
sources.ts: `parseMeasure(raw): { value; range } | null`, `checkSources(read, pageText): CheckedRead`.

- [ ] Step 1: failing tests: `parseMeasure('19 1/2')` → 19.5; `'19½'` → 19.5; `'34–35'`, `'34-35'`, `'86 - 90'` → midpoint with range; `'M'` → null. `checkSources`: text value whose source (whitespace-normalised, case-insensitive) is in pageText and contains raw is kept; snippet not in page → `not-in-page`; empty source → `no-source`; `from: 'image'` kept without the text test; non-numbers → `not-a-number`; rows with no values removed.
- [ ] Step 2: run `npx vitest run src/dev/linkFit/sources.test.ts` — FAIL.
- [ ] Step 3: implement (½ ¼ ¾ ⅓ ⅔; dashes `-–—`).
- [ ] Step 4: PASS.
- [ ] Step 5: commit `feat(dev): link-fit source checks for read measurements`

## Task 3: Garment from a read, real or estimated (pure)

Files: `app/src/dev/linkFit/proportions.ts`, `toGarment.ts`, tests `proportions.test.ts`, `toGarment.test.ts`.

Interfaces: `PhotoRatios { lengthToChestFlat; sleeveToChestFlat: number | null }`; `photoRatios(lm: Landmarks)` (chest flat = armpit-to-armpit; length = mean vertical collar → hem corner each side; sleeve = mean shoulder → outer sleeve corner, null for short sleeves). `NO_PHOTO_RATIOS = { lengthToChestFlat: 1.38, sleeveToChestFlat: null }` (Uniqlo E424873 M: 63.5 / 46). `ratioCheck(ratios, garment): { size; chartRatio; diff }[]` (diff = photo/chart − 1, chest flat), `ratioWarning(rows)`: true when no size within ±15%. `fitIntentFromWords(words)`: `oversized|boxy` → oversized; `relaxed|loose|easy` → relaxed; `slim|fitted|skinny|baby tee|bodycon|tight` → slim; else regular. `GarmentContext { url; capturedOn; colourName: string | null }`. `garmentSeed(read, ctx)`: garment kind; tier D; unit/girth/definitions from the read (lengthFrom, sleeveFrom unless 'unknown'); bust as chest; notes `Garment measurements read from <brand>'s page (link-fit test).` `estimatedSeed(read, ratios, ctx)`: body kind; tier F; chest = bust midpoint cm + `INTENT_EASE[intent].easeCm`; length (hps) = chest/2 × lengthToChestFlat; sleeve (shoulder_to_cuff) = chest/2 × sleeveToChestFlat when not null; chart `{ unit: 'cm', girth: 'circumference', definitions: { length: 'hps', sleeve: 'shoulder_to_cuff' } }`; notes `Estimated from <brand>'s body chart and the photo's proportions (link-fit test).` Both: category top, type from garmentType (fallback tee / long-sleeve-tee), color = colorHex(colourName), stretch none, stretchAssumed, fitIntent from words, placeholder false, id `linkfit-<8-char hash of url>`, sizes limited to sizesSold (trim/upper-case match) in chart order.

- [ ] Step 1: failing tests: photoRatios symmetric set; short sleeve → null; garmentSeed inch flat keeps unit/girth and readyFetchedGarment not null; circumference kept; sizesSold S,M,L of XS…XL → 3, null → 5; estimatedSeed bust 34–35 in, ['Relaxed fit'], lengthToChestFlat 1.3 → chest 95.6 (±0.1), length ≈ 62.1, tier F, ready; NO_PHOTO_RATIOS long sleeve → no sleeve, ready; fitIntentFromWords; ratioWarning; body read to garmentSeed → error; non-top → `Tops only in this test.`
- [ ] Step 2: run — FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: commit `feat(dev): link-fit garment from real or estimated chart`

## Task 4: Opening and reading any product page

Files: `app/dev/linkFit/openPage.ts`, `readPage.ts`, `cache.ts`, `app/src/dev/linkFit/readerPrompt.ts`; modify `linkFitServer.ts` (`POST /__dev/link-fit/read`). Tests `readerPrompt.test.ts`, `blocked.test.ts`.

Interfaces: `PageCapture { finalUrl; status; title; text; screenshots: Buffer[]; sizeGuide: { text; screenshots } | null; imageUrls }`; `openProductPage(url, profileDir)` (persistent profile under `app/photo-sources/link-fit/.profile/`, desktop viewport, network idle max 20 s, reject cookie banners, click size guide control `/size (guide|chart)|sizing|fit guide|measurements/i`, up to 4 viewport slices, imageUrls from img src/srcset largest + JSON-LD image). `looksBlocked(capture)` (403/429/503, or blocked words with under 500 chars of other text). `READER_TOOL`, `readerInstructions()` ("exact snippet", "never invent", kind/girth rules). `readProduct(capture, apiKey)`: one Messages call to `claude-sonnet-5-5`, text truncated to 60k, forced tool. `cacheDir(url, colour?)` (sha1 under `app/photo-sources/link-fit/`). Reply `{ ok: true; read; photos } | { ok: false; reason: 'blocked' | 'not-a-product' | 'no-key' | 'error'; message }`; cached `read.json` unless `?fresh=1`.

- [ ] Step 1: failing tests: looksBlocked 403 / short Access Denied true, long page with footer captcha false; READER_TOOL requires found, chart, photos; instructions contain "exact snippet" and "never invent".
- [ ] Step 2: FAIL. Step 3: implement; no key → `Add ANTHROPIC_API_KEY to app/.env.local`; looksBlocked before the API call. Step 4: PASS.
- [ ] Step 5: commit `feat(dev): link-fit opens and reads any product page`

## Task 5: Photo cut-out and point guesses

Files: `app/dev/linkFit/cutOut.ts`; modify server (`POST /__dev/link-fit/photo`, `GET /__dev/link-fit/files/*`). Test `filesRoute.test.ts`.

Interfaces: `cutOutPhoto(photoUrl, dir): Promise<{ file; w; h; landmarks: Landmarks | null }>` (same steps as `npm run photos` "ai", defaults from `scripts/garment-photos.json`, maxSide 1200; writes `source.jpg`, `cutout.png`). Reply `{ ok: true; src: '/__dev/link-fit/files/<key>/cutout.png'; w; h; landmarks }`. `safeFilePath(cacheRoot, requested): string | null`.

- [ ] Step 1: failing test: safeFilePath refuses `../../.env.local` and absolute paths, accepts `<key>/cutout.png`.
- [ ] Step 2: FAIL. Step 3: implement (desktop UA fetch; non-image or >15 MB → error; cached cut-out reused). Step 4: PASS.
- [ ] Step 5: commit `feat(dev): link-fit photo cut-out and point guesses`

## Task 6: The page: read, photo, points, every size on the mannequin

Files: modify `LinkFitPage.tsx`, `linkFit.css`; create `PointEditor.tsx`, `api.ts`, `labels.ts`. Tests `labels.test.ts`, `api.test.ts`, `LinkFitPage.test.tsx` (jsdom).

Interfaces: api.ts `readLink(url)`, `cutOut(url, photoUrl)`, `logRun(entry)`, `answerKey(url)`, each posting only allowed keys. labels.ts `shapeLabel(garment)`, `photoCredit(brand)`, `NO_FLAT_PHOTO = 'No shirt-alone photo for this colour (step b will redraw one).'`, `NO_PHOTO_LENGTH = 'Length estimated without a photo; no sleeve estimate.'`, `blockedText(brand)`, `NOT_A_PRODUCT = "Couldn't find a product on this page"`. Garment on the mannequin: `readyFetchedGarment(seed)` + in-memory `image: { file, licence: 'local-only', photographedSize: null, landmarks }`.

Flow: link box → summary (brand, name, shape label, chart table with sources, image-read / midpoint marks, dropped list) → colour chips + gallery thumbnails (preselect shirt-alone + front; none → NO_FLAT_PHOTO; tier F without photo uses NO_PHOTO_RATIOS + NO_PHOTO_LENGTH) → PointEditor (13 draggable points, Reset to guesses, localStorage `choudo.linkfit.points.<cacheKey>`) → body controls → one Mannequin per size with label, summarize headline, GRADE_BADGE; ratio check + warning `The photo's proportions don't match any size: check the points or the photo.`; original photo with photoCredit → Log this run (looked right / points off / cut-out off / shape off / other + note).

- [ ] Step 1: failing tests: labels exact copy; readLink posts exactly `{"url":"https://x.com/p"}`; page shows `Estimated from Princess Polly's body chart` for a mocked tier F read; blocked reply shows `Blocked by`.
- [ ] Step 2: `npx vitest run src/dev/linkFit` — FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: commit `feat(dev): link-fit page draws the real photo at every size`

## Task 7: Answer key and run log

Files: `app/src/dev/linkFit/compare.ts`, `app/dev/linkFit/answerKey.ts`; modify server (`POST /__dev/link-fit/answer-key`, `POST`/`GET /__dev/link-fit/log`), page (answer-key panel for Uniqlo/Zara; run-log table). Test `compare.test.ts`.

Interfaces: `compareSizes(a, b, tolCm = 1)`: cm and flat before comparing; sizes by label; missing side → NaN. `handReaderGarment(url)`: Uniqlo through the fetch service, Zara straight to `zaraUrls`; null otherwise. Run log lines in `app/photo-sources/link-fit/runs.jsonl`: `{ at, url, brand, found, shape, photo, blocked, result, note, answerKeyMismatches }`, no body numbers.

- [ ] Step 1: failing tests: identical → []; inch flat vs cm → []; circumference vs flat twin → []; 2 cm chest difference in M → one row.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: commit `feat(dev): link-fit answer key and run log`

## Task 8: Final checks

- [ ] `npm run check` at the root passes.
- [ ] `cd app && npm run build && npm run dist:check` pass; `grep -r "link-fit\|Paste a product link\|anthropic" app/dist` finds nothing.
- [ ] `git status` shows nothing under `app/photo-sources/` and no `.env.local`.
- [ ] `git diff --stat origin/main -- packages/` is empty.
- [ ] Open a PR into main: "Link-fit test page, step (a)".
