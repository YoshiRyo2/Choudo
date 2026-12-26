# The opening (iPhone) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The iPhone app opens on Bust / Waist / Hips over six shops, as the website does, and every screen works for someone who gave no height or weight.

**Architecture:** Every screen reads and writes the whole saved `BodyRecord`; from it come a `ShopBody` (always) and a `BodyModel` or `null`. New parts are built and tested first, then each existing screen learns to ask for what it lacks, and last the routes switch over. The app works after every task: until Task 9 the old form still guards the tabs.

**Tech Stack:** Expo SDK 58, Expo Router native tabs, React Native, Jest + React Native Testing Library (all existing). No new packages.

**Spec:** `docs/superpowers/specs/2026-12-26-phone-opening-design.md`, approved by Ryo 2026-12-26, with pictures beside it ("picture N" below). It rests on `docs/superpowers/specs/2026-12-24-opening-design.md` ("the web spec") for wording and saving rules. Where this plan is silent, the specs decide.

## Global Constraints

- **Ryo's corrections, which outrank everything below:** bust, waist and hips are the centre, not only a letter; the first screen feels nearly empty; no "What size should I buy?"; nothing in the opening leads to Check a link.
- The first look has only: "choudo", "Know your size before you buy.", three fields, "Or tap a shop you already buy from.", six shops, "Use height and weight", "Stays on this device." No tab bar, unit switch, About or number pad.
- Nothing personal leaves the phone. No analytics on the phone, so the website's `track(…)` calls aren't ported.
- Never guess a number. No percentages. A shop-chart answer is never better than Fair. A worked-back weight is never shown or stored.
- Size rules, headlines and messages come from `packages/core` as they are. The website's behaviour doesn't change; its tests pass unedited.
- Core never imports React. `fit/golden.test.ts` stays byte-equal.
- `.ux-profile.md`: page pattern 3 (Form), hairlines not boxes, 44 pt targets, peach only on the size she gave. Before each screen task read the `forms` and `expo:expo-native-ui` skills; before Task 10 is done run `ux-audit`.
- Reduce Motion: no fades, no animated scrolling.
- `npm run check` from the repo root passes before every commit.

## Review Focus

1. **Someone with worn sizes, a bra size or an inseam saves on any screen:** nothing else in the record is lost. Task 1.
2. **She types a number and taps a shop or a size before the pause ends:** both count, and the tapped button doesn't vanish under her finger. Task 5.
3. **She answers a height, or changes units, on another tab:** Your size, still mounted, shows the new values and never saves the old ones back. Task 9.
4. **The app is opened straight into an item, a folder or the Fitting room with nothing saved, or with a damaged record:** Your size, never a blank screen or a loop. Task 9.
5. **She answers "How tall are you?" on a piece opened without a size:** it starts on her suggested size, not the smallest. Tasks 7 and 8.

## Files

| File (in `mobile/src/` unless said) | Job |
|---|---|
| `hooks/use-record.ts` (new; replaces `use-body.ts` in Task 9) | the whole saved record |
| `hooks/use-started.tsx` (new) | whether there have been sizes since launch: the tab bar and the way in |
| `hooks/use-body-form.ts`, `use-typed-girths.ts`, `typing.ts` (new) | a form's text and the record it makes; when a number counts |
| `components/keypad.tsx` (new) | the bar over the number pad |
| `components/line-field.tsx` (new) | one field on a line |
| `components/ask-height.tsx`, `ask-missing.tsx` (new) | the questions asked in place |
| `screens/your-size/` (new) | `index.tsx`, `shop-row.tsx`, `girth-fields.tsx`, `body-fields.tsx`, `body-extras.tsx`, `height-page.tsx`, `mens-form.tsx` |
| `app/height.tsx`, `app/mens.tsx` (new) | the two pushed pages |
| `app/body.tsx`, `screens/body/`, `hooks/use-body.ts` | deleted in Task 9 |
| `packages/core/ui-logic/screens/yourSize.ts` | gains four small helpers the website keeps in its components today |

---

### Task 1: Every screen keeps the whole record

**Files:** create `hooks/use-record.ts` + `use-record.test.tsx`; modify `hooks/use-body.ts`, `hooks/use-wardrobe.ts`, and the routes that read them: `(tabs)/check`, `(tabs)/closet`, `item/[id]`, `folder/[id]`, `fitting-room`, `fit-details`, `save-outfit`, `share-outfit`.

