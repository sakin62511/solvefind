// P1-11 app fixture tests — run with:  bun test p1-11-app-fixture.test.ts
// Tests the REAL relatedProblems() in
// ~/workspace/ts-spaces/solvefind-app/client/src/search.ts against the
// fixture catalog mapped from ~/workspace/solvefind/tools-extended.json,
// plus the ResultsSection wiring in client/src/App.tsx (structural test
// — there is no DOM in this environment, so tap -> new search -> block
// re-derives is a live-audit step for the parent).
import { describe, test, expect } from "bun:test";
import {
  searchTools, relatedProblems, PROBLEMS, RELATED_NEIGHBOUR,
  type Tool, type SearchResult,
} from "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/search.ts";

const APP = "/home/hatch/workspace/ts-spaces/solvefind-app";
const appSrc = await Bun.file(`${APP}/client/src/App.tsx`).text();
const searchSrc = await Bun.file(`${APP}/client/src/search.ts`).text();

type Raw = { name: string; url: string; category: string; sub: string; free: boolean | null; desc: string; source: string; verified: boolean; checked?: string | null; pricingCheckedAt?: string | null; pricingUrl?: string | null };
const slugify = (name: string, i: number) => {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s || `tool-${i}`;
};
const domainOf = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
};
function toTool(r: Raw, i: number): Tool {
  return {
    id: i + 1, slug: slugify(r.name, i), name: r.name, url: r.url, domain: domainOf(r.url),
    category: r.category, sub: r.sub, free: r.free ?? null,
    desc: r.desc ?? "", best: r.desc ?? "", limits: "", steps: [],
    source: r.source ?? "dataset", status: r.verified ? "active" : "failed",
    httpStatus: null, vote_count: 0, save_count: 0,
    aliveCheckedAt: r.checked ?? null, pricingCheckedAt: r.pricingCheckedAt ?? null,
    pricingUrl: r.pricingUrl ?? null, platforms: null, platformsCheckedAt: null,
    releasedAt: null, version: null, country: null,
    priceFromAmount: null, priceFromCurrency: null, priceFromPeriod: null,
    reviewReason: null,
  };
}
const raw = JSON.parse(await Bun.file("/home/hatch/workspace/solvefind/tools-extended.json").text()) as Raw[];
const tools: Tool[] = raw.map(toTool);

function answer(q: string): SearchResult {
  return searchTools(tools, q);
}

describe("relatedProblems — the Excel answer (impl §6.1)", () => {
  test("'Excel formula problem' shows the other 3 excel tiles + the research neighbour, never itself", () => {
    const rel = relatedProblems(tools, answer("Excel formula problem"), "Excel formula problem");
    expect(rel.map((r) => r.slug)).toEqual([
      "clean-spreadsheet-data", "spreadsheet-charts", "automate-spreadsheet-work", "summarize-documents",
    ]);
    expect(rel.some((r) => r.slug === "excel-formulas")).toBe(false);
  });
  test("each link's count equals the genuine-match count of running that tile's query", () => {
    const rel = relatedProblems(tools, answer("Excel formula problem"), "Excel formula problem");
    for (const r of rel) {
      expect(r.count).toBe(searchTools(tools, r.q).allGenuine.length);
    }
    // Real values on this fixture catalog (never TAAFT's numbers, never hardcoded in code):
    expect(rel.find((r) => r.slug === "clean-spreadsheet-data")?.count).toBe(3);
    expect(rel.find((r) => r.slug === "spreadsheet-charts")?.count).toBe(8);
    expect(rel.find((r) => r.slug === "automate-spreadsheet-work")?.count).toBe(2);
    expect(rel.find((r) => r.slug === "summarize-documents")?.count).toBe(12);
  });
  test("free-text query resolving to excel|formula excludes by cat+sub, not just exact query", () => {
    const rel = relatedProblems(tools, answer("write an excel formula for me"), "write an excel formula for me");
    expect(rel.some((r) => r.slug === "excel-formulas")).toBe(false);
    expect(rel.length).toBe(4);
  });
});

describe("relatedProblems — shape rules", () => {
  test("at most 4 links on every answer (design has 5 problems in-category)", () => {
    for (const p of PROBLEMS) {
      const rel = relatedProblems(tools, answer(p.query), p.query);
      expect(rel.length).toBeLessThanOrEqual(4);
      expect(new Set(rel.map((r) => r.slug)).size).toBe(rel.length); // no duplicates
    }
  });
  test("design answer: 3 same-category + the video neighbour; research answer: 3 + the excel neighbour", () => {
    const design = relatedProblems(tools, answer("make a logo"), "make a logo");
    expect(design.map((r) => r.slug)).toEqual(["generate-images", "social-media-design", "fix-a-photo", "edit-video"]);
    const research = relatedProblems(tools, answer("find research papers"), "find research papers");
    expect(research.map((r) => r.slug)).toEqual(["summarize-documents", "research-answers", "research-notes", "excel-formulas"]);
  });
  test("P0-1 single-problem categories still get their neighbour (trip -> language, language -> trip)", () => {
    expect(relatedProblems(tools, answer("plan a trip"), "plan a trip").map((r) => r.slug)).toEqual(["learn-a-language"]);
    expect(relatedProblems(tools, answer("learn a language"), "learn a language").map((r) => r.slug)).toEqual(["plan-a-trip"]);
    expect(relatedProblems(tools, answer("free crm for sales pipeline"), "free crm for sales pipeline").map((r) => r.slug))
      .toEqual(["write-a-cv", "automate-emails"]);
  });
  test("uncategorised answer (gibberish) gets no Related block", () => {
    expect(relatedProblems(tools, answer("xqzw blorp"), "xqzw blorp")).toEqual([]);
  });
  test("the neighbour table is one named constant, not literals in render code", () => {
    expect(RELATED_NEIGHBOUR.excel).toBe("summarize-documents");
    expect(RELATED_NEIGHBOUR.website).toBe("make-a-logo");
    expect(RELATED_NEIGHBOUR.video).toBe("generate-images");
    expect(RELATED_NEIGHBOUR.design).toBe("edit-video");
    expect(RELATED_NEIGHBOUR.research).toBe("excel-formulas");
    expect(searchSrc.includes("RELATED_NEIGHBOUR")).toBe(true);
  });
});

