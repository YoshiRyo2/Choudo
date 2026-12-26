# Choudo's opening on the iPhone

Date: 26 Dec 2026. Status: approved by Ryo, 26 Dec 2026. Nothing is built yet.

This is step 5 of the website's design (`2026-12-24-opening-design.md`, "the opening" below), which is on `main`. That
document still sets the words, the sizes shown, how sure they are and the saving rules. This one says only what the phone
does differently, and what changes in the app around it. Choices marked **(call)** are mine, for Ryo to check.

## Pictures

In `2026-12-26-phone-opening-screens/`, drawn in the app's own fonts and colours. Every size, range and headline in them comes
from the shared rules, not made up; product names and photos are stand-ins. The number pad and tab bar are drawn by hand, so
the real ones will look slightly different.

| Picture | Shows |
|---|---|
| `opening.png` | 1 first look, 2 typing a number, 3 a shop open, 4 her sizes with the tab bar |
| `when-needed.png` | 5 changing how a size fits, 6 a kind that needs more, 7 eleven sizes, 8–9 height and weight, 10 men's |
| `elsewhere.png` | 11–12 Check, 13 For you, 14 Fitting room |
| `approaches.png` | a shop opening in place, beside a sheet |
| `small.png` | the first look on the smallest iPhone |

`screens.html` is what they were rendered from.

## Why

The app still opens on a form that needs height and weight. The website now gives six sizes for one number or two taps. The
phone should give the same answer to the same person, and feel like an iPhone app while doing it.

## Goals

- One number, or two taps, gives a size at every shop that can be sized.
- The first look has only what's in picture 1.
- Every screen works for someone who gave no height or weight, and asks for what it needs in place.
- Everyone who already has details saved keeps them and never sees the opening.

## Not included

Analytics (the phone has none), new shops, men's charts, photos of her, Android, and anything on the opening's own "Not included"
list. The website doesn't change.

## What would make it a failure

- The number pad covers the sizes that are filling in.
- The first look has anything extra: a tab bar, a unit switch, a link to Check, a question about what she's buying.
- A number she didn't type looks like one she did.
- She taps a tab and gets a blank screen, or is sent back to a form.

## Approaches

| | What happens | Trade-off |
|---|---|---|
| **A. Opens in place (recommended)** | The page is the website's, with iPhone parts. A shop's sizes open under its name. | The other shops move down, and the last may need a scroll. |
| B. A sheet | Tapping a shop slides a sheet up with its sizes. | More room for sizes, but it covers the list as it fills in, and there's one more thing to close. |
| C. Wheels | Bust, waist and hips are picked on a wheel. | No keyboard, but a wheel has to start on a number, which reads as our guess, and it's slow for halves. |

A keeps her answer and what it changed on one screen. The rest of this document is A.

## The page (pictures 1–7)

It is the Your size tab itself, for a first visit and every later one. The tab bar is hidden until there are sizes, then stays.
Nothing is pushed or replaced when it appears, so what she typed stays put.

**First look.** The name, "Know your size before you buy.", Bust, Waist, Hips, "Or tap a shop you already buy from.", six shops,
"Use height and weight" and "Stays on this device." It fits without scrolling, on the smallest iPhone too: under 700 points
tall, shop rows are 52 points instead of 60 and the gaps are smaller **(call)**. No number pad until she taps a field, since it
would hide the shops **(call)**.

**The three numbers.** The app's own line fields, in Bodoni. An estimate is lighter and its label says "est."; it goes as
soon as she types her own number, and comes back if she empties the field and leaves it.

**Tops, Bottoms, Dresses.** Words with a line under the chosen one, like the app's size tabs, not the grey iPhone switch: that
switch is kept for units **(call)**.

**A shop.** The whole row is the button. It opens in place, one at a time. Sizes are pills 48 points high: five across for up
to five sizes, four across for six to eight, six across above that. Picking one gives a light tap of the phone, fills in every shop and closes the row. The
peach tag stays on the size she gave. "Fits just right" opens it again, with Just right, A bit tight and A bit loose.

**Once there are sizes.** The trust line, "Add height, weight or bra size" and the unit switch follow the shops. They may start
below the tab bar and scroll up clear of it. About is there too, except on the first visit.

**Movement.** Sizes fade in over 180 ms. Nothing moves with Reduce Motion on. An opened row scrolls just enough to show all of
its sizes.

## The keyboard (pictures 2, 8, 14)

