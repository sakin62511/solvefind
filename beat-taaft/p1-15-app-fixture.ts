// P1-15 "Shareable collections" — APP FIXTURE (run AFTER the parent applies
// the dispatch, or after the builder's direct source edits — it imports the
// live app source, so it fails at import time until then, which is expected).
//
// Three parts:
//   A. Pure helpers (server/src/collectionUtils.ts) — ids, validation, caps.
//   B. Structural — the schema, migration + journal, all 9 actions, and the
//      client routes/components/copy are present in the edited source.
//   C. Live actions against a SCRATCH copy of app.db (/tmp/p1-15/fixture.db,
//      rebuilt from the live file + its WAL sidecars on every run — the live
//      app.db is never written to): create/add/get/reorder/remove/update/
//      delete/myCollections/adminDelete, caps, 403, not-found, and the
//      vote/save invariance (adding to a list never changes a vote count
//      or a save count).
//
// The 30/min shared signal bucket makes the 100-item and 10-lists-per-day
// caps untestable by 100 sequential action calls (the limiter fires first,
// by design — impl §6). So the caps are tested by SQL-seeding to one below
// the cap and taking the last step through the public action.
//
// Usage: bun ~/workspace/solvefind/beat-taaft/p1-15-app-fixture.ts
// Exit code 0 = all checks pass.
import { Database } from "bun:sqlite";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { drizzle } from "/home/hatch/workspace/ts-spaces/solvefind-app/node_modules/drizzle-orm/bun-sqlite";
import * as schema from "/home/hatch/workspace/ts-spaces/solvefind-app/server/src/schema.ts";
import { Actions } from "/home/hatch/workspace/ts-spaces/solvefind-app/server/src/actions.ts";
import {
  COLLECTION_MAX_ITEMS, COLLECTION_MAX_PER_DAY, collectionUrlPath,
  displayNameForUrl, genPublicId, isPermutation, isValidPublicId,
  normalizeCollectionUrl, validateCollectionDescription, validateCollectionTitle,
} from "/home/hatch/workspace/ts-spaces/solvefind-app/server/src/collectionUtils.ts";

const APP = "/home/hatch/workspace/ts-spaces/solvefind-app";
const SCRATCH_DIR = "/tmp/p1-15";
const SCRATCH_DB = `${SCRATCH_DIR}/fixture.db`;

let pass = 0;
let fail = 0;
const failures: string[] = [];
function check(name: string, cond: boolean, extra = "") {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; failures.push(name); console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}
async function expectThrow(name: string, fn: () => Promise<unknown>, match: string) {
  try {
    await fn();
    check(name, false, "did not throw");
  } catch (e) {
    check(name, e instanceof Error && e.message.includes(match), e instanceof Error ? `got: ${e.message}` : "non-Error thrown");
  }
}
function srcHas(path: string, needle: string, name: string) {
  check(name, readFileSync(path, "utf8").includes(needle));
}
function srcCount(path: string, needle: string, want: number, name: string) {
  const n = readFileSync(path, "utf8").split(needle).length - 1;
  check(name, n === want, `found ${n}, want ${want}`);
}

