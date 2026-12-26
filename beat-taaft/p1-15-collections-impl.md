# P1-15 — Shareable collections — IMPLEMENTATION BRIEF

**Spec:** `analysis-2026-12-26.md` §4 item 15. **Analysis context:** §1
(TAAFT: 15,449 Collections — users create/share lists), §3 row 17
(SolveFind: Save exists, no shareable lists — TAAFT ahead).
**Honesty constraint (from the task): keep votes/saves honest — counts
are real, lists are the user's own.**
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** app artifact `solvefind-app` first (it has the server +
saves table), then the website (read + create via the app's actions, same
pattern as P0-4 mode A). A collection is a user-created list of tools
with a public link — not a ranking, not a vote, not a curated editorial
list.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~22:10 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28) — predates the fix round, trust-strip
  guard, placeholder fix, typeDemo removal. Anchors below are repo
  anchors; verify live. Do not reintroduce `typeDemo()`.
- **Saves today:** website — `localStorage` (per-browser saved set);
  app — server-side `saves` table (one row per (tool_id, voterHash)),
  `save_count` per tool, 0 saves everywhere (26 Dec 2026). There is a
  Saved view on both surfaces. There is **no list, no list name, no
  share link, no public page** anywhere.
- **App server today** (`server/src/actions.ts`, verified 26 Dec):
  actions include `getCatalog`, `catalogVersion`, `seedCatalog`,
  `vote`, `save` (presumed — verify live; the saves table exists in
  `schema.ts` and the client has a save action), `refreshLiveness`,
  admin actions. No collection action, no `collections` table.
- **App routes today:** home, solve/search, category, `#/tools/<slug>`,
  `#/compare/<a>-vs-<b>`, saved view, admin tab. P1-8 adds `#/top-100`.
  P1-15 adds `#/c/<id>` (public collection page) + a "My collections"
  view (see §5).
