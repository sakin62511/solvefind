// P1-13 dark-mode fixture — app only (SolveFind Beat-TAAFT Phase 2).
// Run: cd ~/workspace/solvefind/beat-taaft && bun test p1-13-app-fixture.test.ts
// Covers: theme preference helpers (pure, in client/src/theme.ts), the
// data-theme token system (no media-query override), the no-flash script,
// the toggle wiring, the hard-coded-colour audit, and the brief §6
// contrast table — computed from the actual token values in theme.css,
// both modes. Thresholds are the brief's: body 7:1, muted 4.5:1,
// on-dark 7:1, on-dark-muted 4.5:1, green text 4.5:1, amber 4.5:1,
// on-green 4.5:1 (n/a — no green fill exists), focus ring 3:1.
// NOTE on --alive: the brief's token table keeps --alive #16A34A in light
// mode (3.08:1 on --bg). In this app --alive is NEVER text — it renders
// only status dots (bg-[var(--alive)]), where WCAG needs 3:1 for graphics.
// All green TEXT is --alive-deep (4.69:1 light / 13.08:1 dark). The
// fixture asserts both facts instead of silently darkening the token.
import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import {
  parseThemePref, resolveTheme, nextThemePref, themeToggleLabel, themeMetaColor,
} from "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/theme.ts";

const APP = "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/App.tsx";
const CSS = "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/theme.css";
const HTML = "/home/hatch/workspace/ts-spaces/solvefind-app/client/index.html";
const appSrc = readFileSync(APP, "utf8");
const cssSrc = readFileSync(CSS, "utf8");
const htmlSrc = readFileSync(HTML, "utf8");

describe("theme preference helpers (theme.ts)", () => {
  test("parseThemePref: the three states pass through, anything else is system", () => {
    expect(parseThemePref("light")).toBe("light");
    expect(parseThemePref("dark")).toBe("dark");
    expect(parseThemePref("system")).toBe("system");
    expect(parseThemePref(null)).toBe("system");
    expect(parseThemePref(undefined)).toBe("system");
    expect(parseThemePref("banana")).toBe("system");
    expect(parseThemePref("")).toBe("system");
  });
  test("resolveTheme: explicit prefs beat the OS; system follows the OS", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
  test("nextThemePref cycles system -> light -> dark -> system", () => {
    expect(nextThemePref("system")).toBe("light");
    expect(nextThemePref("light")).toBe("dark");
    expect(nextThemePref("dark")).toBe("system");
  });
  test("toggle label names the NEXT state, never the current one", () => {
    expect(themeToggleLabel("system")).toBe("Switch to light mode");
    expect(themeToggleLabel("light")).toBe("Switch to dark mode");
    expect(themeToggleLabel("dark")).toBe("Switch to system mode");
  });
  test("theme-color meta matches the page background token in each mode", () => {
    expect(themeMetaColor("light")).toBe("#FAF7F2");
    expect(themeMetaColor("dark")).toBe("#17140F");
  });
});

// ---------- WCAG contrast, computed from the real token values ----------

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const rootBlock = cssSrc.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";
const darkBlock = cssSrc.match(/html\[data-theme="dark"\]\s*\{([^}]*)\}/)?.[1] ?? "";
const light = tokens(rootBlock);
const dark = { ...light, ...tokens(darkBlock) };

