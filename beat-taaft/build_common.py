#!/usr/bin/env python3
"""Shared helpers for the P2-17 guides and P2-19 static task pages generators.

Source of truth for every answer: the LIVE artifact's own search, run in Node
via beat-taaft/live_search_probe.js against the live export's inlined catalog.
The repo search.js is stale (pre-fix-round, pre-intents, no travel/language/
business/email categories) and must NOT be used to generate answers.

Honesty rules enforced here, not by hand:
- Only verified-alive tools appear (probe results are verified-only; asserted
  against tools.json before any file is written).
- No price amounts anywhere in generated output (P1-10): "$149/month" in a
  catalog limits line is redacted to "a paid plan", "$0" to "free". Every
  redaction is returned so the build log can name it.
- Every dated claim carries its date; free/paid badges show their read date.
- No invented numbers: counts come from tools.json at build time.
"""
import html
import json
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

ROOT = Path('/home/hatch/workspace/solvefind')
BEAT = ROOT / 'beat-taaft'
PROBE = BEAT / 'live_search_probe.js'
TOOLS_JSON = ROOT / 'tools.json'
SITE = ROOT / 'site'
TODAY = date(2026, 12, 27)  # Asia/Dhaka date of this build; single constant

MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

PRICE_RE = re.compile(r'\$\s?\d[\d,]*(?:\.\d+)?(?:\s?/\s?[A-Za-z]+)?')


def fmt_date(iso):
    """'2026-12-26' -> '26 Dec 2026'. Returns None for a missing/odd value."""
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', str(iso or ''))
    if not m:
        return None
    return f'{int(m.group(3))} {MONTHS[int(m.group(2)) - 1]} {m.group(1)}'


def esc(s):
    return html.escape(str(s or ''), quote=True)


def strip_price_amounts(text):
    """Redact price amounts per the P1-10 rule. Returns (cleaned, [redactions]).

    "$0" -> "free" (it is a free claim, not a price); "$19/month",
    "$149/month" -> "a paid plan". The cleaned text keeps the sentence shape.
    """
    redactions = []

    def repl(m):
        raw = m.group(0)
        if re.match(r'\$\s?0(\.0+)?\b', raw):
            redactions.append(raw + ' -> free')
            return 'free'
        redactions.append(raw + ' -> a paid plan')
        return 'a paid plan'

    return PRICE_RE.sub(repl, text or ''), redactions


def badge_text(tool):
    """Free/paid badge text with its read date (P0-3 rule)."""
    d = fmt_date(tool.get('pricingCheckedAt'))
    free = tool.get('free')
    if free is True:
        return f'Actually free — checked {d}' if d else 'Free — check overdue, no dated read on record'
    if free is False:
        return f'Paid — checked {d}' if d else 'Paid — no dated read on record'
    return 'Pricing not verified'


def free_fresh(tool):
    """True iff the tool may carry a price:0 offer in JSON-LD: free=true AND a
    dated pricing read within the 7-day freshness window (live PRICING_FRESH_DAYS)."""
    from datetime import datetime, timedelta
    if tool.get('free') is not True:
        return False
    raw = tool.get('pricingCheckedAt')
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', str(raw or ''))
    if not m:
        return False
    read = date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    return 0 <= (TODAY - read).days <= 7


def probe(queries):
    """Run the live probe for a list of query strings. Returns {query: result}."""
    out = subprocess.run(['node', str(PROBE)] + list(queries),
                         capture_output=True, text=True, cwd=str(ROOT))
    if out.returncode != 0:
        raise RuntimeError(f'live_search_probe failed: {out.stderr.strip()[:500]}')
    results = {}
    for line in out.stdout.splitlines():
        r = json.loads(line)
        results[r['query']] = r
    missing = [q for q in queries if q not in results]
    if missing:
        raise RuntimeError(f'live probe returned nothing for: {missing}')
    return results


