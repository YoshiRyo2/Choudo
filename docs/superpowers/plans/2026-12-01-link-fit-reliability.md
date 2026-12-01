# Link-fit: code-only numbers, background photo tags, read fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Skills to use, whichever execution method you're on:

- `superpowers:test-driven-development` for every task's steps 1–4 (write the failing test, watch it fail, implement, watch it pass). Never write the implementation before its test has failed.
- `superpowers:systematic-debugging` whenever a test fails for a reason the step didn't predict, before changing code.
- `superpowers:verification-before-completion` before ticking a task or the PR done: run the commands in that step and read their output; no "should pass".
- `superpowers:requesting-code-review` after each task (subagent-driven-development already does this; with executing-plans, request one review of the whole branch in Task 9 before pushing).
- `superpowers:finishing-a-development-branch` for Task 9's push and PR.

**Goal:** `/dev/link-fit` takes every chart number from code (never the local model), answers each read in under a minute with photo tags arriving afterwards, and fixes the read gaps found in the 1 Dec 12-brand run.

**Architecture:** Pure logic stays in `app/src/dev/linkFit/` (vitest); Node adapters in `app/dev/linkFit/` and `app/dev/linkFitServer.ts`. The read route stops calling `localRead` and `withPhotoTags`; a new `tags` route tags a few photos per call and the page calls it until done. Model-sourced values are dropped by `checkSources`, so old saved reads are cleaned on re-check. Code-reader gaps are fixed in `productData.ts`, `tableChart.ts`/`sources.ts`, `readerPrompt.ts` and `openPage.ts`.

**Tech Stack:** TypeScript, React 19, Vite 8 dev server, Vitest 5, Playwright, Ollama HTTP API (optional, local).

**Spec:** project doc `claude/link-fit-reliability-design.md` (approved 1 Dec 2026). Evidence: `claude/link-fit-test-run-2026-12-01.md`.

