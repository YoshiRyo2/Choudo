# Link-fit: cut the real top out of a model photo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Skills to use, whichever execution method you're on:

- `superpowers:test-driven-development` for every task's steps 1–4.
- `superpowers:systematic-debugging` whenever a test fails for a reason the step didn't predict, before changing code.
- `superpowers:verification-before-completion` before ticking a task or the PR done.
- `superpowers:requesting-code-review` after each task (subagent-driven does this itself; with executing-plans, one review of the whole branch in Task 5 before pushing).
- `superpowers:finishing-a-development-branch` for Task 5's push and PR.

**Goal:** On the private `/dev/link-fit` page, a worn (model) photo can be turned into a cut-out of only the top — skin, hair, arms, bag and bottoms removed, small hidden parts filled — and warped onto the mannequin at every size like a flat photo, or refused with a reason.

**Architecture:** Two new local ONNX models (SegFormer-B2 clothes segmentation, LaMa inpainting) join BiRefNet in `app/scripts/photo-model.mjs`'s pinned-download pattern. All mask logic is pure in `app/src/dev/linkFit/modelPhotoMask.ts` (vitest on synthetic grids); the Node adapter `app/dev/linkFit/modelPhoto.ts` runs the models and writes the same `cutout.png` / `points.json` the existing photo route writes, so the points editor and warp are unchanged. A new `model-photo` route and page button connect it.

**Tech Stack:** TypeScript, onnxruntime-node (existing), sharp (existing), Vitest 5, React 19.

**Spec:** project doc `claude/link-fit-model-photo-design.md` (approved 1 Dec 2026). Add this plan to the repo as `docs/superpowers/plans/2026-12-01-link-fit-model-photo.md` in the first commit.

**Start from:** `main` at or after `daeb234` (#94).

## Global Constraints

- Dev-only: nothing in `npm run build` output; `cd app && npm run dist:check` passes; new page text goes into `DEV_ONLY_TEXT`.
- Free and local: no paid calls; photos and body data never leave the laptop.
- Every model download has a pinned revision URL and SHA-256 and goes to `app/.models/` (already git-ignored); a checksum mismatch deletes the file and throws, as `ensureModel` does today.
- Models:
  - SegFormer-B2 clothes: `mattmdjaga/segformer_b2_clothes`, file `onnx/model.onnx`, revision `f6ac729` (the commit that added the ONNX; resolve the full SHA when pinning), SHA-256 `a93a8dac171b5c1fcc53632a8bfc180bfd9759ea69a3e207451bb07f76add54f`, 110,039,290 bytes, licence MIT. Input 512×512, ImageNet mean/std; output logits at ¼ resolution, 18 labels.
  - LaMa: `lama_fp32.onnx` from `sapienkit/LaMa-ONNX` (SHA-256 `1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6`, Apache-2.0) or `Carve/LaMa-ONNX` (Apache-2.0); pin one revision and its SHA-256. Fixed 512×512; inputs `image` float32 [1,3,512,512] in 0–1 and `mask` float32 [1,1,512,512] with 1 = fill; output RGB already 0–255.
- Labels: 0 Background, 1 Hat, 2 Hair, 3 Sunglasses, 4 Upper-clothes, 5 Skirt, 6 Pants, 7 Dress, 8 Belt, 9 Left-shoe, 10 Right-shoe, 11 Face, 12 Left-leg, 13 Right-leg, 14 Left-arm, 15 Right-arm, 16 Bag, 17 Scarf.
- `FILL_MAX = 0.15`.
- Sleeveless tops keep today's colour drawing (#92's message); this button is shown only for photos whose read garment has sleeves.
- No changes under `packages/core/`.
- Exact page copy:
  - Button: `Cut the top out of this photo`
  - Working: `Cutting out the top… (first time: downloading two models, ~320 MB)`
  - After: `Filled in: <n>% (hidden by hair or hands)` (`<n>` rounded to a whole number; `0%` shows `Filled in: none`)
  - Refusals: `Too much of the top is hidden in this photo (<n>% would be filled in). Pick another photo.` / `No top found in this photo.`

## Review Focus