**Interfaces — Produces:**
```ts
export const NEW_RECORD: BodyRecord                       // { bodyType: 'womens' }, one object
export function useRecord(): [BodyRecord, (next: BodyRecord) => void]  // NEW_RECORD when nothing (or junk) is stored
export function useWardrobe(): Wardrobe                   // never null
// Wardrobe: record: BodyRecord; setRecord; body: BodyInput | null (fullBody); model: BodyModel | null (bodyModel); shop: ShopBody; the rest as today
```

- [ ] **Step 1: Failing tests**
  - With `{ bodyType: 'womens', heightCm: 165, weightKg: 59, worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }], overrides: { inseamCm: 76 } }` stored, saving a new height and weight through `useBody()`'s setter leaves `worn` in storage.
  - `useWardrobe()` with only that worn size and `heightCm: 165`: `model` isn't null, `body` is null. With only the worn size: `model` is null and `shop.parts.bust` is set. With nothing stored: `record` is `NEW_RECORD`, `shown` lists garments for a women's body.
  - A stored `'{"heightCm": "tall"'` gives `NEW_RECORD` and doesn't throw.
- [ ] **Step 2:** `npm test -w @choudo/mobile -- use-record` → fails.
- [ ] **Step 3: Implement.** `model` uses `bodyModel(record)`, not `estimateBody`. Without a model, `outfit` is the stored one as it is. `useBody`'s setter becomes `{ ...record, ...body }`, taking out `overrides` when the new body has none. Each route above keeps today's behaviour for now by testing `!wardrobe.model || !wardrobe.body` where it tested `!wardrobe`.
- [ ] **Step 4:** `npm run check` passes. Commit `feat(mobile): every screen keeps the whole saved record`.

### Task 2: Typing a number, and the bar over the pad

**Files:** create `hooks/typing.ts`, `hooks/use-body-form.ts`, `hooks/use-typed-girths.ts`, `components/keypad.tsx`, `components/line-field.tsx`, each with a test.

**Interfaces — Produces:**
```ts
// typing.ts
export const PAUSE_MS = 700;
export const numberText: (typed: string) => string        // digits, '.' and ',' only
export function useHold(): { touch: Pick<ViewProps, 'onTouchStart' | 'onTouchEnd' | 'onTouchCancel'>; whenUp: (run: () => void) => void }
export function usePause(run: () => void, whenUp: (run: () => void) => void): { restart(): void; cancel(): void }

// use-body-form.ts — the website's useBodyForm without the DOM
export type FieldId = Exclude<FormField, 'height'> | 'heightCm' | 'feet' | 'inches';
export function useBodyForm(record: BodyRecord, units: UnitSystem, onDraft?: (draft: BodyRecord, whole: boolean) => void): BodyFormState
// BodyFormState: form, draft, finished, typed, errors, shown, edit, leave, finish, switchTo (as the website's),
//   input(id: FieldId): RefCallback<TextInput>; focus(id: FieldId): void; check(): boolean

// use-typed-girths.ts
export type GirthField = 'chest' | 'waist' | 'hips';
export function useTypedGirths(state: BodyFormState, save: (field: GirthField) => void, whenUp): BodyFormState & { leaveNow(field): void; leaveAll(): void; saveGood(): void }

// keypad.tsx
export interface KeypadStep { next?: { name: string; go: () => void }; done: () => void }
export function KeypadHost({ children }: { children: ReactNode })   // wraps a screen; draws the bar over the pad
export function useKeypad(): { show(step: KeypadStep): void; hide(step: KeypadStep): void } // hide: only if it's still the one shown

// line-field.tsx
export interface LineFieldProps {
  label: string; spoken: string;                 // "Bust est., in" / "Bust, inches, estimated 35"
  value: string; onChangeText(text: string): void; onFocus?(): void; onLeave(): void;
  estimate?: string | null; error?: string; next?: KeypadStep['next']; onDone?(): void;
  text?: boolean;                                // bra size: letters, the keyboard's own Done, no bar
  autoFocus?: boolean; inputRef?: Ref<TextInput>; testID?: string;
}
```

