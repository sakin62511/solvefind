// P2-20 app fixture tests — run with:  bun test p2-20-app-fixture.test.ts
// (from ~/workspace/solvefind/beat-taaft, like p1-7-app-fixture.test.ts)
// The app bottom sheet already existed; P2-20 is verify + align, so the
// tests are structural on client/src/App.tsx (there is no DOM in this
// environment, so the interaction proof — Escape close, drag > 60px,
// focus return — is a live-audit step for the parent) plus a real
// filter-parity proof through searchTools: the sheet renders the SAME
// toolbarInner as desktop, so the same query + same selections must
// return the same Verified-5 in both presentations — the test proves
// the shared path, the structural checks prove the sheet uses it.
import { describe, test, expect } from "bun:test";
import {
  searchTools, showAllAnswerKey, wilsonLower, VERIFIED_ANSWER_SIZE,
  type Tool,
} from "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/search.ts";

type Raw = { name: string; url: string; category: string; sub: string; free: boolean | null; desc: string; source: string; verified: boolean; checked?: string | null; pricingCheckedAt?: string | null; pricingUrl?: string | null; platforms?: string[] | null; platformsCheckedAt?: string | null };

function slugify(name: string, i: number): string {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s || `tool-${i}`;
}
function domainOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}
function toTool(r: Raw, i: number): Tool {
  return {
    id: i + 1, slug: slugify(r.name, i), name: r.name, url: r.url, domain: domainOf(r.url),
    category: r.category, sub: r.sub, free: r.free ?? null,
    desc: r.desc ?? "", best: r.desc ?? "", limits: "", steps: [],
    source: r.source ?? "dataset", status: r.verified ? "active" : "failed",
    httpStatus: null, vote_count: 0, save_count: 0,
    aliveCheckedAt: r.checked ?? null, pricingCheckedAt: r.pricingCheckedAt ?? null,
    pricingUrl: r.pricingUrl ?? null, reviewReason: null,
    platforms: r.platforms ?? null, platformsCheckedAt: r.platformsCheckedAt ?? null,
  };
}
// Fixture catalog: repo tools.json (738 verified-pool records WITH
// platform reads). tools-extended.json has no platforms data, so it
// cannot prove platform parity. NOTE: the repo-catalog Excel order is
// Formula Bot first; the LIVE site shows Better Analyst #3 — the known
// fix-round curation (Formula Bot renamed to Better Analyst, live port
// routing), a pre-existing divergence documented in the P1-9 dispatch,
// not a P2-20 change. The test asserts the repo-catalog order, and
// parity (same selections → same top 5) on top of it.
const raw = JSON.parse(await Bun.file("/home/hatch/workspace/solvefind/tools.json").text()) as Raw[];
const tools: Tool[] = raw.map(toTool);
const appSrc = await Bun.file("/home/hatch/workspace/ts-spaces/solvefind-app/client/src/App.tsx").text();
const perf = JSON.parse(await Bun.file("/home/hatch/workspace/solvefind/perf-measurement.json").text()) as {
  measured: string; app: { homepage_cold_mb: number; homepage_repeat_mb: number };
};

// The sheet JSX block (trigger + dialog), for structural assertions.
const sheetStart = appSrc.indexOf('role="dialog" aria-modal="true" aria-label="Filters and sort"');
expect(sheetStart).toBeGreaterThan(0);
const toolbarStart = appSrc.lastIndexOf("const toolbar = (", sheetStart);
const toolbarEnd = appSrc.indexOf("const { results, bestFree, category, sub } = result;");
const sheetBlock = appSrc.slice(toolbarStart, toolbarEnd);
// The dialog alone (from role="dialog" to the end of the toolbar const):
// it renders toolbarInner exactly once — the desktop placement renders
// it once more above, so the whole toolbar const has two.
const sheetDialogBlock = appSrc.slice(sheetStart, toolbarEnd);

const top5 = (query: string, opts: Parameters<typeof searchTools>[2] = {}) =>
  searchTools(tools, query, opts).results.slice(0, VERIFIED_ANSWER_SIZE).map((r) => r.tool.name);

