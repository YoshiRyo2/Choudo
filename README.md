# Choudo: the fit you love, for less

**Team:** Ryo, Derek

Give Choudo a tee that fits you perfectly. It shows cheaper tees that fit the same way, with
the exact size to buy.

The full product plan is in
[docs/superpowers/specs/2026-12-21-same-fit-for-less-design.md](docs/superpowers/specs/2026-12-21-same-fit-for-less-design.md).

---

## Problem

Stores let you search by size, but an L means something different at every brand. So when
you find a tee that fits perfectly, there's no easy way to find others like it, or to find
the same fit for less money.

## Open question

Do two tees with the same chest and length feel like the same fit to the person wearing them?
Step 1 of the plan is a test with real people to find out.

## Users

People who buy clothes online, have a tee they love, and don't want to gamble on size or pay
full price for the same fit.

## First version

- Tees only, men's and unisex first, with 100+ real tees
- Start from a tee you own (pick it from the list or measure it) or one you've seen online
- Cheaper tees that fit the same, in the exact size, with a link to the brand's page
- Saved favorites and results, stored on the device
- Filters for price and color

## Not in the first version

- Accounts, or anything stored off the device
- Photos, camera, or AR
- Automated scraping of store sites
- Checkout, push alerts, other kinds of clothes, or outfit building

## Success criteria

- Our "fits the same" answer agrees with testers at least 80% of the time.
- A typical search returns at least 10 matches, and at least 3 are cheaper.
- At least 8 of 10 testers say they'd use it again for a real purchase.
- At least 5 of 10 open a store link or save a match without being asked.

## Status

Step 1, proving the matching: the matching rules and a test kit are built, and the test with
real people is next (see [data/fit-test/README.md](data/fit-test/README.md)). There are no
screens for this yet. The app you can run today is the earlier version, a virtual try-on
called Nimbus: body input -> swipe tops and bottoms -> pick a size -> see the fit.

Garment data is a hand-made seed. Three tees are real (Gildan 5000, Knightweave and
Lands' End). Everything else is marked placeholder and is never used for matching. Lands' End
can't be matched either, because its chart doesn't say how the chest was measured.

## Getting started

The web app lives in `app/` (React + TypeScript + Vite). You need Node 20 or newer.

```bash
cd app
npm install
npm run dev      # open the printed URL; use the "Network" URL to try it on your phone
npm test         # unit tests (body model, garment data, fit engine, UI helpers)
npm run check    # typecheck + tests — run before every commit
npm run fit-test # how well the matching agrees with testers' answers
```

Where things live:

- `app/src/domain/body/` — height + weight -> body measurements (swap the estimator here)
- `app/src/domain/garments/seed.json` — garment size charts
- `app/src/domain/match/` — shirt-to-shirt matching; limits are in `rules.ts`
- `app/src/domain/fit/` — the fit engine (garment vs. body); thresholds are in `rules.ts`
- `app/src/ui/` — screens and components

The original Python chest-fit script is still in `src/` and `tests/` as the reference spec
(`python -m pytest`). See `CLAUDE.md` for project rules and conventions.