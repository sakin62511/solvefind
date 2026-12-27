// P1-14 report-dead-link fixture — app only (SolveFind Beat-TAAFT Phase 2).
// Run: cd ~/workspace/solvefind/beat-taaft && bun test p1-14-app-fixture.test.ts
// Covers: the pure outcome mapping (reportOutcome.ts — the SAME liveness
// verdict kinds the daily sweep produces, never the report count), the
// client display-state helper (resolveReportDisplay), and the structural
// wiring (schema, migration 0018 + journal, actions, ledger source field,
// ReportButton on every surface, admin triage, methodology sentence).
// The server actions themselves cannot run under bun (space runtime) —
// their behaviour is structural-only here; the live-audit steps in the
// dispatch stage a dead / live / blocked report against the live app.
import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import {
  mapReportOutcome, checkResultToKind, REPORT_BLOCKED_HUMAN_FLAG, REPORTS_PER_BROWSER_PER_DAY,
} from "/home/hatch/workspace/ts-spaces/solvefind-app/server/src/reportOutcome.ts";
import { resolveReportDisplay } from "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/search.ts";

const APP = "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/App.tsx";
const SEARCH = "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/search.ts";
const ACTIONS = "/home/hatch/workspace/ts-spaces/solvefind-app/server/src/actions.ts";
const SCHEMA = "/home/hatch/workspace/ts-spaces/solvefind-app/server/src/schema.ts";
const LEDGER = "/home/hatch/workspace/ts-spaces/solvefind-app/server/src/ledger.ts";
const MIGRATION = "/home/hatch/workspace/ts-spaces/solvefind-app/drizzle/0018_report_dead_link.sql";
const JOURNAL = "/home/hatch/workspace/ts-spaces/solvefind-app/drizzle/meta/_journal.json";
const appSrc = readFileSync(APP, "utf8");
const searchSrc = readFileSync(SEARCH, "utf8");
const actionsSrc = readFileSync(ACTIONS, "utf8");
const schemaSrc = readFileSync(SCHEMA, "utf8");
const ledgerSrc = readFileSync(LEDGER, "utf8");
const migrationSrc = readFileSync(MIGRATION, "utf8");
const journal = JSON.parse(readFileSync(JOURNAL, "utf8")) as { entries: { idx: number; tag: string }[] };

describe("outcome mapping — the report never demotes, only a failed re-check does", () => {
  test("failed re-check (404/410/5xx/parked) -> confirmed-dead, demote, ledger dead", () => {
    const o = mapReportOutcome("failed");
    expect(o).toEqual({ status: "confirmed-dead", demote: true, refreshAlive: false, ledgerKind: "dead", blockedDelta: 0 });
  });
  test("alive re-check -> confirmed-alive, refresh aliveCheckedAt, ledger alive", () => {
    const o = mapReportOutcome("alive");
    expect(o).toEqual({ status: "confirmed-alive", demote: false, refreshAlive: true, ledgerKind: "alive", blockedDelta: 0 });
  });
  test("blocked re-check (401/403/429 bot wall) -> blocked-retry, NO demote, NO ledger entry yet", () => {
    const o = mapReportOutcome("blocked");
    expect(o).toEqual({ status: "blocked-retry", demote: false, refreshAlive: false, ledgerKind: null, blockedDelta: 1 });
  });
  test("inconclusive re-check (checker could not reach the site) -> stays open, NO demote, NO ledger entry", () => {
    const o = mapReportOutcome("inconclusive");
    expect(o).toEqual({ status: "open", demote: false, refreshAlive: false, ledgerKind: null, blockedDelta: 0 });
  });
  test("even 50 reports cannot demote: the mapping takes a verdict kind, never a count", () => {
    // There is no count parameter anywhere in the mapping — a live link
    // reported 50 times maps exactly like a live link reported once.
    expect(mapReportOutcome("alive").demote).toBe(false);
    expect(mapReportOutcome("blocked").demote).toBe(false);
    expect(mapReportOutcome("inconclusive").demote).toBe(false);
  });
  test("checkResultToKind: dead/alive/blocked/inconclusive from a raw check", () => {
    expect(checkResultToKind({ alive: false, blocked: false, dead: true, inconclusive: false })).toBe("failed");
    expect(checkResultToKind({ alive: true, blocked: false, dead: false, inconclusive: false })).toBe("alive");
    expect(checkResultToKind({ alive: false, blocked: true, dead: false, inconclusive: false })).toBe("blocked");
    expect(checkResultToKind({ alive: false, blocked: false, dead: false, inconclusive: true })).toBe("inconclusive");
  });
  test("abuse constants: 10 reports per browser per day, human flag at 3 consecutive blocked", () => {
    expect(REPORTS_PER_BROWSER_PER_DAY).toBe(10);
    expect(REPORT_BLOCKED_HUMAN_FLAG).toBe(3);
  });
});