1. Arms hanging beside the torso with a gap between sleeve and body: the gap must not be counted as hidden or filled with fabric (the filled outline is a small morphological close, never a convex hull). Test in Task 2.
2. A cropped top above bare midriff and jeans: the midriff and jeans are never part of the top or of the hidden area. Test in Task 2.
3. Hair over both shoulders above `FILL_MAX`: refused with the exact `%`, no cut-out written. Test in Task 2 (pct) and Task 4 (message).
4. Pressing the button twice, or after `Warp it anyway` on the same photo: the model cut-out is cached separately (its own cache key) and never mixed up with the forced whole-photo cut-out. Test in Task 3.
5. A photo with no upper-clothes pixels (a skirt-only crop, a dress, a flat accessory): `No top found in this photo.`, no crash. Test in Task 2 and Task 4.

## Task 1: The two models, pinned and loadable

**Files:**

- Modify: `app/scripts/photo-model.mjs` (a model registry; `ensureModel` takes a spec), `app/dev/linkFit/cutOut.ts` (call with the BiRefNet spec), `CLAUDE.md` (link-fit section: the two new models, sizes, licences)
- Create: `app/scripts/clothes-model.mjs` (`segmentClothes`), `app/scripts/inpaint-model.mjs` (`inpaint512`)
- Test: `app/scripts/photo-model.test.mjs` (extend or create), `app/scripts/clothes-model.test.mjs`

**Interfaces:**

- `MODELS = { birefnet, segformerClothes, lama }` (each `{ name, url, sha256, bytes, size, mean?, std? }`); `ensureModel(spec, file): Promise<string>` (existing behaviour, now per spec). Existing callers keep working.
- `labelsFromLogits(logits: Float32Array, classes: number, lh: number, lw: number, w: number, h: number): Uint8Array` (pure, exported): per output pixel, the argmax label after nearest-neighbour (or bilinear on logits) upsampling to `w×h`.
- `segmentClothes(modelFile: string, rgb: Buffer, w: number, h: number): Promise<Uint8Array>`: label per pixel at `w×h`.
- `inpaint512(modelFile: string, rgb512: Buffer, mask512: Uint8Array): Promise<Buffer>`: 512×512 RGB in, 512×512 RGB out.

- [ ] Step 1: Write the failing tests
  - `MODELS.segformerClothes.sha256` and `.bytes` equal the Global Constraints values; every model URL contains `/resolve/<40-hex revision>/`.
  - `labelsFromLogits` on a 2-class 2×2 logits grid (class 1 higher in the top-right cell) upsampled to 4×4 → the top-right 2×2 block is 1, the rest 0.
- [ ] Step 2: Run `cd app && npx vitest run scripts/photo-model.test.mjs scripts/clothes-model.test.mjs` — FAIL.
- [ ] Step 3: Implement. Manual on the Mac: `node -e` a one-off that downloads both models once and runs `segmentClothes` on any photo in `app/photo-sources/link-fit/*/source.jpg`, printing the label counts (Upper-clothes should be a large share on a worn top photo).
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `feat(dev): pinned clothes-segmentation and inpainting models`

## Task 2: Mask logic (pure)

**Files:**

- Create: `app/src/dev/linkFit/modelPhotoMask.ts`
- Test: `app/src/dev/linkFit/modelPhotoMask.test.ts`

**Interfaces:**

- `CLOTHES = { upper: 4, dress: 7, skirt: 5, pants: 6 } as const`; `HIDERS = [2, 11, 14, 15, 16, 17, 1, 3]` (hair, face, arms, bag, scarf, hat, sunglasses).
- `garmentMask(labels: Uint8Array, w: number, h: number, keep: readonly number[]): Uint8Array` — pixels labelled in `keep`, largest connected region, small holes filled (`fillHoles` semantics from `photo-mask.mjs`).
- `filledOutline(garment: Uint8Array, w: number, h: number): Uint8Array` — morphological close of `garment` with radius `max(3, round(0.02 × garment bounding-box height))`. Never a convex hull.
- `hiddenMask(labels: Uint8Array, garment: Uint8Array, w: number, h: number): Uint8Array` — pixels inside `filledOutline(garment)`, not in `garment`, whose label is in `HIDERS`.
- `filledShare(garment: Uint8Array, hidden: Uint8Array): number` — `hidden / (garment + hidden)`, 0 when both empty.
- `sharpenEdge(garment: Uint8Array, fine: Uint8Array, w: number, h: number, bandPx: number): Uint8Array` — within `bandPx` of the garment's border, keep a pixel only if `fine` (BiRefNet ≥ 128) also has it; inside the band, `garment` unchanged.
- `decide(garment, hidden): { kind: 'none' } | { kind: 'refuse'; pct: number } | { kind: 'ok'; pct: number }` — none when `garment` is empty; refuse when `filledShare > FILL_MAX`; `pct` = share × 100.

