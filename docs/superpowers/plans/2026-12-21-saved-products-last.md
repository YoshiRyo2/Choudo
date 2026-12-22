# Saved brand products last (website) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the website, a saved brand product stays in Saved after the weekly update drops it, and says how old its price is.

**Architecture:** Pure rules in `packages/core/ui-logic/state/savedProducts.ts` decide which copies to keep and turn a stored copy back into a `BrandProduct` marked `unlisted`. A thin hook in `app/` stores them. Core's wording functions check `unlisted` so no screen can claim stock.

**Tech Stack:** TypeScript, React 19, Vitest + Testing Library (existing). No new packages.

**Spec:** `docs/superpowers/specs/2026-12-21-saved-products-last-design.md`

## Global Constraints

- Website and `packages/core` only. No change to `mobile/`, the sync script, the fit engine or `seed.json`.
- Exact copy: `$52 when checked Dec 3` (another year: `Dec 3, 2025`); `No longer in our list. Check the shop for sizes.`; `Savings are from this piece’s Dec 3 price.`
- An unlisted product never says a size is in stock or sold out, and is never a suggestion.
- Links only through `outboundUrl`; photos only from `BRAND_IMAGE_HOSTS`.
- Nothing shown or written while `BRAND_FEED_ON_WEB` is off on the public site.

## Review Focus

1. **Unsave then save again on a dropped piece's item page:** the copy is still there afterwards. Task 2.
2. **One damaged or outdated copy** (bad currency, a chart or size that no longer exists): only that copy is skipped, nothing crashes. Task 1.
3. **A product that comes back to the list:** the listed one shows, once, with its stock. Task 1.
4. **Saves from before this change:** copied on the next open, without tapping anything. Task 2.
5. **The flag is off:** a stored copy doesn't show on the public site and isn't deleted. Task 2.

### Task 1: The rules and the words (core)

**Files:** create `ui-logic/state/savedProducts.ts` + test; modify `domain/links/brandProducts.ts`, `ui-logic/state/stored.ts`, `ui-logic/brandText.ts`, `ui-logic/itemText.ts`, `ui-logic/forLessText.ts` + their tests.

**Produces:**
- `BrandProduct.unlisted?: true`; `productUrl(chart, handle): string`
- `STORAGE_KEYS.savedProducts`; `type SavedProduct = Omit<BrandProduct, 'url' | 'sizesInStock' | 'unlisted'>`
- `keepSavedProducts(copies, likedIds, products): SavedProduct[]` (the same array when nothing changed)
- `unlistedProducts(copies, listed): BrandProduct[]`; `isSavedProductList(v)`
- `soldOutSizes(product): string[]`; `shownPrice(product, now?): string | null`; `UNLISTED_NOTE`; `pricesNote(items, from?)`

- [ ] Write the failing tests, watch them fail, implement, watch them pass, commit.

### Task 2: The website

**Files:** create `app/src/ui/state/useSavedProducts.ts`; modify `App.tsx`, `ForYou.tsx`, `Closet.tsx`, `LikedTab.tsx`, `ItemPage.tsx`, `BrandFit.tsx`, `ForLess.tsx`, `Closet.css`/`ItemPage.css` if needed; tests in `App.brandFeed.test.tsx` and `ItemPage.test.tsx`.

**Produces:** `useSavedProducts({ liked, listed, open, on }): readonly BrandProduct[]`, the unlisted saved ones.

- [ ] Write the failing tests, watch them fail, implement, watch them pass, commit.

### Task 3: Guide, browser check, all checks

- [ ] Update `CLAUDE.md`: the storage keys, the brand feed and the Closet lines.
- [ ] Look at Saved and the item page at 375 px and 1280 px.
- [ ] `npm run check`, `npm run build -w app`, `npm run dist:check -w app`, then a pull request.
