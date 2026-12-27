// P1-10 app fixture tests — run with:  bun test p1-10-app-fixture.test.ts
// Tests the REAL detail helpers in
// ~/workspace/ts-spaces/solvefind-app/client/src/search.ts
// (formatReleased / releaseAgeLabel / countryName / priceFromLine /
// detailLines) against fixture tools, plus the P1-10 wiring in
// client/src/App.tsx, server/src/actions.ts, server/src/schema.ts and
// migration 0017 (structural tests — there is no DOM in this environment,
// so the rendered Details block is a live-audit step for the parent).
// Ranking is untouched: the top-5 regression below re-uses the P1-7
// before-file expectations over tools-extended.json.
import { describe, test, expect } from "bun:test";
import {
  searchTools, formatReleased, releaseAgeLabel, countryName,
  priceFromLine, detailLines,
  type Tool,
} from "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/search.ts";

const APP = "/home/hatch/workspace/ts-spaces/solvefind-app";
const appSrc = await Bun.file(`${APP}/client/src/App.tsx`).text();
const searchSrc = await Bun.file(`${APP}/client/src/search.ts`).text();
const schemaSrc = await Bun.file(`${APP}/server/src/schema.ts`).text();
const actionsSrc = await Bun.file(`${APP}/server/src/actions.ts`).text();
const migrationSrc = await Bun.file(`${APP}/drizzle/0017_detail_depth.sql`).text();
const journal = JSON.parse(await Bun.file(`${APP}/drizzle/meta/_journal.json`).text()) as {
  entries: { idx: number; tag: string }[];
};

function baseTool(over: Partial<Tool>): Tool {
  return {
    id: 1, slug: "fixture-tool", name: "Fixture Tool", url: "https://fixture.example/",
    domain: "fixture.example", category: "excel", sub: "formula", free: true,
    desc: "Fixture description.", best: "Fixture best.", limits: "Fixture limits.",
    steps: ["Step one."], source: "fixture", status: "active", httpStatus: 200,
    vote_count: 0, save_count: 0, aliveCheckedAt: "2026-12-26",
    pricingCheckedAt: "2026-12-26", pricingUrl: "https://fixture.example/pricing",
    platforms: ["web"], platformsCheckedAt: "2026-12-27",
    releasedAt: null, version: null, country: null,
    priceFromAmount: null, priceFromCurrency: null, priceFromPeriod: null,
    reviewReason: null, ...over,
  };
}

describe("formatReleased", () => {
  test("month precision renders 'Apr 2023'", () => {
    expect(formatReleased("2023-04")).toBe("Apr 2023");
  });
  test("day precision renders '12 Apr 2023'", () => {
    expect(formatReleased("2023-04-12")).toBe("12 Apr 2023");
  });
  test("null / garbage / impossible dates -> null (omitted, never placeholder)", () => {
    expect(formatReleased(null)).toBeNull();
    expect(formatReleased(undefined)).toBeNull();
    expect(formatReleased("2023")).toBeNull();
    expect(formatReleased("not-a-date")).toBeNull();
    expect(formatReleased("2023-13-01")).toBeNull();
    expect(formatReleased("2023-02-30")).toBeNull();
  });
});

describe("releaseAgeLabel", () => {
  const today = new Date("2026-12-27T12:00:00Z");
  test("years: '2023-04' at 27 Dec 2026 -> '3y ago'", () => {
    expect(releaseAgeLabel("2023-04", today)).toBe("3y ago");
  });
  test("months: '2026-10' -> '2mo ago'", () => {
    expect(releaseAgeLabel("2026-10", today)).toBe("2mo ago");
  });
  test("days: '2026-12-20' -> '7d ago'; today -> 'today'", () => {
    expect(releaseAgeLabel("2026-12-20", today)).toBe("7d ago");
    expect(releaseAgeLabel("2026-12-27", today)).toBe("today");
  });
  test("null / future / garbage -> null", () => {
    expect(releaseAgeLabel(null, today)).toBeNull();
    expect(releaseAgeLabel("2027-01", today)).toBeNull();
    expect(releaseAgeLabel("garbage", today)).toBeNull();
  });
});

