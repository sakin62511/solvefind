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
//   - Headline numbers (lastSweepDate, checkedLast30Days,
//     notYetVerified) are applied ONLY when export.sweepComplete is true.
//     A partial sweep only appends newly-dead entries.
//   - The verified-alive TRIPLE (verifiedAliveApp / unearnedAliveCount /
//     verifiedAliveTrue + the aliveDateWithdrawn entries + the qualifier
//     string) is a LIVE read, not a sweep total — it is applied on EVERY
//     merge, sweep complete or not. verifiedAlive.app is the live active
//     count; verifiedAliveTrue is that count minus the unearned dates
//     (tools whose active status rests on wrong-URL evidence, pending the
//     owner's passphrase). The ledger must NEVER report the app count as
//     the verified count without the "(N unearned, pending passphrase)"
//     qualifier — the qualifier is written here from the export's own
//     numbers, never hardcoded. Exports predating the triple (no
//     verifiedAliveTrue field) keep the legacy mapping and get a warning
//     instead — they carry no unearned state to qualify.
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
  ledger.notYetVerified = exp.notYetVerified;
  // Website count is a different surface; never overwritten from the app.
}

// Phase 2 (27 Dec 2026): the verified-alive triple is a live read —
// applied on EVERY merge, sweep complete or not. The stale
// `verifiedAlive` snapshot is never the ledger's verified count: the
// ledger reports verifiedAliveTrue, with the app count and the unearned
// count beside it and the qualifier string naming all three.
const hasTriple = exp.verifiedAliveApp !== undefined
  && exp.unearnedAliveCount !== undefined && exp.verifiedAliveTrue !== undefined;
if (hasTriple) {
  ledger.verifiedAlive.app = exp.verifiedAliveApp;
  ledger.verifiedAlive.verifiedAliveTrue = exp.verifiedAliveTrue;
  ledger.verifiedAlive.unearnedAliveCount = exp.unearnedAliveCount;
  ledger.verifiedAlive.aliveDateWithdrawn = exp.aliveDateWithdrawn ?? [];
  ledger.verifiedAlive.qualifier = `${exp.verifiedAliveApp} app / ${exp.unearnedAliveCount} unearned, pending passphrase / ${exp.verifiedAliveTrue} true-evidence`;
} else {
  ledger.verifiedAlive.app = exp.verifiedAlive;
  console.log("  WARNING: export predates the verified-alive triple (no verifiedAliveTrue) — app count written without a qualifier; merge from a current export to restore it.");
}

ledger.sweepHistory ??= [];
ledger.sweepHistory.push({
  runDate: exp.runDate, sweepStarted: exp.sweepStarted, sweepComplete: !!exp.sweepComplete,
  checkedThisRun: exp.checkedThisRun, newlyVerified: exp.newlyVerified ?? 0,
  newlyDeadAdded: addedDead, blocked: exp.blocked, inconclusive: exp.inconclusive,
  pending: exp.pending,
  verifiedAliveApp: hasTriple ? exp.verifiedAliveApp : exp.verifiedAlive,
  ...(hasTriple ? { verifiedAliveTrue: exp.verifiedAliveTrue, unearnedAliveCount: exp.unearnedAliveCount } : {}),
});
ledger.sweepHistory = ledger.sweepHistory.slice(-30);

writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1) + "\n");
console.log(`Ledger updated: ${ledgerPath}`);
console.log(`  sweepComplete=${!!exp.sweepComplete} runDate=${exp.runDate} checkedThisRun=${exp.checkedThisRun}`);
console.log(`  newlyDead added=${addedDead} (total deadRemoved=${ledger.deadRemoved.count})`);
console.log(`  newlyVerified=${exp.newlyVerified ?? 0} blocked=${exp.blocked} inconclusive=${exp.inconclusive} pending=${exp.pending}`);
// Phase 2 tightening (27 Dec 2026, rescore + ledger-spec reporting rule):
// checkedThisSweep growth is not progress; verified gain = VM-imported
// flips. Printed on EVERY run from the export's live numbers — never
// hardcoded — so the log a reader sees never mistakes sweep volume for
// verified gain. The VM path is the productive one: the sweep's own
// newlyVerified against the import's flips.
const importedCount = (exp.importedFlips ?? []).length;
console.log(`  sweep qualifier: ${exp.checkedThisSweep ?? "?"} swept, ${exp.newlyVerified ?? 0} newly verified — checkedThisSweep growth is not progress; verified gain = VM-imported flips (${importedCount} imported via ${exp.lastImportSource ?? "no import yet"}${exp.lastImportAt ? `, last import ${exp.lastImportAt}` : ""}).`);
if (hasTriple) console.log(`  verified-alive triple: ${exp.verifiedAliveApp} app / ${exp.unearnedAliveCount} unearned, pending passphrase / ${exp.verifiedAliveTrue} true-evidence`);
if (!exp.sweepComplete) console.log("  NOTE: partial sweep — headline numbers NOT updated (they wait for sweepComplete).");
console.log("  WARNING: checkedAndFailed / blockedNotDead sections were NOT recomputed — reconcile by hand from the admin review queue.");
console.log("  Review the diff, then git commit by hand. This script never commits.");
