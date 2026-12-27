// Merge a SolveFind liveness export into verification-ledger.json.
//
// WHY THIS SCRIPT EXISTS: the app cannot write the repo file. After a sweep
// completes, the coordinator fetches the app's getLivenessExport action,
// saves that JSON, and runs this script. It NEVER invents numbers: every
// value it writes comes from the export, and dead entries only ever append
// (never reset, never hidden).
//
// Usage:
//   node update-ledger-from-export.mjs <export.json> [<ledger.json>]
//   - export.json: the getLivenessExport response (or its `.export` object)
//   - ledger.json: defaults to ../verification-ledger.json
//   - Writes the ledger in place; prints a summary. Does NOT git-commit:
//     review the diff and commit by hand.
//
// Rules:
//   - Headline numbers (lastSweepDate, checkedLast30Days, verifiedAlive.app,
//     notYetVerified) are applied ONLY when export.sweepComplete is true.
//     A partial sweep only appends newly-dead entries.
//   - deadRemoved.entries append by URL (dedupe); count = entries.length.
//   - checkedAndFailed / blockedNotDead sections are NOT recomputed here —
//     they need a DB read the export does not carry. The script warns about
//     this; reconcile them by hand until the export carries them.
//   - A `sweepHistory` array (max 30) records each applied sweep.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const [exportPath, ledgerPathArg] = process.argv.slice(2);
if (!exportPath) {
  console.error("Usage: node update-ledger-from-export.mjs <export.json> [<ledger.json>]");
  process.exit(2);
}
const ledgerPath = resolve(ledgerPathArg ?? "../verification-ledger.json");
const rawExport = JSON.parse(readFileSync(exportPath, "utf8"));
const exp = rawExport.export ?? rawExport;
for (const f of ["runDate", "sweepStarted", "checkedThisRun", "newlyDead", "blocked", "inconclusive", "pending", "verifiedAlive", "notYetVerified"]) {
  if (exp[f] === undefined) { console.error(`Export is missing field: ${f}`); process.exit(2); }
}
const ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));

// Dead entries: append-only, deduped by URL.
const seen = new Set((ledger.deadRemoved?.entries ?? []).map((e) => e.url));
let addedDead = 0;
for (const d of exp.newlyDead ?? []) {
  if (seen.has(d.url)) continue;
  (ledger.deadRemoved.entries ??= []).push({
    name: d.name, url: d.url, reason: d.reason, dateDemoted: d.dateDemoted,
  });
  seen.add(d.url);
  addedDead += 1;
}
ledger.deadRemoved.count = ledger.deadRemoved.entries.length;

if (exp.sweepComplete) {
  ledger.generatedDate = exp.runDate;
  ledger.lastSweepDate = exp.runDate;
  ledger.checkedLast30Days = exp.checkedThisRun;
  ledger.verifiedAlive.app = exp.verifiedAlive;
  ledger.notYetVerified = exp.notYetVerified;
  // Website count is a different surface; never overwritten from the app.
}

ledger.sweepHistory ??= [];
ledger.sweepHistory.push({
  runDate: exp.runDate, sweepStarted: exp.sweepStarted, sweepComplete: !!exp.sweepComplete,
  checkedThisRun: exp.checkedThisRun, newlyVerified: exp.newlyVerified ?? 0,
  newlyDeadAdded: addedDead, blocked: exp.blocked, inconclusive: exp.inconclusive,
  pending: exp.pending, verifiedAliveApp: exp.verifiedAlive,
});
ledger.sweepHistory = ledger.sweepHistory.slice(-30);

writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1) + "\n");
console.log(`Ledger updated: ${ledgerPath}`);
console.log(`  sweepComplete=${!!exp.sweepComplete} runDate=${exp.runDate} checkedThisRun=${exp.checkedThisRun}`);
console.log(`  newlyDead added=${addedDead} (total deadRemoved=${ledger.deadRemoved.count})`);
console.log(`  newlyVerified=${exp.newlyVerified ?? 0} blocked=${exp.blocked} inconclusive=${exp.inconclusive} pending=${exp.pending}`);
if (!exp.sweepComplete) console.log("  NOTE: partial sweep — headline numbers NOT updated (they wait for sweepComplete).");
console.log("  WARNING: checkedAndFailed / blockedNotDead sections were NOT recomputed — reconcile by hand from the admin review queue.");
console.log("  Review the diff, then git commit by hand. This script never commits.");