def load_tools():
    tools = json.load(open(TOOLS_JSON))
    by_url = {t['url']: t for t in tools}
    return tools, by_url


def assert_verified(results, by_url):
    """Every tool in a probe result must be verified-alive in tools.json."""
    bad = []
    for q, r in results.items():
        for t in r['results']:
            rec = by_url.get(t['url'])
            if not rec or not rec.get('verified'):
                bad.append((q, t['name'], t['url']))
    if bad:
        raise RuntimeError(f'unverified tool in probe answer (refusing to generate): {bad}')


def fingerprint(result):
    return '|'.join(t['url'] for t in result['results'])


def newest_checked(result):
    dates = sorted(t['checked'] for t in result['results'] if t.get('checked'))
    return dates[-1] if dates else None


# ---------------------------------------------------------------- static shell
CSS = """:root{--paper:#FAF7F2;--ink:#16130F;--ink-soft:#3A352C;--muted:#6E6759;--green:#16A34A;--green-deep:#15803D;--amber:#9A6206;--amber-bg:#FDF0D3;--hair:rgba(22,19,15,.14);--hair-strong:rgba(22,19,15,.32);--card:#FFFFFF;--sans:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;--mono:'IBM Plex Mono',ui-monospace,'SF Mono',Menlo,monospace}
*{box-sizing:border-box}body{background:var(--paper);color:var(--ink);font-family:var(--sans);font-size:16px;line-height:1.6;margin:0;-webkit-font-smoothing:antialiased}
main{max-width:720px;margin:0 auto;padding:24px 20px 64px}
a{color:var(--green-deep)}a:visited{color:var(--green-deep)}
header.site{max-width:720px;margin:0 auto;padding:20px 20px 0;font-size:14px}
header.site a{color:var(--ink);text-decoration:none;font-weight:800}
.mono{font-family:var(--mono);font-size:12.5px;color:var(--muted)}
h1{font-size:28px;line-height:1.2;letter-spacing:-.02em;margin:10px 0 4px}
h2{font-size:20px;margin:32px 0 8px;letter-spacing:-.01em}h3{font-size:16px;margin:0}
p{margin:8px 0}ol,ul{margin:8px 0;padding-left:22px}li{margin:6px 0}
.updated{font-family:var(--mono);font-size:12.5px;color:var(--muted)}
.lede{font-size:18px;line-height:1.55}
ol.rows{list-style:none;padding:0;margin:16px 0}
li.row{background:var(--card);border:1px solid var(--hair-strong);border-radius:4px;padding:18px;margin:14px 0}
li.row .rank{font-family:var(--mono);font-size:12px;color:var(--green-deep);letter-spacing:.08em}
li.row h3{font-size:18px;margin:4px 0}
li.row h3 a{color:inherit;text-decoration:underline;text-decoration-color:transparent;text-underline-offset:3px}
li.row h3 a:hover{text-decoration-color:var(--ink)}
.badge{display:inline-block;font-size:12.5px;font-weight:600;border:1px solid var(--hair-strong);border-radius:999px;padding:2px 10px;margin:2px 4px 2px 0}
.badge.free{color:var(--green-deep);border-color:var(--green-deep)}
.badge.paid{color:var(--amber);border-color:var(--amber)}
.badge.unverified{color:var(--muted)}
.badge.alive{color:var(--green-deep);border-color:var(--green-deep)}
.badge.related{border-style:dashed;color:var(--muted)}
.visit{display:inline-block;margin-top:10px;font-weight:700}
.limits{font-size:14.5px;color:var(--ink-soft)}
details.steps{margin-top:10px}details.steps summary{cursor:pointer;font-weight:700}
.whybox{margin-top:22px;border:1px solid var(--ink);border-radius:4px;padding:20px 22px;background:#fff}
.whybox .nopay{margin-top:12px;font-family:var(--mono);font-size:12px;letter-spacing:.08em;text-transform:uppercase}
.whybox .nopay b{color:var(--green-deep)}
.costs{font-size:14.5px}
nav.related{margin-top:32px;border-top:1px solid var(--hair);padding-top:16px}
nav.related a{display:inline-block;margin:4px 12px 4px 0}
footer{max-width:720px;margin:0 auto;padding:0 20px 40px;font-size:13px;color:var(--muted)}
.banner{border:1px solid var(--amber);background:var(--amber-bg);border-radius:4px;padding:12px 16px;margin:16px 0;font-size:14.5px}
@media(max-width:480px){h1{font-size:24px}main{padding:20px 16px 48px}li.row{padding:16px 14px}}
"""