/* ================= A. Pure helpers ================= */
{
  const ids = new Set(Array.from({ length: 200 }, () => genPublicId()));
  check("A1 publicId: 10 chars, base62", [...ids].every((id) => /^[A-Za-z0-9]{10}$/.test(id)));
  check("A2 publicId: 200 ids, 200 unique (no sequence)", ids.size === 200);
  check("A3 isValidPublicId accepts 10-char base62", isValidPublicId("aB3xY9qW2z") === true);
  check("A4 isValidPublicId rejects sequential ids", isValidPublicId("1") === false && isValidPublicId("12345678901") === false);
  check("A5 isValidPublicId rejects non-base62", isValidPublicId("aB3xY9qW2!") === false);
  check("A6 title: valid + trimmed", (() => { const r = validateCollectionTitle("  My list "); return "title" in r && r.title === "My list"; })());
  check("A7 title: empty rejected with 'Give the list a name'", (() => { const r = validateCollectionTitle("   "); return "error" in r && r.error === "Give the list a name."; })());
  check("A8 title: 80 chars ok, 81 rejected", (() => {
    const ok = validateCollectionTitle("x".repeat(80));
    const bad = validateCollectionTitle("x".repeat(81));
    return "title" in ok && "error" in bad;
  })());
  check("A9 description: absent -> null, blank -> null", (() => {
    const a = validateCollectionDescription(undefined);
    const b = validateCollectionDescription("  ");
    return "description" in a && a.description === null && "description" in b && b.description === null;
  })());
  check("A10 description: 200 ok, 201 rejected", (() => {
    const ok = validateCollectionDescription("x".repeat(200));
    const bad = validateCollectionDescription("x".repeat(201));
    return "description" in ok && "error" in bad;
  })());
  check("A11 url: https ok, http ok, ftp rejected, junk rejected", (
    normalizeCollectionUrl("https://example.com/a") === "https://example.com/a" &&
    normalizeCollectionUrl("http://example.com/") === "http://example.com/" &&
    normalizeCollectionUrl("ftp://example.com/") === null &&
    normalizeCollectionUrl("not a url") === null &&
    normalizeCollectionUrl("  https://example.com/a  ") === "https://example.com/a"
  ));
  check("A12 displayName: supplied name wins, else hostname", (
    displayNameForUrl("https://example.com/x", "My Tool") === "My Tool" &&
    displayNameForUrl("https://www.example.com/x") === "example.com" &&
    displayNameForUrl("https://example.com/x", "   ") === "example.com"
  ));
  check("A13 permutation: same set any order ok", isPermutation(["a", "b", "c"], ["c", "a", "b"]) === true);
  check("A14 permutation: dropped / added / dup rejected", (
    isPermutation(["a", "b", "c"], ["a", "b"]) === false &&
    isPermutation(["a", "b"], ["a", "b", "c"]) === false &&
    isPermutation(["a", "b", "c"], ["a", "a", "b"]) === false &&
    isPermutation(["a", "b"], ["a", "x"]) === false
  ));
  check("A15 collectionUrlPath is the hash path", collectionUrlPath("aB3xY9qW2z") === "#/c/aB3xY9qW2z");
  check("A16 caps are the brief's numbers", COLLECTION_MAX_ITEMS === 100 && COLLECTION_MAX_PER_DAY === 10);
}

