# The opening: her measurements, and her size at every shop

**Status:** approach A chosen by Ryo on 2026-12-24, then simplified at his request. On 2026-12-25 he put bust, waist and hips
at the centre and took Check a link out of it. Approved by Ryo on 2026-12-25, with the Check a link tab staying in the app. Build plan for the
website: `docs/superpowers/plans/2026-12-25-opening.md`.

**Date:** 2026-12-25

Items marked **(call)** were filled in while designing, not confirmed by Ryo one by one. Change any that look wrong.

Screens: [the opening](2026-12-24-opening-screens/opening.png), [only when
needed](2026-12-24-opening-screens/when-needed.png), and the clickable version's source,
[opening.dc.html](2026-12-24-opening-screens/opening.dc.html). Its wording, order and size rules are the reference. Its code
is a mockup, not a starting point. Not drawn: the tab bar, "About Choudo", the unit switch, the inseam and "How tall are
you?". Where the screens lack something, this document decides.

## Why

Today the first thing a visitor sees is a form asking for height and weight, and at the shops we have charts for, the answer
that comes out is the least sure one we give ("Rough guess"). People know what size they wear at a shop they already buy
from. That is quicker to give, says more about their body, and shows the point of Choudo at once: the same person is an M at
one shop and an S at another.

What we're after:

- **Her bust, waist and hips are the heart of it,** not only a letter. Ryo: "I'm not looking only for Size like M,S,L I'm
  looking for more specifics". She sees her own three numbers, and what every size measures.
- **An answer in two taps** for someone who doesn't know her measurements: tap a shop, tap a size.
- **A surer answer** than height and weight gives.
- **A page that feels nearly empty.** Ryo on the first version: "theres too much clutter. A user would see this and think
  theres too much there". When something could go on the page or wait, it waits.

It has failed if the first screen fills up again, if we show a size we can't back up, or if anything she tells us leaves the
device.

## Approaches

| | What it is | Trade-off |
|---|---|---|
| **A. One page that fills itself in (chosen)** | Bust, waist and hips on top, six shops below. Type a measurement or tap a shop and pick a size, and the rest fills in. The same page is the Your size tab | Fastest answer; the most new design |
| B. One question per screen | Shop, then size, then height and weight, then sizes | Familiar, but more screens and the answer comes last |
| C. Ask on the first link | No opening; the question sits inside her first answer | Least to build, but nothing to see until she has a link |

A's first version showed all 18 sizes in a table, plus height and weight, a men's link and explanations. It was cut to one
kind of clothing at a time, with everything else out of sight until it's needed.

**How much surer.** In a simulation of 6,000 made-up shoppers, a quarter of whom name the wrong size, we name the right size
at the other shops 44% of the time from height and weight, 65% from one shop's top and bottoms sizes, 74% from two shops, and
76% from a tape measure. It is built on our own error estimates, not on people, so trust the order more than the numbers.
Never show these numbers in the app.

## What it does

### The page

One page in three parts that never move: the headline, **Bust / Waist / Hips**, and the six shops. There are two ways in, and
each fills in the other.

1. **First look.** Wordmark, "Know your size before you buy.", three empty fields (Bust, Waist, Hips), "Or tap a shop you
   already buy from.", then Edikted, Princess Polly, Alo Yoga, White Fox, Oh Polly and Meshki, and at the foot one quiet
   link, "Use height and weight", with "Stays on this device." beside it. No tab bar.
2. **She types a measurement.** One is enough. The headline becomes "Your size, shop by shop.", Tops / Bottoms / Dresses
   replaces the line above the shops, and every shop shows her size. It opens on a kind that measurement can size: a waist or
   hips alone opens Bottoms.
