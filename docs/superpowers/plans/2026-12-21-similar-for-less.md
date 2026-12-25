# Similar for less (website) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> Read `.ux-profile.md` before Task 3, and run `vectorlab-ux-skills:ux-audit` before finishing it.

**Goal:** On the website, a brand product's item page and its Check result show up to three similar pieces that cost at least 20% less, each in your size.

**Architecture:** Two pure functions in `packages/core` do the matching: `pieceType` (what a piece is, from its name) and `similarForLess` (which pieces to show). One small component, `ForLess`, draws them on both screens. Each product carries the date its brand's prices were last read, so the page never claims a price is newer than it is.

**Tech Stack:** TypeScript, React 19, Vitest + Testing Library (existing). No new packages.

**Spec:** `docs/superpowers/specs/2026-12-21-for-less-design.md`, Part 1.

## Global Constraints

- Website only (`app/`, `packages/core`). No change in `mobile/`, the fit engine (`domain/fit/`), `seed.json` or the golden tests. The phone gets its own plan after the tester session.
- A match has the same `kind` and `pieceType`, costs at most 80% of the piece's price in the same currency, has a size for this body without the "may be loose" warning, and has that size in stock.
- Up to three, closest in price first. No matches: no section, no heading.
- Never say "same fit" or "fits the same": sizes come from body charts.
- Exact copy: heading `Similar for less`; tile `<brand> <price> save <difference> <size> for you`; note `Prices checked Dec 3. Shipping isn’t included.` (without a date: `Shipping isn’t included.`).
- Analytics: one new fixed event, `for-less-opened`, once a session, with no product, brand, price or size.
- Brand photos are shown unchanged, through `BrandPhoto`. Outgoing links still go only through `outboundUrl`.
- `BRAND_FEED_ON_WEB` stays off, so the public site doesn't change.
- Sentence case, no emoji, no new colors or fonts, targets at least 44 px, layouts checked at 375 px and 1280 px.
- `npm run check` at the root passes before every commit. To save time, run the four workspaces at once (`npm run check -w packages/core`, `-w app`, `-w mobile`, `-w worker`).

## Before starting

Build on PR 120's branch (it was waiting for a review when this started), and merge PR 120 first. Without it, `main` fails one of its own tests (`health-check.test.mjs`, "checks the same brands as the catalogue sync"), so no commit here can pass. Everything else passed on 2026-12-21.

## Review Focus

1. **The piece has no price, or the other piece's price is in another currency:** nothing is compared. Test in Task 1.
2. **A body few pieces fit** (larger sizes, see "What the trial showed"): no section and no empty heading. Tests in Tasks 1 and 3.
3. **One store refused the last update:** its old prices keep their old date. When a row mixes brands, the oldest date shows. Test in Task 2.
4. **Someone corrects the kind in Check** ("Not a dress?"): the suggestions follow the new kind. Test in Task 4.
5. **A piece could appear in two sections:** it appears only in the first. Tests in Tasks 3 and 4.

## What the trial showed

Run on 2026-12-21 with the rules above, the real 400 products and the app's own sizing.

| Body | Pieces in your size | Pieces with a cheaper match | With three or more |
|---|---|---|---|
| 158 cm, 50 kg | 342 | 347 | 245 |
| 165 cm, 60 kg | 338 | 334 | 231 |
| 165 cm, 72 kg | 340 | 333 | 207 |
| 172 cm, 85 kg | 175 | 127 | 44 |
| 168 cm, 100 kg | 15 | 23 | 4 |

Known limits, left as they are until testers have seen it:

- A dress or bottoms with no type word in its name gets no suggestions (added in review: overalls were offered a satin dress).
- 135 tops have no more specific word than "top", so they're all compared with each other.
- Skirts and shorts aren't split by length, so a mini skirt can suggest a maxi.
- About 1 in 9 rows shows one design in two colors.

---

### Task 1: Which pieces to show (core)

**Files:**
- Modify: `packages/core/domain/links/bodyChartFit.ts`, `packages/core/domain/links/index.ts`, `packages/core/ui-logic/state/feed.ts`
- Test: `packages/core/domain/links/bodyChartFit.test.ts`, `packages/core/ui-logic/state/feed.test.ts`

**Interfaces:**
- Produces: `pieceType(piece: { kind: PieceKind; title: string; handle: string }): string`
- Produces: `similarForLess(item: BrandProduct, candidates: readonly BrandProduct[], model: BodyModel, n = 3): BrandProduct[]`

