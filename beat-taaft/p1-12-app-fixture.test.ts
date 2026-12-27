// P1-12 app fixture tests — run with:  bun test p1-12-app-fixture.test.ts
// - The budget paragraph in client/src/App.tsx carries the MEASURED app
//   numbers (27 Dec 2026, beat-taaft/p1-12-app-measure.json), not the
//   P2-20 estimate, and the cold total is under the 1.5 MB budget.
// - searchTools over the derived 723-tool active set is fast enough that
//   no worker is justified (impl §4): mean < 10 ms/query steady-state,
//   every single query < 100 ms after warm-up.
// - Ranking is untouched: the app edit changed App.tsx copy only, so the
//   Verified-5 for the probe queries still matches the repo probe suite
//   (search.js / probe-verify.js expectations).
import { describe, test, expect } from "bun:test";
import { searchTools, type Tool } from "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/search.ts";

const APP = "/home/hatch/workspace/ts-spaces/solvefind-app";
const ROOT = "/home/hatch/workspace/solvefind";
const appSrc = await Bun.file(`${APP}/client/src/App.tsx`).text();
const measured = JSON.parse(await Bun.file(`${ROOT}/beat-taaft/p1-12-app-measure.json`).text());
const BEFORE = JSON.parse(await Bun.file(`${ROOT}/beat-taaft/p1-12/before-more-tools.json`).text());
const QUERIES = Object.keys(BEFORE);

const DEMOTED = new Set(["Julius AI", "Lovable", "Replit", "Midjourney", "Leonardo AI", "Looka", "Remove.bg", "Scholarcy", "Claude", "SciSpace"]);
const toolsJson = JSON.parse(await Bun.file(`${ROOT}/tools.json`).text());
const platformReads = JSON.parse(await Bun.file(`${ROOT}/platform-reads-2026-12-27.json`).text());
const domainOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const tools: Tool[] = toolsJson
  .filter((t: any) => t.verified !== false && !DEMOTED.has(t.name))
  .map((t: any, i: number) => {
    const pr = platformReads[t.name];
    return {
      id: i + 1, slug: slugOf(t.name), name: t.name, url: t.url, domain: domainOf(t.url),
      category: t.category, sub: t.sub, free: t.free ?? null,
      desc: t.desc ?? "", best: t.best ?? "", limits: t.limits ?? "", steps: Array.isArray(t.steps) ? t.steps : [],
      source: t.source ?? "", status: "active", httpStatus: typeof t.http === "number" ? t.http : null,
      vote_count: 0, save_count: 0,
      aliveCheckedAt: t.checked_at ?? null, pricingCheckedAt: t.pricingCheckedAt ?? null,
      pricingUrl: t.pricingUrl ?? null,
      platforms: pr ? pr.platforms ?? null : null,
      platformsCheckedAt: pr ? pr.platformsCheckedAt ?? null : null,
      releasedAt: null, version: null, country: null,
      priceFromAmount: null, priceFromCurrency: null, priceFromPeriod: null,
      reviewReason: null, reportStatus: null,
    };
  });

describe("P1-12 app budget paragraph (measured, not estimated)", () => {
  test("paragraph exists with the measured cold number and the budget", () => {
    expect(appSrc).toContain("Performance budget.");
    expect(appSrc).toContain("under 1.5 MB total");
    expect(appSrc).toContain("1,164,659 B");
    expect(appSrc).toContain("430,488 B");
    expect(appSrc).toContain("734,171 B");
    expect(appSrc).toContain("1.11 MB cold");
    expect(appSrc).toContain("Last measured 27 Dec 2026");
    expect(appSrc).not.toContain("≈1.11 MB cold (estimated");
  });
  test("measured JSON agrees: cold total under budget, parts sum to the total", () => {
    expect(measured.activeTools).toBe(723);
    expect(measured.homepageBytes).toBe(1164659);
    expect(measured.homepageBytes).toBe(measured.shellBytes + measured.catalogBytes);
    expect(measured.homepageBytes).toBeLessThan(1500000);
    expect(measured.passesCold).toBe(true);
    expect(measured.workerDecision).toBe("no worker");
  });
});

describe("P1-12 app search latency — no worker justified (impl §4)", () => {
  test("35 queries, steady-state mean < 10 ms/query, every query < 100 ms", () => {
    expect(tools.length).toBe(723);
    // Warm-up run (JIT), then the measured run.
    for (const q of QUERIES) searchTools(tools, q, {});
    const times: number[] = [];
    for (const q of QUERIES) {
      const t0 = performance.now();
      searchTools(tools, q, {});
      times.push(performance.now() - t0);
    }
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    const max = Math.max(...times);
    expect(mean).toBeLessThan(10);
    expect(max).toBeLessThan(100);
  });
});

describe("P1-12 app ranking untouched (App.tsx copy only)", () => {
  test("probe-query Verified-5 leaders still match the repo probe suite", () => {
    expect(searchTools(tools, "Excel formula problem", {}).results[0].tool.name).toBe("GPTExcel");
    expect(searchTools(tools, "make a logo", {}).results[0].tool.name).toBe("LogoAI");
    expect(searchTools(tools, "find research papers", {}).results[0].tool.name).toBe("Connected Papers");
    expect(searchTools(tools, "build a website", {}).results[0].tool.name).toBe("Framer");
    expect(searchTools(tools, "edit a video", {}).results[0].tool.name).toBe("CapCut");
    expect(searchTools(tools, "Excel formula problem", {}).results.length).toBe(5);
  });
});