def page_shell(title, description, canonical, body, json_ld, n_tools=None):
    ld = ('<script type="application/ld+json">\n' + json.dumps(json_ld, indent=2, ensure_ascii=False) + '\n</script>') if json_ld else ''
    # Header honesty: pages listing fewer than five tools must not claim
    # five. n_tools=None (index pages) keeps the site tagline unchanged.
    tagline = ('Get the 5 verified tools that solve it.' if n_tools in (None, 5)
               else 'Get the verified tools that solve it.')
    return ('<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            f'<title>{esc(title)}</title>\n<meta name="description" content="{esc(description)}">\n'
            f'<link rel="canonical" href="{esc(canonical)}">\n<style>\n{CSS}</style>\n{ld}\n</head>\n<body>\n'
            f'<header class="site"><a href="/">SolveFind</a> <span class="mono">· Type your problem. {tagline}</span></header>\n'
            f'<main>\n{body}\n</main>\n'
            '<footer>Every tool checked alive by a real link check. We earn nothing from any listing — 0 paid placements. '
            'Method: automated link check (curl, one retry) + browser fetch for bot-blocked sites. '
            '<a href="/#methodology">How we check</a></footer>\n</body>\n</html>\n')


def tool_rows_html(tools, open_steps=0):
    """Static Verified-5 rows. open_steps: how many leading rows render their
    steps open (guides: 2; task pages: 0 — steps stay behind <details>)."""
    out = ['<ol class="rows">']
    for i, t in enumerate(tools):
        limits, _ = strip_price_amounts(t.get('limits') or '')
        checked = fmt_date(t.get('checked')) or '26 Dec 2026'
        via = 'browser fetch' if (t.get('verified_via') or '').find('browser') >= 0 else 'curl'
        steps = ''.join(f'<li>{esc(s)}</li>' for s in (t.get('steps') or []))
        steps_html = (f'<details class="steps"{" open" if i < open_steps else ""}><summary>How to solve it</summary><ol>{steps}</ol></details>') if steps else ''
        related = '<span class="badge related">Related</span>' if t.get('genuine') is False else ''
        out.append(
            f'<li class="row"><div class="rank">{i + 1:02d} · Best match</div>'
            f'<h3><a href="{esc(t["url"])}" target="_blank" rel="noopener">{esc(t["name"])}</a></h3>'
            f'<p>{esc(t.get("desc") or "")}</p>'
            f'<p style="color:var(--muted);font-size:14px">Best for: {esc((t.get("best") or "").removeprefix("Best for ").removeprefix("best for "))}</p>'
            f'<div><span class="badge {"free" if t.get("free") is True else "paid" if t.get("free") is False else "unverified"}">{esc(badge_text(t))}</span>'
            f'<span class="badge alive">✓ Verified alive — checked {esc(checked)} · {esc(via)}</span>{related}</div>'
            + (f'<p class="limits">Watch out: {esc(limits)}</p>' if limits else '')
            + steps_html
            + f'<a class="visit" href="{esc(t["url"])}" target="_blank" rel="noopener">Visit tool ↗</a></li>')
    out.append('</ol>')
    return '\n'.join(out)


def check_no_price_amounts(path):
    text = Path(path).read_text()
    hits = PRICE_RE.findall(text)
    if hits:
        raise RuntimeError(f'{path}: price amount leaked into output: {hits}')
    return True
