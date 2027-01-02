# Livelier Choudo: design (31 Dec 2026)

**Status:** approved by Ryo, 31 Dec 2026, after two rounds of the prototype. All three steps are built (plans: `2026-12-31-livelier-1.md`, `2027-01-01-livelier-2.md`, `2027-01-02-livelier-3.md`). Lines marked **(call)** are Claude's choices, for Ryo to check.

**Prototype:** `2026-12-31-livelier-prototype.html` (Ryo has it as `choudo-prototype.html`; PR 1 adds it to the repo). Open it in Chrome. It holds 31 real products, with sizes from Choudo's own code.

## Why
Ryo finds the app one-dimensional and boring after the calm redesign. He wants the energy of TikTok, with some of Cosmos. What made it flat: every photo the same size, one photo shown of the three we have, almost no motion, and cards that say the size twice. He also doesn't want a page of six fixed shops, because there will be many more brands.

## Goals
- The brands' photos fill the screen, and all three get seen.
- The hang tag is the thing people remember: it swings, it can be pulled, it flies to Saved.
- Finding your size is a moment worth filming, not a form.
- Every page still works with 30 or 100 shops.

## Not included
Video, sound, accounts, new shops, any change to size logic or answer wording, the website (it follows later if this works), Android.

## What would make it a failure
- A number she didn't give looks like one she did.
- The size or how sure we are gets harder to find than today.
- The feed stutters on an ordinary iPhone.
- The App Store build opens on a feed with no brand photos in it.

## The look
- **Plum room:** ground `#2a2140` (the logo's plum), raised `#3a2f55`, text `#fdfaf9`, secondary text `#c6bcd2`. Fit colours get lighter versions that read on plum. Drawings (garments, the mannequin) keep the old light palette on light panels.
- **Peach `#ffb59e`:** the tag, a picked shop, the saved heart, the active-tab underline and the Saved count.
- **Red `#ff4326`:** the tag's string. Until now it was for the logo only.
- **Type:** unchanged (Bodoni Moda, Hanken Grotesk), with bigger titles.
- **Motion:** replaces "150–200 ms, small moves only". Things may swing, drop and fly when she does something. Nothing loops forever. Reduce Motion gives still tags and photos.
- **Photos:** still shown unchanged, cropped only.

## Screens
**First open: two questions** (replaces the opening approved 26 Dec: fields and six shop rows on one page)
1. **"Where do you shop?"** Shop names as big words; tap a couple. A search box appears once there are 12 shops. "I don't shop at any of these" goes straight to measurements, and she starts with three shops that go up to her size.
2. **"What do you wear at Edikted?"** Asked about a shop she picked: a size for tops, bottoms or both. "Use my measurements instead" shows bust, waist and hips. "Use height and weight" stays, and leads to the men's form as today.
- Then the tags drop. Her answer to question 2 sizes her at every other shop, so both questions earn their place.
- Everyone who already has details saved is asked only where she shops, once **(call)**.

**Your size**
- **A rail with only her shops,** never every shop. It scrolls sideways past three and ends in an empty tag, "Add a shop".
- The headline counts her labels: "One you. Three labels." With one shop: "You're an S at Oh Polly."
- **Every other shop** is one tap away: "Add a shop" opens the full, searchable list with her size beside each name.
- Tap a tag to say what she wears there and how it fits, or to remove the shop. That tag then says "you wear".
- A kind we can't size yet shows the tags' backs (the red "c") and asks for it: "What do you wear for bottoms?"
- A line says what the sizes rest on: "From the M tops and S bottoms you wear at Edikted."
- **Step 1 keeps today's three number fields;** the tags turn as she types. The sliding measuring tapes stay out for now; if they come, only for a measurement she has given **(call)**: the fields already handle units, errors and estimates.
- "Drop the tags again" replays it, for screen recordings.

**For you**
- Her shops come first, with one piece from another shop after every three, so she still finds new ones **(call)**.
- One piece per screen. Swipe up for the next.
- Its three photos cut in turn, twice, then rest. Swipe sideways to look by hand; tap to pause.
- Pull the tag until the string snaps, double-tap, or press the heart to save.
- Below the photo: brand, price, name, the confidence word with "Why S?", Shop, heart.
- **This replaces swipe right to save and left to pass.** A piece scrolled past isn't recorded as a pass **(call)**: it's seen, and comes later next time. Old saves are kept.
- The drawings leave the feed. They stay in the Fitting room and in Saved if she saved one.

**Explore** (step 3; it replaced the grid)
- A wall of photos in different sizes, each with a small tag and no text. Tap one to open it in the feed.
- Nine words along the top filter it: Everything, Tops, Dresses, Bottoms, Under $50, Going out, Lace and satin, Cozy and Denim. The kinds and the price come from data we have; the last four from words in product names, checked against the real list (`packages/core/ui-logic/state/explore.ts`). A word with fewer than six pieces isn't shown.
- A men's body keeps the grid of drawings until it picks All.

**Why this size:** a sheet with every size, the sentence, how sure we are, Shop, and "Also fits you". It replaces the item page inside the feed. The item page stays for Check a link and Saved.

**Saved:** the same wall. A photo opens the piece's page (not the feed), where the heart takes it out and Shop is. Saved drawings come after it, under "Basics". Folders and Outfits stay.

**Check a link:** same content, in plum.

## Ways to build it
| | What happens | Trade-off |
|---|---|---|
| **A. In three steps, Your size first (picked)** | Each step can ship alone | Two looks don't mix: step 1 recolours every screen |
| B. All at once | One big change | Hard to review, and nothing ships until all of it works |
| C. Only the feed | The most exciting part first | The App Store build can't show it yet (below) |

**Why Your size first:** brand photos are off in the App Store build until an affiliate program approves (`BRAND_FEED_IN_APP`). The new For you has nothing to show without them. The tag drop needs no photos, so it works in version 1.0, it's the first App Store screenshot, and it can be the first TikTok.

1. **Plum, the two questions and the tag drop.** Works in the store build today. Plan: `claude/livelier-1-pr.md`.
2. **The feed.** For you full screen, the pull to save, and the Why sheet. Shown in Expo Go and Test mode until the feed is switched on.
3. **Explore and Saved.** The wall, the filter words, a photo growing into the feed, and Saved in the same style. Built. The measuring tapes stay out.

With the feed off, the store build opens on Your size, and **For you hides from its tab bar (call)** instead of showing drawings.

## Building notes
- No new packages: Reanimated, Gesture Handler, expo-haptics, expo-image and react-native-svg are already in the app.
- The size logic (`packages/core/domain`) doesn't change. Sizes she already wears are stored today (`worn`); her list of shops is new and stays on the phone.
- A new brand should only need its size chart to appear in the list of shops.
- VoiceOver: the heart stays the plain way to save. The tag reads "S, for you".
- `.ux-profile.md` gets the new look in step 1; otherwise the UI skills will pull it back to calm. `claude/ui-design-brief.md` is rewritten once step 1 ships.
- `claude/app-store-listing.md`, after step 1: new screenshots, the review notes' first step (it says to type a bust, waist and hips), the "six shops" wording, and "a small set of basics" (with For you hidden, the basics are only reachable from the Fitting room). "Swipe one at a time" in the feed text needs new words after step 2.

## Check with people
Add to the user test (`claude/user-test-script.md`): do the two questions feel quick, does she know her size at a shop she picked, does she find the pull by herself, does she still notice the size, and does she prefer this to today's grid?