describe("relatedProblems — honest-empty exclusion (impl §6.3)", () => {
  // Synthetic catalogs: full control over what is genuine, so the
  // exclusion rule is proven by construction, not by a near-miss in the
  // real catalog (a formula tool whose description mentions "report"
  // would nearly qualify for the dashboard query via the name rule).
  const synth = (over: Partial<Tool>): Tool => ({
    id: 1, slug: "s", name: "Synth", url: "https://synth.example/", domain: "synth.example",
    category: "excel", sub: "formula", free: true, desc: "Synth.", best: "Synth.",
    limits: "", steps: [], source: "dataset", status: "active", httpStatus: 200,
    vote_count: 0, save_count: 0, aliveCheckedAt: "2026-12-26",
    pricingCheckedAt: null, pricingUrl: null, platforms: null, platformsCheckedAt: null,
    releasedAt: null, version: null, country: null,
    priceFromAmount: null, priceFromCurrency: null, priceFromPeriod: null,
    reviewReason: null, ...over,
  });
  const gptexcel = synth({ id: 1, slug: "gptexcel", name: "GPTExcel", url: "https://gptexcel.example/", domain: "gptexcel.example", desc: "Write Excel formulas with AI.", best: "Writing Excel formulas" });
  const formulaBot = synth({ id: 2, slug: "formula-bot", name: "Formula Bot", url: "https://formulabot.example/", domain: "formulabot.example", desc: "Excel formula generator.", best: "Excel formulas" });
  const summarizePro = synth({
    id: 3, slug: "summarizepro", name: "SummarizePro", url: "https://summarize.example/",
    domain: "summarize.example", category: "research", sub: "summarize",
    desc: "Summarise PDF documents.", best: "Summarising PDFs",
  });

  test("a related tile whose query returns an empty answer is excluded", () => {
    const formulaOnly = [gptexcel, formulaBot];
    expect(searchTools(formulaOnly, "Excel formula problem").allGenuine.length).toBe(2);
    // Every sibling excel problem and the research neighbour are empty
    // here, so the Excel answer gets NO related links at all.
    expect(relatedProblems(formulaOnly, searchTools(formulaOnly, "Excel formula problem"), "Excel formula problem")).toEqual([]);
  });
  test("with one non-empty neighbour, only that neighbour survives", () => {
    const withNeighbour = [gptexcel, formulaBot, summarizePro];
    const rel = relatedProblems(withNeighbour, searchTools(withNeighbour, "Excel formula problem"), "Excel formula problem");
    expect(rel.map((r) => r.slug)).toEqual(["summarize-documents"]);
    expect(rel[0]?.count).toBe(1);
  });
});

describe("structural wiring", () => {
  test("ResultsSection renders the block after show-all, before the FAQ box", () => {
    expect(appSrc.includes('aria-label="Related problems"')).toBe(true);
    expect(appSrc.includes("Not quite it? Try a neighbouring problem.")).toBe(true);
    expect(appSrc.includes("relatedProblems(tools, result, query)")).toBe(true);
    const blockAt = appSrc.indexOf('aria-label="Related problems"');
    const faqAt = appSrc.indexOf("Questions, answered straight");
    expect(blockAt).toBeGreaterThan(0);
    expect(blockAt).toBeLessThan(faqAt);
  });
  test("related taps go through onPickProblem (clears submitted, problem page) at all 4 call sites", () => {
    expect((appSrc.match(/onPickProblem=\{pickProblem\}/g) ?? []).length).toBe(4);
    expect(appSrc.includes("onClick={() => onPickProblem(r.slug)}")).toBe(true);
    expect(appSrc.includes("const pickProblem = (slug: string) => { setSubmitted(\"\"); go(`#/solve/${slug}`); };")).toBe(true);
    // The FAQ box's own "More problems" links use the same handler now —
    // a bare go(#/solve/…) there showed the stale submitted query.
    expect(appSrc.includes("onClick={() => onPickProblem(p.slug)}")).toBe(true);
  });
  test("the block shows only when the answer has a genuine match (guarded on results.length)", () => {
    expect(appSrc.includes("{related.length > 0 && (")).toBe(true);
  });
  test("no hardcoded counts: counts come from searchTools, never a literal", () => {
    expect(searchSrc.includes("allGenuine.length")).toBe(true);
    expect(searchSrc.includes("count: searchTools(tools, p.query).allGenuine.length")).toBe(false);
  });
});
