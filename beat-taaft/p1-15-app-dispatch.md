# P1-15 "Shareable collections" — APP + WEBSITE DISPATCH

**Spec:** `~/workspace/solvefind/beat-taaft/p1-15-collections-impl.md`
(§2–§9 — follow all of it; this dispatch adds grounding, sequencing,
and the deviations in §0). **Analysis:** `analysis-2026-12-26.md` §4
item 15 + §1 (TAAFT has 15,448 shareable collections; SolveFind has
Save but no shareable lists) + §5 do-not-copy list.

**Applies to:** app Space slug `solvefind-app` (source in
`~/workspace/ts-spaces/solvefind-app/`, live v30) + website Space slug
`solvefind` (live export `~/workspace/ts-spaces/solvefind/index.html`,
live v30).

## 0. STOP — read this first: what is already done, and the two deviations

### 0a. The app source is ALREADY EDITED by this session (direct edits, per task)
Unlike the P1-9 pattern (scratch copy + dispatch), the task ordered direct
source edits, so the files below already contain the P1-15 implementation.
**The coordinator must NOT re-apply the same text edits via
`artifact.edit`** — the old-text anchors in §9 no longer match (they are
the pre-edit text). The coordinator's job for the app is: verify the edits
are present (fixture §B + `git`-less checks below), then rebuild +
publish via the artifact tools. The §9 verbatim request is written as
verify-and-publish, not re-apply. If any anchor in §9 is found missing,
apply only that missing edit.

### 0b. Deviation 1 — `createCollection` returns the hash path, not an absolute URL
Impl §6 says `createCollection` returns `{publicId, url}`. The server has
no public origin to compose an absolute URL from (the app is unpublished
— see §0c), so `url` is the same-origin hash path `#/c/<publicId>` and
the client prefixes its own origin for Copy link (app:
`location.href.split("#")[0] + url`; website: `APP_ORIGIN + "/" + url`).
The fixture asserts this exactly (C3). No other response shape deviates,
except `getCollection` items embed the full `toolOut` record for catalog
tools (`{url, name, position, tool: toolOut | null}`) instead of the
spec's flat field list — a superset, so the client reuses `ToolCard`
verbatim with real badges/counts. Non-catalog items are `tool: null`
(rendered from stored name + URL).

### 0c. Deviation 2 — website collections ship DEGRADED (honest offline line)
Impl §7/§9: the website's collection UI rides the live app endpoint, and
the app origin is the P0-4 open question. **It is still open: the app is
unpublished, no public origin exists anywhere in the repo, and the
website's `APP_ORIGIN` is still `null` (live export line 863).** The
website patch therefore implements the full client (entry points,
transport, chooser, My-lists section) but the live behaviour until the
origin is recorded is the honest offline line: "Lists need the SolveFind
app — try again when you're back online" (impl §7 wording). The chooser
+ create + My-lists paths are proven in the sim test against a stubbed
endpoint (S6–S12); they go live the moment `APP_ORIGIN` is set — no
further website edit is needed for that. **Do not present the website
patch as a working live feature until the origin is recorded.**

### 0d. Incidental fix (pre-existing, found by typecheck)
`server/src/actions.ts` line ~854 (P1-10 code): `adminUpdateTool` called
`args.priceFromCurrency.toUpperCase()` when the field was `!== undefined`
— but the field is `nullable`, so a `null` currency crashed at runtime
and failed typecheck (`TS18047`). Fixed to `=== null ? null : ...toUpperCase()`
(null clears the currency, matching the amount/period handling). One line,
no behaviour change for string values. Recorded here so the parent is not
surprised by the diff line.

### 0e. Concurrent-edit note (transient, resolved)
While this session worked, P1-13 (dark mode) edits landed in the same
`client/src/App.tsx` (theme imports + `ThemeToggle` + `themePref` state,
`client/src/theme.ts`). A typecheck run mid-apply failed on the P1-13
imports alone (`Sun` + `./theme` unused); the final run is clean and the
fixture passes 98/98 against the merged file. No P1-15 code was lost in
the merge (fixture §B + §C re-run after the merge). If the coordinator
sees a typecheck failure on `Sun`/`theme` again, it is a P1-13 partial
state, not P1-15.

## 1. What was built (app)

1. **Schema + migration:** `collections` + `collection_items` tables
   (`server/src/schema.ts`); migration `drizzle/0016_collections.sql`
   (CREATE TABLEs + unique index on (collection_id, url) + indexes on
   collection_id, tool_id, owner_hash) + journal entry idx 15, tag
   `0016_collections`. **No catalog-version bump** — collections are
   fetched on demand, never from the cached catalog (stated in the
   migration header). Tables ship empty: 0 collections, never seeded.
