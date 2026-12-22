# Saved brand products last

**Status:** approach A chosen by Ryo on 2026-12-21
**Date:** 2026-12-21

Items marked **(call)** were filled in while designing, not confirmed by Ryo one by one. Change any that look wrong.

## Why

People come back for cheaper versions of things they like, so what they save has to last. A save keeps only the
product's id, and Saved skips ids that aren't in the product list. The list keeps each brand's newest 200, so a weekly
update silently empties Saved: between the 3 Dec and 22 Dec lists Edikted kept 73 of 200 and Princess Polly none.

## Approaches

| | What it is | Trade-off |
|---|---|---|
| **A. Copy on the device (chosen)** | Saving a product keeps a small copy of it on the device | Lasts until it's unsaved; the price stops updating once it's dropped |
| B. Keep dropped products in our list for 90 days | The update keeps old products in the shipped file | Saves still vanish after 90 days; every visitor downloads 4–5 times more product data |
| C. A, plus a weekly price list | The update also writes prices for older products | Fresher prices, more to build; can be added to A later |

Asking the store about one saved product was ruled out: the request would say what someone saved.

## What it does (chosen by Ryo)

- A saved product that drops off the list stays in Saved, and its item page still opens.
- It says when its price was checked ("$52 when checked Dec 3") and "No longer in our list. Check the shop for sizes."
- It never says a size is in stock. Nothing about the person leaves the device.
- The website comes first. The phone follows separately.

## Details

- It doesn't say a size is sold out either, and Shop names no size. We don't know. **(call)**
- Listed products look the same as before. Their copy is refreshed whenever the site opens with a newer list. **(call)**
- Products saved before this get a copy the next time the site opens, if they're still listed. Ones already dropped
  can't be brought back; their saves stay stored. **(call)**
- "Similar for less" still works on a dropped piece, and says which day's price the savings are from. **(call)**
- A dropped piece never goes back into For you, "Also fits you" or "Similar for less" as a suggestion. **(call)**
- A date from another year shows the year: "Dec 3, 2025". A copy with no date shows no price. **(call)**
- Copies are kept under a new key, `choudo.savedProducts.v1`, with no stock in them. `swipes` keeps its shape, so there's
  nothing to move in `migrate.ts`. Each copy is checked on its own when read, so a damaged one can't lose the rest. **(call)**
- When read, photos not on `BRAND_IMAGE_HOSTS` are dropped, and the link is rebuilt from the brand's store and the product's
  handle, then opened through `outboundUrl` as always. **(call)**
- Unsaving deletes the copy. **(call)**
- While `BRAND_FEED_ON_WEB` is off, the public site neither shows nor writes copies. **(call)**

## Not included

- Price-drop alerts, or prices newer than the last list that had the product
- Folders for brand products
- The phone: it has the same gap. The rules are in `packages/core`, so it needs its own hook and wording on its Saved and
  item screens, before `BRAND_FEED_IN_APP` is turned on.