3. **Or she taps a shop.** It opens to show the sizes it sells, with "Your top size" beside its name, and Tops / Bottoms /
   Dresses takes the place of the line above. Tapping another kind keeps the shop open and changes the question ("Your
   bottoms size"). The other shops go grey. She taps one: the row closes, every shop shows a size, and **her measurements
   fill in too**, in grey and marked "est.", worked out from that size. Typing over one replaces it.

**What each shop shows.** Its name, her size there, and what that size measures, as the shop prints it: "Bust 34–35.5" for
tops, "Waist 30–32, hips 39–40.5" for bottoms, all three for dresses. The peach tag marks the shop and kind she gave us a
size for, and shows what to buy there: her size, or one up or down if she said it's tight or loose. A dress size worked out
from her top and bottoms there is shown plain. Below the shops: the confidence line and a quiet "Add height, weight or bra
size".

**Leaving.** There is no button. The tab bar appears as soon as there are sizes, or a man saves his form, and stays.
**(call)** Everything is saved as it happens. A visitor whose saved details give a size, or a man's saved form, opens on Your
size, or on For you once the shops' own products are switched on, and no longer on Check a link. A height alone doesn't
count. **(call)**

### Changing things on it

- **A kind we can't size yet.** If she named a shop, that shop opens for the missing size ("Your bottoms size"). If not, the
  headline says what's missing. Either way it reads "Bottoms need your waist or hips.", "Tops need your bust.", or for
  dresses "Dresses need your bottoms size too." and "Dresses need your waist or hips too." Typing the measurement answers it
  as well. The page never changes kind over a half-typed or emptied number; it asks for what's missing. Closing the shop goes
  back to a kind that has sizes.
- **How it fits.** We assume just right. "fits just right", beside her shop's measurements, opens the row again, with "Just
  right / A bit tight / A bit loose" under the sizes. Picking a different size sets it back to just right. A bit tight means
  we suggest one size up at that shop, a bit loose one down, and the line reads "your M is a bit tight".
- **Another shop.** Tapping it opens it the same way. Shops never change order.
- **Taking an answer back.** Tapping the picked size again clears it. Emptying a measurement brings its estimate back, if
  there is one.

### Height and weight

"Use height and weight" opens a short page: feet, inches, pounds, then "See my sizes", "Back" and "Shop men's clothes". It
fills in bust and hips as estimates, marked "Rough guess". The waist stays empty, because our formula measures it lower than
shops do. **(call)** "See my sizes" shows once what she gave us is enough for a size. Opened from a page with sizes, the link
and the headline read "Add height, weight or bra size" and the bra size field is there. That is settled when the page opens,
not while she types.

**Men's** is one form: height, weight, chest, waist and hips, with a line saying our six shop charts are women's, and "Save",
which shows the tab bar and stays on the form. The unit switch is always at its foot. When editing, so are the inseam, fit
reference, About Choudo and Test mode. For someone on men's clothes, this form is the Your size tab, filled in with what they
gave, including people already using Choudo. **(call)**

### Everything today's form has keeps a home

| Today | Where it goes |
|---|---|
| Bust, waist, hips | The top of the page, always. Chest for men, on their form |
| Height and weight | The height and weight page. Height alone is fine; weight alone is kept but not used **(call)** |
| Bra size, inseam | The same page, once there are sizes **(call)** |
| cm and kg, or ft and lb | A quiet switch at the foot of the sizes page, the height and weight page and the men's form, not on the first look. It changes the shops' measurements too. On the first look, a number too big for inches gets today's message plus "Use cm" **(call)** |
| Fit reference (a tee you like), About Choudo, Test mode | The foot of the height and weight page, when editing. About Choudo also at the foot of the Your size tab, not on the first visit **(call)** |
| Women's or men's clothes | "Shop men's clothes" and "Shop women's clothes". Switching keeps what was typed **(call)** |
| "Our estimate" placeholders and the list of estimates | The estimates are now the grey numbers in the three fields. The list goes **(call)** |

### What changes in Check a link

Check a link isn't part of the opening: no step or button leads to it. The tab itself stays in the app **(call)**, and these
make it agree with the page.

- The headline "What size should I buy?" goes, on the website and the phone (Ryo, 2026-12-24). The link field comes first,
  with its visible label. A heading stays for screen readers, as on For you.
- An answer from a shop's chart says what it rests on: "Fair confidence, from your M at Edikted.", or "from 2 shops you
  wear".
- A link from a shop she named, for a kind she gave us there, suggests her own size, and gives that as the reason ("You wear
  an M here.") in place of the lines about where her bust or hips fall. Item pages do the same for each size: "M is the size
  you wear here.", "S is a size smaller than you wear here." If she said it's tight or loose, the reason is "Your M is a bit
  loose, so try an S." This size is never called loose, and "These fit you better" doesn't show for it. Any other kind at
  that shop, including a dress size worked out from her top and bottoms, keeps the ordinary lines. **(call)**
- **Oh Polly sells in letters and in numbers,** and a link doesn't say which unless the piece is in our catalogue, which the
  public site leaves out for now. Then we give both, letters first: "You're an S, or a 4 if it's sold in numbers." Today it
  answers in numbers only. Her own size counts for the way she gave it; the other goes by cm. **(call)**
- **Princess Polly's US 14 to 20** come only in Curve pieces. The page shows them; on an ordinary piece Check says it stops
  at US 12 and names Curve, as now.
- **When a size is missing,** the answer asks for it in place. For a dress link when we only know her tops: "What size
  bottoms do you wear at Edikted?" with the sizes of the shop she named, and waist and hips fields as the other way to
  answer. If she named no shop, only the fields: "Dresses need your waist or hips too." It must not answer from the bust
  alone, which is what `bodyChartAnswer` does today when hips are missing. **(call)**

### Other places that need more than a size she wears

A pasted Uniqlo or Zara link, the Fitting room, and Choudo's own garments in For you are compared by sleeve, shoulder and
length, which come from height. If we don't have it, they ask one thing in place, "How tall are you?", then carry on.
**(call)** The same goes for those garments' own pages and in Saved.

Height alone is enough when she shops women's clothes and we know her bust or hips, from a size or a tape measure. Otherwise
the question is height and weight together, as today, and men's clothes always need both. **(call)**

Brands' own products need no height. One whose kind we can't size yet still shows, with "Add your waist or hips" (or "Add
your bust") where the size tag would be, and is left out of "Also fits you", "These fit you better" and "Similar for less".
It keeps its normal place in the feed, not the end with sold-out pieces. **(call)**

Nobody has to answer. In For you and Saved, one "How tall are you?" sits at the top, and garments show under it without a
size until it's answered. On a garment's page and a Uniqlo or Zara answer it stands where the size would be; in the Fitting
room, where the figure would be, and in Saved's Outfits and Folders in place of the figures, with no ready-made outfit
offered. **(call)**

## The size rules

- **Which chart.** Women's body charts in `bodyCharts.ts`, with every size in the shop's ranges (so Princess Polly's Curve
  sizes too). The page asks for and shows Princess Polly in US sizes and Oh Polly in letters, which is what most of their
  pieces use.
- **What a size says about her.** A top sets the bust, bottoms the hips and a waist to show, a dress all three. The value is
  the number printed for that size, or the middle of its range, moved half a size up if tight and down if loose. (Princess
  Polly prints one number per size; the ranges the app widens it to are only for placing her on that chart.) Two or more
  shops are averaged.
- **What wins, best first,** for each of bust and hips: a tape measure, sizes she wears, a bra size (bust only), height and
  weight.
- **Both sizes and height and weight:** 80% her sizes, 20% height and weight, for bust and for hips, and the same number
  everywhere, the fit engine included. Her size is still what it rests on.
- **Tops and bottoms sizes beat a dress size** at the same shop for the part they cover.
- **Waist:** decides a size only if she typed it, as now. From a size she wears it's shown, marked "est.", and never counted.
- **Showing measurements.** Hers: estimates to the nearest half inch or whole cm, typed ones as typed. The shops': as
  printed, one number or a range, converted to the nearest half inch or whole cm when the shop prints the other unit. Never a
  range the shop didn't print. **(call)**
- **At a shop she told us about,** she gets her own size there (one up or down for the fit), whatever else we know. Dresses
  there are the larger of her top and bottoms sizes, unless she told us her dress size. A dress size alone isn't her own size
  for tops or bottoms there: those go by cm.
- **Bottoms** go by hips and, if typed, waist: the larger wins, and either is enough alone. **Dresses** need a bust and one
  of those two, and take the largest.
- **Smaller than a shop's smallest size** shows that smallest size. Check and item pages keep saying it may be loose.
- **A size past what the shop sells** shows "Stops at XL" and how far that goes, "Bust to 39.5". Between two sizes counts as
  the larger, as now.
- **We never fill a gap with a guess.** With only a bust, bottoms are asked for, not estimated.

### How sure

Only the existing words, and never better than Fair, because a shop's chart isn't the piece's own measurements.

Each part of her body (bust for tops; hips, and a typed waist, for bottoms; all of them for dresses) rests on its best source
from "What wins". The first row that applies is the one shown:

| | When | What it says |
|---|---|---|
| 1 | A part it uses rests on height and weight | "Rough guess, from your height and weight." |
| 2 | Tops or Bottoms, and that part rests only on dress sizes | "Rough guess, from your dress size." |
| 3 | A part rests on shops more than 10 cm apart (about two sizes) | "Rough guess. Your sizes at Edikted and Alo Yoga don't match." **(call)** |
| 4 | A part was typed | "Fair confidence, from your measurements." |
| 5 | Tops, resting on a bra size | "Fair confidence, from your bra size." In dresses it counts as row 4 |
| 6 | Sizes of that kind, from two or more shops | "Fair confidence, from 2 shops you wear." |
| 7 | A size of that kind, from one shop | "Fair confidence" |
| 8 | Dresses, from tops and bottoms sizes | "Fair confidence, from your tops and bottoms." |

So naming one shop lifts someone who gave only height and weight from Rough to Fair. Row 3 names the two furthest apart.

This line is about the shops we worked out. In Check and on item pages, a piece of a kind she gave us at that shop reads
"Fair confidence: it's the size you wear there.", or "Fair confidence, from your M here." if she said it's tight or loose. A
kind she didn't give there follows the table. Elsewhere those pages name the shop and size, because she can't see them there.

## What's kept on the device

- One record replaces `choudo.body.v2`: **`choudo.body.v3`**, holding body type, and optionally height, weight, today's
  measurements and bra size, and what she wears: shop, kind, size label, fit. The cm are worked out when read, so a corrected
  chart corrects her sizes.
- `migrate.ts` moves v2 over unchanged. People already using Choudo lose nothing, see no opening, and find their sizes on
  Your size, marked as a rough guess if they only gave height and weight. **(call)**
- Worn sizes are women's. While she shops men's clothes they are kept but not used. **(call)**
- A size a shop's chart no longer has is ignored, not an error, and the rest of the record is kept.
- Nothing is ever sent. **The fit follow-up form needs a change for that:** its link comes filled in with the size we
  suggest, which at a shop she named is the size she told us. There, the link leaves the size out. **(call)**
- Three new anonymous counts, once a session each, with no shop, size or number: sizes shown, a size she wears added, a
  measurement typed. **(call)**

## How it fits the code

- **Two questions, kept apart.** *What do the shop charts need?* Bust, waist and hips, any of which can be missing;
  `bodyChartAnswer` already allows that. *What do the fit engine and mannequin need?* A full `BodyModel`, which needs height.
  Today both come from one `BodyModel`, and `App.tsx` shows the form whenever there isn't one. Chart answers should stop
  depending on it.
- **A body without a height must be refused by the engine.** Today a missing height or weight passes validation and gives
  "not a number" sizes rather than an error, and For you, Saved and the Fitting room each work out their own body.
- **Height but no weight** (women's only, see above): the engine still needs a weight for legs and for drawing. Work it back
  with the women's survey formulas `estimateBody` uses, from her bust or hips, or the average of the two when we have both,
  within its limits. It is internal: never shown, stored or used for a chart. An answer that turns on a girth known only
  through it is a Rough guess. **(call)**
- "Sized for 5′5″, 143 lb" on For you becomes "Sized from your measurements" once she has typed one, or "Sized from Edikted"
  when a size is what we know. **(call)**
- Reading a worn size, combining sources and the confidence belong in `packages/core/domain`, the wording and page state in
  `packages/core/ui-logic`, with tests, so the website and the phone share them.
- In the fit engine, the bust or hips from her sizes (the 80/20 mix when we have both) takes the place of the
  height-and-weight estimate but still counts as "estimated", so it never makes an answer Good. Its spread in
  `uncertainty.ts` is the bra size's (3.5 cm) for both, marked assumed until the fit test. **(call)**
- Results for people with only today's details must not move: the golden test stays byte-equal.
- Test mode's fit tests store a full body, so they still need height and weight.

**"Estimated from height and weight"** in the fit wording (`fitText.ts` and both fit readouts) is untrue for these people. It
becomes "estimated from the sizes you wear", or "from your height and the sizes you wear" for what comes through the weight.
For someone who typed a bust or hips, that last one is "from your height and measurements". **(call)**

**Words elsewhere that stop being true** and change with it: `CLAUDE.md`'s "Body input = height + weight + body type" (this
design adds "or a size she wears at a shop"), its analytics list and storage keys; About Choudo on both ("Enter your height
and weight…"); `privacy.html`'s list of what's kept on the device; and `support.html`'s account of where measurements come
from.

## Look

Follow `.ux-profile.md` and the screens. Her three numbers and the sizes are the loudest things on the page, both in Bodoni
Moda; everything else is Hanken Grotesk. Typed numbers are ink, estimates grey. What a size measures is one small grey line.
Hairlines, no boxes, no arrows, no help icons. Peach only at the shop and kind she gave us a size for. Confidence stays quiet
grey here. Filling in is one short fade, none with reduced motion. The first visit fits 375 × 844 without scrolling; once the
tab bar is there, the page may scroll a little. On a wide screen it stays one narrow column. **(call)**

It must work by keyboard and screen reader: rows say the shop, its size and whether they're open; when sizes fill in, that's
announced once. Each field's label says when its number is an estimate. Sizes fill in when she leaves a field or pauses, and
mistyped numbers use today's messages and limits, on leaving the field.

## Order of work

This is a project, built in pieces. 3 and 4 go live together: until 4, other screens couldn't handle someone who has only
given a size.

1. The men's fix to brand links: merged (pull request 125). Its rules stay: no size for a men's piece, and "Is it a women's
   or men's piece?" when a link doesn't say. This starts from the latest `main`.
2. The size rules and the saved record, in the shared core.
3. The page on the website, with height and weight and men's, the three counts, the fit follow-up link without her own size,
   and the words elsewhere that stop being true (About, privacy, support).
4. Everything under "What changes in Check a link", and For you, Saved, the item pages and the Fitting room, with "How tall
   are you?".
5. The same on the phone. Until then the phone keeps its form and reads and writes the new record without worn sizes.

## Not included

- Questions about style, what she never wears, or budget. They belong on For you, need the brand products switched on, and
  are a separate design.
- More shops, or men's charts
- Asking for a link or a garment she owns
- Several people on one device

## Left to the builder

File and function names, how the page's states are organised, the exact copy of the three count names, how "How tall are
you?" is laid out in each place, and the desktop width.

## Done when

- A new visitor gets six sizes by typing one measurement or in two taps, and the first screen has nothing on it beyond what's
  listed above.
- Bust, waist and hips are on the page in every state except the short height and weight page, and every size shown says what
  it measures.
- The page and Check give the same size for the same person, shop and chart, apart from a piece that isn't sold in that size.
- "Your size, shop by shop." never stands over shops without sizes.
- An existing visitor's saved details come through unchanged.
- `npm run check` passes.