2. **Pure helpers** (`server/src/collectionUtils.ts`, dependency-free):
   `genPublicId` (CSPRNG 10-char base62), `isValidPublicId`,
   `validateCollectionTitle` (1–80), `validateCollectionDescription`
   (≤200), `collectionUrlPath` (`#/c/<id>`), `normalizeCollectionUrl`
   (http(s) only), `displayNameForUrl` (name → hostname → URL),
   `isPermutation`. Caps: `COLLECTION_MAX_ITEMS = 100`,
   `COLLECTION_MAX_PER_DAY = 10`.
3. **Server actions** (`server/src/actions.ts`, 9 new, impl §6):
   `createCollection`, `addToCollection`, `removeFromCollection`,
   `reorderCollection`, `updateCollection`, `deleteCollection`,
   `getCollection` (public, typed not-found `found:false`, optional
   `browserToken` → `isOwner`), `myCollections`,
   `adminDeleteCollection` (requireAdmin). Ownership is
   `sha256("solvefind-vote:" + browserToken)` — the vote salt. Rate
   limits: shared 30/min signal bucket on every mutation + 10/day
   rolling-24h cap on create + 100-item cap. Adding never votes/saves
   (the collections block references neither `schema.votes` nor
   `schema.saves`; fixture B25 + C15).
