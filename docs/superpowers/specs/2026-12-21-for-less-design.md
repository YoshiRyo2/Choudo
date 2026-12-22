# Choudo product plan: your size, for less

**Status:** approved by Ryo on 2026-12-21
**Date:** 2026-12-21
**Replaces:** the "same fit, for less" plan in PR 121, which was written against an outdated copy of the app

Items marked **(call)** were filled in while writing. Change any that look wrong.

## In short

Choudo already tells you which size to buy, across brands. This plan adds the reason to come back: **when you like something, Choudo shows similar pieces for less, in your size.**

The bigger idea, "give Choudo a tee you love and it finds cheaper ones that fit the same", comes second. We don't have the data for it yet, so this plan starts by finding out whether we can get it.

## What Choudo is

**Clothes from every brand, in your size, for less.**

- **Who it's for:** people who shop online across several brands and don't know their size in each. Today's brand products are all women's, so that's who gets this first.
- **Why they open it:** to check what size to buy, or to browse pieces already sized for them.
- **Why they come back:** to find the cheaper version of something they like.
- **What we don't promise:** "never return anything again". Fit is only one reason people return clothes.

## How people use it

**While browsing.** Maya opens a $75 mini dress in For you. Choudo says US 6. Below that:

```
Similar for less

[photo]  Princess Polly   $58   save $17   US 6 for you
[photo]  Edikted          $52   save $23   M for you
```

**With a link.** Maya pastes a link to a dress from a brand we read. Choudo gives the size, then the same section. If we don't know that dress's price, there's no section.

**Later.** Maya's favorite tee is getting old. She has already told Choudo about it, and Choudo finds cheaper tees that fit the same, with the difference in cm.

## What we have to work with

Checked on `main` on 2026-12-21.

| | Price | Your size | Garment measurements |
|---|---|---|---|
| Brand products: 400 (Edikted, Princess Polly) | yes | yes, from the brand's body chart | **no** |
| Real tees in the catalogue: 3 | **no** | yes, from the fit engine | yes |
| Uniqlo and Zara, one pasted link at a time | yes | yes, from the fit engine | yes |

So:

- **"For less, in your size" can be built now.** Grouping the 400 products by the words in their names, 339 have at least one similar piece that's 20% cheaper and in stock in a medium. 236 have three or more. That is a rough count using one size per brand, not each person's own size.
- **"Same fit" can't.** Nothing we can search has both a price and garment measurements, and only two of the 400 products are tees. A body chart says which body a size is meant for, not how the garment is cut, so **we must never call these pieces "the same fit".**

Already built, and reused here:

- "Also fits you" on the item page and "These fit you better" in Check, on the website and phone
- The tee you own as a fit reference (pick it or measure it), already used to judge every other top

## Part 1: Similar for less

### Rules

A piece appears when all of these are true:

1. It's the same type: mini dress with mini dress, jeans with jeans.
2. It's at least 20% cheaper, in the same currency **(call)**.
3. We can name your size from the brand's chart, without the "may be loose" warning.
4. That size was in stock when we last checked.

Then:

- Show up to three, closest in price first, so a $75 dress leads to a $58 one before a $20 one **(call)**.
- Show nothing when there are no matches. No filler.
- On the item page it goes above "Also fits you", and a piece never appears in both.
- In Check, "These fit you better" stays first when it appears, since fit matters more than price.
- Men's and unisex garments don't get this, because they have no prices.

**Working out the type:** use the words in the product's name and link: mini, midi or maxi dress; knit; sweatshirt; jacket; tank; shirt; jeans; pants; skirt; shorts. A top with no more specific word counts as "top". That covers about a third of products, so it's the weakest part of the matching.

**Wording:** "Similar for less", the price, what you'd save, and "M for you". Say when prices were checked, and that shipping isn't included.

### Not included

- Matching by photo, color or fabric
- Price-drop alerts. The product list keeps only each brand's newest 200 items, so a saved piece can drop off it. Watching prices needs saved pieces to be tracked first.
- Accounts, or sending anything about the person off their device

### What has to happen first

1. **Get product updates working.** All five runs of the automatic update have failed, so our prices are from December 3. PR 119 is merged and PR 120 is open, and between them they should fix it. Run the update again after both.
2. **Affiliate approval.** Brand products are hidden on the public site until then (`BRAND_FEED_ON_WEB`). PR 118 prepares the links. Part 1 can be built and tested with people before approval, but the public won't see it.

### How we'll know it works

- **Before launch:** show it to ten people who shop at these brands. At least 7 say most of the suggestions are fair alternatives, and at least 5 open one without being asked **(call)**. We watch them do it.
- **After launch:** compare how often "Similar for less" is opened with how often item pages are. This needs one new anonymous event, counted once a visit, with no product, brand or size in it.

If people say the pieces aren't really similar, fix the type matching before adding more brands.

## Part 2: Fits like your tee

Give Choudo a tee you own, and it lists cheaper tees that fit the same, in the size to buy, with the difference in cm.

**First, a yes or no on the data.** Find at least 30 tees from at least 5 brands where we can get all of these:

- garment measurements, with how each was measured
- a price we can keep up to date
- permission, or terms that allow us to use them

Uniqlo is the obvious first place to look, since we already read its measurements and prices from a pasted link. But one brand isn't a search, and a whole list needs a closer look at its terms than a single link does.

- **If yes:** write a separate plan for the search. Reuse the saved fit reference and its existing limits (2 cm across the chest measured flat, 4 cm in length) instead of the new ones in PR 121.
- **If no:** drop it, and keep the fit reference doing what it does today.

**Then test it with people.** Ask ten people which of their own tees fit the same, and only then have them measure. Answering first keeps the numbers from swaying them.

## Approaches we considered

1. **Similar for less first, then fits like your tee (recommended).** Uses data and screens we already have, and tests whether "cheaper" brings people back. The matches are about type and size, not exact fit.
2. **Fits like your tee first.** Closest to the original idea and harder to copy. But it needs a new product catalogue before anyone can try it, and it's about tees, while our brand products are mostly women's tops and dresses.
3. **Merge PR 121 as it is.** Rejected. It duplicates the fit reference, conflicts with `main`, and would replace the project's description with an outdated one.

## What happens to PR 121

Close it without merging. Two things from it carry over to Part 2: the "answer first, measure second" test, and asking about pairs of tees, which our current fit test doesn't do.

## Order of work

1. Merge PR 120 and get one successful product update.
2. Build Part 1 on the website's item page, then Check.
3. Show it to ten people, and fix the type matching.
4. Bring it to the phone app.
5. Answer the Part 2 data question. It's research, so it can run alongside steps 2 to 4.

Following the current split, Ryo takes the matching and data, and Derek takes the screens.

## Notes for building it

- **Matching** goes next to `alsoFits` and `betterFits` in `packages/core/ui-logic/state/feed.ts`, and uses the same `brandChartAnswer`. `alsoFits` needs a way to leave out pieces already shown.
- **Type** is a new pure function beside `pieceKindOf` in `packages/core/domain/links/bodyChartFit.ts`. `PieceKind` stays as it is, because it decides which body measurements count.
- **Check** only knows a price when the pasted link matches a product in our list (`catalogueMatch`).
- **Outgoing links** still go only through `outboundUrl`.
- **Untouched:** the fit engine, `seed.json` and the golden tests.
- **When built,** update `CLAUDE.md`, including its analytics event list.
