# Choudo — CLAUDE.md

Choudo is a virtual clothing try-on app. Users browse shirts and pants and see how each
**size** would actually fit a mannequin scaled to their body. The core
promise is **true-to-size fit**: compare a garment's real measurements (from the brand's
size chart) to the user's body, zone by zone, and report the difference in cm.

Team of two: Ryo (data + fit engine), Derek (interface). Keep code readable; prefer small,
well-named modules over clever ones.

## Hard constraints (v1)
- **Guest only.** No accounts, no login, no backend user data. Anything stored stays on
  the device (`localStorage` on the web, the phone's key-value store in `mobile/`).
- **Analytics = GoatCounter, web production build only** (site code `choudo`, no cookies).
  It counts page views (with the URL's query, so `?utm_campaign=…&utm_source=…` links show
  up) and fixed events, each once per session: `fitting-room-opened`,
  `fit-details-opened`, `discover-opened`, `check-opened`, `closet-opened`, `garment-saved`, `link-checked`,
  `link-unsupported`, `body-chart-checked`, `waitlist-opened`, `fit-followup-opened`, `brand-shop-opened`, `item-opened`, `for-less-opened`,
  `sizes-shown`, `worn-size-added`, `measurement-typed`, and `unsupported-<shop>` for a
  link it can't read, the shop a key from core's fixed list (`domain/links/shopKey.ts`; `zara`,
  `uniqlo-other`, else `other`). Nothing personal is ever sent: no body numbers, sizes, shops she named, garment names,
  links, hosts or stored data. Only `ui/analytics.ts`
  talks to GoatCounter; never rewrite the page URL before its first count. `mobile/` has none.
- **Product links (phone and website).** The Check tab reads Uniqlo US's public size-chart and
  product JSON, or Zara US's search and size guide, for a pasted link (`domain/links/`). Only the
  product code (Zara: the link's number and the colour's id) goes out, never
  the body. Fetched garments live on the device (`choudo.fetched.v1`) and **never enter
  seed.json**. Brand photos are never warped onto the mannequin: Check thumbnails stay
  thumbnails, while For you's brand cards (on the phone, its feed, Explore and Saved: cropped to fill) show the photo as it is.
  The phone asks the brand directly (Zara: through the fetch service only when Zara answers 403 / 429);
  the website asks the fetch service in `worker/` (neither brand sends a CORS header) and shows photos
  only from `image.uniqlo.com` and `static.zara.net` (`app/src/links/`). **The website reads Zara only
  with `ZARA_ON_WEB`** (`app/src/links/service.ts`, off: Zara's bot protection answers the deployed
  service 403, smoke test 28 Nov 2026); off, any zara.com link says "Zara links work in Choudo's iPhone
  app" (`app-only`) and nothing is asked. Turn it on only when the smoke test says "Zara answered".
- **Body-chart mode (website and phone).** A product link from Princess Polly US (`us.princesspolly.com`), Edikted,
  Alo Yoga, Oh Polly US (`us.ohpolly.com`) or White Fox gets a size from the brand's body chart
  (`domain/links/bodyCharts.ts`, copied as published in the unit printed (`unit: 'in' | 'cm'`; cm charts stay cm),
  with `sourceUrl` and `checkedOn`; never guess a number), not the fit engine. A brand may have more than one chart
  (Princess Polly's US sizes and its letters; Oh Polly's numeric and alpha): its main chart (`key === brand`) carries
  its hosts, and pasted links are read by it, except that the website answers an Oh Polly link from the letters chart
  and names her number size beside it (`bothSystems`, as the phone does); a catalogue product picks its chart by its size option and labels
  (`readBrandProduct`). `parseBodyChartLink` (kept apart from `parseProductLink`; both Check flows call it first, and
  `BodyChartCard` / the phone's `body-chart-card.tsx` show the answer, by the matched catalogue product's chart when
  `catalogueMatch` finds it by brand and handle),
  `pieceKindOf` (top / dress / bottoms from the handle's or collection's words, else ask),
  `chartAnswer` (`domain/sizes/`: the size she wears at that shop, else each measurement's size, the largest wins, only sizes
  the piece is sold in; or `missing`, what to ask her for). An estimated waist is never used (ours is at the navel).
  Nothing is fetched; confidence is at most fair (`sizeTrust.ts`; rough from height and
  weight or a dress size alone, when two shops disagree, or for a men's body).
  **Every chart is the brand's women's one** (`sizing`), so `pieceSizingOf` first says whose sizes the piece comes in:
  a men's piece gets no size (`bodyChartRefusal`), and when the link doesn't say, the card asks Women's / Men's (a piece the
  catalogue has counts as women's). The website keeps the answer in `useLinkCheck`, since Your size takes the card's place
  there. Only Alo sells both: a style code `m1204r-` is men's (even in a handle ending `-womens`: the men's piece listed
  again), then the word mens / womens in the handle, then a code `w2791r-` is women's, then the word in the collection;
  `u4061p-` is unisex, so ask. The other brands count as women's unless the link says men's (White Fox tags a few pieces
  `mens` with nothing in the link: those still get a size); a new brand that sells men's needs its own rule there.
  A men's body keeps its size on a women's piece, said to be by the "women's chart" and only a rough guess
  (`bodyChartHeadline`, `bodyChartTrust`) on Check and the item page. Elsewhere there's less room: the website's Saved names the chart,
  For you's one line may be a note instead (sold out, may be loose), and the "L for you" tiles and the phone's wall give only the size.
- **Brand feed (website only for now).** For you mixes in real products from the body-chart brands, each with
  your size by that brand's chart (`chartAnswer`; never the fit engine, never the mannequin, never seed.json).
  They are a static file, `domain/links/brandProducts.generated.json`, written by `npm run catalogue:sync`
  (`app/scripts/brand-catalogue.mjs`, one store per brand: run by hand on a developer's machine and committed, or
  weekly by `.github/workflows/catalogue-sync.yml`, which opens a PR and never commits to main; never by the site,
  the phone or `worker/`; a store that refuses keeps its previous products). `readBrandProduct` drops whatever
  the brand's charts can't size: labels no chart has, one size, sold out, accessories, and (`skipped`) clothes whose
  handle `pieceSizingOf` doesn't call women's (Alo's `m…-womens` and `u…`) and what `BRAND_SKIPS` names (men's, unisex,
  swim, intimates, cup-sized). A core test checks that no such handle is in the committed file.
  **`BRAND_FEED_ON_WEB`** (`app/src/links/service.ts`, off until affiliate approval) gates the public site: `npm run dev`
  shows them; the public build leaves them out entirely until `BRAND_FEED_ON_WEB`. `dist:check` fails if products ship while it's off. `outboundUrl(product)` is
  the only place an outgoing product link is built (affiliate links go there). Brand photos are shown as they are
  on cards, never warped, and only from `BRAND_IMAGE_HOSTS`. No request carries a body number, size, like or id.
- **The fetch service (`worker/`, Cloudflare Worker "choudo-fetch") is not a general proxy.**
  It answers only `GET /uniqlo/<code>/size-chart | details`, `/zara/<8 digits>/search` and
  `/zara/<6–12 digits>/size-guide`, and only ever calls the addresses core's `uniqloUrls()` and
  `zaraUrls` build (`domain/links/urls.ts`, `zaraUrls.ts`, both import nothing). Never add a route that
  takes a URL, forwards the visitor's headers, cookies or IP, or follows a redirect. It logs nothing.
- **No face, no photo, no camera.** Body input = body type plus any of: chest (full bust) / waist / hips / inseam,
  height, weight and, for a women's body, the sizes she wears at the body-chart shops and a bra size. None
  is required of a woman; a man gives height and weight.
  The follow-up form's link leaves the size out at a shop whose size she told us (`BodyChartCard`).
- **No AR, body scanning, or photo avatars yet.** Keep the mannequin behind one component
  so a 3D/SMPL renderer can replace it later — but don't build it.
- **Body proportions come only from the fit engine; drawing is a skin on top.** Any mannequin
  style changes the surface, never the body. Full wording in `docs/parked-ideas.md`.

## Stack
- React + TypeScript + Vite (web app, mobile-first), in `app/`.
- Vitest for unit tests (`*.test.ts` next to the code they test); component tests are `*.test.tsx`
  with `// @vitest-environment jsdom` + Testing Library (`ui/test/dom.ts` fills jsdom gaps).
- Mannequin is a 2D parametric SVG — no Three.js until a real body model is worth it.
- No state library, no UI kit. Plain React state, a small `localStorage` hook, plain CSS.
- Native iPhone app (being built, spec `docs/superpowers/specs/2026-11-23-native-iphone-app-design.md`):
  Expo SDK 58 + Expo Router in `mobile/`, Jest (`jest-expo`) + React Native Testing Library.
  The whole workspace uses one React, pinned exactly to SDK 58's (`19.3.0` in `app/` and `mobile/`):
  bump both together, with `npx expo install` for Expo packages.

## Layout
```
package.json     npm workspace root: packages/core + app + mobile + worker. `npm install` and `npm run check` run here.
packages/core/   @choudo/core, shared by the web app and the native app. TypeScript source,
                 no build step; import as @choudo/core/domain/<path> or @choudo/core/ui-logic/<path>.
                 Never imports React, the DOM or app/ (its tsconfig has no DOM lib).
  domain/        the engine: pure TypeScript, never imports from ui-logic/
    units.ts     cm/in, kg/lb conversion. Everything internal is cm and kg.
    body/        estimateBody(input) -> BodyModel (men's power law for the torso; women's ANSUR II regressions;
                 both sexes' leg keys ANSUR II regressions),
                 braSize.ts (parse "34DD", US/UK cups, bust estimate)
    garments/    types.ts (schema), seed.json, normalize.ts (printed -> cm + provenance),
                 categories.ts (type -> template: tee | shirt | knit | pants | shorts | skirt | jacket | dress | leggings; CategorySpec data rules, weightOf),
                 chart.ts (per-measurement girth method, stretch, definitions),
                 validate.ts (structure), verify.ts + verifyRules.ts (stage-5 checks),
                 grade.ts (confidence grade), report.ts (npm run data:check text),
                 catalogue.ts (garments for a body type: its sizing + unisex, or all; publicGarments:
                 placeholder rows only with includeSamples, i.e. development or Test mode; categoriesIn)
    fit/         fitGarment(body, garment, size) -> per-zone fit results (rules.ts thresholds),
                 zones.ts (TemplateZones: each template's zones, rules, needed definitions),
                 pants.ts (bandHeight, girthAtHeight: where a waistband sits; the drawing reads it too),
                 shorts.ts (crotchToKneeCm), skirt.ts (band / hip-point / hem heights, legGirthAt,
                 strideGirthCm; the drawing reads them too),
                 tops.ts (length / sleeve body targets per definition, centre back included, HPS height; the drawing reads it too),
                 dress.ts (seam / hem heights, HPS to knee; the drawing reads them too),
                 leggings.ts (crotchToAnkleCm, leggingsHemHeight; the drawing reads it too),
                 layers.ts (what a top under a jacket adds: layerAllowanceCm, layerGrowCm; the drawing reads it too),
                 outfit.ts (fitOutfit: top, bottom or dress bare, the jacket over the top or dress, layer notes),
                 golden.test.ts + __golden__/ (byte-for-byte snapshot of every garment's fit and odds)
                 preference.ts (anchor tee / fit style -> personal verdict), sampleFit.ts
                 (seeded odds, recommendSize, measurementHint), uncertainty.ts (every spread),
                 random.ts, fitTestCsv.ts + fitTestReport.ts (npm run fit:report)
    links/       urls.ts (uniqloUrls: the size-chart and details addresses, UNIQLO_PRODUCT_CODE; imports
                 nothing, so the fetch service bundles it alone), parse.ts (parseProductLink: the first link in pasted text → Uniqlo US product code
                 + colour, a Zara US link (`/us/<lang>/<slug>-p<8 digits>.html`, `?v1=` colour) → ZaraLink, or unknown
                 with its host and why (`uniqlo` / `zara`: other region / not a product page); linkBrand),
                 uniqlo.ts (uniqloUrls: the size-chart and product-details requests; uniqloToSeedGarment:
                 the responses → a tee / long-sleeve tee seed row, cm, chest flat, length and sleeve from the
                 centre back, tier B, drawn in the link's colour (display code, else the first) with the
                 tags' sleeve and neckline, plus price, every colour with its photo, the cut in words and
                 the cleaned link as FetchedProduct; the older products?productIds= JSON still reads;
                 a details 404 "nok" code 25 is a missing product; readyFetchedGarment: validateSeed +
                 normalizeGarment, null when it fails), colors.ts (colorHex: colour name → drawing hex,
                 COLOR_BASES + DARK / LIGHT mixes, unknown → FETCHED_COLOR), cut.ts (uniqloCut: tags →
                 sleeve (other sleeves drawn short and named), neckline (tag, else the name), fit and the
                 tags in words; **the fit tag is shown, not sized by**: link garments stay fitIntent
                 "regular" because the engine aims an oversized design at more room, a size up on the
                 same chart; cutFromName: the name's sleeve / neckline, any brand), names.ts (titleCase),
                 brandProducts.ts (BrandProduct, readBrandProduct (a brand's charts in turn) / readShopifyProduct (one chart) /
                 fromShopifyProduct, productReading (did the reader understand it: the health check's), BRAND_SKIPS, outboundUrl),
                 zaraUrls.ts (zaraUrls.search / sizeGuide, store 11719, ZARA_SEO_ID, ZARA_PRODUCT_ID; imports
                 nothing), zara.ts (Zara: the link's 8-digit number isn't the guide's id, so zaraProduct reads the
                 fuzzy search's results whose seoProductId matches (none = isMissingZara), each colour with Zara's
                 hex and its own result's photo at w=750; zaraSizeGuideId: the link's ?v1= colour, else the first
                 result's; zaraToSeedGarment: the guide by tableTitle (CHEST flat only if it says "side to side",
                 FRONT LENGTH hps, SLEEVE LENGTH shoulder_to_cuff, BACK WIDTH shoulder), familyName T-SHIRT / TOP /
                 BODYSUIT / POLO only, sleeve from the name else the numbers (≥ 45 cm long, < 30 short, between
                 short + "Mid-length"), same FetchedProduct as Uniqlo; isMissingZaraGuide: Zara's no-guide 404),
                 __fixtures__/ (real Uniqlo and Zara responses; the Uniqlo details one byte for byte). No fetch, no React.
    sizes/       what she told us → her size at each shop. record.ts (BodyRecord: any detail may be missing; WornSize = shop,
                 kind, label, fit, kept as she gave it; SHOP_ORDER, pageChart (Oh Polly's letters), usableWorn, tellSize,
                 forgetSize, fullBody: the body the fit engine needs, or null without both height and weight), shopBody.ts (bust / waist / hips, each from its best source:
                 tape → sizes she wears → bra size → height + weight; worn sizes count 80 % when height + weight are there,
                 never for the waist; `apart`: two shops over 10 cm apart), shopSize.ts (chartAnswer, missingNeed,
                 decidingPart: a waist decides only when typed; shopSize: a row on Your size), bodyModel.ts (bodyModel: the
                 fit engine's body, or null; modelNeeds: the height, or height and weight, to ask for)
  ui-logic/      the UI's pure helpers, kept at their app/src/ui sub-paths
    screens/     yourSize.ts (the website's Your size: which kind and shop are on show, what a tap or a number does, its headline and
                 rows; askMissing, hasSizes), myShops.ts (the phone's: openingStage, starterShops, railTag, railHeadline, restsOn), recordForm.ts (a BodyRecord ↔ form text, one field at a time: withField; inUnits:
                 other units read from the record, so no number drifts), bodyForm.ts, bodyText.ts (what the body fields are called; the
                 web takes its field labels), bodyFieldErrors.ts (per-field checks shown on blur), bodyPreview.ts (a typical body
                 until height + weight are valid; the phone's mannequin lab), anchorForm.ts
    components/  Mannequin/ (geometry.ts, topShape.ts, templates/pants.ts + skirt.ts + jacket.ts + dress.ts + leggings.ts,
                 photoWarp.ts, view.ts: Front/Back is a drawing option only — same body, same fit, same pins;
                 heads.ts: cloud / peach / bunny head layout), Stamp/stampGlyphs.ts (generated by
                 app/scripts/stamp-glyphs.mjs), sizeRow.ts, garmentThumb.ts (picks a card photo)
    state/       stored.ts (keys + guards), persist.ts (readStored / writeStored on any StorageLike), outfit.ts, feed.ts (likes/passes, feed order), herFeed.ts (the phone's feed: herFeed, which
                 pieces and in what order; sawPiece), explore.ts (the phone's Explore: wallPieces, and the words with their rules: hasWord, wordsFor), closet.ts
                 (folders, saved outfits; shownLikes / showsOutfit / shownFolderItems skip what the catalogue hides), odds.ts (cached sampleFit), fitTests.ts (Test mode records + CSV),
                 measured.ts (Test mode: a hand-measured garment as a checked seed row, measuredFields per type),
                 stampSeen.ts (which stamps have dropped this session; sessionStorage), migrate.ts,
                 fetched.ts (the fetched list: addFetched max 30 newest first, 7-day isFresh, readyFetched
                 drops rows that fail the seed checks; withColor / replaceFetched: a colour chip's choice,
                 stored with the entry; addUnsupportedHost max 50),
                 savedProducts.ts (copies of saved brand products: keepSavedProducts, unlistedProducts)
    itemText.ts  the item page: a sentence for every size (brandSizeLine), where you fall on the sizes (tapeMarks),
                 whether another piece may fit better (needsBetterFit)
    forLessText.ts "Similar for less": its heading, "save $17", and the note with the oldest price date shown
                 (withCheckedOn puts each brand's date on its products when the page loads the list)
    plateText.ts the words under a piece in the phone's feed (plateText)
    wall.ts      how photos fill the phone's wall, seven to a block: wallBlocks, and the heights it's drawn with (photoHeight, blockHeight)
    brandText.ts what a brand product's card says (brandAnswer: the Check tab's sentences; priceText, shopAtText)
    checkText.ts the Check tab's wording and its blameless error lines (linkError, canRetry), brand-aware:
                 checkErrorText(error, brand, reads) (`network` = her connection; `blocked` = the brand or the
                 fetch service answered an error status, "isn’t answering Choudo right now"), brandText(brand) (loading, Open at, photo credit), productBrand;
                 `reads: { zara: false }` (the website without Zara): checkFieldText / linkError / checkErrorText
                 name Uniqlo only and every zara.com link is `app-only` (no Retry)
    fitText.ts   all user-facing fit wording (and isJustRight: when the ちょうど stamp shows), incl.
                 reliabilityText / reliabilityAction and whyLine ("M gives you 8 cm of room at the
                 chest; L gives 14 cm.", DECIDING_ZONE per template); catalogueText.ts;
    sizeTrust.ts how sure a body-chart size is and what it rests on (sizeTrust; ownSizeTrust: the size she wears there), at most fair
    reliability.ts  reliability(fit, garment, { hasFitReference }) -> good | fair | rough + reason
                 (RELIABILITY_RULES: a first guess until the fit test);
                 closetText.ts (outfitLine, shared by the web Closet and the phone's)
app/src/
  links/         brandFeed.ts (BRAND_PRODUCTS: the brand products the page may show), and the website's Check flow (the phone's src/links/): service.ts (FETCH_SERVICE, the worker's
                 address, UNIQLO_IMAGE_HOST, ZARA_IMAGE_HOST, ZARA_ON_WEB; imports nothing, dist:check reads it), request.ts
                 (get with timeout, one retry), fetchZara.ts (search then guide through <service>/zara/…; a guide
                 404 is no-sizes), fetchUniqlo.ts
                 (fetchUniqlo / checkUniqloLink as the phone's, but to <service>/uniqlo/<code>/size-chart |
                 details; VITE_FETCH_BASE overrides the address in dev, e.g. `npx wrangler dev`'s :8787;
                 uniqloPhoto / productPhoto: an https image.uniqlo.com or static.zara.net URL or null),
                 useLinkCheck.ts (parse, dispatch by brand, fetch, store;
                 the stored lists come from App, which keeps them and builds the one ready list)
  ui/            React (app icons and favicon: app/public/, made by npm run icons)
    screens/     Check + check/ (ResultCard: Uniqlo and Zara; BodyChartCard + BetterFits: the body-chart brands),
                 YourSize (where a first visit opens: bust / waist / hips and the six shops), HeightPage (height, weight, then bra
                 size and inseam), MensForm (Your size for men) + yourSize/ (ShopRow, GirthFields, BodyFields, BodyExtras: fit
                 reference, About, Test mode; useBodyForm: a form's text and the record it makes, useGirths, useTypedGirths:
                 when a typed girth is saved), AnchorScreen (fit reference), FittingRoom (browse + size + fit),
                 FitTestPanel (Test mode), measured/ (Test mode: MeasuredPanel, MeasuredSheet, measuredForm.ts),
                 ForYou (the feed grid; the phone's drawings, grid.tsx, are its twin), ItemPage (one piece, size by size), Closet + closet/ (Liked, Folders, Outfits tabs)
    components/  Mannequin/ (Mannequin.tsx: the SVG; MascotHead.tsx: the fit-reactive face, a skin laid out
                 from g.head; skin.test.tsx checks the body and garments are identical under every head),
                 Stamp/ (the ちょうど seal, useStampDrop), FeedCard + HangTag, SizeTabs, SizeTape,
                 BrandFit (a brand piece's tabs, tape, sentence and trust line: the item page and Check; `brandTrust` is null when a
                 measurement is missing),
                 AskMissing (in place of a brand piece's size: her size at a shop or the measurement it needs), AskHeight ("How tall are
                 you?", where clothes would be fitted),
                 ForLess ("Similar for less" tiles: the item page and Check),
                 FitAnswer ("M fits you", verdict line, why-line in cm, reliability line over the stage),
                 GarmentIcon (card picture: photo or flat drawing),
                 GarmentCarousel, GarmentBadge, SizePicker, FitReadout, FitSheet, Sheet (<dialog>), TabBar, NameForm,
                 AboutSheet (from Your size, its height page and men's form, and the Closet header),
                 ConfirmButton, TapeScale, SegmentedControl, NumberInput
    state/       usePersistentState (localStorage), useCloset.ts, useSavedProducts.ts, useBackStack.ts (what's on show, one history entry per opened screen; every
                 move leaves the field first, so a waiting number is saved; startOver: Forward can't bring the closed screens back),
                 useScreenScroll.ts (each screen starts at its top, on its title when the button used is gone; Back from an item page
                 returns to the tile that opened it), typing.ts (when a typed number counts: usePause, 700 ms, never under a press;
                 useAfterPress, numberText, leaveField)
    motion.ts    the figure's hop when the stamp lands (translate only)
    focus.ts     refocus after a remount without a tap-drawn ring (`[data-pointer-focus]`)
    analytics.ts track(event): the fixed GoatCounter events, once per session; a no-op without it
    styles.css   design tokens (colours, type scale; rules: .ux-profile.md; the phone has its own colours, mobile/src/theme)
  dev/landmarks/ dev-only landmark picker (/dev/landmarks), tops and pants: suggest.ts (landmarks
                 from the outline), seedWrite.ts (writes one "image" into seed.json), pickerModel.ts
                 (a kit per template: place order, labels, diagram)
mobile/        @choudo/mobile, the Expo app (iPhone; portrait, dark plum, bundle id com.choudo.app)
  app.json + app.config.ts  the app's config (name, bundle id, version 1.0.0, iPhone portrait, `userInterfaceStyle` dark,
                 icon and splash from npm run icons, ITSAppUsesNonExemptEncryption false, a privacy manifest:
                 no tracking, no data collected); app.config.ts adds `extra.appVariant` from APP_VARIANT
                 ('production' unless eas.json's preview profile says 'preview')
  eas.json       EAS Build profiles: development (dev client), preview (internal, Test mode on),
                 production (autoIncrement); release steps in docs/app-store-release.md
  assets/        images/ (icon.png 1024 px RGB no alpha, splash-icon.png, favicon, Android layers: all
                 written by app/'s npm run icons), fonts/ (Bodoni Moda 500/600/700 and Hanken Grotesk 500–800, Latin
                 subsets from npm run fonts, OFL-*.txt; src/tests/font-coverage.test.ts checks every character the
                 copy draws is in them)
  src/app/       routes only (Expo Router): _layout.tsx (root Stack in a GestureHandlerRootView: runs
                 migrations, loads the fonts from assets/fonts, holds the splash), (tabs)/ (NativeTabs: For you (discover), Check a link, Saved (closet), Your size
                 (your-size: by stage, below, or the men's form once it's saved); the bar is hidden until there are sizes, then stays till
                 the app is next opened (`useStarted`); **For you is hidden while `useBrandProducts()` is empty** (a store build, for now):
                 a hidden tab is never drawn, so a link to `/discover` goes to the layout's `anchor`, Your size, and nothing may link
                 there without checking the same value; each tab's `contentStyle` is plum, or it flashes light; For you's takes no system insets
                 (`disableAutomaticContentInsets`), as a slide is exactly the window), index.tsx (`/`: Your size before there are sizes, else For you when there are
                 brand products, else Your size; never Check a link), height.tsx and mens.tsx (pushed over Your size), shops.tsx (pushed, `?kind=`: Your shops, add or remove), shop/[key].tsx (form
                 sheet `?kind=`: what she wears at one shop, and Remove from your shops; an unknown shop closes it, as men's clothes do), why/[id].tsx (form sheet over the feed: why this size; a piece under
                 "Also fits you" goes back to the feed on it, `/discover?piece=<id>`, and is never stacked), body.tsx (an old
                 address: redirects to Your size), fit-reference.tsx (from the height page or the men's form), about.tsx (form sheet),
                 Every other screen begins with `useWayIn()` (no sizes yet: Your size) and draws without a height, asking for it in
                 place (`AskHeight`); only Save outfit and Share outfit close without a figure.
                 A screen that sends her to a tab draws `<ToTab>`, never `<Redirect>`: that stacks a second set of tabs
                 when a link opens while the app is running.
                 fit-details.tsx (form sheet `?garmentId=&size=&from=fitting|browse`: from the Fitting
                 room "Done" / "Wear M", a worn jacket fitted over the top under it; from browsing "Try M
                 in the fitting room"; an unknown id closes it), save-outfit.tsx (form sheet: saves the
                 resolved outfit under a name or the next "Outfit N"), folder-picker.tsx (form sheet
                 `?kind=garment|outfit&id=&title=`: a checkbox per folder, New folder; closes itself when the
                 item is no longer liked or saved), folder/[id].tsx (pushed, the folder's name as the title,
                 Rename and Delete in the header, native back; a folder that's gone goes back),
                 share-outfit.tsx (form sheet `?id=`: the share card, then captureRef 1080 × 1350 PNG and
                 expo-sharing's sheet; a cancel says nothing, no sharing says so),
                 dev/mannequin.tsx (the mannequin lab; redirects to /fitting-room unless __DEV__, so never in a store
                 build; the Fitting room shows its button in development only).
                 (tabs)/check.tsx is the Check tab (paste a Uniqlo US or Zara US link,
                 useLinkCheck; "Try it on" wears it and pushes /fitting-room; "Open at Uniqlo / Zara" in
                 expo-web-browser). fitting-room.tsx is the Fitting room, pushed over the tabs (not a tab) with a
                 Back button (back, else home `/`); anything that means it goes to `/fitting-room`. (tabs)/discover.tsx is For you: native tabs all
                 render at launch and stay mounted, so it draws nothing until first opened. It builds her feed then, and a
                 fresh one when it's back on screen with her record, her shops or (after another tab) her saves changed:
                 from the top after another tab, with the piece she asked about still first after a sheet over it.
                 `?piece=<id>` shows that piece once, then leaves the address; a photo tapped in Explore goes the same way, and grows. Pressing the tab again goes from Explore
                 back to the feed. `exploreKey` is Explore's, bumped only by saves changed in another tab. It reads the
                 record, shops, preference, catalogue and closet only (not useWardrobe). Fit details opens `from=browse`.
                 (tabs)/closet.tsx is the Closet, also drawn only once first opened.
  src/storage/   kv.ts (expo-sqlite/kv-store as a StorageLike; runMigrations)
  src/links/     fetch-uniqlo.ts (fetchUniqlo: both requests in parallel, 10 s timeout, one retry on a
                 network error → ok / not-found / network / blocked; checkUniqloLink: the stored copy under
                 7 days old, else Uniqlo's, else (offline or blocked) an older stored copy), fetch-zara.ts
                 (search then guide, from Zara directly; a 403 / 429 tries that request once through the fetch
                 service, FETCH_SERVICE as the website's; checkZaraLink as checkUniqloLink), request.ts,
                 use-link-check.ts (the Check tab's flow: parse, dispatch by brand, fetch, store, the hosts it can't read)
  src/hooks/     use-persistent-state.ts (the web hook's twin on kv), use-record.ts (useRecord: everything she told us, a `BodyRecord`; screens
                 read and write it whole), use-started.tsx (StartedProvider, useStarted, useWayIn), use-my-shops.ts (her shops, known ones only; null until she's asked), use-seen.ts (pieces scrolled past in the feed; not state, or every swipe
                 would draw Explore again behind it),
                 use-app-active.ts (the app is the one on screen), use-units.ts,
                 typing.ts (when a typed number counts: usePause, 700 ms, and useHold, never under a finger), use-body-form.ts,
                 use-typed-girths.ts (a form's text and the record it makes), use-fresh.ts (a form that stays open under other screens
                 starts afresh when the record or units change there), use-body-extras.ts (fit reference, About, Test mode),
                 use-garments.ts (publicGarments with __DEV__ or Test mode on (DEV_TOOLS): the drawings' catalogue; the
                 Fitting room's is the fetched garments first, then this, tagged "From your link"),
                 use-fetched.ts (the fetched list and unsupported hosts; GarmentLookupContext, provided by the root
                 layout and the only place the stored list is readied (readyFetched), so every screen gets the same
                 Garment objects: useFindGarment, useKnownGarments, useReadyFetched. Outfits, likes and fit details
                 can point at a fetched garment; a dropped one isn't found and is skipped, never deleted. Compare
                 garments by id, never by object),
                 use-fit-reference.ts (anchor + fit style together), use-test-mode.ts, use-fit-tests.ts
                 (Test mode's results, the fitTests key), use-head.ts
                 (the mascot head; _layout.tsx provides it through MascotHeadContext), use-closet.ts (the
                 web useCloset), use-outfit.ts, use-catalogue.ts, use-preference.ts (preferenceSpec, memoised),
                 use-wardrobe.ts (the record, its body model or null without a height, units, catalogue, what it shows and the resolved outfit, for the
                 Fitting room and its sheets), use-odds-queue.ts (one garment's odds per setTimeout(0) tick
                 after the first render, cached ones at once: the Closet's tiles fill in rather than freeze),
                 use-leave-if.tsx (a sheet or screen whose item is gone goes back), use-prefetch-odds.ts
                 (the same queue into core's odds cache only, never re-rendering: the Fitting room's garments
                 next in line, paused while it isn't on screen). forgetThisLaunch()
                 (use-persistent-state) lets route tests start from storage alone.
  src/theme/     colors (the plum room), light (the light palette: drawings and the panel under them, never `colors`; contrast.test.ts
                 checks every text pair), type + fonts (Bodoni Moda display, Hanken Grotesk text; font-files.ts is the useFonts map), radius, spacing — sizes from styles.css
  src/components/ themed-text, button (`disabled` = the web's aria-disabled: dimmed, still pressable),
                 number-field (the fit reference's boxed number), line-field (a body number on a line, an estimate marked "est."),
                 keypad (KeypadHost: the Next / Done bar over the number pad, on every screen that has a body field; `useKeypad`),
                 size-pills, ask-missing and ask-height (the website's AskMissing and AskHeight), hang-tag, field-error,
                 tag-shape (the hang tag's shape, the logo's: TagShape, its back with the red c; EmptyTag), wall (Wall: blocks of photos with her size on a small tag, for Explore and Saved;
                 only the blocks near the screen hold photos, and its photos stay in memory so a tapped one can grow), words (Words: the big words over it), segmented (@expo/ui's native segmented control, `hideLabel` keeps the label for VoiceOver
                 only; Jest gets its JS twin, jest.setup.ts), wordmark,
                 Fitting room parts, ports of the web components of the same names: garment-icon (bundled
                 photo via thumbPhotoSrc + photoSource, else the flat drawing), garment-badge, fit-answer,
                 size-picker (radio chips; `row` keeps the pick centred), tape-scale, garment-carousel
                 (snapping FlatList: the card that settles in the middle is selected), fit-readout ("View
                 the chart" in expo-web-browser), name-form, tone.ts (fit tone → colour), hop.ts (useHop:
                 the figure's translate-only hop, none under Reduce Motion), stamp/ (Stamp with Reanimated,
                 no ink-noise filter, onLanded at 55 % for the haptic; useStampDrop),
                 folders-button.tsx ("Add to folder" / "In N folders").
                 mannequin/ — the web Mannequin.tsx + MascotHead.tsx ported to react-native-svg, same props,
                 same draw order; every shape comes from @choudo/core, this only paints it:
                   index.tsx (Mannequin, WornGarment), mascot-head.tsx (+ MascotHeadIcon), height-tape.tsx,
                   photo-texture.tsx (the photo declared once, a clipped, transformed <Use> per warp
                   triangle), head-context.ts,
                   paint.ts (Mannequin.css as SVG props: color-mix → opacity or mixHex, brightness → shadeHex;
                   the web's px line widths × `unit` = px(1, drawn width), so outlines are the same
                   points at any size), garment-photos.ts (GENERATED by `npm run photos`: a require() per
                   own / brand-permission / affiliate-unaltered photo, never local-only; photoSource gives
                   the module and pixel size, or null → flat colour), svg-tree.ts (test helper)
  src/utils/     color.ts (mixHex, shadeHex), odds-log.ts (development only: `[odds] key: ms` the first
                 time each garment's odds, or the outfit's default sizes, are worked out; none in a store build),
                 confirm-delete.ts (confirmDelete: a native alert, Cancel + destructive Delete; window.confirm
                 on the web) — deleting a folder or an outfit always goes through it, dev-tools.ts
                 (DEV_TOOLS = __DEV__ or the preview variant: gates Test mode's switch and panel, never in
                 production; the mannequin lab stays __DEV__ only), export-fit-tests.ts (core's fitTestsCsv
                 to a cache file with expo-file-system, then the share sheet)
  src/screens/   your-size/ (index.tsx: YourSize, the rail and three numbers; rail.tsx + rail-motion.ts: a hang tag per shop, how it
                 drops, turns and sways; first-size.tsx: the size question; foot.tsx: what stays at the bottom of a question; height-page.tsx, mens-form.tsx, girth-fields.tsx,
                 body-fields.tsx, body-extras.tsx: the website's yourSize/ parts), shops/ (the list of shops: the first question and
                 Your shops), shop/ (ShopSheet),
                 check/ (CheckScreen: field, inline loading, errors with Retry where it helps, recent checks,
                 Test mode's unsupported hosts; result-card.tsx: name, price, colour and cut in words;
                 Uniqlo's photo for the chosen colour, large and as it is ("Photo: Uniqlo"), beside Choudo's
                 own drawing "On you" in that colour and cut (a tap = Try it on); FitAnswer with `details`
                 (why-line + confidence line, as the web); colour chips (stored with the entry) and size chips),
                 fit-reference/ (FitReferenceScreen: choose / catalogue / measure / style steps, tee-diagram),
                 dev/mannequin-lab.tsx (every garment, size, head, face, side and frame, height ±5 cm,
                 fit pins via fitOutfit; nothing saved), fitting-room/ (FittingRoom, the web screen top to
                 bottom; stage.tsx: circle, hopping figure, heads, stamp, Save outfit; haptics on picks and
                 when the stamp lands; odds only for the open tab's garment), fit-details/, save-outfit/,
                 for-you/ (index.tsx: ForYou, the two words and the two views, both kept mounted, the hidden one still; explore-wall.tsx:
                 Explore, the words over the wall; grid.tsx: the drawings, where there's no feed (men's clothes); feed.tsx: Feed, a paging list, a slide a screen, which only reads `pieces` when it mounts (a fresh feed
                 is a new key) and saves once however she does it; slide.tsx; photo-reel.tsx: the photos cut in turn twice, then
                 rest, and never to one that hasn't loaded; pull-tag.tsx + pull.ts: the tag on its string, and how it stretches,
                 snaps and swings; flying-tag.tsx: the tag on its way to Saved; growing-photo.tsx: a photo from the wall growing into its slide),
                 item/ (the item page; brand-details.tsx: what's under a brand piece's photo, shared with why-sheet.tsx, the Why sheet),
                 closet/ (Closet: Liked / Folders / Outfits, not stored; liked.tsx (the wall, then drawings under Basics; drawings alone are a list), outfits.tsx,
                 folders.tsx, tile.tsx (the shared tile frame, two a row), outfit-figure.tsx (OutfitFigure,
                 wornOf)), folder/ (one folder's items), folder-picker/, share-outfit/ (ShareOutfit +
                 share-card.tsx: 360 × 450 pt, the mannequin, the outfit's name, each garment and size, the
                 wordmark; never the body in words), fit-test/ (FitTestPanel, the web's, under the
                 Fitting room's sizes when Test mode is on). The Fitting room works the odds of
                 the garments next to the one on show out ahead with usePrefetchOdds (a jacket's over the top
                 under it), so moving on is instant. Screens take props and call back; the routes in src/app/ do storage and
                 navigation. Wording and validation come from @choudo/core, copied from the web screens.
  src/tests/     tests that render routes (not in src/app: expo-router would treat them as routes)
                 Other tests sit next to their code (`*.test.ts(x)`); jest.setup.ts mocks the kv-store,
                 loads Gesture Handler's jestSetup (fire gestures with its jest-utils; wrap a GestureDetector
                 in GestureHandlerRootView) and runs Reanimated's setUpTests (jest.config.js uses
                 Reanimated's resolver). renderRouter runs on fake timers.
  scripts/       garment-photos.mjs (npm run photos: writes src/components/mannequin/garment-photos.ts
                 from seed.json; run it after adding or re-licensing a photo), subset-fonts.mjs (npm run
                 fonts: the Latin font subsets in assets/fonts; rerun if the copy needs a new character)
  jest/          garment-photo-transformer.js (tests see app/public/garments PNGs registered like Metro
                 does, with their real pixel size)
app/dev/       landmarks.html + landmarksServer.ts: the picker page and its save endpoint,
               Vite dev server only (apply: 'serve'), never in npm run build
app/build/     build-only: pagesBase.ts (PAGES_BASE '/', PAGES_URL), leaveOutLocalPhotos.ts (Vite
               plugin: deletes local-only photos from dist/), serviceWorker.ts (stamps dist/sw.js),
               goatCounter.ts (adds GoatCounter's script to the production index.html; vite
               preview strips it; never on the dev server or under Vitest)
app/public/sw.js  service worker (offline), registered by the production build only; it never
               touches other sites, so GoatCounter (gc.zgo.at, goatcounter.com) is never cached
app/public/privacy.html, support.html  static pages the App Store listing links to (the site's tokens and its
               own font files in public/fonts/); dist:check fails without them or a link back to the app
.github/workflows/check.yml  on every pull request: the deploy's check, build and dist:check, deploying nothing
.github/workflows/deploy-pages.yml  checks core + app, builds app/ and deploys it to GitHub Pages on every push to main
.github/workflows/catalogue-sync.yml  Sundays (or by hand): npm run catalogue:sync; when the brand catalogue changed,
               npm run check, then force-pushes catalogue/weekly and opens (or updates) a PR into main with the report
.github/workflows/health-check.yml  daily (or by hand): npm run health:check; fails when a reader breaks (Uniqlo, Zara, the fetch
               service, each brand store: sold-out pieces count as read), warns when a brand turns the runner away
.github/workflows/deploy-worker.yml  deploys worker/ to Cloudflare when worker/ or core's domain/links/ changes on
               main (or by hand); skipped with a notice until the CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID
               secrets exist; smoke test: waits up to 3 min (every 15 s) while Cloudflare's HTML
               404 shows, then /anything-else is a 404, Uniqlo's answer reported (warns, never fails), then
               /zara/04174639/search and /zara/616513993/size-guide ("Zara didn't answer the fetch service" warns)
worker/        @choudo/worker, the website's fetch service (setup and local run in worker/README.md):
                 src/handle.ts (handle(request, deps): the Uniqlo and Zara routes, upstreamFor / upstreamUrl, 8 s
                 timeout → 504, other failures and redirects → 502, the brand's status and body as they are, CORS
                 only for ALLOWED_ORIGINS (the site + Vite 5173 / 127.0.0.1:5173 / 4173), good answers cached 24 h in
                 caches.default: Uniqlo "ok", Zara search "SUCCESS", Zara guide with measureGuideInfo),
                 src/index.ts (the entry: exports only the handler — the runtime rejects any other export),
                 wrangler.toml (workers_dev, observability off), vitest tests with a fake fetch and cache
app/scripts/   stamp-glyphs.mjs (one-off: ちょうど outlined from Shippori Mincho B1, OFL, via opentype.js),
               data-check.mjs (npm run data:check), fit-report.mjs (npm run fit:report),
               garment-photos.mjs (npm run photos: AI cut-out via photo-model.mjs, BiRefNet-lite,
               MIT; mask clean-up in photo-mask.mjs). Model weights download to app/.models/
app/chart-snapshots/, app/photo-sources/   local copies of charts and source photos, git-ignored
app/public/garments/   committed cut-outs the app shows (not ones from retailer photos, listed in app/.gitignore)
docs/          adding-garments.md (checklist for adding a garment by hand), app-store-release.md
               (Ryo's step-by-step: Apple Developer, EAS, TestFlight, fit-test builds, the listing),
               clothing-categories-design.md (design + PR plan for categories beyond tees),
               parked-ideas.md (ideas on hold, and the rules that still hold for them)
data/fit_tests.csv    (repo root) fit-test results, pasted from Test mode's CSV export.
```
Rule: **body estimation, the fit engine, garment data and pure UI logic live in
`packages/core`** with clear inputs/outputs and unit tests; it never imports React, the DOM
or `app/`. The UI only calls their public functions.

## Fit rules (summary — source of truth is `domain/fit/`)
- Zones come from the garment's **template** (`TYPE_TEMPLATE` → `TEMPLATE_ZONES` in `zones.ts`),
  never from `category === 'top'` checks. A new category is a template: zones + rules + data
  checks (`CATEGORY_SPECS`) + a drawing. See `docs/clothing-categories-design.md`.
- Girth zones (chest, waist, hips, thigh): ease = garment − body (cm).
  Labels: tight / fitted / relaxed / loose (ported from `src/fit.py`, converted to cm).
- Length zones (top length, sleeve, inseam): garment − target length derived from body.
  Labels: short / good / long.
- Missing or unverified garment measurements give `unknown`, never a guess
  (same rule as `src/report.py`'s "Method unverified").
- Flat (half-chest) chart values are doubled to full circumference.
- A top's length is only scored when the chart says where it starts: the high point of the
  shoulder (`hps`), or the centre back (`center_back`, target = torso − `BACK_NECK_DROP_CM`, as
  knits); a tee's sleeve only when it's `shoulder_to_cuff` on a long sleeve.
- A size's overall result is never "good" when a girth couldn't be checked; it's "unknown"
  (unless something is definitely bad). `recommendSize` never picks a size on length alone.
- Stretch fabric moves the "tight" boundary (`STRETCH_ALLOWANCE` in `rules.ts`; `compression`
  is assumed). Stretch can be per measurement (`{ default, waist: "high" }`) and a rule can set
  its own allowance.
- A girth rule's bounds are cm, or (`scale: "fraction"`) a share of the body, which may be
  negative (leggings). Landing zones (`kind: "landing"`) only say where an edge ends; they never
  change the overall result or the suggested size, **unless they block** (`LandingRule.blocks`:
  the garment won't go on or stay up — then the size is bad). New thresholds ship labelled "assumed".
- A zone may be `optional` (thigh, rise, leg opening): when it can't be scored the size isn't
  "unknown" because of it. A zone's body target may be worked out (`ZoneSpec.bodyTarget`).
- Pants zones: waist, hips, thigh, rise, inseam, leg opening. The **waist is compared where the
  band sits**: `bandHeight` = navel height − `RISE_VERTICAL_RATIO` × (body front rise − garment
  front rise), and the body girth there is interpolated between navel (waist) and hip line (hips).
  Without a front-rise definition the band is at the navel. Rise is a landing zone (low / mid /
  high) that is bad **only** when the band lands below the hip line; leg opening is a landing
  zone against the heel–ankle girth (skinny / slim / straight / wide) that is bad **only** when it
  can't pass the heel with no stretch and no `ankleZip`. Thigh needs `definitions.thigh`.
  Thresholds (`THIGH`, `RISE`, `LEG_OPENING`) are assumed.
- Shorts (template `shorts`, category bottom): the pants waist, hips, thigh and rise as they are;
  the inseam is a landing zone against crotch-to-knee (`SHORTS_INSEAM`: mid-thigh / above knee /
  knee, assumed); no leg-opening zone. Drawn with `pantsShape` (the hem the inseam below the
  body's crotch, as the fit lands it).
- Skirts (template `skirt`, category bottom): waist at the band (`definitions.waist` natural / mid /
  low → `SKIRT_BAND_DROP_CM` 0 / 4 / 8 cm below the navel, assumed; none or unknown → the navel);
  hips at `chart.hipsBelowWaist` below the band, or the fullest hips without it; length (needs
  `definitions.length: 'waist'`) a landing against band-to-knee (`SKIRT_LENGTH`: mini / above knee /
  knee / midi / maxi, assumed); walking room (`hemSweep` vs `strideGirthCm` at the hem, legs
  `STRIDE_ANGLE_DEG` 40° apart, assumed) is an optional landing whose `restricted` mark has tone
  warn (`LandingRule` mark `tone`) and never decides the size. All in `domain/fit/skirt.ts`.
- Woven shirts currently use the tee chest thresholds — likely too strict; tune in `rules.ts`.
- Knits (hoodie, sweatshirt, sweater, cardigan → template `knit`, worn as a top): chest, length,
  sleeve (long only) and hem band (optional). Chest = the top chest rule with fitted / relaxed /
  ideal moved out by `KNIT_EASE_OFFSET_CM` (10, assumed from Gildan's 18500 vs 5000 grading); the
  personal target moves by the same offset, and knits are never anchors. Length accepts `hps` or
  `center_back` (target = torso − `BACK_NECK_DROP_CM`, 2, assumed); sleeve accepts
  `shoulder_to_cuff` or `center_back_to_cuff` (target = arm + shoulder / 2 + `SHOULDER_CURVE_CM`,
  men 5.3 / women 5.5 from ANSUR II spine-to-wrist means). `bodyAt: 'centre_back'` marks those
  targets. Hem band (relaxed rib) vs hips, `HEM_BAND` (assumed); rows give `stretch.hemBand: high`.
  Tees and shirts score `hps` or `center_back` length the same way (Uniqlo charts tees from the
  centre back), but still only `shoulder_to_cuff` sleeves.
- Jackets (jacket, coat → template `jacket`, category **`outer`**, worn over the top): chest and a
  charted waist are `layered` zones; shoulder (optional, `JACKET_SHOULDER` ±1.5 cm fitted); sleeve as
  knits; length a landing against the hip line (`JACKET_LENGTH`: cropped / hip / thigh /
  knee-length / calf). Chest = the top chest rule moved out by `JACKET_EASE_OFFSET_CM` (13, assumed
  from J317's grading); the personal target moves too, no personal length; jackets are never
  anchors. No bicep zone yet (no chart or body key). All thresholds assumed.
- Dresses (type `dress` → template `dress`, category **`onepiece`**, in place of the top and the
  bottom): bust (required, `DRESS_GIRTH_RULES` = `TOP_CHEST` for every sizing, assumed), shoulder
  (optional, `JACKET_SHOULDER`, when charted), sleeve (as knits), waist (optional, when charted, at
  the navel; scored only for `definitions.waistSeam` `natural` or `none`: empire needs an underbust,
  drop and unknown can't be placed), hips (optional, when charted, `BOTTOM_HIPS` at the fullest),
  length a landing with the skirt's marks against HPS → mid-knee (`bodyAt: 'shoulder_knee'`; the HPS
  height is `hpsHeightCm`, `HPS_BELOW_TOP_RATIO` 0.165 below the head, assumed: the mannequin's own),
  walking room as skirts at the dress's hem. Objective only (`personal: null`), worded as bottoms
  (`objectiveOnly` in `fitText.ts`). Heights in `domain/fit/dress.ts`. Sleeveless isn't supported yet.
- Leggings (type `leggings` → template `leggings`, category bottom): waist at the band (as pants;
  `LEGGINGS_WAIST`), hips (required), thigh (optional, needs `definitions.thigh`) and calf (optional,
  garment key `calf`) on `LEGGINGS_GIRTH`, all `scale: 'fraction'` with their own stretch allowances.
  Hips / thigh / calf: ideal −8 %, fitted to −2 %, relaxed to +3 %, tight below −5 % less the
  allowance (compression 0.13 → −18 %, high 0.08 → −13 %). Waist: ideal −8 %, fitted to 0, relaxed to
  +4 %, tight below −8 % (compression −16 %): Sport-Tek cuts the band at the natural waist, about 8 %
  under ANSUR II's navel waist. Length is a landing against crotch → ankle bone (`bodyAt: 'ankle'`,
  `LEGGINGS_LENGTH`: capri / 7/8 from −16 / ankle from −5 / stacked from +4 cm, tone warn). All assumed.
  Objective only. Labels read "Too much squeeze" / "Baggy" (`zoneLabelText(z, template)`), girth
  sentences give the share under the body, and the inseam is called "Length" (`zoneTitle`).
  `stretchAssumed: true` marks a stretch level the chart doesn't give (readout source line, data report).
- Layering (`domain/fit/layers.ts`): charts and bands are bare-body; a jacket assumes something light
  under it (`OUTER_ASSUMES`). With a top under it (`fitGarment(…, under)`), layered zones compare with
  the body + `layerAllowanceCm`: `LAYER_BULK_CM[weight] − LAYER_BULK_CM.light` (light 0.5 / mid 2 /
  heavy 3.5) + `UNDER_EASE_KEPT` (0.25) × the top's chest ease beyond fitted; waist the same. Zones
  say `bodyAt: 'over_layer'`, the fit `over: { garmentId, type }`. `fitOutfit` adds notes (never
  labels): hem shows (> 1 cm), cuffs show (> 1 cm), bunches (top's ease > the jacket's over the
  layer). **Size cards stay bare-body**; only the Fitting room, with a top on, fits over it.
  `sampleFit(…, { under })` works the layer out from each sample's own body draw (one draw shared
  by both layers); the top's chart offsets draw from `keyedSeed(seed, 'under:' + key)` streams.
- Top chest/waist thresholds go by the **garment's** sizing (`TOP_GIRTH_RULES`): women's cuts use
  `WOMENS_TOP_CHEST` (fitted to +1 in, relaxed to +3 in — assumed, not sourced yet); men's and
  unisex keep the men's numbers on any body. Bottoms use one set for everyone.
- One chest zone in the engine; `fitText.ts` calls it **Bust** for a women's body
  (`zoneName`, `describeZone`, `summarize`, `measureHintText`; `GarmentFit.bodyType`).

## Body estimates (source of truth is `domain/body/`)
- `bodyType: "womens" | "mens"` on the body input. A new visitor starts on women's
  (`NEW_RECORD` in `App.tsx` and the phone's `use-record.ts`) and in ft/lb (`DEFAULT_UNITS`); anything stored wins. v1 bodies were men's.
- Men's girths: power law from an ANSUR II-rounded reference body (unchanged since v1).
- Women's bust, waist, hips and inseam: least-squares on height and weight over the ANSUR II
  female public data (1,986 women), each coefficient cited with R² and residual SD in
  `estimateBody.ts`; results are clamped to `INPUT_LIMITS`. ANSUR II's waist is at the navel.
- Bust, best first: measured full bust → bra size (band + cup inches, A = 1; US and UK letters
  differ after D) → height + weight. A bra-size bust stays "estimated" (`BodyModel.bra`) with
  its own spread (`BRA_BUST_SD_CM`).
- With a `BodyRecord` (`bodyModel`), her worn sizes come before the bra size for the bust, and before height + weight for
  the hips. A woman's missing weight is worked back from her bust and hips, taped or worn; it's never shown, stored or used
  on a shop's chart. Those numbers stay "estimated", and `BodyModel.basis` (`EstimateBasis`) says what each rests on when it
  isn't height + weight; zones carry it as `bodyBasis`, and `estimatesNote` (`fitText.ts`) words it in both fit readouts.
- A cup above C widens the torso-length spread (`CUP_TORSO_SD_CM_PER_IN`) — an assumption,
  never a shift in the length itself.
- Leg keys (pants; estimated only, none can be entered yet): thigh, knee (just above it), calf,
  heel–ankle, front rise, and navel / hip-line (fullest seat) / knee heights. Both are least squares
  on height and weight over ANSUR II: `WOMENS_LEG_REGRESSION` (female file) and `MENS_LEG_REGRESSION`
  (male file, 4,082 men), each cited with R² and residual SD; spreads are the residual + 0.5 cm,
  rounded up to the next half. The men's inseam is still `0.45 × height` (not re-fitted).
  Heights are kept in order (ankle < knee < crotch < hip line < navel); an entered inseam never moves.
- Ankle height (`ankleHeightCm`, floor to the ankle bone, leggings): women's ANSUR II
  `lateralmalleolusheight` regression (R² 0.19, SD 0.46 cm); men's the same column (R² 0.25, SD 0.49 cm).

## Personal fit and odds (source of truth is `domain/fit/`)
- Zone labels stay objective. The **verdict** is personal: fits how you like / a bit snugger /
  roomier / much roomier / too tight / shorter / longer / "as designed" / unknown.
- Preference: an anchor tee (catalogue garment + size, or measured flat) beats a stated style
  (Slim / Regular / Relaxed / Oversized) beats the Regular default. Anchors are stored as entered
  and worked out against the current body; an anchor's ease is turned into its regular-cut
  equivalent. Targets and bands per style / fitIntent are `INTENT_EASE` in `rules.ts`.
- Relaxed and oversized designs win when their ease is above the user's ("Oversized, as
  designed"); slim and regular cuts are sized to the user. Jackets aim at the tee target + `JACKET_EASE_OFFSET_CM`. Pants, shorts and skirts have no personal target yet.
- `sampleFit` draws body, garment and preference 500 times (seed fixed) and returns per-size
  label, personal and verdict odds. Every spread is in `uncertainty.ts`, each with its source;
  estimated body spreads are per body type (women's from the ANSUR II residuals).
  One body draw is shared by all sizes and the anchor, so an anchor cancels chest-estimate error.
  It draws every schema key: the original 7 body and 8 garment keys from the main stream in a
  fixed order (`MAIN_STREAM_*_KEYS`, frozen — never add to them), and every later key from its own
  stream (`keyedSeed`), so adding a key never moves an existing result. New keys still go at the
  end of `MEASUREMENT_KEYS` / `BODY_MEASUREMENT_KEYS`.
- The golden test (`fit/golden.test.ts`) must stay byte-equal through refactors. When a change
  is meant to move results, regenerate it from `packages/core` with
  `npx vitest run domain/fit/golden.test.ts -u` and review the diff.
- `recommendSize` = highest chance of "fits how you like"; ties go roomier; still null for
  unscored garments or with no girth to score. `measurementHint` names the estimated
  measurement that, measured, could change the size.
- Verdict wording thresholds (Very likely ≥ 75%, Probably ≥ 50%, else Might; close call
  within 15 points, both ≥ 25%) are in `fitText.ts`.
- **No percentages in the consumer UI.** `verdictLine().detail` is the reliability line, never a
  chance; the per-zone odds (`labelOddsText`, `personalOddsText`) and the "Chances come from 500
  tries" note show in Fit details only with Test mode on (web `testing`, phone `DEV_TOOLS && useTestMode`).
  `formatPercent` and the odds stay for Test mode and `npm run fit:report`.
- Reliability (`ui-logic/reliability.ts`, wording in `fitText.ts`): **rough** for a placeholder, when
  a non-optional zone of this size compares an estimated garment number (`garmentOrigin:
  'estimated'`), for an unscored grade, when half the size's needed zones can't be checked, or
  when a needed girth is known only through a worked-back weight (`worked-out-weight`) — the
  grade `estimated` alone doesn't make it rough (Gildan 18500's estimated hem band is optional);
  **good** with a verified / charted grade and every needed girth typed in (or a top's chest covered
  by an anchor tee); **fair** otherwise, naming the first estimated girth with an "Add your
  measurement" link to Your size, or "a few of this garment's numbers are estimated" (`estimated-extras`). Shown as FitAnswer's last line and at the top of Fit details; estimated body numbers there
  carry `ESTIMATED_MARK`. The rules are a first guess (`RELIABILITY_RULES`) until the fit test.
- Why-line (`whyLine` in `fitText.ts`, web Fitting room and the phone's Check tab): the deciding girth (`DECIDING_ZONE`:
  chest for tops / knits / jackets / dresses, waist for bottoms) for this size and the next size up
  (down for the largest), whole cm or inches to the half; leggings "stretch"; null when unscored.

## Garment data rules (source of truth is `domain/garments/`)
- Garments live in `packages/core/domain/garments/seed.json`. To add one by hand, follow
  `docs/adding-garments.md`. Garments read from a pasted link (`domain/links/`) live on the
  device only and never enter seed.json; they go through the same validateSeed + normalizeGarment.
- Every real row has a source tier (A brand spec … G photo only), `url`, `capturedOn`, and
  optionally a `snapshot` of the chart. Placeholders have `placeholder: true` and no tier.
- **Placeholders are development / Test mode only.** `publicGarments(GARMENTS, { includeSamples })`
  drops them unless `includeSamples` (web: `import.meta.env.DEV` or Test mode, in `App.tsx`; phone:
  `__DEV__` or Test mode where DEV_TOOLS allows it, `use-garments.ts`). The web reads only that list (Fitting room, Discover, Closet); stored
  likes, folder items and outfits that point at a hidden garment are skipped, never deleted, and a
  worn one is swapped by `resolveOutfit(…, shown, available)`. A category with no garments for this
  body loses its tab or filter rather than showing an empty list. Keep the placeholders in seed.json:
  tests use them. Today the public catalogue has no pants (only shorts, a skirt and leggings).
- `chart.girth` is one method or per girth (`{ default, hips: "flat" }`); only a girth whose
  method is unknown goes unscored. Definitions (length, sleeve, rise, thigh) go in
  `chart.definitions` or the older `lengthDefinition` / `sleeveDefinition`, not both.
- Seed values are copied as printed. A value is a plain number (from the chart) or
  `{ value, origin: chart | estimated | audited, how }`. `normalizeGarment` converts to cm
  and keeps each value's origin, printed number and conversions (`GarmentSize.provenance`).
- Every row has `sizing: "mens" | "womens" | "unisex"` (who the chart is cut for). Gildan 5000
  and Knightweave are unisex; the Lands' End A-line skirt is the first women's row; Port Authority
  J317 (men's) and L317 (women's) soft shells are the first jackets (SanMar spec sheets, tier B); Lands' End's
  sheath (505999) and surplice (441021) are the first dresses (item-dimension PDFs, tier B); Sport-Tek
  LPST890 (7/8 legging: waist + inseam only, so its hips read "can't check") and LPST880 (fitness pant
  typed leggings: waist, hip, inseam) are the first leggings (SanMar spec pages, tier B, stretch assumed). The Fitting room and Discover show the body type's sizing plus
  unisex, with a shared "Show: … & unisex | All" toggle (`catalogueFor`); a worn garment
  stays on even when hidden.
- `checkGarment` (stage 5) returns errors and warnings. Errors leave the garment out of the
  catalogue and fail `npm run data:check`: a sizing other than the three above, a size smaller
  than the one before, or a flat girth that looks like a full circumference (or the reverse). Warnings need review:
  uneven grading, implausible ranges, chest ease for the fit intent, and audit vs chart.
  Thresholds are in `verifyRules.ts`.
- Knit rows may give `hemBand` (relaxed rib, a girth: doubled when flat; last in `MEASUREMENT_KEYS`) and
  `weight` (`light | mid | heavy`, for layering later; `weightOf` falls back to the template's
  default: tee/shirt light, knit/pants mid). Knit checks: `KNIT_RANGES`, centre-back sleeve range,
  their own flat-chest limit, `hemBand ≤ chest`; `scoredDefinitions` per template says which
  length / sleeve definitions are scoreable (kept equal to the zones' `needs` by a test).
- Jacket checks: `JACKET_RANGES` (chest 85–190, shoulder 38–62), `JACKET_SLEEVE_RANGES`,
  `JACKET_LENGTH_RANGES` (jacket 50–100, coat 70–125), the knit flat-chest limit, no tee chest-ease
  check; length definition `hps | center_back | unknown`; an outer can't have an ankle zip; no photo
  landmarks yet (`landmarks: null`).
- Dress checks: `DRESS_RANGES` (chest 70–170, waist 55–160, hips 75–175, sweep 70–400, shoulder
  30–55), `DRESS_LENGTH_RANGES` (70–160 from HPS), sleeve as jackets, `waist ≤ hips`; a sleeve is
  required; length definition `hps | center_back | unknown`; `waistSeam` only on dresses; no photo
  landmarks yet.
- Shorts checks: `SHORTS_RANGES` (inseam 5–35 cm, opening 40–100), `legOpening ≤ thigh`. Skirt
  checks: `SKIRT_RANGES`, `waist ≤ hips`, a length definition from `lengthDefinitions`
  (`waist | unknown`; tops can't use `waist`), `hipsBelowWaist` only on skirts, 5–30 cm and above
  every hem. `hemSweep` is a girth, last in `MEASUREMENT_KEYS`. Skirts and shorts take no photo
  landmarks yet (`landmarks: null`).
- Mannequin (skin rule): the body's waist (navel), hip line, crotch and knee are drawn at the body
  model's heights; leg widths come from its thigh / knee / calf (`halfWidth.leg`). Pants
  (`pantsShape`) draw the band at the fit engine's `bandHeight()` and the thigh, knee and
  opening from the chart; a missing one falls back to a typical width and draws dashed. Skirts
  (`skirtShape`) draw band, hip point and hem at `skirt.ts`'s heights, widths from waist / hips /
  sweep (A-line or pencil follows); without a sweep, straight from the hips, dashed.
  Framing is camera only: the Fitting room uses `frame="body"` (view ends under the feet, the
  figure fills the stage); elsewhere a fixed 214 cm canvas, so a taller body is drawn taller.
- Jackets (`templates/jacket.ts`) hang off the top under them: `envelopeGeometry` grows the body
  to the top's drawn side seam (and a long sleeve's room) plus `layerGrowCm` (bulk / 2π), down to
  that top's hem; `jacketShape` runs `topShape` on it with chest = body + `layerAllowanceCm` (what the
  fit compares), plus a placket and stand collar (drawn closed). The Mannequin draws `outer` last;
  under a jacket the top's arm overlay and pins give way to the jacket's. A longer top shows below.
- Leggings (`templates/leggings.ts`): skin-tight on the pants outline: the band at `bandHeight()`, the
  hem at `leggingsHemHeight()` (past the ankle bone it stops at the ankle, `pooled`), widths the body's
  own leg + `LEGGINGS_ROOM_CM` (0.2), the chart's only where it's bigger. Dashed only without an
  inseam. The drawn ankle (`y.ankle`) is the body model's ankle height.
- Dresses (`templates/dress.ts`): the bodice is `topShape` ended at the seam (`hemAt`: the chart
  waist's width there), the skirt `skirtOutline` from the seam to `dressHemHeight` (hips at the hip
  line, sweep from the chart; dashed without hips or sweep). Drawn bodice → skirt → arms → sleeves;
  `asUnder` carries the side seam down the skirt so a jacket hangs over it.
- Knits draw with `topShape` plus surface details: a rib hem band gathered to the chart's hem band
  (stretched onto the body where smaller, never wider than the body above; body width without one),
  rib cuffs, and for hoodies a hood behind the neck with drawcords. Length and a centre-back
  sleeve are placed with `tops.ts`. A snapshot of every tee and shirt drawing guards `topShape`.
- Necklines (`garment.neckline`, tees and shirts, optional; seed rows don't set it, so they draw as
  before): `topShape` changes only the points across the neck, front view only (`NECKLINE` shares of
  the body: V, wider/deeper scoop, wide shallow boat, a mock band up the neck, a henley placket with
  buttons in `TopShape.neck`). Brand photos of link garments are never drawn on the mannequin.
- Photo landmarks per template: knits take the top's 13 plus an optional `hoodTop` (not warped yet);
  tops `TOP_LANDMARKS` (13), pants `PANTS_LANDMARKS` (14: waist
  corners + centre, hips, crotch, knee and hem corners per leg). Read them with `topLandmarks()` /
  `pantsLandmarks()`. Pants warp (`warpPantsPieces`) = the top half as two mirrored fans, each leg
  in strips along the drawn leg's edges (hip/crotch → knee → hem), as long sleeves are.
- Images: every image has a `licence` (`PHOTO_LICENCES`: own / brand-permission /
  affiliate-unaltered / local-only), or `npm run data:check` fails. Only own and brand-permission
  photos are warped onto the mannequin (`canWarp`); the rest draw in flat colour. Card thumbnails
  (`GarmentIcon`, `thumbPhotoSrc`) show own, brand-permission and affiliate-unaltered photos as they
  are (contained, never cropped), local-only never; the flat drawing otherwise or on a load error. `local-only`
  files never ship in the production build (`localOnlyFiles`). Today Gildan 5000 (Gildan's
  product image) and ryo-navy-graphic-tee (trademark logo) are local-only, and the other
  ryo- photos are own. Any other image must be committed under `app/public/`, not git-ignored,
  and at least `MIN_IMAGE_WIDTH_PX` (800) wide. The landmark picker keeps a photo's licence and
  starts a new photo local-only. Source photos in `photo-sources/` are never committed.
- Confidence grade (`gradeGarment`), checked in order: **unscored** (girth method or top
  length definition unknown) → **estimated** (any estimated value, a placeholder, or tier
  E–G) → **verified** (tier A–C, no warnings, audited) → **charted**. Exception: tier E with
  `source.handMeasured: true` (measured flat by our team with the fit-test form's method, never a
  user's own measuring) isn't weak and grades **charted** (never verified); `validateSeed` allows
  `handMeasured` only on tier E.
- UI: cards show the grade badge (or "Sample data", development only); the readout footer gives source, date,
  tier in plain words and grade; estimated numbers get "est."; estimated garments draw with
  a faint dash.

## Commands
From the repo root:
```bash
npm install                # install the workspace (packages/core + app + mobile + worker)
npm run check              # core, app, mobile, then worker checks — gate every commit on this exiting 0
npm test -w @choudo/core   # core unit tests alone (the engine, golden tests, pure UI logic)
```
From `mobile/`:
```bash
npx expo start     # dev server + QR code: open it with the iPhone camera, runs in Expo Go
npm run check      # typecheck + Jest
npm run photos     # regenerate the bundled garment photo map (after a photo is added or re-licensed)
npm run fonts      # regenerate the Latin font subsets in assets/fonts/
npx expo install <pkg>  # add a package at the version SDK 58 expects
npx expo-doctor    # dependency and config checks (keep it at all checks passed)
```
From `app/`:
```bash
npm run dev        # dev server at http://localhost:5173 (also on your LAN for phones)
npm test           # app unit tests, once (core's run from the root)
npm run test:watch # app unit tests, watch mode
npm run check      # app only: typecheck + tests + data:check (the root check runs core too)
npm run data:check # garment data report: grade, warnings, errors, audit per garment
npm run health:check # asks Uniqlo, Zara, the fetch service and each brand store for one product and runs the app's readers
                   # (app/scripts/health-check.mjs; ✅ read, ⚠️ turned away, ❌ broken: exit 1)
npm run catalogue:sync # brand products from the stores' public lists (commit the generated file; --summary <file> adds a Markdown report)
npm run dist:check # after npm run build: URLs under the base (/), only GoatCounter loaded from elsewhere, the code names
                   # no site beyond the fetch service, image.uniqlo.com, static.zara.net, www.zara.com and the ones it named before, sw.js, no dev pages or local-only photos
npm run fit:report # fit-test report from ../data/fit_tests.csv (or a path after --)
npm run photos     # cut garment photos out into public/garments/ (commit the PNG)
                   # then place landmarks at http://localhost:5173/dev/landmarks?id=<garment>
npm run icons      # favicon, Apple touch and manifest icons from the SVG masters in app/icons/, and the phone's (mobile/assets/images/)
npm run build      # typecheck + production build (base /; vite preview serves it there)
```
CI and cloud sessions install from the repo root with `npm ci --ignore-scripts` then
`npm rebuild esbuild` (no install scripts, so `npm run photos` won't work there; nothing else
needs them).

## Fit test sessions (closet sessions, laptop only)
Test mode exists only under `npm run dev`; the live site never has it.
1. From `app/`: `npm run dev`, open http://localhost:5173, enter a body with height and weight, then switch on
   **Test mode** at the foot of Your size → Add height, weight or bra size (men's: of the form, once saved). Go to the Fitting room (For you → a drawn garment → Try it in the fitting room).
2. Measure the tester's own piece **laid flat**, exactly as each field's hint says (the fit-test
   gate assumes it matches a brand chart's method). **Add a measured garment** (Measured garments
   panel): tester (e.g. T01), piece (next free number), type, sizing, the size on the tag, stretch,
   then the measurements (cm or in; stored in cm). Problems show under their fields; nothing with a
   problem is saved. Saved, it goes on the mannequin in that size, first in the carousel, tagged
   "Measured" (`choudo.measured.v1`, this browser only; never seed.json).
3. The tester tries it on; record their answers in the **Test mode** panel (it starts with the
   garment's tester). Each row freezes the confidence line they saw.
4. **Download CSV** → paste rows into `data/fit_tests.csv` → `npm run fit:report` (its "By
   confidence" table and Good-answers count are a cross-check; the gate stays the Sheet's).
   **Download measured garments** saves the seed rows as JSON (launch-catalogue candidates, once
   there are photos and permission). Delete a piece with Delete (asks "Delete T01 · piece 2?"); no
   editing: delete and re-add.
5. **Start next tester** clears the body, fit style and fit reference (measured garments and results
   stay) and opens the first look, so each tester enters their own body.

## Link-fit test page (laptop only, `npm run dev`)
A private experiment, never on the live site or the phone: `/dev/link-fit` reads almost any brand's
product link for a top and draws that shirt's own photo on the mannequin at every size sold
(plans: `docs/superpowers/plans/2026-11-30-link-fit-test-step-a.md`, `…-link-fit-free-reader.md`,
`2026-12-01-link-fit-reliability.md`).
- Setup once: `cd app && npm run link-fit:setup` (Playwright's Chromium). No API key: no paid AI.
- `dev/linkFitServer.ts` (Vite `apply: 'serve'`) reads a link for free: Choudo's own Uniqlo / Zara reader
  for theirs (`brandReads.ts`), else it opens the page in Chromium on the laptop and code reads its
  Shopify product JSON, JSON-LD, size-chart tables (`tableChart.ts`: sizes as rows or columns, cm when
  both units are printed or the chart is printed twice, in inches and in cm, never a guessed unit),
  description lines and a "measurements taken from size S" sample (`productData.ts`, `readLinkOrder.ts`,
  merged by `mergeRead.ts`). **Every chart number comes from code.** The optional local model (Ollama,
  `brew install ollama` or the installer, then `ollama pull qwen2.5vl:7b`; `LINKFIT_OLLAMA_MODEL` in
  `app/.env.local` picks another) only tags photos as the shirt by itself or worn, after the read: the
  page calls the `tags` route (`tagQueue.ts`) a few photos at a time until done; off, the page says so.
  A value the model read (an old saved read's image values or chart) is dropped as `read-by-model`.
  The raw read is saved (`raw.json`) and every number's source is checked
  again on each load (`recheck.ts`), so a fix to the checks costs nothing; older Claude reads still open.
  Requests to `/__dev/link-fit/*` carry only links, photo URLs and a run-log entry
  (`requests.ts` refuses any other key): the body never leaves the laptop.
- A shop that blocks headless Chromium (Zara's Akamai) is opened once more in a window on the laptop
  (`openPage.ts`); `LINKFIT_HEADED=1` always shows the window, `LINKFIT_HEADED=0` never does.
- A worn (model) photo of a top with sleeves can be cut down to the top alone
  (`docs/superpowers/plans/2026-12-01-link-fit-model-photo.md`): two more local ONNX models, pinned in
  `scripts/photo-model.mjs` (`MODELS`) and downloaded once to `app/.models/` on first use (~320 MB):
  SegFormer-B2 clothes (`mattmdjaga/segformer_b2_clothes`, MIT, 110 MB; `clothes-model.mjs`) labels
  hair, face, arms, top, bottoms; LaMa (`Carve/LaMa-ONNX`, Apache-2.0, 208 MB; `inpaint-model.mjs`)
  fills small parts hidden by hair or hands. Mask rules are pure in `src/dev/linkFit/modelPhotoMask.ts`
  (over 15% hidden is refused, `FILL_MAX`).
- Pages, photos, cut-outs, reads and `runs.jsonl` go under `app/photo-sources/link-fit/`, never committed.
  A garment chart is tier D ("Measured by <brand>"); a body chart is an estimate, tier F
  ("Estimated from <brand>'s body chart"). Fetched garments here never enter seed.json or the app.
- dist:check's `DEV_ONLY_TEXT` holds the page's text, so a build that ships it fails.

## Deploy (GitHub Pages)
- Every pull request runs `.github/workflows/check.yml`: the same install, check, build and `dist:check` as the deploy,
  on the PR merged into `main` as it was then. If `main` has moved since, update the branch before merging.
- Every push to `main` runs `.github/workflows/deploy-pages.yml` from the repo root: install,
  `npm run check` (core + app + mobile + worker), `npm run build -w app`, `npm run dist:check -w app`, then deploy to https://trychoudo.com/.
  Pages' source must be "GitHub Actions" and its custom domain `trychoudo.com` (repo settings; no `CNAME` file).
  The old address (`yoshiryo2.github.io`) redirects there; the fetch service's CORS list no longer names it.
- The brand catalogue syncs every Sunday (`.github/workflows/catalogue-sync.yml`): it opens a "Weekly catalogue sync"
  PR only when the file changed, with each brand's kept / dropped counts and photos on `BRAND_IMAGE_HOSTS`; merge it
  when the summary looks right. Needs Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to
  create and approve pull requests".
- Installable PWA: `public/manifest.webmanifest` uses relative URLs (works at any base).
  `public/sw.js` lets it open offline: the build stamps its `BUILD` line (`build/serviceWorker.ts`)
  with a per-build cache name and the files to precache (page, manifest, icons, code, woff2), and
  the worker deletes older caches. Pages load network-first; garment photos network-first, cached
  as viewed; everything else cache-first. `dist:check` fails on an unstamped worker.
- Dev-only, absent from the build: the landmark picker (dev server only) and Test mode
  (`ui/devTools.ts`; the panel and its switch are guarded by `import.meta.env.DEV` where drawn).
- local-only photos are never warped and are deleted from `dist/`; `dist:check` fails if one ships.
Logic that can be pure (geometry, form parsing, wording) lives in its own `.ts` file with
tests; components stay thin. localStorage keys are versioned (`choudo.body.v3`): bump the
version when a stored shape changes, and move old data in `ui-logic/state/migrate.ts` (runs once at
start-up). Keys today: `body` (v3, a `BodyRecord`: `bodyType`, and optional height, weight,
overrides and `worn` sizes; a v2 body moves over as it is), `myShops` (phone: her shops' keys in the order picked; absent until
she's asked, unknown keys skipped), `seen` (phone: ids of the brand products scrolled past in the feed, oldest first,
max 2000: they come later next time, and nothing else is concluded from it) and `tagPulled` (phone: she has pulled a tag, so the hint is gone), `units`, `outfit` (v3, fitting
room: top, bottom, `outerId/outerSize` (a jacket slot never filled by default) and
`onepieceId/onepieceSize` (a dress: top and bottom stay null while it's worn)), `swipes` (one
`{garmentId, sizeShown, liked, at}` per garment), `folders`, `outfits` (v3, saved, with the jacket and dress slots), `anchor` (tee the user likes), `fitStyle`, `catalogue` (`matching` | `all`),
`testMode` (dev only), `fetched` (phone: garments read from pasted links, `{ product, fetchedAt }`,
newest first, max 30; also the 7-day cache), `unsupportedHosts` (phone, Test mode list, max 50), `fitTests` (v3, Test mode results with a `category`: tops record chest + length,
bottoms waist, thigh + inseam, jackets (`outer`) chest + sleeve with `wornOver`, dresses (`onepiece`)
chest + waist (when scored) + length; the CSV column stays
`sizing`, bottoms columns come last, then `worn_over`, then `confidence`, `confidence_reason` and
`garment_source`; older records and CSVs read them blank), `measured` (web, Test mode only: hand-measured
garments `{ garment, tester, savedAt }`, newest first, each checked on load, never read or written by the
production build), `fitFeedback` (web and phone: "How did it fit?" after Shop on a brand product,
`{ productId, size, shoppedAt, answer?, answeredAt? }`, one per product, newest first, max 100; every Shop records
(item page, Check card, Liked; web `ShopLink` through `ui/state/fitFeedback.tsx`'s provider in App, phone `ShopButton`
through `useFitFeedback`), and the item page asks under Shop once it was tapped (the Check card doesn't: the website's
already has the fit follow-up link)
(`ui-logic/state/fitFeedback.ts`, web `FitFeedback`, phone `fit-feedback.tsx`); nothing reads it yet and nothing is sent), `savedProducts` (web: a
copy of each saved brand product, without its stock, refreshed while it's listed and deleted when it's unsaved;
`ui-logic/state/savedProducts.ts`, web `useSavedProducts.ts`; each copy is checked on its own when read). Keys from
before the Choudo rename used the app's old prefix; `migrateAppRename` moves them over
(when both exist, the `choudo.*` key wins).

## For you + Closet
- **For you on the phone** opens on her feed: one brand piece a screen (`herFeed`: her shops first, one from another after
  every three; only pieces she can buy in her size (none that only start above it), unseen first, then the longest seen; last, kinds we can't size yet, whose
  tag shows its back and whose plate asks). Pulling the tag until its string snaps, a double tap or the heart saves; a piece
  scrolled past is seen, never a pass. No drawings there, nor in Explore. Nothing moves unless the slide is on show, the feed is on screen and the app is
  open (`active`); with Reduce Motion photos don't cut and tags don't unroll, swing or fly. Text is on the plate or on plum,
  never on a photo.
- **Explore on the phone** is a wall of photos beside the feed (`wallPieces`: every shop in turn, newest first; only what she can
  buy in her size and hasn't saved, then kinds we can't size yet; in each, ones she passed or unsaved come last).
  Nine words filter it: Everything, Tops, Dresses, Bottoms, Under $50, Going out, Lace and satin, Cozy, Denim. The rules are regexes on product names, plus kind and price, in `explore.ts`; check a change
  against the real products. A word with fewer than six pieces isn't offered. Saving only adds a heart; a new size, products, or saves changed in
  another tab build a fresh wall from the top. A tapped photo grows into the feed (320 ms, and at most 1 s more for the feed's own
  photo; none under Reduce Motion), and the wall keeps its place. A men's body gets the grid of drawings (the rules below) until it picks All.
- **Saved on the phone:** brand pieces are the same wall, newest first; a photo opens its page, where the heart and Shop are. Sold out in her
  size says so on the photo, and keeps its place. Drawings come after, under Basics.
- The Fitting room browses Top / Bottom / Dress / Jacket (Dress only when a dress is on show or
  worn; it opens on Dress when one is worn). A dress takes the place of the top and bottom; a top
  or bottom takes it off. A worn jacket's sizes, odds, hint and fit sheet are worked out over the
  top or dress, and its readout says "With your hoodie under it" plus layer notes.
- Navigation is a bottom `TabBar` (For you / Check a link / Saved / Your size)
  with plain state in `App.tsx`. The site opens on Your size, or on For you once she has sizes and it has brand products
  (`openingTab`: dev, Test mode or `BRAND_FEED_ON_WEB`); no tab bar until the first sizes. The Fitting room opens from a garment or a saved outfit, and its
  Back returns there; the fitting-room outfit, the
  closet data and the fetched list live in `App` so any screen can put clothes on the mannequin.
  The browser's own Back closes the open screen (item page, Fitting room, height page, men's form, Your size from a link, fit reference) and leaves
  the site only from a main tab: open and close screens through `useBackStack`, which never changes the URL.
  Garments from links come first in the Fitting room (tagged "From your link") and the Closet;
  the For you feed is the catalogue's, as on the phone.
- **Your size on the phone** goes by stage (`openingStage`): `shops` ("Where do you shop?", asked once, also of someone with sizes from
  before, and again if closed before Continue), `size` (what she wears at the first of them, or her measurements), then `rail`: a
  hang tag for each of her shops only (`STORAGE_KEYS.myShops`), then the three numbers. Taking her last size away leaves the rail,
  tags showing their backs. The tags drop when a question gives way to them and on "Drop the tags again", never when the tab is
  opened later; a size that changes turns its tag once. With Reduce Motion nothing drops, turns or sways, and there are no taps.
- **Your size (website; the numbers, the phone too).** Three numbers and six shops: a number typed or a size tapped (then
  just right / a bit tight / a bit loose) fills in the rest, estimates marked "est.". A kind it can't size asks for what's
  missing. Men get one form: its first Save makes the record men's, and from then on each good number is kept as it's typed
  (while height and weight are both there and right).
  Every field that takes a body number shares one rule: wrong text is never saved, an emptied field counts only once it's
  left, and a number she didn't type is never rewritten. Feet with blank Inches aren't a height (`isHalfHeight`): only "See my
  sizes", Save, or Enter in the blank Inches makes them feet sharp, and a unit change converts nothing. What differs is when a
  good number is saved, and what a wrong one leaves: the height page and the saved men's form save as she types, Your size
  and the questions on a pause or on leaving (on the phone, Done or Next on the bar over the pad counts as leaving). Wrong, the last good number stays; but `AskMissing` (bust, waist, hips) then
  has none, and `AskHeight` goes back to what there was before it asked.
- For you's cards: `ui-logic/feedCard.ts` picks the hang tag's size (only one you can buy), one fit line and
  one confidence word. 24 show at a time. A garment's tag, here, on its item page and in Check a link, is `yourSize`
  (fitText.ts): none when every size is a bad fit.
- Tapping a piece in For you or Saved opens its item page (`ItemPage`, over the tab it came from, with no tab bar;
  Back returns to that tab), on your size. A brand product: a sentence for whichever size is picked (`brandSizeLine`:
  the chart's places, no thresholds of its own), Shop, and "Also fits you" (`alsoFits`). A garment: `FitReadout` and
  "Try … in the fitting room". `FitSheet` is the Fitting room's only.
  "Similar for less" (`similarForLess`, website only for now) sits above "Also fits you", and in Check under "These fit
  you better": up to three pieces of the same `pieceType` (`domain/links/bodyChartFit.ts`, from the name's words) at least
  20% cheaper in the same currency, your size in stock and not loose, closest in price first (none for a dress or bottoms whose name has no type word), never one the section above it
  shows; nothing when there are none. Never call them "the same fit": body charts don't say how a piece is cut.
  The measuring tape (`SizeTape`, `tapeMarks`) shows in Test mode only, until users have tried it.
- Check a link's result looks like an item page, with no mannequin (Try it on opens the Fitting room). A body-chart link
  the catalogue has (`catalogueMatch`) gets its photo, price and stock. When its answer is loose, too big or split between
  sizes, "These fit you better" lists pieces where every measurement lands in one size (`betterFits`): always another
  brand's, since a brand has one chart.
- The feed (`buildFeed`): unseen garments in catalogue order, then passed ones oldest
  first; liked ones are left out, and only garments the catalogue toggle shows. The feed is
  fixed when the screen opens (or the toggle changes); at the end it says there are no more
  garments, offering Show all when the toggle hides some. Cards show the recommended size, or the middle size
  (labelled as such) when `recommendSize` returns null.
- Brand products take turns with the garments (`mixFeed`: one of each brand's, newest first); ones you can't get in
  your size come after every other card (`outOfSizeLast`). A men's body sees
  them only with All (`brandProductsFor`: the charts are women's). Liked ones are in the Closet's Liked tab only
  (no folders or outfits yet). On the website one the weekly update drops stays there from its copy (`savedProducts`),
  marked `unlisted`: its price says when it was checked, and nothing says a size is in stock or sold out (use
  `soldOutSizes` and `shownPrice`, never `sizesInStock` or `priceText` directly). It's never in the feed or suggested. On
  the phone (no copies yet), and for one dropped before it was copied, it's skipped and its swipe kept.
- Unliking a garment or deleting an outfit removes it from every folder.

## Code navigation: Graphify first
This repo is indexed in Graphify as **YoshiRyo2/Choudo**. When the Graphify MCP tools are
connected, use them before grep or reading whole files. They return only the relevant symbols
and edges, which saves tokens.
- The tools may be deferred, so load them (ToolSearch "graphify") at the start of any task that
  touches code. Pass `repository_id: "YoshiRyo2/Choudo"`.
- Where something is defined → `graphify_find`. How something works, or where a behaviour lives
  → `query_graph`. Who calls it → `graphify_callers`. A symbol and its neighbours →
  `graphify_node`. What a change affects → `graphify_impact` (`include_risk: true`). Linked
  tests → `graphify_tests_for`. A file's imports and dependents → `graphify_file_neighbors`.
- The index is built from `main`. Each result carries `commitSha`: if it equals
  `git rev-parse HEAD`, trust it; otherwise read the current files for anything changed since.
  Feature branches and worktrees often differ from the index.
- Still use text search for literal strings, config, JSON (`seed.json`) and unindexed files, and
  read the exact lines before editing them.
- If Graphify isn't connected or a call fails, say so in one line and use normal search.

## Working agreements
- Small steps, one commit per working piece; `npm run check` must pass before committing.
- If something is ambiguous, ask rather than guess.

## Behavioral guidelines

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## UI/UX skills

Taste, a11y, bans, voice, and icon library for this project live in `.ux-profile.md`.
Run `setup-ui-ux-skills` again only to change those defaults.
Before UI or microcopy work, read `.ux-profile.md`, then the matching domain skill (page-patterns, viewports, forms, surfaces, loaders, empty-states, copy, motion).
Before creating a new page, read `page-patterns` and name the pattern. Do not write page markup until the pattern is named.
Layouts must pass `viewports` at 375px and 1280px.
Before finishing UI, run `ux-audit`.