**Start from:** `main` (at or after `bfbffbd`, #92).

## Global Constraints

- No paid AI. No chart value from the local model on any new read; `localRead` is no longer called (leave the function and its tests in place for now, unused).
- The local model is optional. With Ollama off everything works and the page says `Local model off (Ollama isn't running)`.
- Dev-only: `cd app && npm run build && npm run dist:check` pass; new page text goes into `DEV_ONLY_TEXT` in `app/scripts/distCheck.mjs`.
- No changes under `packages/core/`.
- Requests carry only links, photo URLs, colour names, landmark points and run-log entries (`checkRequest` rejects anything else). No body numbers leave the page.
- A worn photo is never warped unless Ryo forces it; a colour-unconfirmed photo is never auto-picked.
- Fixtures are text only, trimmed by hand from `app/photo-sources/link-fit/*/` (page.txt, size-guide.txt, page-data.json). No brand photos committed. `git status` shows nothing under `app/photo-sources/`.
- Exact page copy:
  - `Read by the local model (numbers not used)` (readByLabel for `local-model`)
  - `Dropped: read by the local model, not checked against the page` (drop reason `read-by-model`)
  - `Tagging photos… <n> left` / `Photos tagged`
  - `Shirt by itself, colour not confirmed`
  - `Measured by <brand> (size <S> only)`
  - `The link-fit reader isn't running on this dev server. Stop every npm run dev, start one, and reload.` (any 404 from `/__dev/link-fit/*`)
  - `The dev server answered <status> without a reply.` (other non-JSON replies)
  - `Reading… <n> s`

## Review Focus

1. A line printing cm first (`52 cm / 20.5 in length`): read as 52 cm, never 20.5 cm. Test in Task 4.
2. An old saved model read whose whole chart was image-sourced (Lululemon's saved `raw.json`): opens without error, `chart: null`, every value listed as dropped `read-by-model`, name/sizes/photos still shown. Test in Task 1.
3. A thin page that still has product data (an app-style shop whose visible text is short but has a JSON-LD Product or Shopify product): not called blocked. Test in Task 3.
4. Ollama goes down or stalls mid-tagging: the page stops asking (no endless loop) once a tags reply says `localModel: 'off'` or makes no progress, and shows what it has. Test in Task 2.
5. `tags` for a link that has no saved read (cache cleared, server restarted): replies `{ ok: false, reason: 'error', message: 'Read this link first.' }`, no crash. Test in Task 2.

---

### Task 1: Model numbers dropped everywhere

**Files:**
- Modify: `app/src/dev/linkFit/types.ts` (`DropReason` gains `'read-by-model'`), `app/src/dev/linkFit/sources.ts` (`checkSources`), `app/dev/linkFitServer.ts` (`readLink`: no `localRead`, no `withPhotoTags`), `app/src/dev/linkFit/labels.ts` (label for `local-model`, `droppedReason`)
- Test: `app/src/dev/linkFit/sources.test.ts`, `app/src/dev/linkFit/recheck.test.ts`, `app/src/dev/linkFit/labels.test.ts`

**Interfaces:**
- Produces: `checkSources(read, pageText)` drops every value with `from: 'image'`, and every value of a chart whose `readBy` is `'local-model'`, with reason `'read-by-model'`. A chart left with no rows becomes `chart: null`.
- Produces: `droppedReasonLabel(reason: DropReason): string` in `labels.ts` (`read-by-model` → `Dropped: read by the local model, not checked against the page`; existing reasons keep their current wording if the page already shows one, else a plain phrase).
- Server: `readLink` keeps `planRead`'s `needsModel` only to report `localModel: 'not-needed'`; it never calls `ollamaUp`/`localRead`/`withPhotoTags`. `RawRead.localModel` for new reads is always `'not-needed'`.

- [ ] Step 1: Write the failing tests
  - `checkSources` with a body chart whose values are `{ raw: '32', source: 'https://shop.lululemon.com/p/x', from: 'image' }` → `chart: null`, `dropped` has each with `reason: 'read-by-model'`.
  - A chart with `readBy: 'local-model'` and `from: 'text'` values whose snippets ARE in the page → still dropped `read-by-model`.
  - `recheck` of a saved `RawRead` with `readBy: 'local-model'`, a name, `sizesSold` and photos → name, sizes and photos kept, `chart: null`.
  - `readByLabel('local-model')` → `Read by the local model (numbers not used)`.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/sources.test.ts src/dev/linkFit/recheck.test.ts src/dev/linkFit/labels.test.ts` — FAIL.
- [ ] Step 3: Implement the drop in `checkSources` (before the source test), the labels, and the `readLink` change. The dropped list on the page uses `droppedReasonLabel`.
- [ ] Step 4: Run the tests — PASS; `cd app && npm run typecheck` passes.
- [ ] Step 5: Commit `fix(dev): link-fit never uses local-model numbers`

### Task 2: Photo tags in their own request

**Files:**
- Modify: `app/src/dev/linkFit/requests.ts` (`Route` += `'tags'`, `ALLOWED_KEYS.tags = ['url']`), `app/src/dev/linkFit/replies.ts` (`TagsReply`), `app/src/dev/linkFit/api.ts` (`tags(url)`), `app/dev/linkFitServer.ts` (`POST /__dev/link-fit/tags`; remove `withPhotoTags`), `app/src/dev/linkFit/LinkFitPage.tsx`, `app/src/dev/linkFit/gallery.ts`, `app/scripts/distCheck.mjs`
- Create: `app/src/dev/linkFit/tagQueue.ts`
- Test: `app/src/dev/linkFit/tagQueue.test.ts`, `app/src/dev/linkFit/requests.test.ts`, `app/src/dev/linkFit/LinkFitPage.test.tsx`

**Interfaces:**
- Produces in `tagQueue.ts`:
  - `TAGS_PER_CALL = 3`, `MAX_TAGGED = 12` (replaces `MAX_TAGGED_PHOTOS` use in the server).
  - `toTag(saved: RawRead, kept: Record<string, PhotoShows>): string[]`: photos still `'other'` in `saved.raw.photos`, then `saved.photos` not in `raw.photos`; skips URLs already in `kept` and photos a reader already classified; unique; first `MAX_TAGGED`.
  - `withTags(read: CheckedRead, tags: Record<string, PhotoShows>): CheckedRead`: a photo still `'other'` takes its tag; a tagged URL not in `read.photos` is added (`view: 'other'`, `colour: null`) unless its tag is `'other'`; a reader's own tag is never overridden.
- `type TagsReply = { ok: true; tags: Record<string, PhotoShows>; pending: number; localModel: 'used' | 'off' } | { ok: false; reason: 'error'; message: string }`.
- Server `tags` route: loads the link's `raw.json` (none → `{ ok: false, reason: 'error', message: 'Read this link first.' }`), reads `photo-tags.json`, `pending = toTag(...).length`; if Ollama is up, tags the first `TAGS_PER_CALL` of them with `tagPhotos`, saves, recomputes `pending`; replies with all kept tags.
- Page: after a successful read, calls `api.tags(url)` again while `pending > 0`, `localModel === 'used'`, and the last call tagged at least one photo; shows `Tagging photos… <n> left` / `Photos tagged`; applies `withTags` to the read it shows. Changing the link stops the loop.

- [ ] Step 1: Write the failing tests
  - `toTag` skips Uniqlo-tagged photos (`shows: 'worn'`/`'shirt-alone'`) and already-kept URLs; caps at 12.
  - `withTags` never changes a reader's `'worn'` to `'shirt-alone'`.
  - `checkRequest('tags', { url })` ok; `{ url, colour: 'Red' }` not ok.
  - Page (api mocked): read reply, then tags replies `{ pending: 2 }`, `{ pending: 0 }` → `api.tags` called twice, `Photos tagged` shown; a tags reply `{ localModel: 'off', pending: 5 }` → called once, no loop; a reply with the same tags and same pending as the last → stops.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/tagQueue.test.ts src/dev/linkFit/requests.test.ts src/dev/linkFit/LinkFitPage.test.tsx` — FAIL.
- [ ] Step 3: Implement. Add `Tagging photos…` and `Photos tagged` to `DEV_ONLY_TEXT`.
- [ ] Step 4: Run — PASS. Manual: a non-Uniqlo link reads in under a minute with Ollama on; thumbnails gain tags afterwards.
- [ ] Step 5: Commit `feat(dev): link-fit tags photos after the read, a few at a time`

### Task 3: Blocked and blank pages

**Files:**
- Modify: `app/src/dev/linkFit/readerPrompt.ts` (`looksBlocked`), `app/dev/linkFitServer.ts` (pass the new fields), `app/dev/linkFit/openPage.ts` if `finalUrl` isn't already on the capture
- Test: `app/src/dev/linkFit/blocked.test.ts`

**Interfaces:**
- `looksBlocked(capture: { status: number; title: string; text: string; finalUrl?: string; hasProductData?: boolean }): boolean` — existing rules, plus true when `finalUrl` matches `/\/risk\/|challenge|captcha|\/blocked|px-captcha|perimeterx/i`, plus true when the text (whitespace-squashed) is under `BLANK_PAGE = 200` characters and `hasProductData` is false. `hasProductData` = a JSON-LD `Product`/`ProductGroup` or a Shopify product was captured.

- [ ] Step 1: Write the failing tests
  - `finalUrl: 'https://us.shein.com/risk/challenge?captcha_type=909'`, status 200, text 179 chars → true.
  - status 200, text 67 chars, `hasProductData: false` → true (H&M).
  - status 200, text 120 chars, `hasProductData: true` → false.
  - A 9,800-char Princess Polly page text with "captcha" in its footer → false (existing behaviour kept).
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/blocked.test.ts` — FAIL.
- [ ] Step 3: Implement; the server passes `finalUrl` and `hasProductData` from the capture.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `fix(dev): link-fit calls captcha and blank pages blocked`

### Task 4: More description layouts and single-size garment measurements

**Files:**
- Modify: `app/src/dev/linkFit/productData.ts` (`descriptionLines`, new `singleSizeMeasures`), `app/src/dev/linkFit/types.ts` (`ReaderOutput.garmentSample`), `app/src/dev/linkFit/mergeRead.ts`, `app/src/dev/linkFit/readLinkOrder.ts` (run `singleSizeMeasures` on page text + description), `app/src/dev/linkFit/sources.ts` (check `garmentSample` like chart values), `app/src/dev/linkFit/LinkFitPage.tsx`, `app/src/dev/linkFit/labels.ts`
- Test: `app/src/dev/linkFit/productData.test.ts`, `app/src/dev/linkFit/mergeRead.test.ts`, `app/src/dev/linkFit/LinkFitPage.test.tsx`

**Interfaces:**
- `descriptionLines` also reads, per line (a line may hold several, split on `,` `;` `·`):
  - number first: `20.5" (52cm) length`, `15.5" (39cm) bust`, `22" long` (→ length), `Length 22 in`;
  - both units in one measurement: the cm number is taken, whichever comes first (`52 cm / 20.5 in length` → 52 cm).
- `singleSizeMeasures(text: string): null | { size: string; unit: 'cm' | 'in'; values: Partial<Record<ChartKey, Sourced>> }`: finds `(measurements|garment measurements)[^.]{0,40}?taken from size:?\s*<size>` and the measurement lines within the next ~300 characters (`Chest: 26"`, `Length: 17.5"`, `Body Length: 24.00"`). Size words normalised: `Small`→`S`, `Medium`→`M`, `Large`→`L`, `X-Small`/`Extra Small`→`XS`. Sources `page › "<the line>"`, `from: 'text'` (so the snippet check applies).
- `ReaderOutput.garmentSample?: { size: string; unit: 'cm' | 'in'; values: Partial<Record<ChartKey, Sourced>> } | null`; `CheckedRead.garmentSample?` with `CheckedValue`s.
- `mergeRead`: with no chart from any reader, a `garmentSample` becomes a one-row garment chart (`girth: 'unknown'`, `lengthFrom: 'hps'` when the line says "highest point of your shoulder", else `'unknown'`; `inferFlatChest` decides flat). With a chart, it's kept as `garmentSample` only.
- Page: `garmentSample` shown under the chart as `Measured by <brand> (size <S> only)` with its values.

- [ ] Step 1: Write the failing tests
  - `descriptionLines('Measurements: 20.5" (52cm) length, 15.5" (39cm) bust')` → unit `cm`, length `52`, bust `39` (Brandy Melville).
  - `descriptionLines('52 cm / 20.5 in length')` → length `52`, unit `cm`.
  - `singleSizeMeasures` on `Measurements taken from size Small\n- Chest: 26"\n- Length: 17.5"` → `{ size: 'S', unit: 'in', values: { chest: '26', length: '17.5' } }` (Urban Outfitters).
  - `singleSizeMeasures` on `Garment Measurements:\nTaken from size:\nS\nBody Length:\nHOW TO: MEASURE BODY LENGTH\nPlace one end of the measuring tape at the highest point of your shoulder & run down the length of the garment.\n24.00"` → size `S`, length `24.00` (Abercrombie).
  - `mergeRead` with only a sample → one-row garment chart; with an Abercrombie body chart too → body chart kept, sample kept as `garmentSample`.
  - Page (mocked) shows `Measured by Abercrombie (size S only)`.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/productData.test.ts src/dev/linkFit/mergeRead.test.ts src/dev/linkFit/LinkFitPage.test.tsx` — FAIL.
- [ ] Step 3: Implement. Add `Measured by` + `only)` phrase to `DEV_ONLY_TEXT` if it's new page text.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `feat(dev): link-fit reads more description layouts and single-size measurements`

### Task 5: Flat or around from the smallest size; body charts never flat

**Files:**
- Modify: `app/src/dev/linkFit/sources.ts` (`inferFlatChest`, body-chart girth)
- Test: `app/src/dev/linkFit/sources.test.ts`, `app/src/dev/linkFit/compare.test.ts` (or the answer-key test that compares code vs Uniqlo reader)

**Interfaces:**
- `inferFlatChest`: a garment chart with `girth: 'unknown'` is flat when the smallest row's chest (or bust) in cm is under `FLAT_BELOW_CM` (65); `girthInferred` text: `the page doesn't say; the smallest size's chest is under 65 cm, too small to go round anyone`.
- `checkSources`: a body chart (`kind: 'body'`) always leaves with `girth: 'circumference'`; if the read said otherwise, `girthInferred: 'a body chart measures round the body'`.

- [ ] Step 1: Write the failing tests
  - Garment chart cm, unknown girth, chest XXS 47.5 … 3XL 71.5 → `girth: 'flat'`.
  - Garment chart in inches, unknown girth, smallest chest 30 in (76 cm) → stays `unknown`.
  - Body chart in inches with `girth: 'flat'`, bust 32/34/36 → `girth: 'circumference'`.
  - Answer key for the E482766 Uniqlo fixture: code reader vs Uniqlo reader → no mismatch rows (chests not halved).
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/sources.test.ts src/dev/linkFit/compare.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `fix(dev): link-fit reads flat charts from the smallest size`

### Task 6: Size-guide click and photo capture

**Files:**
- Create: `app/src/dev/linkFit/sizeGuide.ts`
- Modify: `app/dev/linkFit/openPage.ts` (use it; Shopify `.js` on `/products/` paths without `window.Shopify`; JSON-LD `image` arrays; photo cap), `app/src/dev/linkFit/productData.ts` (`fromJsonLd` takes `ProductGroup.image` too), `app/dev/linkFitServer.ts` (cap `photos`)
- Test: `app/src/dev/linkFit/sizeGuide.test.ts`, `app/src/dev/linkFit/productData.test.ts`

**Interfaces:**
- `rankSizeGuideControls(texts: string[]): number[]`: indexes of controls to try, best first: whole text equals (case/space-insensitive) one of `size guide`, `size chart`, `sizing`, `size & fit`, `size and fit`, `click here for our size guide`, `view size guide`; then texts merely containing `size guide|size chart`; `measurements`/`fit guide` last. Texts over 40 characters never rank first.
- `looksLikeSizeGuide(text: string): boolean`: true when the text has at least two size labels (the `tableChart` size-label rule) or a measurement word (`bust|chest|waist|hip|length|pit to pit`) near a number. openPage keeps an opened guide only when this is true; otherwise closes it and tries the next ranked control (at most 3).
- `MAX_READ_PHOTOS = 40` in the server: `photos` list sliced after `httpsOnly`.

- [ ] Step 1: Write the failing tests
  - `rankSizeGuideControls(['Related items', 'Size Guide', 'Shop by size & measurements guide for all of our women\'s collections'])` → `[1, 2]` first two (Related items never offered).
  - `looksLikeSizeGuide` on Gap's captured "Related items… Organic Cotton Poplin Big Shirt…" text → false; on Edikted's guide text (`Size Bust Waist Hip / XS 31.5–32.5 …`) → true.
  - `fromJsonLd` on a `ProductGroup` with `image: [a, b]` and no `hasVariant` images → photos `a`, `b`.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/sizeGuide.test.ts src/dev/linkFit/productData.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS. Manual: the Gap link of the 1 Dec run opens its real size guide (or reports `No size chart found`, never "Related items").
- [ ] Step 5: Commit `fix(dev): link-fit finds the right size guide and the whole gallery`

### Task 7: Colour-unconfirmed photos, names, types, fit words

**Files:**
- Modify: `app/src/dev/linkFit/gallery.ts`, `app/src/dev/linkFit/LinkFitPage.tsx`, `app/src/dev/linkFit/replies.ts` (`RunEntry.photo` += `'colour-unconfirmed'`), `app/src/dev/linkFit/requests.ts` (log check), `app/src/dev/linkFit/productData.ts` (`TOPS` words, brand from vendor), `app/src/dev/linkFit/proportions.ts` (`INTENT_WORDS`), `app/scripts/distCheck.mjs`
- Test: `app/src/dev/linkFit/gallery.test.ts`, `app/src/dev/linkFit/productData.test.ts`, `app/src/dev/linkFit/proportions.test.ts`, `app/src/dev/linkFit/requests.test.ts`

**Interfaces:**
- `unconfirmedPhotos(read: CheckedRead, colour: string | null, marks: PhotoMarks): string[]`: shirt-alone photos (by mark or tag) with `colour: null` when the product has more than one colour; empty otherwise. `pickPhoto` unchanged (never returns these).
- Page: under the colour's thumbnails, a row headed `Shirt by itself, colour not confirmed` with those photos; choosing one cuts out and warps it like a shirt-alone photo; the logged run has `photo: 'colour-unconfirmed'`.
- `textFacts`: `shirt` alone is not `button-up`; `button-up` needs `button|button-up|button-down|oxford|poplin|collar(ed)?`; `baby tee`, `baby t shirt`, `t shirt`, `short-sleeve shirt`, `long-sleeve shirt` → tee/long-sleeve-tee by sleeve.
- `INTENT_WORDS` slim gains `baby tee|baby t[- ]?shirt|shrunken|fitted|second[- ]skin|body[- ]hugging|skims your body|contour`.
- Brand: when the Shopify `vendor` starts with `brandFromHost(url)` (case-insensitive, e.g. `Princess Polly Lower Impact` on `us.princesspolly.com` → `Princess Polly`), use the host brand.

- [ ] Step 1: Write the failing tests
  - `unconfirmedPhotos` on the E482766 read (6 colours, `sub11/12/17` shirt-alone with `colour: null`) → those 3; on a one-colour product → `[]`; `pickPhoto` for `DARK GRAY` still `null`.
  - `textFacts('So Sweet Baby T Shirt', '')` → `{ isTop: true, garmentType: 'tee', sleeve: 'short' }`; `textFacts('Swiftly Tech Short-Sleeve Shirt 2.0 *Hip Length', '')` → tee, short; `textFacts('Oxford Button-Down Shirt', '')` → `button-up`.
  - `fitIntentFromWords(['So Sweet Baby T Shirt'])` → `'slim'`; `(['Skims your body'])` → `'slim'`.
  - Shopify product `vendor: 'Princess Polly Lower Impact'` on `https://us.princesspolly.com/products/x` → brand `Princess Polly`.
  - `checkRequest('log', …)` accepts `photo: 'colour-unconfirmed'`.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/gallery.test.ts src/dev/linkFit/productData.test.ts src/dev/linkFit/proportions.test.ts src/dev/linkFit/requests.test.ts` — FAIL.
- [ ] Step 3: Implement. Add `Shirt by itself, colour not confirmed` to `DEV_ONLY_TEXT`.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `fix(dev): link-fit offers colour-unconfirmed photos; better names, types and fit words`

### Task 8: Plain-words errors, elapsed time, rounding

**Files:**
- Modify: `app/src/dev/linkFit/api.ts` (`post`, `runLog`), `app/src/dev/linkFit/LinkFitPage.tsx`, `app/src/dev/linkFit/labels.ts`, `app/scripts/distCheck.mjs`
- Test: `app/src/dev/linkFit/api.test.ts`, `app/src/dev/linkFit/LinkFitPage.test.tsx`

**Interfaces:**
- `post<T>` returns `{ ok: false, reason: 'error', message }` instead of throwing when the reply isn't JSON: status 404 → `NOT_RUNNING` (`The link-fit reader isn't running on this dev server. Stop every npm run dev, start one, and reload.`); any other → `The dev server answered <status> without a reply.`
- Page: while a read is out, `Reading… <n> s` counting up each second. Height/weight inputs display `Math.round(x * 10) / 10`.

- [ ] Step 1: Write the failing tests
  - `fetch` mocked to `404` with an empty body → `readLink` resolves to `{ ok: false, … message: NOT_RUNNING }`; `500` empty → `The dev server answered 500 without a reply.`
  - Page with a body weight of `68.0388555` shows `68`; with fake timers, a pending read shows `Reading… 3 s` after 3 s.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/api.test.ts src/dev/linkFit/LinkFitPage.test.tsx` — FAIL.
- [ ] Step 3: Implement. Add the two messages to `DEV_ONLY_TEXT`.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `fix(dev): link-fit explains a missing reader and shows read time`

### Task 9: Final checks and PR

Use `superpowers:verification-before-completion` for every check below, and `superpowers:finishing-a-development-branch` for the push and PR.

- [ ] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out).
- [ ] `cd app && npm run build && npm run dist:check` pass; `grep -r "link-fit\|Tagging photos\|colour not confirmed" app/dist` finds nothing.
- [ ] `git diff --stat origin/main -- packages/` is empty; `git status` shows nothing under `app/photo-sources/`.
- [ ] CLAUDE.md's link-fit section: the local model only tags photos now; numbers come from code only.
- [ ] If this plan ran with executing-plans (not subagent-driven), request one review of the whole branch with `superpowers:requesting-code-review` and fix what it finds before pushing.
- [ ] Push, open a PR into main: "Link-fit: code-only numbers, background photo tags, read fixes". Body: what changed (one line per task), that saved model reads now show their numbers as dropped, and the "Done when" list from the design for Ryo's re-run.

## Ryo, after merging

1. Pull `main`, stop every `npm run dev`, start one (`cd app && npm run dev`), open `/dev/link-fit`.
2. Re-run the 12 links from `claude/link-fit-test-run-2026-12-01.md` (or ask a chat to, through your browser pane). Expected: no model numbers, reads back within 60 s, Shein/H&M blocked, Brandy Melville with length and bust, Abercrombie with `Measured by Abercrombie (size S only)`, Uniqlo with 3 colour-unconfirmed photos, answer key matching on Uniqlo.
3. Press Log this run on each with how it looked.