- Numbers use the decimal pad; a comma works as a point. Bra size uses letters, with Done on the keyboard.
- The number pad has no return key, so a thin bar sits on top of it: **Next: waist** (or the next field's name) on the left,
  **Done** on the right. The last field has Done only.
- A number counts after a 700 ms pause, or at once on Next, Done, or a tap anywhere else. It is never saved while wrong.
- Sizes fill in above the pad as she types: the headline, the fields and the first two shops stay in view (one shop on the
  smallest iPhone).
- A tap on a shop, a kind or a link while the pad is up works the first time: her number is saved, the pad goes, and the tap
  does its job. Scrolling puts the pad away.
- "Bust should be 24–71 in." shows under the fields, with **Use cm** when the number is right in cm.
- Feet without inches isn't a height yet. Done in the blank Inches makes it feet exactly, as Enter does on the website.

**How the bar is made (call).** React Native's own part for this says it will be removed, and SwiftUI's needs its text field in place of
ours. Expo's suggested library is a new native package, and Expo's pages disagree on whether it runs in Expo Go. So the bar is a
small view of our own that follows the keyboard's own timing. It must be tried on a real iPhone early; if it lags
behind the pad, use the library (`react-native-keyboard-controller`) instead.

## Height and weight (pictures 8–10)

A page pushed over Your size, with the iPhone's back button and swipe. Going back keeps what's right and drops what's wrong.

- **From the first look:** "Use your height and weight.", feet, inches and pounds, "Stays on this device.", "See my sizes" (only
  once there's enough for sizes), "Shop men's clothes" and the unit switch. Feet is ready to type in.
- **With sizes:** "Add height, weight or bra size.", the same fields plus bra size and inseam, then the fit reference, About and
  (development and test builds only) Test mode. No field is focused.
- **Men's clothes:** one form with Save, needing height and weight; it takes the place of the shops in the Your size tab. The
  tab bar appears after the first Save. After that each good number is kept as it's typed.

Height alone never counts as sizes.

## What each screen asks

`Height` below means height only when her bust or hips are known (typed, or from a size she wears), else height and weight.
Men always give both. The question is "How tall are you?" with the fields under it, and the answer shows in the same place.

| Screen | Without it | Asks for |
|---|---|---|
| Your size, a kind it can't size | "Bottoms need your waist or hips." with the shop she gave open | that size, or the number |
| Check and item page: the six shops | no size, tag or trust line; the shop button still works | her size there, or bust, or waist and hips |
| Check: Uniqlo, Zara | photo, name and price stay; no sizes | Height |
| Item page: a drawn garment | photo and name stay | Height |
| For you | asked once at the top, and only when the feed has garments that aren't from the six shops; those show without a size | Height |
| Saved: Liked, and a folder's garments | asked once at the top; pieces show without a size | Height |
| Saved: Outfits, and a folder's outfits | in place of the figures | Height |
| Fitting room | in place of the figure and everything under it | Height |
| Fit details | in place of the readout | Height |
| Save outfit, Share outfit | can't be opened without a figure; opened directly, they close | – |
| Fit reference | opens from the height page and the men's form; opened directly without sizes, it goes to Your size | – |
| Fit tests (test builds) | in place of the panel | height and weight, typed |

The question stays while she's typing, and goes on Done, or when she leaves it with nothing wrong.

## The app's guards

Today "no height and weight" means "no body": every tab sends her to a form, and most screens draw nothing. The new rule has two
separate questions.

1. **Are there sizes?** (`hasSizes`; for men, a saved form.) No: the tab bar is hidden and any address leads to Your size.
2. **Is there a body to fit clothes to?** (`bodyModel`.) No: the screen draws, and asks as in the table.

| Today | New |
|---|---|
| The app's first screen: For you with brand products, else Check | No sizes: Your size. With sizes: For you with brand products, else Your size. Never Check |
| `/body`, a separate first-run form | gone; the address leads to Your size |
| Tabs send her to `/body` without height and weight | Tabs always load; only the bar hides |
| Check, For you and Saved draw nothing | They draw, and ask |
| The item page and Fit details close without a body | They close only when the piece is gone |
| The Fitting room sends her home | It opens and asks |
| A folder closes without a body | It closes only when the folder is gone |

If she clears everything, the tab bar stays until the app is next opened **(call)**: a bar that vanishes as she empties a field
would look broken. The next launch is a first look.

All four tabs stay alive in the background on the phone. So when a number is given on another screen, or the units change,
Your size reads it again and closes any open shop. A number she's still typing there is saved before she leaves.

## Saved details

- The phone already stores details in the website's current shape (`choudo.body.v3`), so nothing is moved or renamed.
- Today's screens read only the height-and-weight part and would drop worn sizes on the next save. Every screen will read and
  write the whole record instead.
- A woman with height and weight saved opens on her sizes, marked "Rough guess, from your height and weight." until she adds a
  number or a size. If she'd typed bust, waist or hips, those are used and shown as hers.
- A man's form opens filled in. Units, outfits, likes, folders, fit reference and link history don't change.
- Everything stays on the phone. No request gains anything.

## Also brought over from the website

Small things that would otherwise disagree between the two:

- Check answers an Oh Polly link with the letter size and the number size.
- For you's top line says what the sizes rest on ("Sized from Edikted").
- A size she told us is worded as hers, not worked out.
- About no longer says to enter height and weight. The App Store text and `CLAUDE.md` are updated to match.

## Accessibility

- VoiceOver reads each field as "Bust, inches", adding "estimated" when it is; each shop as its name, size and whether it's open. One announcement
  when sizes fill in, not six. After a pick, focus returns to that shop's row.
- Every target is at least 44 points. The bar over the pad can be reached by VoiceOver.
- At the largest text sizes the three fields stack, and pills go to fewer columns. Nothing is cut off.

## How it's built

Pattern 3 (Form) from the page patterns. All size rules, headlines and checks are already in `packages/core` and are used as
they are; the app adds screens and keyboard handling only. No new package. Old first-run screens and their tests are removed.

**Left to the builder:** file and function names, exact spacing within the type and colours above, and how the bar over the pad
is shared between screens.

## To check on a real iPhone

These can't be proved by the tests:

- hiding and showing the tab bar (the router supports it, but this app hasn't used it)
- the bar moving with the number pad
- the first tap on a shop with the pad open
- VoiceOver's focus after a pick
- the first look on a small phone and at the largest text size

## Done when

- A new visitor gets sizes from one number or two taps, with no height or weight.
- The same details give the same sizes on the phone and the website.
- No tab, item, folder or fitting room is blank or closes itself for want of a height.
- Someone updating the app finds everything they saved, and no opening.
- The list above has been tried on an iPhone, and `npm run check` passes.