/* ================= B. Structural ================= */
{
  const schemaSrc = `${APP}/server/src/schema.ts`;
  const actionsSrc = `${APP}/server/src/actions.ts`;
  const appSrc = `${APP}/client/src/App.tsx`;
  const mig = `${APP}/drizzle/0016_collections.sql`;
  const journal = `${APP}/drizzle/meta/_journal.json`;
  srcHas(schemaSrc, 'export const collections = sqliteTable("collections"', "B1 schema: collections table");
  srcHas(schemaSrc, 'export const collectionItems = sqliteTable("collection_items"', "B2 schema: collection_items table");
  srcHas(schemaSrc, 'uniqueIndex("collection_items_collection_url_unique")', "B3 schema: unique(collection_id, url)");
  for (const a of ["createCollection", "addToCollection", "removeFromCollection", "reorderCollection", "updateCollection", "deleteCollection", "getCollection", "myCollections", "adminDeleteCollection"]) {
    srcHas(actionsSrc, `${a}: defineAction(`, `B4 action present: ${a}`);
  }
  check("B5 migration 0016 exists and creates both tables", existsSync(mig)
    && readFileSync(mig, "utf8").includes("CREATE TABLE collections")
    && readFileSync(mig, "utf8").includes("CREATE TABLE collection_items"));
  check("B6 migration 0016 seeds nothing and bumps no catalog version",
    !readFileSync(mig, "utf8").includes("INSERT INTO collections") &&
    !readFileSync(mig, "utf8").includes("INSERT INTO settings"));
  check("B7 journal has the 0016 entry (idx 15)", (() => {
    try {
      const j = JSON.parse(readFileSync(journal, "utf8")) as { entries: { idx: number; tag: string }[] };
      return j.entries.some((e) => e.idx === 15 && e.tag === "0016_collections");
    } catch { return false; }
  })());
  srcHas(appSrc, '{ view: "collection"; id: string }', "B8 client route: collection view");
  srcHas(appSrc, 'if (head === "c" && arg) return { view: "collection", id: arg };', "B9 client route: #/c/<id> parses");
  srcHas(appSrc, 'if (head === "my-lists") return { view: "myLists" };', "B10 client route: #/my-lists parses");
  srcHas(appSrc, "function CollectionPage(", "B11 client: CollectionPage exists");
  srcHas(appSrc, "function MyListsPage(", "B12 client: MyListsPage exists");
  srcHas(appSrc, "function AddToListMenu(", "B13 client: AddToListMenu exists");
  srcCount(appSrc, "<AddToListMenu tool=", 2, "B14 AddToListMenu on ToolCard AND ToolPage (exactly 2)");
  srcHas(appSrc, "A list made by a SolveFind visitor", "B15 public page attribution copy");
  srcHas(appSrc, "This list doesn't exist (or was deleted).", "B16 not-found copy on client + server");
  srcHas(appSrc, "You haven't made a list yet — add any tool to a list from its card.", "B17 empty-state copy (never seeded)");
  check("B18 ownership-fragility line", (() => {
    const s = readFileSync(appSrc, "utf8");
    // The copy spans a JSX line break in AddToListMenu, so match the halves.
    return s.includes("Saved in this browser") && s.includes("can't edit this list again");
  })());
  srcHas(appSrc, "Some tools in this list are not yet verified — check the badge on each one.", "B19 unverified-mix warning copy");
  srcHas(appSrc, "Listed in the order its maker chose — not a ranking.", "B20 order-is-not-a-ranking line");
  srcHas(appSrc, "Link reported dead / no longer verified", "B21 dead-item note copy");
  check("B22 edit controls are owner-gated in the DOM (data.isOwner)", (() => {
    const s = readFileSync(appSrc, "utf8");
    return s.includes("{data.isOwner && (") && (s.split("{data.isOwner && (").length - 1) === 2;
  })());
  check("B23 no collection directory / featured lists", !readFileSync(appSrc, "utf8").includes("Browse collections")
    && !readFileSync(appSrc, "utf8").includes("Featured collections"));
  srcHas(actionsSrc, 'sha256(`solvefind-vote:${browserToken}`)', "B24 owner hash uses the vote salt");
  check("B25 collection actions never touch the votes/saves tables", (() => {
    const s = readFileSync(actionsSrc, "utf8");
    const start = s.indexOf("createCollection: defineAction(");
    const end = s.indexOf("adminResetVotes: defineAction(");
    const block = s.slice(start, end);
    return start > 0 && end > start && !block.includes("schema.votes") && !block.includes("schema.saves")
      && s.includes("toggleVote: defineAction(") && s.includes("setSave: defineAction(");
  })());
}