- **Counts (26 Dec 2026, do NOT hardcode):** 0 votes, 0 saves. 733
  verified alive on the website (commit `91a350a`); 722 active expected
  in the app after migration 0012. Collections start at 0 — the feature
  ships with an empty "My collections" state, never with seeded example
  collections (a seeded collection would be a fabricated list presented
  as a user's).

## 2. What a collection is (and is not)

- **A collection is:** a named list of tools, created by a visitor, in
  their browser, stored server-side (app) under their browser token
  hash. It has a title (visitor-written), an optional one-line
  description (visitor-written), an ordered list of tool URLs, a
  creation date, and a public link. It is **the user's own list** —
  the title and the selection are theirs, and the page says so
  ("A list made by a SolveFind visitor" — never "SolveFind's picks",
  never "Best tools for X" as an editorial claim).
- **A collection is not:** a ranking (order is the creator's order,
  not a quality order — the page never numbers tools as "1st, 2nd,
  3rd best"); a vote (adding a tool to a collection does not vote for
  it, and does not change its vote count); a Verified-5 (a collection
  may include unverified tools — see §3 for how those are shown);
  an editorial list (no SolveFind-curated collections ship with the
  feature, and no staff picks are added later without a separate
  decision).
- **Visibility:** every collection is **public by link** (anyone with
  the link can view it) and **unlisted** (no public directory of
  collections, no index page, no "browse collections" — TAAFT has
  15,448 public collections; SolveFind does not publish a directory,
  because a directory of user lists is a moderation surface SolveFind
  does not staff). A collection is discoverable only through its link.
  There is no search over collections and no "featured collections".
- **No sign-in, no accounts.** Ownership is the browser token (same
  design as votes/saves: the server stores only the hash). Losing the
  browser (new device, cleared storage) loses edit access to the
  collection — the public link still works for viewing. This limit is
  stated on the creation UI in one line ("Saved in this browser — if
  you clear this browser's data, you can't edit this list again").
  That is the honest cost of no-sign-up collections.

## 3. Data model

### App — new tables (`server/src/schema.ts`, one migration, next sequential number)

```sql
collections (
  id            integer primary key autoincrement,
  public_id     text not null unique,   -- short id for the URL, see §5
  title         text not null,          -- visitor-written, max 80 chars
  description   text,                   -- visitor-written, max 200 chars, nullable
  owner_hash    text not null,          -- sha256("solvefind-vote:" + browserToken), same as votes
  created_at    integer (timestamp_ms) not null,
  updated_at    integer (timestamp_ms) not null
)
collection_items (
  id            integer primary key autoincrement,
  collection_id integer not null references collections(id),
  tool_id       integer references tools(id),  -- nullable: URL may not be in the catalog
  url           text not null,          -- canonical URL, the durable key
  position      integer not null,        -- creator's order, 0-based
  added_at      integer (timestamp_ms) not null,
  unique(collection_id, url)
)
```

- **Tool membership rule:** any tool URL can be added — verified or
  not. The public page shows each item's **real status**: verified
  tools show the verified-alive badge + checked date (same as rows);
  unverified tools show the `badge.unverified` treatment ("Not yet
  verified") and are never presented as verified. A collection
  containing unverified tools is not a Verified-5 and the page says
  so ("Some tools in this list are not yet verified — check the badge
  on each one").
- **Dead tools in a collection:** if a tool is later demoted (dead
  link), it stays in the collection (the creator's list is their list)
  but renders with a "Link reported dead / no longer verified" note
  (the same demotion signal the rows carry) and its Visit link is
  still shown (the visitor can check for themselves). A collection
  never silently drops an item. The creator can remove it.
- **Title/description are visitor content.** They are stored verbatim
  and rendered escaped (same `esc()` discipline as tool descs).
  Length caps (80 / 200) are enforced server-side (zod) and
  client-side. No profanity filter is built (no moderation staffing);
  the unlisted-by-design rule (§2) is the mitigation — a bad list is
  visible only to whoever holds its link. If abuse is reported, the
  admin can delete a collection by `public_id` (admin action, §6).
  Record this as the moderation posture; do not build a filter here.

### Website — no new data file
- The website holds no collections data. It reads collections via the
  app's public actions (§6) and stores the creator's own collection
  ids in `localStorage` (`solvefind-my-collections-v1` — the list of
  `public_id`s this browser created, so "My collections" can be shown
  without an account). The website never writes a collections file.

## 4. Creation — the flow (both surfaces)

1. **Entry point:** on any tool row / card / modal / tool page, next
   to Save, a control `Add to list` (website: in `.actions`; app: in
   `ToolCard` / `ToolPage` action row). Tapping it opens a small
   chooser: the browser's existing collections (from the localStorage
   list + a server lookup by owner hash — see below) + `+ New list`.
2. **New list:** a one-field inline form (title input, optional
   description input, `Create list` button). Title is required (1–80
   chars); an empty title is rejected client-side with "Give the list
   a name". On create, the server returns the `public_id` and the
   public link; the tool is added as position 0; the UI shows the
   link with a `Copy link` button.
3. **Add to existing:** one tap adds the tool to the end of that list
   (next `position`). The control changes to `Added ✓` for that list.
   Adding a tool already in the list is a no-op (the chooser shows
   `In this list ✓` and offers `Remove`).
4. **Remove / reorder / rename / delete (owner only):** on the "My
   collections" view and on the public page when the viewing browser
   owns the list (owner hash matches): remove an item (one tap),
   move up/down (reorder — position is the creator's order, and the
   public page renders it), rename (title edit), delete the whole
   list (with a confirm — deletion is permanent, there is no trash;
   the confirm copy says so). Non-owners see no edit controls at all
   (the page does not reveal that edit controls exist).
5. **Ownership check:** the client sends its `browserToken` with
   mutating actions; the server hashes it and compares to
   `owner_hash`. A mismatch is a 403 with no further detail. The
   browser token is the same persistent random token the app client
   already generates for votes (verify live what it is called; the
   website generates one per P0-4 mode A and stores it as
   `sf-browser-token`).
6. **"My collections" view:** website — a section in the Saved view
   (or a link from it) listing this browser's collections (title +
   item count + public link + Copy link); app — a route/view
   (`#/collections` or a tab in the saved view — builder's call,
   record which shipped) with the same list. Empty state: "You
   haven't made a list yet — add any tool to a list from its card."
   Never seeded, never example lists.

## 5. The public link + what a visitor sees

### Link format
- **Format:** `#/c/<public_id>` on the app (same hash-routing as
  `#/tools/<slug>`); on the website, the public link **is the app
  link** (the website has no server to serve a collection page — the
  link points at the app origin, e.g.
  `https://<app-origin>/#/c/<public_id>`). The website's "Copy link"
  copies the app URL. The app origin is the same one P0-4 needs (§6
  open question) — one origin, recorded once.
- **`public_id`:** 10 characters, URL-safe base62 (`a-zA-Z0-9`),
  generated server-side with a CSPRNG, checked unique against the
  table. Not sequential (no enumeration: `/c/1`, `/c/2` must not walk
  the directory), not derived from the title (no slug guessing). The
  full URL is the only way in — that is what "unlisted" means.
- **No vanity slugs, no custom URLs.** A title-derived slug would let
  anyone guess a collection's URL from its title. Random id only.

### The public page (`#/c/<public_id>`)
- Header: collection title (visitor-written, escaped), description
  (if any), meta line: "A list made by a SolveFind visitor · Created
  <date> · N tools". **No author name** (there are no accounts and no
  names are collected — "a SolveFind visitor" is the whole attribution).
- Items: one row per tool, in the creator's `position` order, with the
  same row contents as a result row (rank = position+1 as a plain
  number, **not** a quality rank — the page labels the column "Order"
  or shows no rank header at all, so the numbers are never read as a
  ranking; name, desc, Best for, free badge with P0-3 date, verified
  badge or unverified badge, Visit tool direct link, vote, save).
  Vote/save on a collection row work exactly as on a result row (same
  handlers, same counts — the counts are the tool's real counts, not
  the collection's).
- **Counts on the page are real and labelled:** "N tools in this
  list" (the item count), per-tool vote/save counts (the tool's real
  counts). There is no "collection votes", no "collection saves", no
  follower count, no view count on the page (see P1-10 §4 — no view
  counting exists). A collection's popularity is not measured or shown.
- **What a visitor cannot do:** vote on the collection, save the
  collection as a whole (they can save its individual tools), comment,
  or see who made it. The page has no comment box and no like button.
- **Missing/unknown id:** `#/c/<id>` with no matching collection
  renders "This list doesn't exist (or was deleted)." — no redirect,
  no suggestion of another list, no enumeration hint.
- **Deleted collection:** the link dies with the same message. A
  deleted list is gone — the URL is not recycled (a `public_id` is
  never re-issued).
- **SEO:** the page is client-rendered (hash route), so it is not a
  static indexable surface — that is consistent with "unlisted". Do
  not add a static collection directory (P2-19 is for task pages, not
  user lists). If the owner later wants indexable collections, that is
  a separate decision with moderation implications.

## 6. Server actions (app — new, in `server/src/actions.ts`)

| Action | Auth | Request → Response |
|---|---|---|
| `createCollection` | public (browserToken) | `{title, description?, browserToken}` → `{publicId, url}`. Title 1–80 chars, description ≤ 200 chars (zod). Rate limit: max 10 collections per browser token per day (same bucket style as votes). |
| `addToCollection` | owner (browserToken hash must match) | `{publicId, url, browserToken}` → `{ok, position}`. URL must be a valid http(s) URL; `tool_id` resolved by canonical URL match when the tool is in the catalog, else null. Max 100 items per collection (server-enforced; the UI says so at 100). |
| `removeFromCollection` | owner | `{publicId, url, browserToken}` → `{ok}`. Positions re-compacted (0..n-1, no gaps). |
| `reorderCollection` | owner | `{publicId, orderedUrls[], browserToken}` → `{ok}`. The array is the new full order; server validates it is a permutation of the current items. |
| `updateCollection` | owner | `{publicId, title?, description?, browserToken}` → `{ok}`. Same length rules as create. |
| `deleteCollection` | owner | `{publicId, browserToken}` → `{ok}`. Deletes the collection + its items. `public_id` never re-issued. |
| `getCollection` | public, no-auth | `{publicId}` → `{title, description, createdAt, items: [{url, name, slug?, category?, sub?, free?, desc?, best?, verified?, checked?, voteCount, saveCount, position}]}`. Items resolve tool records from the catalog by URL (canonical match); items not in the catalog render from the stored URL + name (the name stored at add time — add a `name` column to `collection_items` at add time so a non-catalog item still has a display name). Missing collection → a typed not-found (not an exception the client has to parse from a 500). |
| `myCollections` | public (browserToken) | `{browserToken}` → `{collections: [{publicId, title, itemCount, createdAt, updatedAt}]}`. Owner-hash lookup; returns only this browser's lists. |
| `adminDeleteCollection` | admin-only | `{publicId}` → `{ok}`. The moderation escape hatch (§3). Logged in the admin action log if one exists. |

- **No new vote/save semantics:** adding to a collection never votes
  or saves; the `vote`/`save` actions are untouched. The `saves`
  table is untouched — a "collection" is not a kind of save.
- **Rate limits:** reuse the existing limiter (30/min per token) for
  all mutating actions, plus the 10-collections/day cap on create and
  the 100-items cap per collection.

## 7. Website implementation (read + create via the app)

- The website has no server, so every collection action is a POST to
  the app's `/actions` endpoint (same transport as P0-4 mode A / P1-14
  primary path — same origin, same CORS question; the builder records
  pass/fail once and all three features ride it).
- **Read path:** the website fetches a collection only when a visitor
  opens a collection link — and a collection link *is* an app link
  (§5), so the website never renders a collection page. The website's
  job is: `Add to list` chooser + create + "My collections" list (via
  `myCollections`) + `Copy link`. All of those are POSTs to the app.
- **Offline/unreachable:** if the app endpoint is unreachable, the
  `Add to list` control shows "Lists need the SolveFind app — try
  again when you're back online" (honest, one line, no silent failure).
  There is no localStorage-only collection mode — a list that exists
  only in one browser's localStorage is not a shareable list, and
  presenting it as one would be a lie. If P0-4 mode B (static export)
  is the standing design, collections on the website are still served
  by the live app endpoint (a static export cannot create a list) —
  the website's collection UI requires the live endpoint and says so
  when it is absent.
- **The website's Saved view** gains the "My collections" section
  (§4) once the endpoint is reachable; until then it shows nothing
  (no dead control).

## 8. Acceptance criteria

1. Create a list from a tool card (both surfaces): title required,
   link returned, `Copy link` copies the `#/c/<public_id>` URL.
2. Opening the link in a fresh browser (no token, no storage) shows
   the public page: title, description, "A list made by a SolveFind
   visitor", items in creator order, real per-tool badges/counts.
3. Adding a tool to a collection does **not** change its vote count
   or save count (verified: counts before/after identical).
4. An unverified tool in a collection shows the "Not yet verified"
   badge; the page states some tools are not yet verified. No
   unverified tool is presented as verified.
5. Non-owner opening the public page sees no edit controls (remove /
   reorder / rename / delete absent from the DOM, not just hidden).
6. `public_id` is random 10-char base62; sequential ids do not work;
   a deleted list's link returns the not-found copy; ids are never
   re-issued.
7. Limits enforced server-side: title > 80 chars rejected; 101st item
   rejected; 11th collection in a day rejected; a non-owner mutation
   returns 403.
8. "My collections" lists only the creating browser's lists; a fresh
   browser sees the empty state (never another browser's lists, never
   seeded lists).
9. Website with the app endpoint unreachable: `Add to list` shows the
   honest offline line (§7); no localStorage-only list is presented
   as shareable.
10. `bun run typecheck` passes; probe suite `node probe-verify.js`
    still passes (no ranking change). 390px audit clean on the public
    page and the chooser.

## 9. Open questions / risks for the parent

- **App origin URL** (P0-4 open question 1) gates the website's
  collection UI and the public link itself. One origin, recorded once,
  shared by P0-4, P1-14 and this brief.
- **No-sign-up ownership is fragile by design** (§2): clearing browser
  data loses edit access. If the owner wants durable ownership (an
  account, an email link, a recovery code), that is a new feature with
  auth implications — not a tweak to this brief.
- **Moderation posture** (§3): unlisted + admin-delete only. If a
  collection is reported (there is no report control on collections in
  this brief), the only route is the owner telling Muse the link. A
  "Report this list" control is a sensible follow-up, not included here.
- **100-item cap / 10-lists-per-day cap** are the brief's numbers, not
  the owner's. Either can move by changing one constant.
- **Website collections depend on the live app endpoint.** If the app
  is down, the website's list UI degrades to the honest offline line.
  That is accepted in this brief; a website-native list store would be
  a different (localStorage-only, non-shareable) feature and is
  explicitly not built here.