- [x] **Step 1: Write the failing tests**

In `bodyChartFit.test.ts`:

```ts
describe('pieceType', () => {
  it.each([
    ['dress', 'Zaylee Sequin Mini Dress', 'mini'],
    ['dress', 'Raygan Faux Suede Midi Dress Camel', 'midi'],
    ['dress', 'Esmira Halter Maxi Dress Navy Check', 'maxi'],
    ['dress', 'Soft Haze Keyhole Detail Playsuit Brown Check', 'romper'],
    ['top', 'Korinna Knit Zip Up Hoodie', 'sweatshirt'],
    ['top', 'Sashah Knit Henley Top', 'knit'],
    ['top', 'Nyllah Halter Lace Trim Corset Top Red', 'corset'],
    ['top', 'Lorraine Striped Long Sleeve T Shirt', 'tee'],
    ['top', 'Amirrah Asymmetrical Collared Shirt White', 'shirt'],
    ['bottoms', 'Bunni Low Rise Bootcut Jeans', 'jeans'],
    ['bottoms', 'Double Belt Pleated Denim Micro Skort', 'skirt'],
    ['bottoms', 'Lydee Lace Up Mini Shorts Washed Black', 'shorts'],
  ] as const)('%s: %s is %s', (kind, title, type) => {
    expect(pieceType({ kind, title, handle: 's1_black' })).toBe(type);
  });

  it('reads the link when the name says nothing, else gives the kind', () => {
    expect(pieceType({ kind: 'dress', title: 'Lucky One', handle: 'lucky-one-lace-mini-dress-black' })).toBe('mini');
    expect(pieceType({ kind: 'top', title: 'Shiry Long Sleeve V Neck Top', handle: 's2_white' })).toBe('top');
  });

  it('only reads words for its own kind: a short-sleeve top isn’t shorts', () => {
    expect(pieceType({ kind: 'top', title: 'Short Sleeve Top', handle: 's3' })).toBe('top');
  });
});
```