describe("countryName", () => {
  test("ISO codes resolve via Intl.DisplayNames, no hardcoded list", () => {
    expect(countryName("US")).toBe("United States");
    expect(countryName("GB")).toBe("United Kingdom");
    expect(countryName("us")).toBe("United States");
  });
  test("unknown / invalid codes -> null (omitted, never guessed)", () => {
    expect(countryName(null)).toBeNull();
    expect(countryName("XX")).toBeNull();
    expect(countryName("ZZ")).toBeNull();
    expect(countryName("USA")).toBeNull();
    expect(countryName("")).toBeNull();
  });
});

describe("priceFromLine — P0-3 staleness gate", () => {
  test("fresh read shows the amount: 'From $19/mo'", () => {
    const t = baseTool({ priceFromAmount: 19, priceFromCurrency: "USD", priceFromPeriod: "month" });
    expect(priceFromLine(t, "2026-12-27")).toBe("From $19/mo");
  });
  test("fresh paid tool shows its from-price too", () => {
    const t = baseTool({ free: false, priceFromAmount: 29, priceFromCurrency: "USD", priceFromPeriod: "month" });
    expect(priceFromLine(t, "2026-12-27")).toBe("From $29/mo");
  });
  test("8-day-old read hides the amount (forced-clock test, impl §7.3)", () => {
    const t = baseTool({
      priceFromAmount: 19, priceFromCurrency: "USD", priceFromPeriod: "month",
      pricingCheckedAt: "2026-12-19",
    });
    expect(priceFromLine(t, "2026-12-27")).toBeNull();
  });
  test("7-day-old read is still fresh (boundary)", () => {
    const t = baseTool({
      priceFromAmount: 19, priceFromCurrency: "USD", priceFromPeriod: "month",
      pricingCheckedAt: "2026-12-20",
    });
    expect(priceFromLine(t, "2026-12-27")).toBe("From $19/mo");
  });
  test("no pricingUrl on file hides the amount even with a date", () => {
    const t = baseTool({ priceFromAmount: 19, pricingUrl: null });
    expect(priceFromLine(t, "2026-12-27")).toBeNull();
  });
  test("no amount stored -> null; non-USD currencies render without a symbol", () => {
    expect(priceFromLine(baseTool({}), "2026-12-27")).toBeNull();
    const t = baseTool({ priceFromAmount: 15, priceFromCurrency: "EUR", priceFromPeriod: "year" });
    expect(priceFromLine(t, "2026-12-27")).toBe("From €15/yr");
  });
});

describe("detailLines — fixed order, omit-when-unknown", () => {
  test("a tool with all fields shows all six lines, in order, with evidence", () => {
    const t = baseTool({
      releasedAt: "2023-04", version: "2.4.1", country: "US",
      priceFromAmount: 19, priceFromCurrency: "USD", priceFromPeriod: "month",
      save_count: 12,
    });
    const lines = detailLines(t, "2026-12-27");
    expect(lines.map((l) => l.label)).toEqual([
      "Released", "Version", "Based in", "From price", "Saved by", "Verified alive",
    ]);
    expect(lines[0]?.text).toBe("Apr 2023 · 3y ago");
    expect(lines[1]?.text).toBe("2.4.1");
    expect(lines[2]?.text).toBe("United States");
    expect(lines[3]?.text).toBe("From $19/mo");
    expect(lines[3]?.href).toBe("https://fixture.example/pricing");
    expect(lines[3]?.beforeHref).toBe("read on");
    expect(lines[3]?.after).toBe("on 26 Dec 2026");
    expect(lines[4]?.text).toBe("Saved by 12 visitors");
    expect(lines[5]?.text).toBe("Checked 26 Dec 2026 (HTTP 200, automated link check (daily))");
  });
  test("a tool with no metadata shows only the Verified-alive line (block stays, thin)", () => {
    const lines = detailLines(baseTool({}), "2026-12-27");
    expect(lines.map((l) => l.label)).toEqual(["Verified alive"]);
  });
  test("a tool with nothing at all returns [] — the block is omitted entirely", () => {
    const lines = detailLines(baseTool({ aliveCheckedAt: null, httpStatus: null }), "2026-12-27");
    expect(lines).toEqual([]);
  });
  test("save count 0 omits the Saved-by line; 1 save reads '1 visitor'", () => {
    expect(detailLines(baseTool({ save_count: 0 }), "2026-12-27").some((l) => l.label === "Saved by")).toBe(false);
    const one = detailLines(baseTool({ save_count: 1 }), "2026-12-27").find((l) => l.label === "Saved by");
    expect(one?.text).toBe("Saved by 1 visitor");
  });
  test("stale from-price drops the From-price line but keeps the rest", () => {
    const t = baseTool({
      releasedAt: "2023-04", priceFromAmount: 19, priceFromCurrency: "USD",
      priceFromPeriod: "month", pricingCheckedAt: "2026-12-19",
    });
    expect(detailLines(t, "2026-12-27").map((l) => l.label)).toEqual(["Released", "Verified alive"]);
  });
});