- [ ] Step 1: Write the failing tests on synthetic 100×140 label grids:
  - A tee (label 4 block with two sleeve blocks), arms (14/15) hanging beside the torso with a 6-px background gap → `hiddenMask` empty in the gap; `decide` ok with `pct` 0.
  - Same tee with a hair block (label 2) over one shoulder covering 8% → `decide` ok, `pct` ≈ 8 (±0.5).
  - Hair over both shoulders covering 20% → `{ kind: 'refuse', pct: ≈20 }`.
  - A crop top (label 4) above a skin band (label 0 or 11-free background) and pants (label 6) → `garmentMask` excludes pants; `hiddenMask` excludes the midriff.
  - An arm (14) crossing in front of the torso inside the tee → counted hidden.
  - No label-4 pixels → `{ kind: 'none' }`.
  - `sharpenEdge` drops a border pixel `fine` doesn't have and keeps an interior pixel `fine` doesn't have.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/modelPhotoMask.test.ts` — FAIL.
- [ ] Step 3: Implement. Reuse `fillHoles`/`largestRegion` logic by importing from `scripts/photo-mask.mjs` if Vitest resolves it, else a small local copy.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `feat(dev): link-fit mask logic for a top in a model photo`

## Task 3: Cut the top out (Node adapter) and the route

**Files:**

- Create: `app/dev/linkFit/modelPhoto.ts`, `app/src/dev/linkFit/inpaintCrops.ts`
- Modify: `app/src/dev/linkFit/requests.ts` (`Route` += `'model-photo'`, keys `['url', 'photoUrl']`), `app/src/dev/linkFit/replies.ts` (`ModelPhotoReply`), `app/src/dev/linkFit/api.ts` (`cutModelPhoto`), `app/dev/linkFitServer.ts` (`POST /__dev/link-fit/model-photo`)
- Test: `app/src/dev/linkFit/inpaintCrops.test.ts`, `app/src/dev/linkFit/requests.test.ts`, `app/src/dev/linkFit/api.test.ts`

**Interfaces:**

- `inpaintCrops(hidden: Uint8Array, w: number, h: number, size = 512): { left: number; top: number; width: number; height: number }[]` — square boxes (side `size` in the working image, or the whole image when smaller) that together cover every hidden pixel with at least 24 px of context; overlapping hidden clusters share one box.
- `cutTopFromModelPhoto(photoUrl: string, dir: string, root: string, load: Load): Promise<{ ok: true; file: string; w: number; h: number; landmarks: Landmarks | null; filledPct: number } | { ok: false; reason: 'refused' | 'no-top'; pct?: number }>` — download (reuse `download` from `cutOut.ts`, export it), BiRefNet alpha (existing), `segmentClothes`, `garmentMask(…, [CLOTHES.upper])`, `sharpenEdge` (band 6 px at the working size), `hiddenMask`, `decide`; on ok, `inpaint512` each crop (resize crop to 512, fill, resize back, paste only hidden pixels), then the same clean-up / scale / `suggestLandmarks` path `cutOutPhoto` uses, writing `cutout.png` and `points.json` (with `source: 'model-photo'`, `filledPct`) in `dir`. A second call reuses them.
- Cache: the route uses `cacheDir(root, url, 'model:' + photoUrl)` (never the forced-cut-out key).
- `type ModelPhotoReply = { ok: true; src: string; w: number; h: number; landmarks: Landmarks | null; filledPct: number } | { ok: false; reason: 'refused' | 'no-top' | 'error'; message: string; pct?: number }`; the route turns `refused`/`no-top` into the exact refusal copy.

- [ ] Step 1: Write the failing tests
  - `inpaintCrops` with one 20×20 hidden blob in a 2000×2400 image → one 512 box containing it with ≥24 px margin; two blobs 100 px apart → one box; two blobs 1500 px apart → two boxes; image 400×500 → one box equal to the image.
  - `checkRequest('model-photo', { url, photoUrl })` ok; with an extra key → not ok.
  - `api.cutModelPhoto` posts exactly `{ url, photoUrl }` to `/__dev/link-fit/model-photo`.
  - The route's cache key for a photo differs from the `photo` route's key for the same photo (pure test on the key function).
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/inpaintCrops.test.ts src/dev/linkFit/requests.test.ts src/dev/linkFit/api.test.ts` — FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run — PASS; `cd app && npm run typecheck` passes. Manual on the Mac: the Edikted So Sweet Baby Tee's first worn photo returns a cut-out with no hair or skin, in under 20 s after the first download.
- [ ] Step 5: Commit `feat(dev): link-fit cuts the top out of a model photo`

