# Move the site to trychoudo.com — Implementation Plan (plus Ryo's DNS steps)

Two parts: **Part 1** is Ryo's clicks in Cloudflare and GitHub (do the first two steps any time; they change nothing visible). **Part 2** is the PR for Claude Code. **Part 3** is the switch-over, in order, at a quiet moment: there is a gap of a few minutes where the site's styles don't load.

## Part 1: Ryo, before the PR (Cloudflare + GitHub)

1. **Verify the domain with GitHub** (stops anyone else's Pages site claiming it): GitHub → your profile picture → Settings → Pages → Add a domain → `trychoudo.com`. GitHub shows a TXT record (name like `_github-pages-challenge-YoshiRyo2`, a value): add it in Cloudflare → trychoudo.com → DNS → Records → Add record, type TXT, exactly as shown. Back in GitHub, press Verify (can take a few minutes).
2. **Add the site's DNS records** in Cloudflare → trychoudo.com → DNS → Records. Delete any default A/AAAA/CNAME records Cloudflare added for `trychoudo.com` or `www`. Then add, each with Proxy status: **DNS only** (grey cloud) so GitHub can issue the HTTPS certificate:
   - 4 × A, name `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - 4 × AAAA, name `@`: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
   - 1 × CNAME, name `www`, target `yoshiryo2.github.io` (no `/Choudo`)
   - No wildcard (`*`) records.

## Part 2: the PR

**For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (one task). Steps use checkbox (`- [ ]`) syntax.

**Skills:** `superpowers:using-git-worktrees` (branch `claude/trychoudo-domain`), `superpowers:test-driven-development`, `superpowers:verification-before-completion`, then `superpowers:finishing-a-development-branch` (open a PR, don't merge: Ryo merges it at the switch-over).

**Goal:** The website builds for `https://trychoudo.com/` (served at the root, not `/Choudo/`), its link previews and the phone app's privacy link use that address, and the fetch service accepts requests from it (keeping the old origin until the switch is done).

**Architecture:** The address lives in a few constants (`app/build/pagesBase.ts`, `app/index.html`'s meta tags, the worker's CORS list and User-Agent, the phone's `PRIVACY_URL`); everything else (`dist:check`, the service worker, the manifest) follows from them.

**Tech Stack:** TypeScript, Vite, Vitest, Jest (mobile), Cloudflare Worker (existing).

**Spec:** `claude/first-videos-plan.md` → Step 0 (option A, own domain), with the domain Ryo bought on 4 Dec 2026: `trychoudo.com`. Add this plan to the repo as `docs/superpowers/plans/2026-12-04-trychoudo-domain.md` in the commit.

### Global Constraints

- New address, exactly: `https://trychoudo.com/` (apex; `www` is redirected by GitHub). Base path `/`.
- The worker's CORS list adds `https://trychoudo.com` and keeps `https://yoshiryo2.github.io` (removed in a later PR, after the switch). Local dev origins unchanged.
- Publishing stays the GitHub Actions workflow; no `CNAME` file (GitHub ignores it for Actions deploys; the custom domain is set in the repo's Pages settings).
- Nothing else changes: GoatCounter, the Google Forms, analytics events, fit logic, `seed.json`, golden files.

### Review Focus

1. The phone app's other links (support page, any `yoshiryo2` left in `mobile/`): all point at the new address. Test: `git grep -n "yoshiryo2.github.io" -- mobile app packages` returns nothing except the worker's kept origin and its tests.
2. The installed web app (PWA) at the new root: `sw.js` scope and precache paths are root-relative to `/`, the manifest's `start_url`/`scope` resolve under `/`. Covered by `dist:check` after the build.
3. A request from `https://www.trychoudo.com` (before GitHub's redirect kicks in) gets no CORS header; only the apex is allowed. Test in the worker.
4. Link previews: `og:url` is `https://trychoudo.com/` and `og:image` is `https://trychoudo.com/og-image.png`, and `dist:check` fails if either drifts. Covered by the existing `siteUrl` check.
5. Fonts and garment photos load from `/fonts/…` and `/garments/…` (no `/Choudo/` left in the built CSS or JS). Test: `grep -r "/Choudo/" app/dist` finds nothing.

### Task 1: The new address everywhere

**Files:**

- Modify: `app/build/pagesBase.ts` (`PAGES_BASE = '/'`, `PAGES_URL = 'https://trychoudo.com/'`, doc comment), `app/index.html` (`og:url`, `og:image`), `worker/src/handle.ts` (CORS list += `'https://trychoudo.com'`; `USER_AGENT = 'Choudo/1.0 (+https://trychoudo.com/)'`), `mobile/src/app/about.tsx` (`PRIVACY_URL = 'https://trychoudo.com/privacy.html'`, and any other site link there), `.github/workflows/deploy-pages.yml` (comment), `worker/README.md`, `CLAUDE.md` (every `/Choudo/` and `yoshiryo2.github.io/Choudo` mention describing the live site; the base is `/`; note the old origin stays in CORS until removed)
- Test: `app/build/serviceWorker.test.ts`, `app/scripts/distCheck.test.mjs`, `worker/src/handle.test.ts`, `mobile/src/tests/about-route.test.tsx`

- [x] **Step 1: Update the tests first**
   - `serviceWorker.test.ts`: the location and scope become `https://trychoudo.com/sw.js` / `https://trychoudo.com/`; the handled URLs `https://trychoudo.com/assets/index-abc.js` and `https://trychoudo.com/?utm_campaign=friends`.
   - `distCheck.test.mjs`: `siteUrl = 'https://trychoudo.com/'` and the matching meta tags; keep the existing `base` fixtures as they are (they test the checker with `/Choudo/` as an example base) and add one case with `base: '/'` that passes for `/assets/index-abc.js` and fails for an asset outside it (e.g. `https://cdn.example/x.js`).
   - `handle.test.ts`: the allowed list equals `['https://trychoudo.com', 'https://yoshiryo2.github.io', 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173']` sorted (keep whatever local origins it has today); `https://www.trychoudo.com`, `http://trychoudo.com` and `https://trychoudo.com.evil.example` get no CORS header (Review Focus 3); `USER_AGENT` contains `https://trychoudo.com/`.
   - `about-route.test.tsx`: opens `https://trychoudo.com/privacy.html`.
- [x] **Step 2:** Run `npm run check` at the root: the updated tests FAIL.
- [x] **Step 3:** Implement the file changes above.
- [x] **Step 4: Verify**
   - `npm run check` at the root passes (re-run `mobile/src/tests/check-route.test.tsx` alone if its first test times out).
   - `cd app && npm run build && npm run dist:check` passes and prints `ready to deploy at /`.
   - `grep -r "/Choudo/" app/dist` finds nothing; `grep -o 'og:[a-z]*" content="[^"]*' app/dist/index.html` shows the two new URLs (Review Focus 4, 5).
   - `git grep -n "yoshiryo2.github.io" -- app mobile packages` finds nothing; in `worker/` only the kept CORS origin and its test (Review Focus 1).
- [x] **Step 5:** Commit `feat: the site moves to trychoudo.com` and open the PR (title "Move the site to trychoudo.com"). PR body: merge only at the switch-over (Part 3 of the plan); the worker deploys from the same merge and keeps the old origin.

## Part 3: the switch-over (Ryo, ~10 minutes, at a quiet time)

1. Repo Settings → Pages → Custom domain: type `trychoudo.com`, Save. GitHub runs a DNS check (green tick when Part 1's records are live). From this moment the old address redirects to `trychoudo.com`, and the site looks broken (no styles) until step 2 deploys.
2. Merge the PR right away. The two workflows run: "Deploy to GitHub Pages" (site) and "Deploy fetch service" (the worker). Wait for both green ticks in the repo's Actions tab (~2–3 minutes).
3. When the Pages settings say the certificate is ready (can take up to 24 hours, usually minutes), tick **Enforce HTTPS**.
4. Check: open `https://trychoudo.com` in a private window: the page loads styled; paste a Uniqlo link: a size comes back (proves the fetch service accepts the new origin); open `https://yoshiryo2.github.io/Choudo/`: it lands on `trychoudo.com`; paste `trychoudo.com` in an iMessage/DM to yourself: the preview card shows.
5. Tell a chat it's done: it updates the project docs (status, brand profile's links, the videos plan) and writes the tiny follow-up that removes the old origin from the worker once the site has run on the new address for a few days.
