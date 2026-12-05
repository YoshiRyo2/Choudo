# Phone redesign 2 of 3: For you (grid and swipe), brand products, and the item page — Implementation Plan

Run in Claude Code, in ~/Desktop/Nimbus/Choudo, on a fresh branch from main (at or after `e64fb22`, #108).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Skills to use, whichever execution method you're on:

- `expo:expo-overview` first; `expo:expo-router` (Task 1 routes, Task 5's item route), `expo:expo-native-ui`, `expo:expo-animation` (Task 4's swipe), `expo:expo-data-fetching` is not needed (nothing is fetched: the catalogue is a static file).
- `superpowers:using-git-worktrees`: branch `claude/phone-redesign-2`, never main.
- `superpowers:test-driven-development` for every task's steps 1–4; `superpowers:systematic-debugging` for surprises.
- Read `.ux-profile.md` first; `vectorlab-ux-skills:page-patterns` (For you is a list/board, the item page a detail; name each before markup), `vectorlab-ux-skills:icon-buttons`, `vectorlab-ux-skills:verbs`, `vectorlab-ux-skills:empty-states`, `vectorlab-ux-skills:motion`, `vectorlab-ux-skills:reduced-motion`; `vectorlab-ux-skills:ux-audit` before Task 7's PR.
- `superpowers:verification-before-completion`, `superpowers:requesting-code-review`, then `superpowers:finishing-a-development-branch` (open a PR, don't merge).

**Goal:** The iPhone app's For you shows the brand catalogue and the garments with your size on a hang tag, as a photo grid or one card at a time (a Grid / Swipe switch; swipe right saves, left passes, tap opens), and every piece opens the website's item page; Saved shows liked brand products too.

**Architecture:** Everything the answers need is already in `packages/core/ui-logic` (`feedCard.ts`, `brandText.ts`, `itemText.ts`, `state/feed.ts`). Two small moves into core (the photo-host filter; nothing else). The phone gets new components mirroring the website's (`hang-tag`, `brand-photo`, `feed-card`, `size-tabs`, `size-tape`, `shop-button`), a new For you screen replacing Discover, and an `item/[id]` route. The swipe gesture is reused from `components/swipe-card.tsx` with new card content.

**Tech Stack:** Expo SDK 58, React Native 0.88, expo-router, expo-image, react-native-gesture-handler + reanimated (existing), Jest + RNTL.

**Spec:** Choudo design brief (project doc `claude/ui-design-brief.md`, Option A) and the website as built (#99–#106: `app/src/ui/screens/ForYou.tsx`, `ItemPage.tsx`, `components/FeedCard.tsx`, `HangTag.tsx`, `SizeTabs.tsx`, `SizeTape.tsx`, `ShopLink.tsx`). Ryo's decision (4 Dec 2026): For you has a Grid / Swipe switch. Add this plan to the repo as `docs/superpowers/plans/2026-12-05-phone-redesign-2.md` in the first commit.

## Global Constraints

- Phone (`mobile/`) plus small moves in `packages/core/ui-logic`; the website only changes imports for what moves. `packages/core/domain/`, golden files, `seed.json` and all answer wording unchanged.
- Brand products on the phone: shown in development (`__DEV__`), in Test mode, or when `BRAND_FEED_IN_APP` (new, `mobile/src/links/brand-feed.ts`, default `false`) is on: the same rule as the website's `BRAND_FEED_ON_WEB`, turned on after affiliate approval. A store build with the flag off shows no brand product anywhere. Photos only from `BRAND_IMAGE_HOSTS` (`cdn.shopify.com`), shown unchanged (`contentFit="cover"` crop only).
- Opening tab: For you when brand products are shown, otherwise Check a link (`app/index.tsx` redirects accordingly). Tab order becomes the website's: `For you`, `Check a link`, `Saved`, `Your size`.
- Grid / Swipe: a two-option `Segmented` (`Grid`, `Swipe`) at the top of For you, remembered on the device (storage key `choudo.forYou.view`, default `grid`). Both views show the same feed (`mixFeed`, `buildFeed`, `outOfSizeLast`, the filter tabs). Swipe right or the `Save` button saves (`closet.swipe(id, size, true)`), left or `Pass` passes (`closet.swipe(id, size, false)`), a tap on the card opens the item page. In the grid, the heart saves or unsaves (`closet.toggle` semantics: unlike when liked). A passed piece leaves the swipe deck but stays in the grid (the grid hides nothing you passed; the deck only shows pieces you haven't decided on).
- Look as on the website: ground `bg`, plum `ink`, `muted`, `line` hairlines; Bodoni (`fonts.display*`) for product names, the size sentence and the hang tag's size; Hanken for the rest; photos `radius.s`; no card boxes; 44 pt targets. Swipe card: full width minus 16 pt margins, photo 4:5, no shadow (a `line` hairline), up to ±14° lean while dragging (none under Reduce Motion: cards simply swap).
- The measuring tape shows on the item page only in Test mode (`showTape = testing`), as on the website.
- Shop opens `outboundUrl(product)` in an in-app browser (`expo-web-browser`); label `Shop the <size> at <brand>` only when `shopSize` gives a size, else `Shop at <brand>`. Under it: `Your measurements never leave your phone.`
- Exact copy as on the website (import it from core where it lives there; otherwise copy it verbatim from `app/src/ui/...` and add it to core so both use one string).

## Review Focus

1. A store build with `BRAND_FEED_IN_APP` off and Test mode off: no brand product in For you, Saved or "Also fits you", For you holds the catalogue garments, and the app opens on Check a link. Test in Task 1.
2. Swiping through the whole deck: the end shows the website's end-of-feed empty state (with `See your <n> liked in Saved` when there are likes), and switching to Grid still shows everything. Test in Task 4.
3. Saving a piece in Swipe, then unsaving it in Grid (or in Saved): it doesn't reappear in the deck as undecided and the grid heart shows unsaved; no crash when a liked product later disappears from the generated file. Test in Task 4 and Task 6.
4. Reduce Motion on: no drag animation or fly-off; the Save and Pass buttons swap the card at once and VoiceOver announces the next piece. Test in Task 4.
5. "Also fits you" → another item → Back returns to For you (not the first item), at the same scroll position and view (Grid or Swipe). Test in Task 5.

## Task 1: Brand products on the phone, and where the app opens

**Files:**

- Create: `packages/core/ui-logic/state/brandFeed.ts` (+ test): move `withShownPhotos` and `BRAND_IMAGE_HOSTS` from `app/src/links/` (the website imports them from core); `mobile/src/links/brand-feed.ts` (+ test)
- Modify: `app/src/links/brandFeed.ts`, `app/src/links/service.ts` (imports), `mobile/src/app/index.tsx`, `mobile/src/app/(tabs)/_layout.tsx` (order), `mobile/src/hooks/use-garments.ts` (if the testing check is reused)
- Test: `mobile/src/tests/` (index redirect, tab order)

**Interfaces:**

- `mobile/src/links/brand-feed.ts`: `export const BRAND_FEED_IN_APP = false;` and `useBrandProducts(): readonly BrandProduct[]`: `withShownPhotos(generated.products)` when `__DEV__ || testing || BRAND_FEED_IN_APP`, else `[]` (memoised; `testing` from `useTestMode`).
- `app/index.tsx`: `<Redirect href={useBrandProducts().length > 0 ? '/discover' : '/check'} />`.

- [ ] Step 1: Write the failing tests
  - Core: `withShownPhotos` keeps only `https://cdn.shopify.com/` photos and drops a product left with none (move the website's existing tests).
  - `useBrandProducts`: with `__DEV__` false, Test mode off and the flag off → `[]`; with Test mode on → the generated products (Review Focus 1).
  - Index redirect: products present → `/discover`; none → `/check`.
  - Tab layout order: `For you`, `Check a link`, `Saved`, `Your size`.
- [ ] Step 2: Run `npx vitest run packages/core/ui-logic/state/brandFeed.test.ts` and `cd mobile && npx jest src/links src/tests`: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run `npm run check` at the root: PASS.
- [ ] Step 5: Commit `feat(mobile): brand products on the phone (dev, Test mode, or the flag); For you opens first when it has them`

## Task 2: The pieces of a card (components)

**Files:**

- Create: `mobile/src/components/hang-tag.tsx`, `brand-photo.tsx`, `feed-card.tsx`, `shop-button.tsx` (each + test)

**Interfaces:**

- `HangTag({ size, note = 'for you', size: 'card' | 'item' = 'card' })`: rename the second prop to `scale` to avoid the clash: `HangTag({ size, note = 'for you', scale = 'card' })`. Peach `brand` fill, 3 pt top / 4 pt bottom corners, a 5 pt (`card`) or 7 pt (`item`) `bg`-coloured punched hole, size in `fonts.displayBold` 20 / 34 pt, note in `fonts.textBold` 9 / 10 pt; rotated −5° (`card`) or +4° (`item`). `accessibilityLabel` `<size>, <note>`.
- `BrandPhoto({ product, style, index = 0 })`: `expo-image` with `contentFit="cover"`, `accessibilityLabel` `<brand> <title>`; a `tintStrong` placeholder while loading.
- `FeedCard({ item, card, saved, onOpen, onSave, height })`: the website's card (photo with the hang tag top-left when `card.tag`; brand and price row in `muted` 12; name in Bodoni 16; fit line 12; the trust word in its fit colour); the heart button bottom-right of the photo (44 pt, `accessibilityLabel` `Save <brand> <name>`, `accessibilityState.selected`).
- `ShopButton({ product, size? })`: primary button, label per Global Constraints, `WebBrowser.openBrowserAsync(outboundUrl(product))`.

- [ ] Step 1: Write the failing tests: each component's label/text and accessibility (HangTag `M, your size`; FeedCard shows the trust word and no tag when `card.tag` is null; the heart's selected state; ShopButton's two labels and the URL it opens).
- [ ] Step 2: Run `cd mobile && npx jest src/components`: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run: PASS.
- [ ] Step 5: Commit `feat(mobile): hang tag, brand photo, feed card and shop button`

## Task 3: For you, the grid

Pattern (`page-patterns`): list/board.

**Files:**

- Create: `mobile/src/screens/for-you/index.tsx` (+ `for-you.test.tsx`), `mobile/src/screens/for-you/grid.tsx`
- Modify: `mobile/src/app/(tabs)/discover.tsx` (render `ForYou`; keep its focus/feed-key logic), `mobile/src/hooks/use-closet.ts` (`toggle(id, size)` as on the website)
- Delete: `mobile/src/screens/discover/` once nothing imports it (the old mannequin swipe deck)

**Interfaces:**

- `ForYou` props: `{ catalogue, onCatalogueChange, model, body, preference, units, closet, garments, brandProducts, feedKey, onOpenItem: (item) => void, onOpenCheck, onOpenYourSize, onOpenSaved, testing }`.
- Header: Wordmark; `Sized for 5′5″, 130 lb` (`sizedForText`) + pencil → Your size tab; the link row `Paste a link you found on TikTok or IG` → Check a link tab; the `Grid` / `Swipe` switch; the filter text tabs (the website's `FILTERS`, only those with items); the website's catalogue-scope toggle.
- Grid: two columns, staggered (the right column starts 28 pt lower; photo heights from the product photo's ratio, clamped 200–270 pt), 10 pt column gap, 22 pt row gap, 24 cards then `Show more`; end of feed as the website's. Built with a `FlatList` of rows or two `View` columns inside one `ScrollView` (no nested scrolling).

- [ ] Step 1: Write the failing tests
  - With brand products and garments: cards render with hang tags; the filter `Dresses` shows only dresses; the heart saves then unsaves.
  - Without brand products (Review Focus 1): only garments, no brand names.
  - `Sized for …` opens Your size; the link row opens Check a link.
- [ ] Step 2: Run `cd mobile && npx jest src/screens/for-you src/hooks/use-closet.test.tsx`: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run: PASS.
- [ ] Step 5: Commit `feat(mobile): For you, a photo grid with your size on every piece`

## Task 4: For you, swipe

**Files:**

- Create: `mobile/src/screens/for-you/deck.tsx` (+ `deck.test.tsx`)
- Modify: `mobile/src/components/swipe-card.tsx` (the gesture stays; the card's content becomes a child: `SwipeCard({ leaving, interactive, onDecide, onOpen, children })`), `mobile/src/screens/for-you/index.tsx` (the switch, remembered under `choudo.forYou.view`)

**Interfaces:**

- Deck: the feed's pieces with no swipe yet (`closet.swipes`), filtered by the filter tab; the top card = photo (4:5, full width minus 32 pt) with the hang tag, then brand and price, name (Bodoni 22), fit line, trust word; the next card peeks behind (offset 8 pt, no rotation). Below: `Pass` (outline, ×) and `Save` (primary, heart), each 56 pt round, labelled. Haptic light impact on a decision (as today). Under Reduce Motion: no drag translation or lean; decisions swap the card at once and announce `<brand> <name>` via `AccessibilityInfo.announceForAccessibility`.

- [ ] Step 1: Write the failing tests
  - Swipe view: `Save` records a like with the shown size and the next piece appears; `Pass` records a pass; tapping the card opens the item (`onOpenItem`).
  - After the last card: the end-of-feed state with `See your <n> liked in Saved` (Review Focus 2); switching to Grid shows every piece.
  - Save in Swipe, then unsave in Grid: the piece doesn't return to the deck; the grid heart shows unsaved (Review Focus 3).
  - Reduce Motion on (mock `useReducedMotion` true): `Save` swaps immediately and announces the next piece (Review Focus 4).
  - The switch is remembered after remount.
- [ ] Step 2: Run `cd mobile && npx jest src/screens/for-you src/components/swipe-card.test.tsx`: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run: PASS.
- [ ] Step 5: Commit `feat(mobile): For you can swipe: one piece at a time, right saves, left passes`

## Task 5: The item page

Pattern (`page-patterns`): detail.

**Files:**

- Create: `mobile/src/app/item/[id].tsx` (Stack screen, full screen, `headerShown: false`), `mobile/src/screens/item/index.tsx` (+ `item.test.tsx`), `mobile/src/components/size-tabs.tsx`, `mobile/src/components/size-tape.tsx` (each + test)
- Modify: `mobile/src/app/_layout.tsx` (register `item/[id]`), `mobile/src/app/(tabs)/discover.tsx` (`onOpenItem` → `router.push('/item/<id>')`)

**Interfaces:**

- Route param `id`: a garment id or a brand product id (`chartKey:shopifyId`); the screen finds the item in `useGarments()` + `useBrandProducts()`; not found → `router.back()` (or `/` when it can't go back).
- Content and behaviour exactly as the website's `ItemPage` (brand products: photo ~470 pt with Back and Save round buttons, the `item`-scale hang tag hanging off the photo's bottom-right with `your size` / `trying on`, the credit; brand and price; name; `SizeTabs`; the tape in Test mode; `brandSizeLine`; notes for the recommended size; the trust word and line; `ShopButton` with `shopSize`; `Your measurements never leave your phone.`; `Also fits you` (up to three, `alsoFits`), each pushing with `router.replace('/item/<id>')` so Back returns to For you. Garments: `GarmentIcon` on a `tint` panel; `SizeTabs`; `FitReadout` for the picked size (as `screens/fit-details` builds it); `Try <size> in the fitting room` → put it on and `router.push('/fitting-room')`.)
- `SizeTabs({ sizes, selected, soldOut, onSelect })` and `SizeTape({ sizes, selected, marks, onSelect })` as the website's, with `accessibilityRole="button"` and `accessibilityState.selected`; sold-out labels say `sold out` to VoiceOver.

- [ ] Step 1: Write the failing tests
  - A FAKE Edikted product with a typed bust in M: name, `M` selected, the tag `M, your size`; picking `S` changes the tag to `S, trying on` and the sentence to `brandSizeLine`'s; Shop reads `Shop the S at Edikted` (S in stock) or `Shop at Edikted` (sold out).
  - A too-big product: no hang tag; `Shop at Edikted`.
  - A garment: `FitReadout`'s headline for the recommended size; `Try M in the fitting room` opens the Fitting room.
  - Test mode on → the tape; off → none.
  - `Also fits you` → that item; Back → For you, the same view and scroll (Review Focus 5).
  - An unknown id goes back without crashing.
- [ ] Step 2: Run `cd mobile && npx jest src/screens/item src/components/size-tabs.test.tsx src/components/size-tape.test.tsx`: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run: PASS.
- [ ] Step 5: Commit `feat(mobile): the item page: size tabs, a sentence for every size, Shop`

## Task 6: Saved shows brand products and opens the item page

**Files:**

- Modify: `mobile/src/screens/closet/liked.tsx`, `mobile/src/screens/closet/tile.tsx`, `mobile/src/app/(tabs)/closet.tsx`
- Test: `mobile/src/screens/closet/liked.test.tsx`

**Interfaces:**

- Liked lists garments and brand products (`shownLikes` over `[...garments, ...brandProducts]`, so a product missing from the generated file is skipped, never a crash); each tile opens `/item/<id>`. Brand tiles show the brand photo, the brand, `<size> for you` and their own Shop link. Folders and outfits: brand products can't be added yet (controls hidden on them, as on the website).

- [ ] Step 1: Write the failing tests: a liked brand product shows with its photo and opens its item; a liked id not in any list is skipped (Review Focus 3).
- [ ] Step 2: Run `cd mobile && npx jest src/screens/closet`: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run: PASS.
- [ ] Step 5: Commit `feat(mobile): Saved shows liked brand products and opens their item page`

## Task 7: Final checks and PR

- [ ] `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out); `cd mobile && npx tsc --noEmit` passes.
- [ ] `cd app && npm run build && npm run dist:check` pass (the website only changed imports).
- [ ] `git diff --stat origin/main -- packages/core/domain/` is empty; golden files untouched.
- [ ] `grep -rn "BRAND_FEED_IN_APP" mobile/src` shows it `false`; a test proves a store-like environment shows no brand product (Task 1).
- [ ] `vectorlab-ux-skills:ux-audit` on For you (grid and swipe) and the item page; fix what it finds.
- [ ] If run with executing-plans, one whole-branch review with `superpowers:requesting-code-review` before pushing.
- [ ] Push, open a PR into main: "Phone redesign 2: For you (grid and swipe) and the item page". Body: brand products on the phone and the flag, the Grid / Swipe switch and how saves and passes work, the item page, Saved, the old mannequin swipe deck removed, and that Check a link comes in part 3.

## Ryo, after merging

Pull. `cd mobile && npx expo start --tunnel`, open in Expo Go (it runs in dev mode, so brand products show). Add a bust in Your size, then in For you: scroll the grid, switch to Swipe, swipe a few right and left, tap one to open its item page, flip through the size tabs, open an "Also fits you" piece and go Back. Check Saved for what you swiped right.