/* ================= C. Live actions on a scratch DB ================= */
mkdirSync(SCRATCH_DIR, { recursive: true });
for (const suffix of ["", "-wal", "-shm"]) {
  const from = `${APP}/app.db${suffix}`;
  if (existsSync(from)) copyFileSync(from, `${SCRATCH_DB}${suffix}`);
}
rmSync(`${SCRATCH_DB}-journal`, { force: true });
const sqlite = new Database(SCRATCH_DB);
{
  const mig = readFileSync(`${APP}/drizzle/0016_collections.sql`, "utf8");
  for (const stmt of mig.split("--> statement-breakpoint")) {
    const body = stmt.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n").trim();
    if (body) sqlite.exec(body);
  }
}
check("C0 migration 0016 applies to a scratch copy (tables exist, empty)", (() => {
  const t = sqlite.query("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('collections','collection_items')").all() as { name: string }[];
  const n = (sqlite.query("SELECT COUNT(*) AS n FROM collections").get() as { n: number }).n;
  return t.length === 2 && n === 0;
})());
const db = drizzle(sqlite, { schema });
const ctx = { db: () => db, viewer: { isOwner: true }, invalidateQueries: () => undefined } as never;
const A = Actions as unknown as Record<string, { handler: (ctx: never, args: never) => Promise<never> }>;
async function call(action: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  return (await A[action]!.handler(ctx, args as never)) as unknown as Record<string, unknown>;
}
function ownerHash(token: string): string {
  return new Bun.CryptoHasher("sha256").update(`solvefind-vote:${token}`).digest("hex");
}
function sql<T>(q: string, ...params: unknown[]): T {
  return sqlite.query(q).get(...(params as [])) as T;
}
function sqlAll<T>(q: string, ...params: unknown[]): T[] {
  return sqlite.query(q).all(...(params as [])) as T[];
}

const TOKEN_A = "fixture-token-a-aaaaaaaaaaaaaaaa";
const TOKEN_B = "fixture-token-b-aaaaaaaaaaaaaaaa";
const GPTEXCEL = "https://gptexcel.uk/";
const CHATGPT = "https://chatgpt.com/";
const CLAUDE = "https://claude.com/";
const NONCATALOG = "https://not-in-the-catalog.example/tools/x";

const gptRow = sql<{ id: number }>("SELECT id FROM tools WHERE url = ?", GPTEXCEL);
const chatRow = sql<{ id: number }>("SELECT id FROM tools WHERE url = ?", CHATGPT);
check("C1 fixture tools exist in the scratch catalog", gptRow?.id > 0 && chatRow?.id > 0);
const votesBefore = new Map<number, number>();
const savesBefore = new Map<number, number>();
for (const id of [gptRow.id, chatRow.id]) {
  votesBefore.set(id, (sql<{ n: number }>("SELECT COUNT(*) AS n FROM votes WHERE tool_id = ?", id)).n);
  savesBefore.set(id, (sql<{ n: number }>("SELECT COUNT(*) AS n FROM saves WHERE tool_id = ?", id)).n);
}

const created = await call("createCollection", { title: "  Excel helpers I actually use ", browserToken: TOKEN_A });
check("C2 create: publicId is a random 10-char base62 id", typeof created.publicId === "string" && /^[A-Za-z0-9]{10}$/.test(created.publicId as string));
check("C3 create: url is the hash path", created.url === `#/c/${created.publicId}`);
const PID = created.publicId as string;

const mineA = await call("myCollections", { browserToken: TOKEN_A });
check("C4 myCollections (owner): lists only this browser's lists", (mineA.collections as { publicId: string }[]).length === 1
  && (mineA.collections as { title: string }[])[0]!.title === "Excel helpers I actually use");
const mineB = await call("myCollections", { browserToken: TOKEN_B });
check("C5 myCollections (fresh browser): empty, never another browser's lists", (mineB.collections as unknown[]).length === 0);

const pubAnon = await call("getCollection", { publicId: PID });
check("C6 get (no token): found, not owner, 0 items", pubAnon.found === true && pubAnon.isOwner === false
  && (pubAnon.items as unknown[]).length === 0 && pubAnon.title === "Excel helpers I actually use");
const pubOwner = await call("getCollection", { publicId: PID, browserToken: TOKEN_A });
check("C7 get (owner token): isOwner true", pubOwner.isOwner === true);