4. **Client** (`client/src/App.tsx`):
   - Routes: `#/c/<publicId>` → `CollectionPage`; `#/my-lists` →
     `MyListsPage`. `#/collections` (curated index) and `#/best/<slug>`
     untouched. **Decision (recorded):** the impl's "`#/collections` or
     a tab in the saved view" was unusable as written — `#/collections`
     is already the curated index — so user lists live at `#/my-lists`
     (+ a "Your lists" card on the curated index + a "My lists" section
     in the Saved view linking to it). No new bottom-nav item (5 items
     already; the Saved-view section + index card are the entry points).
   - `CollectionsContext` (`browserToken`, `lists`, `listsLoaded`,
     `refreshLists`) + `collectionLink()` + `prettyMs()`.
   - `AddToListMenu` on `ToolCard` AND `ToolPage` (exactly 2 uses):
     chooser (own lists with real membership via one `getCollection`
     per list on open, `In this list ✓` + Remove, Add), `+ New list`
     inline form (title required, optional description, `Create list`),
     link + `Copy link` after create, ownership-fragility line.
   - `CollectionPage`: title/description, "A list made by a SolveFind
     visitor · Created <date> · N tools", "Listed in the order its
     maker chose — not a ranking.", unverified-mix warning, per-tool
     real badges/counts via `ToolCard` (active tools only), fallback
     row for dead/non-catalog items ("Link reported dead / no longer
     verified" / "Not yet verified" + Visit link), owner-only edit
     controls (Remove, Move up/down, Rename, Delete with two-tap
     permanent confirm) gated on `data.isOwner` (absent from the DOM
     for non-owners), not-found copy for unknown/deleted ids.
   - `MyListsPage`: title + item count + created date + public link +
     `Copy link` per list; empty state "You haven't made a list yet —
     add any tool to a list from its card." Never seeded.

## 2. What was built (website — patch only, NOT applied to the live export)

Patch + applier: `~/workspace/solvefind/beat-taaft/p1-15-collections-live-patch.py`
(12 edits, every anchor verified to hit exactly once against the live
v30 export) + diff `~/workspace/solvefind/beat-taaft/p1-15-collections-live.patch`
(208 diff lines). **The live export was NOT edited by this session.**
Contents: `.listbtn`/`.listflash`/`.mylists` CSS (+ first-rank pale
colour); mode-A transport (`callAppAction`, `fetchMyCollections`,
`myListIds`/`rememberMyList` in `solvefind-my-collections-v1`); `Add to
list` button on result rows, "More tools" rows and the detail modal;
`listFlash` (re-renders the view the visitor is on, Saved included);
modal chooser (`openListChooser`, `listAddTo`, `listRemoveFrom`,
`listCreate`) with membership, create form, link + Copy link;
`renderMyLists()` + `#myListsBox` in the Saved view (renders only when
the endpoint is reachable; empty with no origin); click delegation for
`[data-list]`, `[data-list-add]`, `[data-list-remove]`,
`[data-list-create]`, `[data-list-copy]`. Sim test:
`~/workspace/solvefind/beat-taaft/p1-15-collections-live-sim-test.js`
(13 checks, §8).

## 3. Do NOT touch (unchanged)
- Admin passphrase, Share links, votes/saves schema and actions
  (`toggleVote`, `setSave`, `syncSaves`, `signalCounts`), rate limiter
  (reused, not modified), Verified-5 logic, `getCatalog`, `seedCatalog`
  (no platform/collection fields added), `refreshLiveness`, migration
  0015, catalog version (still 14).
- Website: search, ranking, votes, trust strip, `APP_ORIGIN` value
  (still `null` — recording the origin is the owner's publish tap, not
  this build).

## 4. Verification already done (NOT on the live artifacts)

### 4a. `bun run typecheck` — clean, exit 0
Client + server, after all edits (and after the P1-13 merge, §0e).
One transient failure mid-apply on foreign P1-13 imports only; final
run clean.

### 4b. App fixture — 98/98 PASS
`~/workspace/solvefind/beat-taaft/p1-15-app-fixture.ts`
(`bun ~/workspace/solvefind/beat-taaft/p1-15-app-fixture.ts`).
- **A (16):** pure helpers — id format/uniqueness, title/desc
  boundaries (80/81, 200/201), URL rules, name fallback, permutation
  rules, caps.
- **B (25):** structural — schema tables + unique index, all 9 actions,
  migration 0016 (creates both tables, seeds nothing, no version bump),
  journal idx 15, routes `#/c/<id>` + `#/my-lists`, `CollectionPage` /
  `MyListsPage` / `AddToListMenu` (exactly 2 uses), all honest copy
  strings, edit controls owner-gated (2× `data.isOwner && (`), no
  directory/featured lists, vote-salt owner hash, collections block
  never touches votes/saves tables.
- **C (57):** live actions against a scratch copy of `app.db`
  (`/tmp/p1-15/fixture.db`, rebuilt from the live file + WAL sidecars
  every run; live `app.db` never written): migration applies, tables
  exist empty; create → random 10-char base62 id + hash-path URL;
  `myCollections` returns only the owner's lists, fresh browser sees
  []; `getCollection` found + `isOwner` true/false; add positions
  0/1/2, re-add no-op (`already:true`); non-catalog URL stores with
  hostname name and `tool:null`; **vote/save counts identical before
  and after every collection action (C15)**; non-owner add/remove/
  reorder/rename/delete all refused ("You don't own this list.");
  reorder permutation accepted, dropped/unknown URLs rejected;
  remove re-compacts positions 0..n-1; title/desc length rules enforced
  server-side; unknown id and sequential id `"1"` → `found:false`;
  10th list allowed / 11th rejected (seeded to 9 via SQL — the 30/min
  bucket fires first on sequential creates, by design); 100th item
  allowed at position 99 / 101st rejected (seeded to 99 via SQL);
  rate limit proven (fresh token: create + 29 adds succeed, 30th add
  refused "Too many taps"); delete → link dies with the not-found
  copy, id never re-issued; `adminDeleteCollection` with a real
  session row removes any list.
- Two fixture failures during development were fixture bugs, not code
  defects: (1) the admin-test victim reused a token already at its
  10/day cap — fresh token used; (2) two checks tripped on the
  migration header comment mentioning `catalog_version` and on a JSX
  line break in the fragility copy — checks corrected to match the
  statement / the copy halves.

### 4c. Website patch — `--check-only` PASS + sim test 13/13 PASS
- `python3 p1-15-collections-live-patch.py --check-only`: all 12 anchors
  hit exactly once in the live file. Full run wrote
  `/tmp/solvefind-p1-15-patched.html` + the `.patch` diff; both patched
  script blocks pass `node --check`.
- `node p1-15-collections-live-sim-test.js`: **13/13 PASS** (vm sandbox,
  patched scripts verbatim; S1–S13). Offline (`APP_ORIGIN` null): row
  button present; tap shows the exact offline line with **zero
  `/actions` calls**; modal tap shows the line inside the modal; Saved
  view has the box and it stays empty; a seeded `solvefind-my-collections-v1`
  is stored but never rendered. Live (origin faked to
  `https://app.example`, stubbed endpoint): chooser shows real
  membership + escaped titles; empty title rejected with no create
  call; create posts trimmed title/description + browser token, adds
  the tool, shows the app link + Copy link, remembers the id; Add /
  Remove call the right actions; My lists renders titles, real counts
  and app-origin links; failed endpoint → offline line, no seeded
  lists; Copy link writes the link to the clipboard; More-tools rows
  carry the button.
- Sim-test failures during development were harness bugs (cross-realm
  array compare, stub elements needing `getElementById` creation,
  `loadData`'s own reads counted as tap traffic, `esc()`'d apostrophes
  `&#39;` in assertions) — all fixed in the test, none in the patch.

## 5. Files changed / produced

App source (edited directly, per task):
- `~/workspace/ts-spaces/solvefind-app/server/src/schema.ts` (collections
  + collection_items tables)
- `~/workspace/ts-spaces/solvefind-app/server/src/collectionUtils.ts` (new)
- `~/workspace/ts-spaces/solvefind-app/server/src/actions.ts` (9 actions
  + helpers + 1-line P1-10 null-currency fix, §0d)
- `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx` (routes,
  context, chooser, CollectionPage, MyListsPage, Saved-view section,
  curated-index card)
- `~/workspace/ts-spaces/solvefind-app/drizzle/0016_collections.sql` (new)
- `~/workspace/ts-spaces/solvefind-app/drizzle/meta/_journal.json` (idx 15)

Beat-TAAFT work products:
- `~/workspace/solvefind/beat-taaft/p1-15-app-fixture.ts` (98 checks)
- `~/workspace/solvefind/beat-taaft/p1-15-collections-live-patch.py`
- `~/workspace/solvefind/beat-taaft/p1-15-collections-live.patch`
- `~/workspace/solvefind/beat-taaft/p1-15-collections-live-sim-test.js` (13 checks)
- `~/workspace/solvefind/beat-taaft/p1-15-app-dispatch.md` (this file)

Scratch only (not deliverables): `/tmp/p1-15/probe.db`, `/tmp/p1-15/fixture.db`,
`/tmp/solvefind-p1-15-patched.html`, `/tmp/solvefind-p1-15-script-2.js`,
`/tmp/solvefind-p1-15-script-3.js`. Live `app.db` never written to.

## 6. Apply order (the surfaces do not depend on each other for the build)
1. **App first:** verify + rebuild + publish `solvefind-app` (§9a).
   The website's live behaviour is the offline line until the app is
   published AND its origin is recorded — publishing the app alone does
   not enable website lists.
2. **Website second:** apply the patch to `solvefind` (§9b). It is safe
   to apply before the app is published (it degrades honestly), but the
   collection UI only becomes functional after step 1 + the origin is
   recorded in `APP_ORIGIN`.
3. **Then:** record the app origin in the website's `APP_ORIGIN` (one
   line, same origin P0-4/P1-14 need) and re-run the sim test's live
   checks against the real endpoint.