- [ ] **Step 1: Failing tests** (fake timers)
  - Port the cases of `app/src/ui/screens/yourSize/` and `app/src/ui/state/` tests for these hooks: an emptied field counts only once it's left; a wrong number is never in `draft`; feet without inches isn't a height until `finish()`; `switchTo('metric')` reads 34.5 in as 87.6 without changing the record.
  - `useTypedGirths`: `34.5` typed → no save at 699 ms, one at 700. `345` → none ever. `leaveAll()` saves at once, and only once.
  - `useHold`: a pause that ends while a finger is down runs after `onTouchEnd`, in a later tick; `onTouchCancel` counts as up.
  - `KeypadHost`: nothing without a step. With `{ next: { name: 'waist', go }, done }` and a `keyboardWillShow` event, buttons "Next: waist" and "Done", each at least 44 high. On `keyboardWillHide` they go. No `next`, no Next button. `hide` with an older step leaves the bar.
  - `LineField`: `keyboardType` is `decimal-pad`; the accessible name is `spoken`; `12a,5` arrives as `12,5`; an estimate is the placeholder and goes once she types; an error is read with the field.
- [ ] **Step 2:** run them → fail.
- [ ] **Step 3: Implement.** The bar is absolutely placed in the host: its bottom is the host's own bottom in the window (`measureInWindow`) minus the event's `endCoordinates.screenY`, so it also works in a sheet. It moves with Reanimated's `withTiming` for the event's `duration` on `Easing.bezier(0.38, 0.7, 0.125, 1)`; listen to `keyboardWillShow`, `keyboardWillChangeFrame` and `keyboardWillHide`. Done runs `done()` and then `Keyboard.dismiss()`. Look: `bg`, one `line` hairline on top, 44 high, muted semibold left, ink bold right. `LineField` follows the web spec: label 14/600 muted, value Bodoni 26/600, underline 1.5 (2 ink when focused, 3 `fitBad` when wrong), estimate muted.
- [ ] **Step 4: Try it on Ryo's iPhone before going on.** In an uncommitted scratch route, three `LineField`s in a `KeypadHost`, and `<NativeTabs hidden>` toggled by a button. Check: the bar moves with the pad both ways, with no gap; the tab bar hides and returns without the screen reloading (text typed before stays). If the bar lags, stop and ask Ryo about `react-native-keyboard-controller` (a new package). If the tab bar reloads the screen, stop and report. If no iPhone is to hand, carry on and leave both unticked in Task 10.
- [ ] **Step 5:** `npm run check` passes. Commit `feat(mobile): number fields with a bar over the pad`.

### Task 3: "How tall are you?"

**Files:** create `screens/your-size/body-fields.tsx`, `components/ask-height.tsx` + tests.

**Interfaces — Consumes:** Task 2. **Produces:**
```ts
export function HeightAndWeight({ state, heightOnly, autoFocus, lastDone }: { state: BodyFormState; heightOnly?: boolean; autoFocus?: boolean; lastDone?: () => void })
export function Measurement({ state, field, next }: { state: BodyFormState; field: OverrideField; next?: KeypadStep['next'] })
export function BraSize({ state }: { state: BodyFormState })
export function FieldsNote({ state, problem, children }: { state: BodyFormState; problem?: string; children: ReactNode }) // the shown errors, else children
export function AskHeight(props: { needs: 'height' | 'height-and-weight' | null; record: BodyRecord; units: UnitSystem; onChange: (record: BodyRecord) => void; answer?: RefObject<View | null>; onAsking?: (asking: boolean) => void })
```
Behaviour is the website's `components/AskHeight.tsx`; "Enter" there is Done here, and "leaves the question" means no field in it has focus a tick after a blur.

- [ ] **Step 1: Failing tests**
  - `needs: null` draws nothing. `'height'` in ft/lb: header "How tall are you?", fields "Feet" and "Inches" only; in cm one field, "Height, centimetres". `'height-and-weight'` adds weight.
  - 5 and 5 typed, 700 ms: `onChange` gets `heightCm: 165.1` with `worn` and `overrides` untouched, and the question is still there. Done: it goes.
  - 5 typed and nothing else: no `onChange` after 700 ms or on leaving. Done in the blank Inches: `heightCm: 152.4`.
  - 9 feet, then Done: "Height should be 47–91 in total." (the text `fieldErrors` gives), and the question stays.
  - The units change from outside while 5 ft 5 is typed: it's saved, and the field shows 165.
  - It unmounts with a good number waiting: that's saved. With a wrong one: not.