const add1 = await call("addToCollection", { publicId: PID, url: GPTEXCEL, name: "GPTExcel", browserToken: TOKEN_A });
check("C8 add GPTExcel: position 0, not already", add1.ok === true && add1.position === 0 && add1.already === false);
const add2 = await call("addToCollection", { publicId: PID, url: CHATGPT, name: "ChatGPT", browserToken: TOKEN_A });
check("C9 add ChatGPT: position 1", add2.ok === true && add2.position === 1);
const addDup = await call("addToCollection", { publicId: PID, url: GPTEXCEL, name: "GPTExcel", browserToken: TOKEN_A });
check("C10 re-add is a no-op (already:true, same position)", addDup.already === true && addDup.position === 0);
const addNonCat = await call("addToCollection", { publicId: PID, url: NONCATALOG, browserToken: TOKEN_A });
check("C11 add non-catalog URL: position 2, no tool id needed", addNonCat.ok === true && addNonCat.position === 2);

const got = await call("getCollection", { publicId: PID, browserToken: TOKEN_A });
{
  const items = got.items as { url: string; name: string; position: number; tool: { name: string; vote_count: number; save_count: number; status: string } | null }[];
  check("C12 get: items in creator order with real tool records", items.length === 3
    && items[0]!.url === GPTEXCEL && items[0]!.position === 0 && items[0]!.tool?.name === "GPTExcel"
    && items[1]!.url === CHATGPT && items[1]!.position === 1
    && items[2]!.url === NONCATALOG && items[2]!.position === 2);
  check("C13 get: non-catalog item renders from stored name + URL (tool null, hostname name)", items[2]!.tool === null && items[2]!.name === "not-in-the-catalog.example");
  check("C14 get: per-tool counts are the tool's real counts (0/0)", items[0]!.tool?.vote_count === 0 && items[0]!.tool?.save_count === 0);
}
check("C15 adding to a collection changed NO vote count and NO save count", (() => {
  for (const id of [gptRow.id, chatRow.id]) {
    const v = (sql<{ n: number }>("SELECT COUNT(*) AS n FROM votes WHERE tool_id = ?", id)).n;
    const s = (sql<{ n: number }>("SELECT COUNT(*) AS n FROM saves WHERE tool_id = ?", id)).n;
    if (v !== votesBefore.get(id) || s !== savesBefore.get(id)) return false;
  }
  return true;
})());

await expectThrow("C16 non-owner add is a 403-style refusal", () => call("addToCollection", { publicId: PID, url: CLAUDE, name: "Claude", browserToken: TOKEN_B }), "You don't own this list.");
await expectThrow("C17 non-owner remove refused", () => call("removeFromCollection", { publicId: PID, url: GPTEXCEL, browserToken: TOKEN_B }), "You don't own this list.");
await expectThrow("C18 non-owner reorder refused", () => call("reorderCollection", { publicId: PID, orderedUrls: [CHATGPT, GPTEXCEL], browserToken: TOKEN_B }), "You don't own this list.");
await expectThrow("C19 non-owner rename refused", () => call("updateCollection", { publicId: PID, title: "Hijacked", browserToken: TOKEN_B }), "You don't own this list.");
await expectThrow("C20 non-owner delete refused", () => call("deleteCollection", { publicId: PID, browserToken: TOKEN_B }), "You don't own this list.");

const reordered = await call("reorderCollection", { publicId: PID, orderedUrls: [NONCATALOG, CHATGPT, GPTEXCEL], browserToken: TOKEN_A });
check("C21 reorder: permutation accepted", reordered.ok === true);
{
  const g = await call("getCollection", { publicId: PID, browserToken: TOKEN_A });
  const urls = (g.items as { url: string }[]).map((i) => i.url);
  check("C22 reorder: new creator order sticks", urls[0] === NONCATALOG && urls[1] === CHATGPT && urls[2] === GPTEXCEL);
}
await expectThrow("C23 reorder: dropped item rejected (not a permutation)", () => call("reorderCollection", { publicId: PID, orderedUrls: [CHATGPT, GPTEXCEL], browserToken: TOKEN_A }), "does not match the tools in this list");
await expectThrow("C24 reorder: unknown URL rejected", () => call("reorderCollection", { publicId: PID, orderedUrls: [NONCATALOG, CHATGPT, "https://intruder.example/"], browserToken: TOKEN_A }), "does not match the tools in this list");