## 7. `artifact.edit` requests (exact text for the parent to apply)

### 7a. App — VERIFY + PUBLISH (do not re-apply the edits)
> P1-15 shareable collections are ALREADY implemented in the live
> `solvefind-app` source by the P1-15 builder (direct source edits, per
> task) — verify, then rebuild + publish; do NOT re-apply the edits
> below, their old-text anchors no longer match. Verify present:
>
> 1. `server/src/schema.ts`: `collections` + `collection_items` tables
>    (unique index `collection_items_collection_url_unique`).
> 2. `drizzle/0016_collections.sql` + journal entry idx 15 tag
>    `0016_collections`. No catalog-version bump (correct — collections
>    are fetched on demand).
> 3. `server/src/collectionUtils.ts` (new): `genPublicId`,
>    `validateCollectionTitle`/`validateCollectionDescription`,
>    `normalizeCollectionUrl`, `displayNameForUrl`, `isPermutation`,
>    caps 100 items / 10 lists per day.
> 4. `server/src/actions.ts`: 9 new actions — `createCollection`,
>    `addToCollection`, `removeFromCollection`, `reorderCollection`,
>    `updateCollection`, `deleteCollection`, `getCollection`,
>    `myCollections`, `adminDeleteCollection` — plus the 1-line
>    `priceFromCurrency` null fix in `adminUpdateTool` (null clears the
>    currency; a null previously crashed). Do NOT touch: admin
>    passphrase, Share links, votes/saves schema/actions, rate limiter,
>    Verified-5 logic, migration 0015, catalog version.
> 5. `client/src/App.tsx`: routes `#/c/<publicId>` (`CollectionPage`)
>    and `#/my-lists` (`MyListsPage`); `CollectionsContext`;
>    `AddToListMenu` on `ToolCard` AND `ToolPage`; "Your lists" card on
>    the curated Collections index; "My lists" section in the Saved view.
>
> After rebuild, run `bun run typecheck` (expect clean) and
> `bun ~/workspace/solvefind/beat-taaft/p1-15-app-fixture.ts` (expect
> 98/98) and the live checks in §8. Report: new build id, typecheck +
> fixture results, live audit results, and anything that could not be
> verified live.