- [ ] **Step 2:** run → fail. **Step 3:** implement; heading Bodoni 21, line height 1.3; fields side by side, stacked when `fontScale >= 1.6`. When it goes on Done, VoiceOver's focus moves to `answer` (`AccessibilityInfo.setAccessibilityFocus`, a tick later): each caller passes the first thing its height filled in.
- [ ] **Step 4:** `npm run check` passes. Commit `feat(mobile): ask her height in place`.

### Task 4: Asking for a size or a measurement

**Files:** create `components/size-pills.tsx`, `components/ask-missing.tsx` + tests; modify core `ui-logic/screens/yourSize.ts` + test, `app/src/ui/screens/yourSize/ShopRow.tsx`, `app/src/ui/screens/YourSize.tsx` (imports only).

**Interfaces — Produces:**
```ts
// core yourSize.ts: moved from the website's components, unchanged
export const columns: (sizes: number) => number                       // ≤5 → 5, ≤8 → 4, else 6
export const FITS: readonly { fit: WornFit; label: string }[]         // Just right / A bit tight / A bit loose
export const KIND_LABEL: Record<PieceKind, string>                    // Tops / Bottoms / Dresses
export function announcement(view: YourSizeView, body: ShopBody, units: UnitSystem): string
// mobile
export function SizePills({ label, sizes, edge, onPick }: { label: string; sizes: readonly { size: string; label: string; picked?: boolean }[]; edge?: boolean; onPick: (size: string, picked: boolean) => void })
export function AskMissing({ kind, need, from, record, units, onChange, children }: { kind: PieceKind; need: Need | null; from: BrandKey; record: BodyRecord; units: UnitSystem; onChange: (record: BodyRecord) => void; children: ReactNode })
```
Behaviour is the website's `components/AskMissing.tsx`.

- [ ] **Step 1: Failing tests**
  - `columns(5)` 5, `columns(8)` 4, `columns(11)` 6.
  - `SizePills`: 11 sizes sit six to a row; each pill is 48 high; at `fontScale` 1.6 or more, three to a row; the picked one is `selected`.
  - A dress at Edikted, record with only an Edikted top M: header "What size bottoms do you wear at Edikted?", pills XS to XL, fields Waist and Hips, `children` not shown. Pressing L: `onChange` gets both worn sizes, and `children` show.
  - Same piece, record with only a typed bust: "Dresses need your waist or hips too.", no pills.
  - 28 typed in Waist: after 700 ms `children` show under the question; it goes when she leaves it. 280 typed and left: nothing is saved, the error shows, and `children` don't.
  - 28 typed, then L pressed before the pause: one record with both.
- [ ] **Step 2:** run → fail. **Step 3:** implement. **Step 4:** `npm run check` passes, website tests unedited. Commit `feat(mobile): ask for the size or number a piece needs`.

### Task 5: Your size

**Files:** create `screens/your-size/index.tsx`, `shop-row.tsx`, `girth-fields.tsx` + `your-size.test.tsx`; modify `components/wordmark.tsx` (a `nameOnly` variant, 26 pt).

**Interfaces — Consumes:** Tasks 2 and 4. **Produces:**
```ts
export interface YourSizeHandle { saveWaiting(): void }
export function YourSize(props: {
  ref?: Ref<YourSizeHandle>; record: BodyRecord; units: UnitSystem; onChange: (record: BodyRecord) => void; onUnitsChange: (units: UnitSystem) => void;
  lastKind: PieceKind; onKind: (kind: PieceKind) => void; onHeight: () => void; onAbout?: () => void;
})
```
A port of the website's `YourSize.tsx`, `ShopRow.tsx`, `GirthFields.tsx` and `useGirths.ts`. Every tap calls `saveWaiting()` first, then does its job, then puts the pad away.

- [ ] **Step 1: Failing tests**
  - Nothing saved: exactly the first look (header, three fields, the six shops in `SHOP_ORDER`, "Use height and weight", "Stays on this device."), and no "Tops", "ft, lb", "About Choudo" or focused field.
  - Bust 34.5 typed, 700 ms: header "Your size, shop by shop."; Edikted M "Bust 34–35.5", Princess Polly US 4; "Fair confidence, from your measurements."; still typing, so the field keeps focus.
  - Edikted pressed, M pressed: `onChange` gets that worn size once; the row closes; its label is "Edikted, M, Bust 34–35.5, fits just right"; Bust shows an estimate of 35; one announcement, equal to `announcement(…)`; one light haptic.
  - "Bottoms" pressed after that: header "Bottoms need your waist or hips.", Edikted open with "Your bottoms size".
  - 34.5 typed and Alo Yoga pressed at once: the bust is saved and Alo Yoga is open. 34.5 typed, a finger put down on a pill, 700 ms passing, then the press: the size is recorded.
  - 88 typed in Bust and left: "Bust should be 24–71 in." and "Use cm". Pressing it: units go to metric and the bust is 88 cm.
  - A 667-high window: rows are 52 high; 852: 60.