## Task 4: The page

**Files:**

- Modify: `app/src/dev/linkFit/LinkFitPage.tsx`, `app/src/dev/linkFit/labels.ts`, `app/src/dev/linkFit/replies.ts` (`RunEntry.photo` += `'from-model'`; `RunEntry.filledPct?: number | null`; `RUN_ENTRY_KEYS`/checks updated, old lines still load), `app/src/dev/linkFit/requests.ts` (log check), `app/scripts/distCheck.mjs`
- Test: `app/src/dev/linkFit/LinkFitPage.test.tsx`, `app/src/dev/linkFit/labels.test.ts`, `app/src/dev/linkFit/requests.test.ts`

**Interfaces:**

- `labels.ts`: `CUT_TOP_BUTTON`, `CUTTING_TOP`, `filledLine(pct: number): string`, `tooHidden(pct: number): string`, `NO_TOP` — exact copy from Global Constraints.
- Page: for a selected photo whose tag isn't `shirt-alone`, under `NOT_ALONE_PHOTO`, `CUT_TOP_BUTTON` comes first, then `Warp it anyway`. Shown only when the read garment's sleeve isn't `none`. Clicking it calls `api.cutModelPhoto`, shows `CUTTING_TOP` until the reply, then (ok) the cut-out beside the original, `filledLine`, the points editor and mannequins exactly as a shirt-alone cut-out; (refused/no-top) the refusal text and the drawn colour stays. The logged run has `photo: 'from-model'` and `filledPct`.

- [ ] Step 1: Write the failing tests
  - `filledLine(6.4)` → `Filled in: 6% (hidden by hair or hands)`; `filledLine(0)` → `Filled in: none`; `tooHidden(31.2)` → `Too much of the top is hidden in this photo (31% would be filled in). Pick another photo.`
  - Page (mocked api): selecting a worn photo shows `Cut the top out of this photo` before `Warp it anyway`; clicking it calls `api.cutModelPhoto` once and not `api.cutOut`; an ok reply with `filledPct: 6` shows `Filled in: 6% (hidden by hair or hands)` and the points editor; a refused reply with `pct: 31` shows the refusal and no points editor; a `no-top` reply shows `No top found in this photo.`
  - A sleeveless read (`sleeve: 'none'`) shows no cut-top button.
  - Logging after an ok cut sends `photo: 'from-model'`, `filledPct: 6`; `checkRequest('log', …)` accepts it; an old run line without `filledPct` still renders.
- [ ] Step 2: Run `cd app && npx vitest run src/dev/linkFit/LinkFitPage.test.tsx src/dev/linkFit/labels.test.ts src/dev/linkFit/requests.test.ts` — FAIL.
- [ ] Step 3: Implement. Add the button, working and refusal texts to `DEV_ONLY_TEXT`.
- [ ] Step 4: Run — PASS.
- [ ] Step 5: Commit `feat(dev): link-fit page cuts the top out of a model photo`

## Task 5: Final checks and PR

Use `superpowers:verification-before-completion` for every check and `superpowers:finishing-a-development-branch` for the push and PR.

- [ ] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out).
- [ ] `cd app && npm run build && npm run dist:check` pass; `grep -r "Cut the top out\|segformer\|lama" app/dist` finds nothing.
- [ ] `git diff --stat origin/main -- packages/` empty; nothing under `app/photo-sources/` or `app/.models/` in `git status`.
- [ ] CLAUDE.md's link-fit section names the two models, their licences and first-run download (~320 MB).
- [ ] If run with executing-plans, one whole-branch review with `superpowers:requesting-code-review` before pushing.
- [ ] Push, open a PR into main: "Link-fit: cut the real top out of a model photo". Body: what it does, the models and licences, that nothing ships, and the "Done when" check below.

## Ryo, after merging

Pull, stop every `npm run dev`, start one, open `/dev/link-fit`. Pick one worn front photo each from 5 products (Edikted So Sweet Baby Tee, Zara Basic Cotton Tee, Abercrombie Everyday Tee, a Uniqlo worn photo, a Princess Polly tee), press **Cut the top out of this photo**, nudge the points, and log each. Done when at least 4 of 5 look publishable at every size with no skin, hair, hands or trousers, and any refused photo says why. Or ask a chat to run them through your browser pane and send you screenshots to judge.
