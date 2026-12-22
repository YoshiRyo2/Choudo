# Choudo product plan: the fit you love, for less

**Status:** approved by Ryo on 2026-12-21
**Date:** 2026-12-21

Items marked **(call)** were filled in while writing this up. They haven't been discussed yet, so change any that look wrong.

## What it is

Give Choudo a tee that fits you perfectly. It shows cheaper tees that fit the same way, with the exact size to buy.

**Who it's for:** people who buy clothes online, have a tee they love, and don't want to gamble on size or pay full price for the same fit.

**Why they'd use it:** stores let you search by size, but an L means something different at every brand. Choudo searches by actual measurements.

**Why they'd come back:** cheaper alternatives. Prices and sales change even when your favorite tee doesn't.

**What we don't promise:** "never return anything again." Fit is only one reason people return clothes. We say "fits like your favorite", and we say so when we can't tell.

## How people use it

### Way in 1: a tee I own

1. Pick its brand and size from our list. If it isn't there, lay it flat and measure:
   - chest: armpit to armpit
   - length: top of the shoulder, by the collar, down to the hem
2. Optionally enter what it cost.
3. It's saved on the device as a favorite.
4. See cheaper tees that fit the same.

### Way in 2: a tee I want

1. Find it in our list, or type in its size chart and price. We ask whether the chest is measured flat or all the way round. If they don't know, we explain that we can't match it.
2. Choose a size. If they have a saved favorite, we suggest the size closest to it and show the difference.
3. See cheaper tees that fit the same as that size.

Without a saved favorite, results say "fits like that tee", not "fits you", and invite them to add one.

### Results

```
Fits like: your Brand A tee, L, $48

Brand B tee, size M    $19   save $29   Very close fit
Brand C tee, size L    $25   save $23   Close, 1 cm longer
Brand D tee, size L    $30   save $18   Very close fit   Price dropped

Price checked Dec 21. Shipping not included.
```

Tapping a result shows:

- its outline drawn over the starting tee's outline
- the difference in chest and length
- fabric weight and material, if the brand lists them
- a link to the brand's page
- a save button

### Coming back

The home screen shows the saved favorites and saved results. A saved tee is marked "Price dropped" when its price is lower than when the person last looked.

## Matching rules

Each tee contributes at most one size: the one closest to the starting tee.

| Result | Chest, measured flat | Length |
|---|---|---|
| Very close fit | within 1 cm | within 1.5 cm |
| Close | within 2 cm | within 3 cm |
| Not shown | anything further off | anything further off |

These numbers are starting guesses **(call)**. The test in step 1 below is there to correct them.

A rough simulation with 100 made-up tees gave about 35–85 matches per search, before price and color filters. About 8–26 of those were "very close". So 100 tees should be enough for 10 matches, but "close" may be too generous: if a third or more of all tees match, the search isn't telling people much. Real charts will vary differently, so check this again once about 30 real tees are in.

- **Fit first, then savings.** Only tees that pass the table appear. They're sorted by most money saved.
- **No starting price?** Sort by lowest price and leave out the savings.
- **Nothing cheaper?** Say so plainly, then show the other matches.
- **Missing numbers are never guessed.** A tee without a chest measurement, a length, or a clear chest method is left out of results.
- **Sleeves aren't compared**, because brands measure them in different ways.
- **Stretch and fabric are shown, not scored (call).**
- **Shrinkage:** when someone measures a tee they own, tell them it may have shrunk in the wash, while brand charts describe new tees.

## What's in the first version

- Tees only
- Men's and unisex tees first, because that's all the data covers today **(call)**
- 100+ real tees, with at least 10 matches for a typical search
- Both ways in, results, tee details, saved favorites and saved results
- Filter by price and color **(call)**
- US dollars only **(call)**
- cm and inches

## What's not in it

- Accounts, logins, or anything stored off the device
- Photos, camera, or AR
- Automatic scraping of store sites
- Checkout inside Choudo. People buy on the brand's site.
- Push or email alerts, which need a server
- Hoodies, long sleeves, button-ups, and pants
- Outfit building

**This has failed if** it turns into a list of cheap clothes with loose matches, or if any made-up garment data shows up in results.

## Approaches we considered

1. **Build on the current app (chosen).** Keeps the garment data format, unit conversion, on-device saving, and outline drawing. It's only useful once enough tees are in.
2. **Test by hand first.** Find matches for ten people with a spreadsheet. Fastest to learn from, but leaves no product and can't show whether people come back. We're borrowing its best part as step 1.

We also considered checking a single item just before buying it. We dropped that because people would have to remember to use it in the middle of shopping.

## Getting to 100+ tees

Only three of the 13 garments in the app are real, and Lands' End can't be matched because its chart doesn't say how the chest was measured. **That leaves two usable tees: Gildan 5000 and Knightweave.**

1. **Collect in a spreadsheet, not in code.** Extend `data/tees.csv`, one row per size, and add an import step that builds the app's data and rejects bad rows.
2. **Go where one chart covers many products.** Start with brands that publish garment measurements. The team's notes list Uniqlo, Muji, and Everybody World as candidates. Skip brands that only publish body sizes, such as Patagonia.
3. **A person opens every source page and checks every number.** Each tee keeps its source link and the date it was checked.
4. **Measurements are entered once. Prices are rechecked.** At first that's by hand, with the date shown. Later, apply to stores' affiliate programs and use their product feeds for prices if their rules allow it. Affiliate links must be disclosed to users.

## Steps

1. **Prove the matching.** Build the matching rules. Ask ten people to try on about five tees they own, say which ones fit the same, and only then measure them. Compare their answers with ours and adjust the table.
2. **Build the screens.** Both ways in, results, tee details, and saved items, using the tees collected so far.
3. **Fill the hub.** Get to 100+ tees, then give it to ten testers.
4. **Later:** price feeds, new-match alerts, then hoodies and long sleeves.

Data collection runs alongside steps 1 and 2. Following the current split, Ryo takes matching and data, and Derek takes the screens.

## How we'll know it works

- Our "fits the same" answer agrees with the testers' at least 80% of the time (step 1).
- A typical search returns at least 10 matches, and at least 3 are cheaper **(call)**.
- At least 8 of 10 testers say they'd use it again for a real purchase.
- At least 5 of 10 open a store link or save a match without being asked **(call)**. We watch them do it, since the app sends us no data.

## Notes for building it

- **Matching** goes in its own module under `app/src/domain/`, with tests. It compares garment to garment and doesn't need body measurements. The existing fit engine compares garment to body and stays as it is.
- **Units:** the app stores chest as a full circumference. People measure flat, so show and ask for flat, and convert at the edge. The table's 1 cm and 2 cm flat are 2 cm and 4 cm around.
- **Garment data** needs new fields: price, currency, date the price was checked, product link, and optional fabric weight and material.
- **Placeholder garments** must never appear in search results.
- **Home screen:** the app currently asks for height and weight before anything else. That goes away, and the new search becomes home. The body screen and fitting room stay, behind a secondary link **(call)**.
- **Saved data:** add new versioned keys for favorites, saved results, and last-seen prices. Existing keys stay as they are.
- **Outline comparison** should reuse the tee drawing code in `Mannequin/topShape.ts`.
- **Name:** this plan calls the product Choudo, while the app and README still say Nimbus. Change the visible name when the new home screen is built **(call)**.
- **Once approved,** update `CLAUDE.md` and `README.md`, which still describe a virtual try-on app.