- [ ] **Step 2:** run → fail.
- [ ] **Step 3: Implement** to pictures 1–7. A `ScrollView` in a `KeypadHost`, with `keyboardShouldPersistTaps="handled"`, `keyboardDismissMode="on-drag"` and `automaticallyAdjustKeyboardInsets`. Padding 24; headline Bodoni 35/38 with room for two lines always. The three fields stack at `fontScale >= 1.6`. Sizes fade in over 180 ms (none with Reduce Motion). An opened row scrolls by the least that shows all its pills, clear of the tab bar. After a pick, `AccessibilityInfo.setAccessibilityFocus` on that row. The tag here is the size alone, on peach, with no note.
- [ ] **Step 4:** `npm run check` passes. Commit `feat(mobile): Your size, shop by shop`.

### Task 6: Height and weight, and men's clothes

**Files:** create `screens/your-size/height-page.tsx`, `mens-form.tsx`, `body-extras.tsx` + tests.

**Interfaces — Consumes:** Task 3. **Produces:**
```ts
export function HeightPage(props: { record: BodyRecord; units: UnitSystem; adding: boolean; onChange: (record: BodyRecord) => void; onUnitsChange; onDone: () => void; onMens: () => void; extras: BodyExtrasProps })
export function MensForm(props: { record: BodyRecord; saved: boolean; units: UnitSystem; onSave: (record: BodyRecord) => void; onUnitsChange; onWomens: (record: BodyRecord) => void; extras: BodyExtrasProps })
export interface BodyExtrasProps { reference: { line: string; isSet: boolean; onChange: () => void; onRemove: () => void }; onAbout: () => void; testMode?: { on: boolean; onChange: (on: boolean) => void } }
```
Ports of the website's three files, without its "Back" link: the iPhone's back button does that.

- [ ] **Step 1: Failing tests**
  - `adding: false`: header "Use your height and weight.", Feet focused, no bra size, inseam or extras; "See my sizes" absent until 5, 5 and 143 are typed. `adding: true`: header "Add height, weight or bra size.", nothing focused, bra size with US / UK, inseam, "Your fit reference", "About Choudo".
  - A good height alone reaches `onChange`; 9 feet never does; an emptied field counts when the page unmounts (she swiped back).
  - "See my sizes" with a wrong number: the error shows, `onDone` isn't called.
  - Men's: Save without a weight says "Enter your height and weight to continue." and calls nothing; with 5, 10, 165, `onSave` gets `bodyType: 'mens'`. With `saved: true`, a changed chest is saved as typed; "Saved on this device." shows while nothing waits, else "Stays on this device."
  - "Shop women's clothes" keeps the numbers and any worn sizes.
  - The Test mode switch is absent without `testMode`.
- [ ] **Step 2:** run → fail. **Step 3:** implement to pictures 8–10. **Step 4:** `npm run check` passes. Commit `feat(mobile): height, weight and the men's form`.

### Task 7: Check and the item page ask

**Files:** modify `screens/check/index.tsx`, `body-chart-card.tsx`, `result-card.tsx`, `screens/item/index.tsx`, `item/brand-fit.tsx`, routes `(tabs)/check.tsx`, `item/[id].tsx`, and their tests.

**Interfaces — Consumes:** Tasks 1, 3, 4. **Produces:** `CheckScreen` and `ItemPage` take `model: BodyModel | null`, `record: BodyRecord`, `onRecordChange: (record: BodyRecord) => void`. `BrandFit` gains `headline?: string | null`, in place of the chart's own.