In `feed.test.ts` (uses the file's `product` helper):

```ts
describe('similarForLess', () => {
  const bustM = estimateBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 87 } });
  const usd = (amount: number) => ({ price: { amount, currency: 'USD' } });
  const item = product(1, usd(100));
  const ids = (candidates: BrandProduct[], from = item, model = bustM) => similarForLess(from, candidates, model).map((p) => p.id);

  it('at least 20% cheaper, closest in price first, three at most', () => {
    const candidates = [product(2, usd(30)), product(3, usd(80)), product(4, usd(80.01)), product(5, usd(55)), product(6, usd(70)), item];
    expect(ids(candidates)).toEqual(['edikted:3', 'edikted:6', 'edikted:5']);
  });

  it('same kind and same type only', () => {
    expect(ids([product(2, { ...usd(50), kind: 'dress' }), product(3, { ...usd(50), title: 'Lace Corset' }), product(4, usd(50))])).toEqual(['edikted:4']);
  });

  it('only pieces you can buy in your size', () => {
    expect(
      ids([
        product(2, { ...usd(50), sizesInStock: ['L'] }),
        product(3, { ...usd(50), sizes: ['L', 'XL'], sizesInStock: ['L', 'XL'] }),
        product(4, { ...usd(50), sizes: ['XS', 'S'], sizesInStock: ['XS', 'S'] }),
      ]),
    ).toEqual([]);
  });

  it('nothing without two prices in the same currency', () => {
    expect(ids([product(2, usd(50))], product(1))).toEqual([]);
    expect(ids([product(2), product(3, { price: { amount: 50, currency: 'GBP' } })])).toEqual([]);
  });

  it('nothing for a body no piece comes in', () => {
    const bigger = estimateBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 140 } });
    expect(ids([product(2, usd(50))], item, bigger)).toEqual([]);
  });
});
```

- [x] **Step 2: Run them**

Run: `npx vitest run domain/links/bodyChartFit.test.ts ui-logic/state/feed.test.ts` from `packages/core`
Expected: FAIL, `pieceType` and `similarForLess` aren't defined.

- [x] **Step 3: Implement `pieceType` in `bodyChartFit.ts` and export it from `index.ts`**

Read "t shirt" and "t-shirt" as "tee" first. Then take the last word in the title that names a type for this `kind`, else the last one in the handle, else return `kind`. Singular or plural both count (reuse `singular`). The words:

| Kind | Type: words |
|---|---|
| dress | mini: mini · midi: midi · maxi: maxi · romper: romper, playsuit |
| top | knit: sweater, knit, cardigan, pullover · sweatshirt: sweatshirt, hoodie · jacket: jacket, coat, blazer, bomber · tank: tank, cami, halter, tube, bandeau · shirt: shirt, blouse · tee: tee · corset: corset, bustier · bodysuit: bodysuit |
| bottoms | jeans: jean · pants: pant, trouser, sweatpant, jogger · leggings: legging · skirt: skirt, skort · shorts: short, jort |

- [x] **Step 4: Implement `similarForLess` in `feed.ts`**

Compare prices as whole cents (`cents * 10 <= itemCents * 8`), so exactly 20% off always counts. The size check is the one inside `alsoFits`: move it to a shared helper in the file and use it in both.

- [x] **Step 5: Run the tests again**

Run: the Step 2 command, then `npm run check` at the root
Expected: PASS, and the golden test hasn't moved.

- [x] **Step 6: Commit** `feat(core): find similar pieces for less, in your size`

---

### Task 2: How old each brand's prices are

**Files:**
- Modify: `app/scripts/brand-catalogue.mjs` (`buildCatalogue`), `packages/core/domain/links/brandProducts.ts` (`BrandProduct`), `app/src/links/brandFeed.ts`
- Create: `packages/core/ui-logic/forLessText.ts`
- Test: `app/scripts/brand-catalogue.test.mjs`, `packages/core/ui-logic/forLessText.test.ts`

**Interfaces:**
- Produces: `BrandProduct.checkedOn?: string` (`YYYY-MM-DD`, added when the list loads, never written per product in the generated file)
- Produces: `withCheckedOn(products: readonly BrandProduct[], file: { fetchedOn: string | null; brands: Record<string, { checkedOn?: string }> }): BrandProduct[]`
- Produces: `FOR_LESS_TITLE = 'Similar for less'`, `savingText(from: BrandProduct, to: BrandProduct): string`, `pricesNote(items: readonly BrandProduct[]): string`

- [x] **Step 1: Write the failing tests**

In `brand-catalogue.test.mjs`, inside `describe('buildCatalogue')`:

```js
it('dates each brand by when its products last changed; a brand that refused keeps its date', () => {
  const first = build(empty, { edikted: picked(1), princesspolly: pickedFrom('princesspolly', [raw(1, { size: 'US 4' })]) }, '2026-12-03');
  const next = build(first, { edikted: picked(1, 2), princesspolly: { failed: 'HTTP 429' } }, '2026-12-10');
  expect(next.brands.edikted.checkedOn).toBe('2026-12-10');
  expect(next.brands.princesspolly.checkedOn).toBe('2026-12-03');
});

it('a brand from before brands had dates keeps the old file’s date', () => {
  const { checkedOn: _, ...undated } = build(empty, { princesspolly: pickedFrom('princesspolly', [raw(1, { size: 'US 4' })]) }, '2026-12-03').brands.princesspolly;
  const old = { ...empty, fetchedOn: '2026-12-03', brands: { princesspolly: undated } };
  const next = build(old, { edikted: picked(1), princesspolly: { failed: 'HTTP 429' } }, '2026-12-10');
  expect(next.brands.princesspolly.checkedOn).toBe('2026-12-03');
});
```

In `forLessText.test.ts`, with a `product` helper like the one in `feed.test.ts`:

```ts
it('each product gets its brand’s date, else the file’s', () => {
  const file = { fetchedOn: '2026-12-03', brands: { edikted: { checkedOn: '2026-12-10' }, princesspolly: {} } };
  const letters = product(2, { chartKey: 'princesspolly-letters' });
  expect(withCheckedOn([product(1), letters], file).map((p) => p.checkedOn)).toEqual(['2026-12-10', '2026-12-03']);
});

it('what you save, to the cent', () => {
  const at = (amount: number) => product(1, { price: { amount, currency: 'USD' } });
  expect(savingText(at(75), at(58))).toBe('save $17');
  expect(savingText(at(54.6), at(43.4))).toBe('save $11.20');
});

it('the oldest date of the pieces shown, the same day in every time zone', () => {
  expect(pricesNote([product(1, { checkedOn: '2026-12-10' }), product(2, { checkedOn: '2026-12-03' })])).toBe('Prices checked Dec 3. Shipping isn’t included.');
  expect(pricesNote([product(1)])).toBe('Shipping isn’t included.');
});
```

- [x] **Step 2: Run them**

Run, at the same time: `npx vitest run ui-logic/forLessText.test.ts` from `packages/core`; `npx vitest run scripts/brand-catalogue.test.mjs` from `app`
Expected: FAIL, the module is missing and `checkedOn` is undefined.

- [x] **Step 3: Implement**

- `buildCatalogue`: a brand's `checkedOn` becomes `fetchedOn` when its products or counts changed, and otherwise stays as it was. A brand already in the file without a date gets the previous file's `fetchedOn`, but only when the file is changing anyway. The "byte-identical when the store hasn't changed" test must still pass.
- `savingText` uses `priceText` on the difference in whole cents. `pricesNote` formats with `timeZone: 'UTC'`.
- `brandFeed.ts`: wrap the list in `withCheckedOn(…, generated)` inside the existing `DEV || BRAND_FEED_ON_WEB` check, so nothing reaches the public build.
- Don't run the catalogue sync or edit the generated file. Today's file has no brand dates, so it uses its own `fetchedOn`.

- [x] **Step 4: Run the tests again**

Run: both Step 2 commands, then `npm run check` at the root
Expected: PASS.

- [x] **Step 5: Commit** `feat: keep the date each brand's prices were read`

---

### Task 3: "Similar for less" on the item page

**Files:**
- Create: `app/src/ui/components/ForLess.tsx`, `app/src/ui/components/ForLess.css`
- Modify: `app/src/ui/screens/ItemPage.tsx`, `app/src/ui/analytics.ts`
- Test: `app/src/ui/screens/ItemPage.test.tsx`, `app/src/ui/analytics.test.ts`

**Interfaces:**
- Consumes: `similarForLess` (Task 1); `FOR_LESS_TITLE`, `savingText`, `pricesNote` (Task 2)
- Produces: `<ForLess from={BrandProduct} items={readonly BrandProduct[]} model={BodyModel} onOpenItem={(item: BrandProduct) => void} />`, which draws nothing when `items` is empty

- [x] **Step 1: Write the failing tests**

In `ItemPage.test.tsx`, inside `describe('a brand product')`:

```tsx
const priced = (n: number, amount: number) => product(n, { price: { amount, currency: 'USD' }, checkedOn: '2026-12-03' });

it('similar pieces for less, above the others that fit you, and never in both', () => {
  const { onOpen } = show({ item: priced(1, 75), candidates: [priced(2, 58), priced(3, 74), priced(4, 52)] });
  const forLess = screen.getByRole('region', { name: 'Similar for less' });
  const also = screen.getByRole('region', { name: 'Also fits you' });
  expect(within(forLess).getAllByRole('button').map((b) => b.textContent)).toEqual([
    'Edikted $58 save $17 M for you',
    'Edikted $52 save $23 M for you',
  ]);
  expect(within(forLess).getByText('Prices checked Dec 3. Shipping isn’t included.')).toBeTruthy();
  expect(within(also).getAllByRole('button')).toHaveLength(1);
  expect(forLess.compareDocumentPosition(also) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  fireEvent.click(within(forLess).getAllByRole('button')[0]!);
  expect(onOpen).toHaveBeenCalledExactlyOnceWith(priced(2, 58));
  expect(vi.mocked(track)).toHaveBeenCalledWith('for-less-opened');
});

it('has no “Similar for less” when nothing is cheap enough', () => {
  show({ item: priced(1, 75), candidates: [priced(2, 74)] });
  expect(screen.queryByText('Similar for less')).toBeNull();
});
```

In `analytics.test.ts`, add `'for-less-opened'` after `'item-opened'` in the fixed list, and `"'for-less-opened'"` after `"'fit-followup-opened'"` in the list of `track` calls.

- [x] **Step 2: Run them**

Run: `npx vitest run src/ui/screens/ItemPage.test.tsx src/ui/analytics.test.ts` from `app`
Expected: FAIL, there's no "Similar for less" region and no such event.

- [x] **Step 3: Implement**

- `ForLess`: a `section` labelled by its `h2`, three tiles across, in the style of `.item-page__also`. The note goes under the tiles in `--muted`. The tap calls `track('for-less-opened')`, then `onOpenItem`.
- `ItemPage`: put it above "Also fits you", and leave its pieces out of the `candidates` given to `alsoFits` (no change to `alsoFits`'s signature).
- `analytics.ts`: add the event last in `STEP_EVENTS`, with a comment in the style of the others.

- [x] **Step 4: Run the tests again**

Run: the Step 2 command, then `npm run check` at the root
Expected: PASS.

- [x] **Step 5: Look at it**

With the dev server running, open a brand product from For you at 375 px and at 1280 px. Check that nothing overflows, tiles are easy to tap, focus is visible, and Back works from a suggested piece. Run `ux-audit`.

- [x] **Step 6: Commit** `feat(web): similar pieces for less on the item page`

---

### Task 4: "Similar for less" in Check, and the docs

**Files:**
- Modify: `app/src/ui/screens/check/BodyChartCard.tsx`, `CLAUDE.md`
- Test: `app/src/App.bodyChart.test.tsx`

**Interfaces:**
- Consumes: `similarForLess` (Task 1), `ForLess` (Task 3)

- [x] **Step 1: Write the failing tests** in `App.bodyChart.test.tsx`

```tsx
describe('Similar for less', () => {
  const forLess = () => screen.queryByRole('region', { name: 'Similar for less' });
  const usd = (amount: number) => ({ price: { amount, currency: 'USD' } });
  const DRESS = 'https://edikted.com/products/old-lace-dress';
  const pasted = edikted(9, { handle: 'old-lace-dress', title: 'Old Lace Mini Dress', ...usd(100) });
  const mini = (n: number, amount: number) => polly(n, { title: `Polly Mini Dress ${n}`, ...usd(amount) });
  const names = () => within(forLess()!).getAllByRole<HTMLImageElement>('img').map((i) => i.alt);

  it('a link we know the price of: cheaper ones under the ones that fit better, none in both', async () => {
    feed.products = [pasted, mini(1, 50), mini(2, 50), mini(3, 50), mini(4, 50), mini(5, 45)];
    open(SPLIT);
    await checkLink(DRESS);
    expect(within(better()!).getAllByRole('button')).toHaveLength(4);
    expect(names()).toEqual([expect.stringContaining('Polly Mini Dress 5')]);
    expect(better()!.compareDocumentPosition(forLess()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a link we don’t know the price of: no section', async () => {
    feed.products = [mini(1, 50)];
    open(ALL_M);
    await checkLink(DRESS);
    expect(forLess()).toBeNull();
  });

  it('follows a corrected kind', async () => {
    feed.products = [pasted, edikted(2, { title: 'Lace Mini Dress', ...usd(50) }), edikted(3, { kind: 'top', title: 'Lace Top', ...usd(50) })];
    open(ALL_M);
    await checkLink(DRESS);
    expect(names()).toEqual([expect.stringContaining('Lace Mini Dress')]);
    fireEvent.click(card().getByRole('button', { name: 'Not a dress?' }));
    fireEvent.click(card().getByRole('button', { name: 'Top' }));
    expect(names()).toEqual([expect.stringContaining('Lace Top')]);
  });
});
```

- [x] **Step 2: Run them**

Run: `npx vitest run src/App.bodyChart.test.tsx` from `app`
Expected: the first and third FAIL (no region). The second passes already, and must keep passing.

- [x] **Step 3: Implement in `BodyChartCard`**

Only when `match` exists: look for pieces with `similarForLess({ ...match, kind }, candidates without better's pieces, model)`, and draw `ForLess` after `BetterFits`.

- [x] **Step 4: Update `CLAUDE.md`**

Add `for-less-opened` to the analytics list, `pieceType` to `domain/links/`, `forLessText.ts` to `ui-logic/`, `ForLess` to the components, and one line under "For you" with the rules from Global Constraints.

- [x] **Step 5: Run everything**

Run: `npm run check` at the root, then `npm run build -w app` and `npm run dist:check -w app`
Expected: all pass. `dist:check` confirms that no brand products are in the public build.

- [x] **Step 6: Commit** `feat(web): similar pieces for less in Check`

---

## Before merging

- PR 118 (affiliate links) also changes `ItemPage.tsx`, `BodyChartCard.tsx`, `brandProducts.ts` and `brand-catalogue.mjs`. Whichever merges second needs a small conflict fix.
- Open a pull request into `main`. Don't merge it.

## After this plan

Show it to ten people, as the product plan describes. Watch for the three known limits above, then fix the type matching before starting on the phone.