### 7b. Website — APPLY THE PATCH
> Apply P1-15 shareable collections to live artifact `solvefind`
> (currently v30), per patch
> `~/workspace/solvefind/beat-taaft/p1-15-collections-live.patch`
> (applier `~/workspace/solvefind/beat-taaft/p1-15-collections-live-patch.py`,
> `--check-only` passes: all 12 anchors hit exactly once against the
> live export — verify again before applying; if any anchor fails, STOP
> and report which one moved instead of applying blindly). The patch
> adds, in order: `.listbtn`/`.listflash`/`.mylists` CSS (+ first-rank
> pale colour); mode-A transport helpers (`callAppAction`,
> `fetchMyCollections`, `myListIds`/`rememberMyList`); `Add to list`
> button on result rows, "More tools" rows and the detail modal;
> `listFlash()`; modal chooser (`openListChooser`, `listAddTo`,
> `listRemoveFrom`, `listCreate`) + `renderMyLists()`; click delegation
> for `[data-list]` / `[data-list-add]` / `[data-list-remove]` /
> `[data-list-create]` / `[data-list-copy]`; `#myListsBox` +
> `renderMyLists()` call in the Saved view. It does NOT set `APP_ORIGIN`
> (still `null` — the app is unpublished) and does NOT touch search,
> ranking, votes, or the trust strip. After rebuild, run
> `node ~/workspace/solvefind/beat-taaft/p1-15-collections-live-sim-test.js`
> (expect 13/13) and the live checks in §8. Report: new build id, sim
> results, live audit results, and anything that could not be verified
> live.

## 8. Live checks still needed after publish (browser required)

App (after §7a):
1. Create a list from a tool card: title required, link returned,
   `Copy link` copies the `#/c/<id>` URL; the link opens in a fresh
   browser (no token, no storage) showing title, description, "A list
   made by a SolveFind visitor", items in creator order, real badges/counts.
2. Add a tool to a list: its vote count and save count are identical
   before/after (check the numbers on the row, not just the code).
3. An unverified tool in a list shows "Not yet verified" + the page's
   some-not-verified warning; a demoted (failed) tool shows the dead note
   with its Visit link kept.
4. Non-owner opening the public page sees no edit controls (Remove /
   Move up/down / Rename / Delete absent from the DOM, not just hidden).
5. `myCollections` in a fresh browser is empty; a deleted list's link
   returns "This list doesn't exist (or was deleted)."
6. 390px audit, 0px overflow, on the public page, the chooser and My
   lists — the hard acceptance, NOT verifiable from this session (no
   live browser). The chooser panel and the owner-control rows wrap
   (`flex-wrap`); record what was changed if it fails.
7. No regression: Excel Verified-5 order, trust strip, votes/saves 0/0,
   P1-9 platform chips, P1-7 show-all, P1-6 compare, Just Landed,
   curated `#/collections` index (a user list must never appear there).

Website (after §7b):
8. With `APP_ORIGIN` still null: every "Add to list" tap shows exactly
   "Lists need the SolveFind app — try again when you're back online"
   (row, More-tools row, modal, Saved view); the Saved view shows no
   My-lists content; no list is ever rendered from localStorage alone.
9. After the app origin is recorded (step §6.3): the chooser opens with
   real lists, create + add work end to end, My lists renders with app
   links — re-run S6–S12 live, not just in simulation.
10. 390px audit with the "Add to list" button on every row — no overflow
    from the extra control (it reuses the quiet `.savebtn` treatment).

## 9. Open questions / risks for the parent
- **App origin URL** (P0-4 open question 1, still open) gates the
  website's collection UI and the public link itself. One origin,
  recorded once, shared by P0-4, P1-14 and this feature.
- **No-sign-up ownership is fragile by design** (impl §2): clearing
  browser data loses edit access. Durable ownership (account, email
  link, recovery code) is a new feature, not a tweak.
- **Moderation posture** (impl §3): unlisted + admin-delete only. No
  "Report this list" control in this build.
- **The 30/min shared signal bucket** caps list-building speed: 100
  items take ~4 minutes of tapping; that is the spec's limiter, not a
  bug — but it means the 100-item cap is only reachable across minutes.
- **Website collections depend on the live app endpoint.** If the app
  is down, the website's list UI degrades to the honest offline line.