- [ ] **Step 1: Failing tests**
  - An Edikted dress link with only a top given: `AskMissing`'s question, "Open at Edikted" still there, no tag and no trust line. Answering shows the size on the same card. The same on a brand item's page.
  - A Uniqlo result without a model: photo, name, price, `AskHeight`; no size tabs, "Try it on" or fit answer; "Open at Uniqlo" works. After the height: tabs, on the suggested size.
  - A drawn garment's page without a model: photo, name and the question. After the height: the suggested size selected, not the first. Saving before that stores `sizeShown: ''`, as the website does.
  - An Oh Polly top link with an Edikted top M: "You’re an S, or a 4 if it’s sold in numbers."
  - The Check route draws with only a worn size stored, and `item/[id]` leaves only for an unknown id.
- [ ] **Step 2:** run → fail. **Step 3:** implement: result and item contents that need a model become inner components mounted once there is one, so `useState` starts on the suggested size. Pass `bothSystems(chart.brand, link.handle, kind, shop)` only when the link matched no catalogue piece. Both screens get a `KeypadHost`.
- [ ] **Step 4:** `npm run check` passes. Commit `feat(mobile): Check and item pages ask for what they need`.

### Task 8: For you, Saved, folders, the Fitting room and Fit details ask

**Files:** modify `screens/for-you/{index,grid,deck}.tsx`, `screens/closet/{index,liked,outfits}.tsx`, `screens/folder/index.tsx`, `screens/fitting-room/index.tsx`, `screens/fit-details/index.tsx`, routes `(tabs)/discover`, `(tabs)/closet`, `folder/[id]`, `fitting-room`, `fit-details`, `save-outfit`, `share-outfit`, and their tests.

**Interfaces — Produces:** each of those screens takes `model: BodyModel | null`, `record`, `onRecordChange`; `ForYou` drops `body`; `FittingRoom`'s `body` becomes `BodyInput | null` (only the fit-test panel needs it). `useOddsQueue` and `usePrefetchOdds` are given nothing to do without a model.

- [ ] **Step 1: Failing tests**, each with only an Edikted top M stored
  - For you: the question once, above the pieces, in Grid and in Swipe; not there when every piece in the feed is from the six shops. Garments show no tag, line or trust; Edikted pieces show M. The top line reads "Sized from Edikted". Answering fills the garments in without rebuilding the feed or moving the scroll.
  - Saved: the question above Liked (only when a garment is liked); on Outfits, once above the list when there are any, with no figures; names, Open, Folders and Delete stay, while Share and the "Save it as" form wait for a height. A folder screen with anything in it: once at the top, with no figures.
  - Fitting room: the units switch, the way back, "Your size" and the question; no carousel, sizes or Save outfit. After the height, the mannequin.
  - Fit details opened with no `size`: the question; after the height, `defaultSize(model, garment, preference)` is picked. An unknown garment still closes it.
  - Save outfit and Share outfit, opened directly without a model: they close.
  - Test mode with a model but no weight typed: `AskHeight` with `'height-and-weight'` where the panel goes.
- [ ] **Step 2:** run → fail.
- [ ] **Step 3: Implement.** The Fitting room splits as the website's does: a frame with the bar and the question, and a `Room` mounted once there's a model. Its "Edit body" button is renamed "Your size" (picture 14). `fit-details` works out its own starting size when the link has none; the folder screen stops sending one without a model. In Swipe the question sits under the header and the card keeps its height: the page scrolls. Every one of these screens gets a `KeypadHost`.
- [ ] **Step 4:** `npm run check` passes. Commit `feat(mobile): every other screen asks for a height in place`.

### Task 9: The way in

**Files:** create `hooks/use-started.tsx`, `app/height.tsx`, `app/mens.tsx` + `tests/opening-route.test.tsx`; modify `app/_layout.tsx`, `app/index.tsx`, `app/(tabs)/_layout.tsx`, `(tabs)/your-size.tsx`, the other tab and pushed routes (one line each), `fit-reference.tsx`, `screens/dev/mannequin-lab.tsx`; update `gate`, `index-route`, `tabs-layout`, `root-layout`, `tab-smoke`, `fit-reference-route` tests. Delete `app/body.tsx`, `screens/body/`, `hooks/use-body.ts`, `tests/body-route.test.tsx`, `NumberField`'s `variant="line"` and `estimateNote`, `HangTag`'s `intro` scale, and in core whatever only they used (`BODY_COPY`, `girthHeading`, `GIRTH_NOTE`, `moreMeasurementsLabel`, `estimateNote`, `overrideHint`, `formToInput`): check each with a search first, and leave any that has another user.

