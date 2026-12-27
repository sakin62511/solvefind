#!/usr/bin/env python3
"""Build the MCP snapshot: verified-tools.json from tools.json.

P2-16 (beat-taaft/p2-16-mcp-server-impl.md §5). Generated, never hand-edited.
Run from the repo root:  python3 build_verified_snapshot.py
Re-run in the SAME commit as any promotion/demotion of the verified set
(catalog + just-landed.json + snapshot together).

Pool rule (mirrors website search.js): verified !== false.
Free-label rule (P0-3, 7-day window, measured against the generation date):
  free=true  + pricingCheckedAt <= 7 days old -> "Actually free — checked <date>"
  free=true  + stale (> 7 days) or no pricingCheckedAt -> "Free — check overdue, ..."
  free=false + fresh -> "Paid — checked <date>"; stale -> "Paid — last read <date>"
  free=null  -> "Pricing not verified"
Missing pricingCheckedAt is treated as stale (no evidence), never as fresh.

Internal ranking fields (underscore-prefixed, stripped from MCP responses):
  _best       catalog `best` text (search hay + scoring)
  _source     catalog `source` (flagship boost)
  _free_fresh bool (free_only filter input)
The snapshot is public data only: no votes, no saves, no admin, no secrets.
"""
import json
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

DHAKA = ZoneInfo("Asia/Dhaka")

ROOT = Path(__file__).resolve().parent
TOOLS_JSON = ROOT / "tools.json"
OUT = ROOT / "verified-tools.json"
FRESH_DAYS = 7


def fmt_date(iso):
    """'2026-12-26' -> '26 Dec 2026'."""
    y, m, d = (int(p) for p in iso.split("-"))
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
              "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    return f"{d} {months[m - 1]} {y}"


def free_label_and_fresh(tool, today):
    free = tool.get("free")
    pca = tool.get("pricingCheckedAt")
    if free is None:
        return "Pricing not verified", False
    fresh = False
    if pca:
        try:
            read = date.fromisoformat(pca)
            fresh = (today - read).days <= FRESH_DAYS
        except ValueError:
            fresh = False
    if free is True:
        if fresh:
            return f"Actually free — checked {fmt_date(pca)}", True
        if pca:
            return f"Free — check overdue, last read {fmt_date(pca)}", False
        return "Free — check overdue, no pricing read on file", False
    # free is False
    if fresh:
        return f"Paid — checked {fmt_date(pca)}", False
    if pca:
        return f"Paid — last read {fmt_date(pca)}", False
    return "Paid — last read unknown", False


def strip_best_for(best):
    if not best:
        return ""
    if best.startswith("Best for "):
        return best[len("Best for "):]
    return best


def main():
    tools = json.loads(TOOLS_JSON.read_text(encoding="utf-8"))
    assert isinstance(tools, list), "tools.json must be a top-level array"
    today = datetime.now(DHAKA).date()
    generated = datetime.now(DHAKA).isoformat(timespec="seconds")

    verified = [t for t in tools if t.get("verified") is not False]
    out_tools = []
    for t in verified:
        label, fresh = free_label_and_fresh(t, today)
        out_tools.append({
            "name": t["name"],
            "url": t["url"],
            "category": t["category"],
            "sub": t.get("sub"),
            "desc": t.get("desc") or "",
            "best_for": strip_best_for(t.get("best")),
            "free": t.get("free"),
            "free_label": label,
            "pricing_checked_at": t.get("pricingCheckedAt"),
            "verified_alive": True,
            "checked_at": t.get("checked_at"),
            "limits": t.get("limits") or "",
            "steps": t.get("steps") or [],
            "related": False,
            # Internal ranking inputs for the MCP server; stripped from
            # every MCP response (see mcp/core.mjs serializeTool).
            "_best": t.get("best") or "",
            "_source": t.get("source"),
            "_free_fresh": fresh,
        })

    snap = {
        "generated": generated,
        "source": "tools.json",
        "verified_count": len(out_tools),
        "tools": out_tools,
    }
    OUT.write_text(json.dumps(snap, ensure_ascii=False, indent=1) + "\n",
                   encoding="utf-8")

    n_free_fresh = sum(1 for t in out_tools if t["_free_fresh"])
    n_free_stale = sum(1 for t in out_tools
                       if t["free"] is True and not t["_free_fresh"])
    print(f"verified-tools.json: {len(out_tools)} verified tools "
          f"({len(tools) - len(out_tools)} unverified excluded)")
    print(f"free fresh: {n_free_fresh}, free stale/excluded from free_only: "
          f"{n_free_stale}")
    print(f"generated: {generated}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