describe("resolveReportDisplay — what the button shows", () => {
  test("not reported locally -> the button, whatever the server says", () => {
    expect(resolveReportDisplay(false, null)).toBe("report");
    expect(resolveReportDisplay(false, "open")).toBe("report");
    expect(resolveReportDisplay(false, "resolved")).toBe("report");
  });
  test("reported + server open -> submitted state with the 24h promise", () => {
    expect(resolveReportDisplay(true, "open")).toBe("reported");
  });
  test("reported + server blocked-retry -> re-check in progress", () => {
    expect(resolveReportDisplay(true, "blocked-retry")).toBe("re-checking");
  });
  test("reported + server resolved -> clear (row gone or report cleared)", () => {
    expect(resolveReportDisplay(true, "resolved")).toBe("clear");
    expect(resolveReportDisplay(true, null)).toBe("clear");
    expect(resolveReportDisplay(true, undefined)).toBe("clear");
  });
});

describe("structural wiring", () => {
  test("schema: reports + reportReporters tables, dedup unique index", () => {
    expect(schemaSrc).toContain("export const reports = sqliteTable");
    expect(schemaSrc).toContain("export const reportReporters = sqliteTable");
    expect(schemaSrc).toContain('status: text("status", { enum: ["open", "confirmed-dead", "confirmed-alive", "blocked-retry"] })');
    expect(schemaSrc).toContain("report_reporters_report_hash_unique");
    expect(schemaSrc).toContain('sha256("solvefind-report:" + browserToken)');
    // No personal data in the reports tables: no email / phone / IP
    // column in either table's own block (adminSessions' email, elsewhere
    // in the file, is the owner's login — not a report field).
    const reportsBlock = schemaSrc.slice(schemaSrc.indexOf("export const reports"), schemaSrc.indexOf("// Community signals"));
    expect(reportsBlock).not.toMatch(/email|phone|ip_address/);
  });
  test("migration 0018 + journal idx 17, catalog version bump 15 -> 16", () => {
    expect(migrationSrc).toContain("CREATE TABLE reports");
    expect(migrationSrc).toContain("CREATE TABLE report_reporters");
    expect(migrationSrc).toContain("catalog_version");
    expect(migrationSrc).toContain("CAST(CAST(settings.value AS INTEGER) + 1 AS TEXT)");
    const last = journal.entries.at(-1);
    expect(last?.idx).toBe(17);
    expect(last?.tag).toBe("0018_report_dead_link");
    expect(journal.entries.find((e) => e.idx === 16)?.tag).toBe("0017_detail_depth");
  });
  test("reportDeadLink: public action, shared 30/min bucket, 10/day cap, dedup, never touches tool status", () => {
    expect(actionsSrc).toContain("reportDeadLink: defineAction({");
    expect(actionsSrc).toContain('rateLimitSignal(ctx, reporterHash, "report")');
    expect(actionsSrc).toContain("REPORTS_PER_BROWSER_PER_DAY");
    expect(actionsSrc).toContain("normalizeCollectionUrl(args.url)");
    // The action reads the tools table only to resolve the URL to a
    // tool id — it never UPDATES a tool row (no status change on report).
    const body = actionsSrc.slice(actionsSrc.indexOf("reportDeadLink: defineAction"), actionsSrc.indexOf("// P1-15: shareable collections"));
    expect(body).not.toContain("db.update(schema.tools)");
    expect(body).toContain("reportCount: report.reportCount + 1");
  });
  test("reports pass runs inside refreshLiveness BEFORE the sweep, outcomes stored + summarised", () => {
    expect(actionsSrc).toContain("const reportPass = await runReportsPass(ctx);");
    expect(actionsSrc).toContain("runReportsPass(ctx)");
    expect(actionsSrc).toContain('setSetting(ctx, "last_reports_outcomes"');
    expect(actionsSrc).toContain("Reports re-checked:");
    expect(actionsSrc).toContain("source: \"user-report\"");
    // Report-driven dead entries ride the liveness export with source.
    expect(actionsSrc).toContain("...reportDead,");
  });
  test("recheckReports + listReports are admin-only", () => {
    expect(actionsSrc).toContain("listReports: defineAction({");
    expect(actionsSrc).toContain("recheckReports: defineAction({");
    const listBody = actionsSrc.slice(actionsSrc.indexOf("listReports: defineAction"), actionsSrc.indexOf("recheckReports: defineAction"));
    expect(listBody).toContain("await requireAdmin(ctx, args.token);");
    const recheckBody = actionsSrc.slice(actionsSrc.indexOf("recheckReports: defineAction"), actionsSrc.indexOf("adminAddTool: defineAction"));
    expect(recheckBody).toContain("await requireAdmin(ctx, args.token);");
  });
  test("tool payload carries reportStatus (open | blocked-retry | resolved | null), count never exposed", () => {
    expect(actionsSrc).toContain('reportStatus: z.enum(["open", "blocked-retry", "resolved"]).nullable()');
    expect(actionsSrc).toContain("reportStatusByUrl");
    expect(actionsSrc).toContain("reportMap.get(r.url) ?? null");
    expect(searchSrc).toContain('reportStatus: "open" | "blocked-retry" | "resolved" | null;');
    // No reportCount FIELD in the PUBLIC tool payload (toolOut) or the
    // client search module. listReports (admin-only) does carry it for
    // triage — that is the one place it may appear. (The word appears in
    // toolOut's own comment explaining exactly that — match the field.)
    const toolOutBlock = actionsSrc.slice(actionsSrc.indexOf("const toolOut = z.object"), actionsSrc.indexOf("type ToolRow"));
    expect(toolOutBlock).not.toMatch(/reportCount:\s*z\./);
    expect(searchSrc).not.toContain("reportCount");
  });
  test("ledger: deadRemoved entries carry optional source (user-report)", () => {
    expect(ledgerSrc).toContain('source: z.string().max(50).optional()');
    expect(ledgerSrc).toContain('source: z.string().optional()');
    // Public ledger line only when at least one report-driven removal exists.
    expect(appSrc).toContain('e.source === "user-report"');
    // (JSX splits "dead link(s)" across an expression, so assert the
    // contiguous tail of the sentence.)
    expect(appSrc).toContain("removed after visitor reports (latest:");
  });
  test("ReportButton on every surface a tool link is shown", () => {
    expect(appSrc).toContain("function ReportButton");
    expect(appSrc).toContain('Reported — we\'ll re-check within 24h');
    expect(appSrc).toContain("Reported — re-check in progress");
    expect(appSrc).toContain("Report dead link");
    // ToolCard, ToolPage, ComparePage header, ComparisonTable cell, JustLandedCard.
    const placements = appSrc.match(/<ReportButton url=\{/g) ?? [];
    expect(placements.length).toBe(5);
    expect(appSrc).toContain('<ReportButton url={t.url} name={t.name} reportStatus={t.reportStatus ?? null} />');
    expect(appSrc).toContain('<ReportButton url={tool.url} name={tool.name} reportStatus={tool.reportStatus ?? null} />');
    expect(appSrc).toContain('<ReportButton url={entry.url} name={entry.name} reportStatus={tool?.reportStatus ?? null} />');
  });
  test("reported state: sf-reported key, context provider, clearing effect", () => {
    expect(appSrc).toContain('const REPORTED_KEY = "sf-reported"');
    expect(appSrc).toContain("<ReportContext.Provider value={{ reported, onReport, reportingUrl }}>");
    expect(appSrc).toContain("api.reportDeadLink({ url, name, browserToken })");
    expect(appSrc).toContain("(tool.reportStatus ?? null) === null");
  });
  test("admin Reports section: list + manual re-check + human flag at 3 blocked + ledger state", () => {
    expect(appSrc).toContain("Dead-link reports");
    expect(appSrc).toContain("Re-check open reports now");
    expect(appSrc).toContain("api.listReports({ token })");
    expect(appSrc).toContain("api.recheckReports({ token })");
    expect(appSrc).toContain("r.blockedCount >= 3");
    expect(appSrc).toContain("Flagged for human re-check");
    expect(appSrc).toContain("Ledger entry pending");
  });
  test("methodology sentence: reports never auto-demote (visible FAQ + JSON-LD)", () => {
    expect(appSrc).toContain("A report only triggers a re-check — only a failed re-check removes a tool, so reporting a live link can never take it down.");
    expect(appSrc).toContain("A report only triggers a re-check — only a failed re-check removes a tool.");
  });
});