const removed = await call("removeFromCollection", { publicId: PID, url: CHATGPT, browserToken: TOKEN_A });
check("C25 remove: ok", removed.ok === true);
{
  const g = await call("getCollection", { publicId: PID, browserToken: TOKEN_A });
  const items = g.items as { url: string; position: number }[];
  check("C26 remove: positions re-compacted 0..n-1, no gaps", items.length === 2 && items[0]!.position === 0 && items[1]!.position === 1
    && items[0]!.url === NONCATALOG && items[1]!.url === GPTEXCEL);
}
const removedAgain = await call("removeFromCollection", { publicId: PID, url: CHATGPT, browserToken: TOKEN_A });
check("C27 remove of an absent URL is a no-op ok", removedAgain.ok === true);

await expectThrow("C28 create: empty title rejected", () => call("createCollection", { title: "   ", browserToken: TOKEN_A }), "Give the list a name.");
await expectThrow("C29 create: 81-char title rejected", () => call("createCollection", { title: "x".repeat(81), browserToken: TOKEN_A }), "under 80 characters");
await expectThrow("C30 create: 201-char description rejected", () => call("createCollection", { title: "Ok", description: "x".repeat(201), browserToken: TOKEN_A }), "under 200 characters");
await expectThrow("C31 add: non-URL rejected", () => call("addToCollection", { publicId: PID, url: "not a url", browserToken: TOKEN_A }), "does not look valid");
await expectThrow("C32 update: empty title rejected", () => call("updateCollection", { publicId: PID, title: " ", browserToken: TOKEN_A }), "Give the list a name.");

const updated = await call("updateCollection", { publicId: PID, title: "Renamed list", description: "One line.", browserToken: TOKEN_A });
check("C33 update: rename + description ok", updated.ok === true);
{
  const g = await call("getCollection", { publicId: PID, browserToken: TOKEN_A });
  check("C34 update: new title/description read back", g.title === "Renamed list" && g.description === "One line.");
}
const cleared = await call("updateCollection", { publicId: PID, description: null, browserToken: TOKEN_A });
check("C35 update: description null clears it", cleared.ok === true
  && (await call("getCollection", { publicId: PID, browserToken: TOKEN_A })).description === null);

const unknown = await call("getCollection", { publicId: "ZZZZZZZZZZ" });
check("C36 get unknown id: found:false (typed not-found, no exception)", unknown.found === false && (unknown.items as unknown[]).length === 0);
const sequential = await call("getCollection", { publicId: "1" });
check("C37 get sequential id '1': found:false (no enumeration)", sequential.found === false);
await expectThrow("C38 add to unknown id: not-found", () => call("addToCollection", { publicId: "ZZZZZZZZZZ", url: GPTEXCEL, browserToken: TOKEN_A }), "doesn't exist");

// 10-lists-per-day cap: seed 9 lists for TOKEN_B via SQL, then the action
// takes the 10th (ok) and the 11th (rejected).
{
  const hashB = ownerHash(TOKEN_B);
  const now = Date.now();
  for (let i = 0; i < 9; i += 1) {
    sqlite.query("INSERT INTO collections (public_id, title, description, owner_hash, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?)")
      .run(`seedCapB${i}X`, `Seed ${i}`, hashB, now, now);
  }
  const tenth = await call("createCollection", { title: "Tenth list", browserToken: TOKEN_B });
  check("C39 cap: 10th list in a day is allowed", typeof tenth.publicId === "string");
  await expectThrow("C40 cap: 11th list in a day rejected", () => call("createCollection", { title: "Eleventh", browserToken: TOKEN_B }), "10 lists in the last day");
}