function parseColor(c: string): [number, number, number, number] {
  const s = c.trim();
  if (s.startsWith("#")) {
    let h = s.slice(1);
    if (h.length === 3) h = [...h].map((x) => x + x).join("");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`unparsable colour ${s}`);
  const p = m[1].split(",").map(Number);
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
}
function composite(fg: string, bg: string): [number, number, number] {
  const [r, g, b, a] = parseColor(fg);
  const [R, G, B] = parseColor(bg);
  return [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)];
}
function lum(rgb: [number, number, number]): number {
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function ratio(fg: [number, number, number], bg: [number, number, number]): number {
  const hi = Math.max(lum(fg), lum(bg)), lo = Math.min(lum(fg), lum(bg));
  return (hi + 0.05) / (lo + 0.05);
}
function resolve(t: Record<string, string>, name: string): string {
  let v = t[name];
  let guard = 0;
  while (v?.startsWith("var(") && guard++ < 5) v = t[v.slice(4, -1).trim().replace(/^--/, "")];
  return v;
}
function pairRatio(t: Record<string, string>, fgName: string, bgName: string): number {
  const fg = resolve(t, fgName);
  const bg = resolve(t, bgName);
  const pageBg = resolve(t, "bg");
  const bgRgb = parseColor(bg)[3] < 1 ? composite(bg, pageBg) : parseColor(bg).slice(0, 3) as [number, number, number];
  const fgRgb = parseColor(fg)[3] < 1
    ? composite(fg, `rgb(${bgRgb.map(Math.round).join(",")})`)
    : parseColor(fg).slice(0, 3) as [number, number, number];
  return ratio(fgRgb, bgRgb);
}

describe("contrast (brief §6, computed from theme.css tokens)", () => {
  // [label, fg token, bg token, minimum ratio]
  const pairs: [string, string, string, number][] = [
    ["body text", "text", "bg", 7],
    ["muted text", "dim", "bg", 4.5],
    ["on-dark text", "on-dark", "hero-bg", 7],
    ["on-dark muted", "on-dark-muted", "hero-bg", 4.5],
    ["green text (alive-deep)", "alive-deep", "bg", 4.5],
    ["amber text", "amber", "bg", 4.5],
    ["amber on amber-bg", "amber", "amber-bg", 4.5],
    ["danger text", "danger", "bg", 4.5],
    ["rank-one text", "on-dark", "rank-one-bg", 7],
    ["rank-one muted", "rank-one-dim", "rank-one-bg", 4.5],
    ["ink green on hero", "ink-green", "hero-bg", 4.5],
    ["ink amber on hero", "ink-amber", "hero-bg", 4.5],
    ["focus ring (text vs bg)", "text", "bg", 3],
  ];
  for (const [label, fg, bg, min] of pairs) {
    test(`${label}: >= ${min}:1 in BOTH modes`, () => {
      const l = pairRatio(light, fg, bg);
      const d = pairRatio(dark, fg, bg);
      expect(l).toBeGreaterThanOrEqual(min);
      expect(d).toBeGreaterThanOrEqual(min);
    });
  }
  test("--alive is non-text only: dots (3:1 graphics) in both modes, never text", () => {
    expect(pairRatio(light, "alive", "bg")).toBeGreaterThanOrEqual(3);
    expect(pairRatio(dark, "alive", "bg")).toBeGreaterThanOrEqual(3);
    // No green text may ever render in --alive — it is always --alive-deep.
    expect(appSrc).not.toContain("text-[var(--alive)]");
    expect(appSrc).toContain("text-[var(--alive-deep)]");
  });
});

describe("structural wiring", () => {
  test("dark theme is data-theme driven; no media-query override remains", () => {
    expect(cssSrc).toContain('html[data-theme="dark"]');
    // No media-query override block remains (the comment prose may mention
    // the media query by name; the rule itself — with its `{` — must not).
    expect(cssSrc).not.toContain("@media (prefers-color-scheme: dark) {");
    expect(cssSrc).toContain("color-scheme: dark");
    // The token values are the brief §2 table, not the old media-query ones.
    expect(dark["bg"]).toBe("#17140F");
    expect(dark["surface"]).toBe("#221E17");
    expect(dark["dim"]).toBe("#A39A87");
    expect(dark["alive-deep"]).toBe("#86EFAC");
    expect(dark["amber"]).toBe("#FBBF24");
  });
  test("no-flash script runs in <head> before the module script, reads sf-theme", () => {
    const head = htmlSrc.split("</head>")[0];
    expect(head).toContain('localStorage.getItem("sf-theme")');
    expect(head).toContain('document.documentElement.dataset.theme');
    expect(head).toContain("prefers-color-scheme: dark");
    expect(head.indexOf('getItem("sf-theme")')).toBeLessThan(htmlSrc.indexOf("src/main.tsx"));
  });
  test("App owns the theme: state, OS listener (system only), instant switch", () => {
    expect(appSrc).toContain('parseThemePref(localStorage.getItem(THEME_KEY))');
    expect(appSrc).toContain("matchMedia(\"(prefers-color-scheme: dark)\")");
    expect(appSrc).toContain('if (themePref !== "system") return;');
    expect(appSrc).toContain('addEventListener("change", onChange)');
    expect(appSrc).toContain('el.classList.add("theme-switching")');
    expect(appSrc).toContain('el.dataset.theme = resolved');
    expect(appSrc).toContain('localStorage.setItem(THEME_KEY, next)');
    expect(cssSrc).toContain("html.theme-switching");
  });
  test("toggle is a real button in the bottom nav on every view, labelled by next state", () => {
    expect(appSrc).toContain("<ThemeToggle pref={themePref} onCycle={cycleTheme} />");
    expect(appSrc).toContain("themeToggleLabel(pref)");
    expect(appSrc).toContain('aria-label={label}');
    expect(appSrc).toContain('const Icon = pref === "system" ? Monitor : pref === "light" ? Sun : Moon;');
  });
  test("no hard-coded colours left in rendered CSS: App.tsx has no hex/rgba literals except the PWA manifest", () => {
    const lines = appSrc.split("\n");
    const bad = lines.filter((l, i) => /#[0-9A-Fa-f]{3,8}|rgba?\([^)]*\)/.test(l) && !l.includes("manifest.webmanifest"));
    expect(bad).toEqual([]);
  });
  test("theme.css has no colour literals outside the token definitions", () => {
    const stripped = cssSrc
      .replace(/:root\s*\{[^}]*\}/, "")
      .replace(/html\[data-theme="dark"\]\s*\{[^}]*\}/, "");
    expect(stripped).not.toMatch(/#[0-9A-Fa-f]{3,8}|rgba?\([^)]*\)/);
  });
  test("badge colour meanings unchanged: green is alive-only, amber is stale", () => {
    expect(appSrc).toContain("text-[var(--alive-deep)]");
    expect(cssSrc).toContain("Verification green: alive status ONLY");
    // No WebGL / 3D hero / multi-colour gradient was introduced.
    expect(appSrc).not.toMatch(/WebGL|three\.js|canvas|linear-gradient\(to|radial-gradient/);
  });
});