describe("no forbidden fields", () => {
  test("no view count, no star rating anywhere in the detail code", () => {
    // A view-count FIELD (not the word in a comment explaining there is
    // none) must not exist on the Tool type or the detail helpers.
    expect(searchSrc.includes("viewCount:")).toBe(false);
    expect(searchSrc.includes("viewCount?")).toBe(false);
    expect(searchSrc.includes("starRating")).toBe(false);
    expect(searchSrc.includes("stars")).toBe(false);
    expect(appSrc.includes("viewCount")).toBe(false);
  });
  test("priceFromLine is gated on pricingState (the P0-3 freshness rule)", () => {
    expect(searchSrc.includes("pricingState(t, today)")).toBe(true);
  });
});

describe("top-5 regression — ranking untouched", () => {
  test("'Excel formula problem' still returns the live Verified-5, same order", async () => {
    type Raw = { name: string; url: string; category: string; sub: string; free: boolean | null; desc: string; source: string; verified: boolean; checked?: string | null; pricingCheckedAt?: string | null; pricingUrl?: string | null };
    const slugify = (name: string, i: number) => {
      const s = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      return s || `tool-${i}`;
    };
    const domainOf = (url: string) => {
      try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
    };
    const raw = JSON.parse(await Bun.file("/home/hatch/workspace/solvefind/tools-extended.json").text()) as Raw[];
    const tools: Tool[] = raw.map((r, i) => ({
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
    }));
    const before = JSON.parse(await Bun.file("/home/hatch/workspace/solvefind/beat-taaft/p1-7-app-before.json").text()) as Record<string, { top5: string[] }>;
    const res = searchTools(tools, "Excel formula problem");
    expect(res.results.map((r) => r.tool.name)).toEqual(before["Excel formula problem"]?.top5);
  });
});

describe("structural wiring", () => {
  test("schema has all six P1-10 columns", () => {
    for (const col of ["releasedAt", "version", "country", "priceFromAmount", "priceFromCurrency", "priceFromPeriod"]) {
      expect(schemaSrc.includes(col)).toBe(true);
    }
  });
  test("migration 0017 adds the columns and bumps the catalog version", () => {
    for (const col of ["released_at", "version", "country", "price_from_amount", "price_from_currency", "price_from_period"]) {
      expect(migrationSrc.includes(`ADD COLUMN ${col}`)).toBe(true);
    }
    expect(migrationSrc.includes("INSERT INTO settings (key, value) VALUES ('catalog_version'")).toBe(true);
    expect(journal.entries.some((e) => e.idx === 16 && e.tag === "0017_detail_depth")).toBe(true);
  });
  test("toOut / seedCatalog / adminUpdateTool expose the fields", () => {
    expect(actionsSrc.includes("releasedAt: r.releasedAt")).toBe(true);
    expect(actionsSrc.includes("priceFromAmount: r.priceFromAmount")).toBe(true);
    expect(actionsSrc.includes("releasedAt: t.releasedAt ?? null")).toBe(true);
    expect(actionsSrc.includes("releasedAt: z.string().trim().regex")).toBe(true);
    expect(actionsSrc.includes("priceFromAmount: z.number().int().positive()")).toBe(true);
    // A from-price without a pricingUrl on file is refused, never stored blind.
    expect(actionsSrc.includes("A from-price needs the vendor pricing page URL")).toBe(true);
  });
  test("ToolDetails renders on the tool page; SaveCountChip hides at 0", () => {
    expect(appSrc.includes("function ToolDetails")).toBe(true);
    expect(appSrc.includes("<ToolDetails tool={tool} />")).toBe(true);
    expect(appSrc.includes("if (n <= 0) return null;")).toBe(true);
    expect(appSrc.includes("Saved by {n}")).toBe(true);
  });
});