// 100-items cap: seed 99 items for a fresh list owned by TOKEN_C via SQL,
// then the action adds the 100th (ok) and the 101st (rejected).
const TOKEN_C = "fixture-token-c-aaaaaaaaaaaaaaaa";
const createdC = await call("createCollection", { title: "Cap list", browserToken: TOKEN_C });
const PID_C = createdC.publicId as string;
{
  const colId = (sql<{ id: number }>("SELECT id FROM collections WHERE public_id = ?", PID_C)).id;
  const now = Date.now();
  for (let i = 0; i < 99; i += 1) {
    sqlite.query("INSERT INTO collection_items (collection_id, tool_id, url, name, position, added_at) VALUES (?, NULL, ?, ?, ?, ?)")
      .run(colId, `https://cap-seed-${i}.example/`, `Seed ${i}`, i, now);
  }
  const hundredth = await call("addToCollection", { publicId: PID_C, url: "https://cap-hundredth.example/", browserToken: TOKEN_C });
  check("C41 cap: 100th item allowed at position 99", hundredth.ok === true && hundredth.position === 99);
  await expectThrow("C42 cap: 101st item rejected", () => call("addToCollection", { publicId: PID_C, url: "https://cap-101.example/", browserToken: TOKEN_C }), "already has 100 tools");
}

// Shared 30/min bucket: a fresh token creates a list (1 event) then 29
// adds succeed and the 30th add is refused by the limiter.
const TOKEN_D = "fixture-token-d-aaaaaaaaaaaaaaaa";
{
  const createdD = await call("createCollection", { title: "Rate list", browserToken: TOKEN_D });
  const PID_D = createdD.publicId as string;
  let okAdds = 0;
  let limited = false;
  for (let i = 0; i < 30; i += 1) {
    try {
      await call("addToCollection", { publicId: PID_D, url: `https://rate-${i}.example/`, browserToken: TOKEN_D });
      okAdds += 1;
    } catch (e) {
      if (e instanceof Error && e.message.includes("Too many taps")) limited = true;
      break;
    }
  }
  check("C43 rate limit: 29 adds after the create succeed, the 30th is refused", okAdds === 29 && limited === true);
}

// Delete + admin delete.
const deleted = await call("deleteCollection", { publicId: PID, browserToken: TOKEN_A });
check("C44 delete: ok", deleted.ok === true);
const afterDelete = await call("getCollection", { publicId: PID });
check("C45 delete: the link dies with the not-found copy", afterDelete.found === false);
{
  const mine = await call("myCollections", { browserToken: TOKEN_A });
  check("C46 delete: the list is gone from My lists (id never re-issued)", !(mine.collections as { publicId: string }[]).some((c) => c.publicId === PID));
}
{
  // Admin moderation escape hatch: a real session row + owner viewer.
  const adminToken = "fixture-admin-token-aaaaaaaaaaaaaaaa";
  const hash = new Bun.CryptoHasher("sha256").update(adminToken).digest("hex");
  const now = Date.now();
  sqlite.query("INSERT INTO admin_sessions (token_hash, email, expires_at, created_at) VALUES (?, 'sakin62511@gmail.com', ?, ?)")
    .run(hash, now + 3_600_000, now);
  const victim = await call("createCollection", { title: "Bad list", browserToken: "fixture-token-f-aaaaaaaaaaaaaaaa" });
  const res = await call("adminDeleteCollection", { token: adminToken, publicId: victim.publicId });
  check("C47 adminDeleteCollection removes any list by public id", res.ok === true
    && (await call("getCollection", { publicId: victim.publicId as string })).found === false);
  await expectThrow("C48 adminDeleteCollection on a missing list: not-found", () => call("adminDeleteCollection", { token: adminToken, publicId: "ZZZZZZZZZZ" }), "doesn't exist");
}

console.log(`\n${pass} passed, ${fail} failed${fail > 0 ? ` — FAILED: ${failures.join(", ")}` : ""}`);
if (fail > 0) process.exit(1);