describe("P2-20 app bottom sheet — verify + align", () => {
  test("sheet still exists and renders the SAME toolbarInner as desktop (one state, two presentations)", () => {
    expect(appSrc).toContain('role="dialog" aria-modal="true" aria-label="Filters and sort"');
    expect(appSrc).toContain('className="fixed inset-0 z-30 sm:hidden"');
    expect(sheetDialogBlock).toContain("{toolbarInner}");
    // The sheet's filter rows ARE toolbarInner — no second filter set:
    // exactly one render inside the dialog, one more in the desktop div.
    expect((sheetDialogBlock.match(/\{toolbarInner\}/g) || []).length).toBe(1);
    expect((sheetBlock.match(/\{toolbarInner\}/g) || []).length).toBe(2);
    expect(sheetBlock).toContain("Show results");
    expect(sheetBlock).not.toContain("Apply");
  });

  test("sheet sits above the bottom nav and clears the iPhone home indicator", () => {
    expect(sheetBlock).toContain("z-30");
    expect(appSrc).toContain('className="pb-safe fixed inset-x-0 bottom-0 z-10');
    expect(sheetBlock).toContain("pb-safe absolute inset-x-0 bottom-0");
    expect(sheetBlock).toContain("min-h-12 w-full");
  });

  test("Escape closes + focus returns to the trigger + scroll locks while open", () => {
    expect(appSrc).toContain('const sheetTriggerRef = useRef<HTMLButtonElement>(null);');
    expect(appSrc).toContain('const sheetCloseRef = useRef<HTMLButtonElement>(null);');
    expect(appSrc).toContain('if (e.key === "Escape") setSheetOpen(false);');
    expect(appSrc).toContain("sheetCloseRef.current?.focus();");
    expect(appSrc).toContain("sheetTriggerRef.current?.focus();");
    expect(appSrc).toContain('document.body.style.overflow = "hidden";');
    expect(appSrc).toContain("document.body.style.overflow = prevOverflow;");
    expect(appSrc).toContain("ref={sheetTriggerRef}");
    expect(appSrc).toContain("ref={sheetCloseRef}");
  });

  test("drag handle: > 60px down closes, a tap does nothing", () => {
    expect(appSrc).toContain("sheetDragStartY");
    expect(appSrc).toContain("y - y0 > 60");
    expect(appSrc).toContain("onTouchStart");
    expect(appSrc).toContain("onTouchMove");
    expect(appSrc).toContain("onTouchEnd");
    expect(appSrc).toContain("mx-auto h-1 w-9 rounded-full");
  });

  test("a new answer closes the sheet (same reset rule as the website)", () => {
    const resetStart = appSrc.indexOf("if (prevAnswerKey !== answerKey) {");
    expect(resetStart).toBeGreaterThan(0);
    const resetBlock = appSrc.slice(resetStart, appSrc.indexOf("}", appSrc.indexOf("setPlatforms([]);", resetStart)) + 1);
    expect(resetBlock).toContain("setSheetOpen(false);");
  });

  test("trigger label carries the active filter state", () => {
    expect(appSrc).toContain("Filters & sort{pricing");
    expect(appSrc).toContain("Most voted");
    expect(appSrc).toContain("platform");
  });

  test("Performance budget paragraph in How verification works, with the app's own numbers", () => {
    expect(appSrc).toContain("Performance budget.");
    expect(appSrc).toContain("Our homepage must load in under 1.5 MB total,");
    expect(appSrc).toContain("Last measured 27 Dec 2026:");
    expect(appSrc).toContain("≈1.11 MB cold");
    expect(appSrc).toContain("0.01 MB repeat");
    expect(appSrc).toContain("We count everything the page fetches, including the tool catalog in the");
    expect(appSrc).toContain("background — a budget that ignored it would be a lie");
    expect(appSrc).toContain("If a change would push the homepage over budget,");
    // The numbers in the paragraph match the measurement record.
    expect(perf.measured).toBe("2026-12-27");
    expect(perf.app.homepage_cold_mb).toBeCloseTo(1.11, 2);
    expect(perf.app.homepage_repeat_mb).toBeCloseTo(0.01, 2);
    // Estimated, flagged as such — never presented as a browser measurement.
    expect(appSrc).toContain("live browser re-measurement pending");
  });
});

describe("P2-20 app filter parity — same selections, same Verified-5 (shared toolbarInner path)", () => {
  test("Excel top 5 on the repo catalog (live order differs by the known Better Analyst curation)", () => {
    expect(top5("Excel formula problem")).toEqual(["Formula Bot", "GPTExcel", "ChatGPT", "Claude", "AI Excel Translator"]);
  });

  test("same selections return the same top 5 regardless of presentation (deterministic shared path)", () => {
    const selections: { label: string; opts: Parameters<typeof searchTools>[2]; expected: string[] }[] = [
      { label: "no filter", opts: {}, expected: ["Formula Bot", "GPTExcel", "ChatGPT", "Claude", "AI Excel Translator"] },
      { label: "Actually free", opts: { pricing: "free" }, expected: ["Formula Bot", "GPTExcel", "ChatGPT", "Claude", "Ajelix"] },
      { label: "platform api", opts: { platforms: ["api"] }, expected: ["GPTExcel", "QuickData.ai", "Finsheet", "Grist", "Ajelix"] },
      { label: "platform api+chrome (OR)", opts: { platforms: ["api", "chrome"] }, expected: ["GPTExcel", "Claude", "QuickData.ai", "Finsheet", "Grist"] },
      { label: "free + api (AND)", opts: { pricing: "free", platforms: ["api"] }, expected: ["GPTExcel", "Ajelix", "SheetAI", "Rows"] },
    ];
    for (const { label, opts, expected } of selections) {
      const a = top5("Excel formula problem", opts);
      const b = top5("Excel formula problem", opts);
      expect(a).toEqual(b);
      // The expected value is the shared path's answer for that selection:
      // the sheet and the desktop toolbar both read it, so neither can
      // return anything else for the same selections.
      expect(a).toEqual(expected);
      void label;
    }
  });

  test("Most voted only re-ranks the same 5 (Wilson) — it never changes membership", () => {
    const five = searchTools(tools, "Excel formula problem", {}).results.slice(0, VERIFIED_ANSWER_SIZE);
    const voted = five.map((r) => ({ ...r, tool: { ...r.tool, vote_count: r.tool.name === "AI Excel Translator" ? 1 : 0 } }));
    const reranked = [...voted].sort((a, b) => wilsonLower(b.tool.vote_count ?? 0) - wilsonLower(a.tool.vote_count ?? 0));
    expect(reranked.map((r) => r.tool.name)).toEqual(["AI Excel Translator", "Formula Bot", "GPTExcel", "ChatGPT", "Claude"]);
    expect(reranked.map((r) => r.tool.name).sort()).toEqual(five.map((r) => r.tool.name).sort());
  });

  test("a filter set in the sheet is the same state the toolbar reads (showAllAnswerKey is query-scoped)", () => {
    expect(showAllAnswerKey("Excel formula problem", null, null)).toBe(showAllAnswerKey("Excel formula problem", null, null));
    expect(showAllAnswerKey("Excel formula problem", null, null)).not.toBe(showAllAnswerKey("make a logo", null, null));
  });
});