**Interfaces — Produces:**
```tsx
export function StartedProvider({ children })  // in the root layout; true once hasSizes(record) has been true since launch
export function useStarted(): boolean
export function useWayIn(): ReactElement | null // <Redirect href="/your-size" /> before there are sizes, else null
```

- [ ] **Step 1: Failing tests** (the real routes, `renderRouter`)
  - Nothing stored, `/`: `/your-size`, first look, `NativeTabs` has `hidden: true`. The same for `/check`, `/item/edikted:1`, `/folder/x`, `/fitting-room` and for a damaged record. An old `/body` address: `/your-size`.
  - Two taps on the first look: the tab bar shows, the path is still `/your-size`, and Your size wasn't mounted again.
  - A stored `{ heightCm: 165, weightKg: 59, bodyType: 'womens' }`, `/`: For you with brand products, Your size in a store build; never `/check`. A height alone: the first look.
  - A men's body stored: the tab is the men's form, filled in. A new man: "Use height and weight" → "Shop men's clothes" → Save → `/your-size` with the tab bar.
  - Everything cleared after sizes: the tab bar stays and For you still opens. After `forgetThisLaunch()` and a fresh render: the first look.
  - On Your size with Edikted open, the record gets a height from another screen and units go to cm: the fields read the new values, no shop is open, and nothing is written. A number typed and the tab left before the pause: it's saved.
  - The first visit shows no "About Choudo" under the sizes; the next launch does.
- [ ] **Step 2:** run → fail.
- [ ] **Step 3: Implement.**
  - `(tabs)/_layout`: `<NativeTabs hidden={!started}>`, no redirect.
  - Every tab but Your size, and `item`, `folder`, `fitting-room`, `fit-details`, `save-outfit`, `share-outfit`, `folder-picker` and `fit-reference`, begin with `useWayIn()`. A tab that isn't focused doesn't redirect (Expo's `Redirect` waits for focus), so tabs mounted in the background are safe.
  - `index`: no sizes → `/your-size`; else `/discover` with brand products, `/your-size` without.
  - `your-size`: `MensForm` for a men's record, else `YourSize`. A `key` goes up when the record or units change by anything but this screen's own save; `lastKind` is kept in the route. On blur (`useFocusEffect` cleanup) it calls `saveWaiting()` and puts the pad away.
  - `height` and `mens` are pushed with a native header, no title, back title "Your size". "Shop men's clothes" replaces `height` with `mens`; its first Save and "Shop women's clothes" go back.
- [ ] **Step 4:** `npm run check` passes. Commit `feat(mobile): the app opens on Your size`.

### Task 10: Words, notes and a real iPhone

**Files:** modify `app/about.tsx` + test, `docs/app-store-release.md` (section 6), `CLAUDE.md`.

- [ ] **Step 1:** About, failing test first: the first paragraph has no "height and weight". New text: "Choudo shows your size at each shop before you buy. Type a measurement, or tap a size you already wear, and it compares that with each shop's own size chart." The rest stays.
- [ ] **Step 2:** The App Store section: the description starts from the same sentences, and the screenshots are Your size, For you, Check a link and the Fitting room.
- [ ] **Step 3:** `CLAUDE.md`: the phone lines under "No face, no photo, no camera", the `mobile/` layout (`body.tsx`, `use-body`, `use-wardrobe`, `screens/body`, `(tabs)`), the Oh Polly line ("the phone gives the number alone"), "Your size (website; the phone keeps its own form)", and the places where asking in place is said to be website only.
- [ ] **Step 4:** Run `ux-audit` over the new screens and fix what it finds.
- [ ] **Step 5: On Ryo's iPhone** (Expo Go), and note each result in the PR, including any not tried:
  - the first look fits; on a small iPhone or simulator too
  - the tab bar arrives without a jump and what was typed stays
  - the bar rides with the pad; the first tap on a shop with the pad up works
  - VoiceOver: field names, one announcement per answer, focus back on the row
  - the largest text size: nothing cut off
  - updating over today's version with details, likes and outfits saved: all there, no opening
- [ ] **Step 6:** `npm run check`, and `npx expo-doctor` from `mobile/`, pass. Commit `docs: the phone opens on Your size`.

## Landing it

One branch, one PR, after Task 10. Merging doesn't reach any phone: that takes a new TestFlight build. Merging does redeploy the website, so its tests and `dist:check` matter here too (Task 4 moves four helpers it uses).
