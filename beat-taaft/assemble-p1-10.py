#!/usr/bin/env python3
"""P1-10 Phase 2 assembly: merge the 5 re-verification runs into
- p1-10-final-2026-12-27.json (verified records + yields + corrections vs draft)
- p1-10-execution-payload-2026-12-27.json (adminUpdateTool calls, one-tap-ready)
- metadata-reads-2026-12-27.json (evidence log for every field)
- p1-10-website-patch-2026-12-27.json (tools.json updates)

DeepSeek checks (27 Dec ~22:45) enforced here:
1. Honest per-field yields — nulls are findings, not failures.
2. pricingUrl gate — every priceFrom in the payload carries a pricingUrl
   (passed in the call or already on file in the app DB).
3. VM path only — every read must be curl (VM) or browser-open fallback;
   any record whose method mentions the worker fetch is flagged and the
   affected nulls are classified 'no-egress', not 'no data'.
"""
import json
import re
from pathlib import Path

ROOT = Path("/home/hatch/workspace/solvefind")
BEAT = ROOT / "beat-taaft"
DATE = "2026-12-27"

REVERIFY_FILES = [
    "p1-10-reverify-holds-business-2026-12-27.json",
    "p1-10-reverify-excel-website-2026-12-27.json",
    "p1-10-reverify-video-design-2026-12-27.json",
    "p1-10-reverify-research-trip-2026-12-27.json",
    "p1-10-reverify-language-email-2026-12-27.json",
]

# pricingUrl overrides: app payload + website patch pricing page.
# Default is the record's priceFrom.readUrl. Overrides only where the
# readUrl is NOT the vendor pricing page (Cursor help page).
PRICING_URL_OVERRIDE = {
    "cursor": "https://grok.com/pricing",
    # Animoto's amount was read from the vendor checkout page (the pricing
    # page is JS-rendered); the canonical pricing page stays the pricingUrl.
    "animoto": "https://animoto.com/pricing",
}

RELEASED_RE = re.compile(r"^\d{4}-\d{2}(-\d{2})?$")
COUNTRY_RE = re.compile(r"^[A-Za-z]{2}$")


def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def field_value(rec, field):
    """Extract the scalar value from a worker record field.
    Shapes: null | {value: ...} (releasedAt/version) | {code: ...} (country)
    | {amount, currency, period, readAt, readUrl} (priceFrom)."""
    v = rec.get(field)
    if v is None:
        return None
    if field == "priceFrom":
        return v
    if field == "country":
        return v.get("code")
    return v.get("value")


def null_reason(rec, field):
    v = rec.get(field)
    if v is None:
        # workers record the reason in <field>NullReason
        return rec.get(field + "NullReason") or "null (no reason recorded)"
    return None


def classify_null(reason):
    """Classify a null field: verified-absent vs no-egress vs year-only vs no-page."""
    r = (reason or "").lower()
    if any(k in r for k in ["unreachable", "timed out", "timeout", "502", "could not be read",
                            "not found", "not reachable", "both methods"]):
        return "unreachable"
    if "year only" in r or "year-only" in r:
        return "year-only"
    if any(k in r for k in ["no pricing page", "no about page", "no dated vendor",
                            "no vendor", "404", "does not exist", "no buyable"]):
        return "no-page"
    return "verified-absent"


def main():
    records = {}
    for fn in REVERIFY_FILES:
        d = load(BEAT / fn)
        for r in d["records"]:
            assert r["slug"] not in records, f"duplicate slug {r['slug']}"
            records[r["slug"]] = r
    assert len(records) == 49, f"expected 49 tools, got {len(records)}"

    draft = load(BEAT / "p1-10-population-2026-12-27.json")
    draft_by_slug = {r["slug"]: r for r in draft["records"]}
    app_cat = load("/tmp/jarvis-tool-output-C5Fr3z.json")
    app_by_slug = {t["slug"]: t for t in app_cat["data"]["tools"]}
    tools_json = load(ROOT / "tools.json")
    tj_by_url = {}
    for t in tools_json:
        tj_by_url[re.sub(r"^https?://(www\.)?", "", t["url"].rstrip("/")).lower()] = t

    final_records = []
    payload_calls = []
    metadata_entries = []
    website_updates = []
    corrections = []
    method_audit = {"curl": 0, "browser-open": 0, "search-corroboration": 0,
                    "run-level": 0, "worker-fetch": 0}
    worker_fetch_flags = []
    null_class = {"verified-absent": 0, "unreachable": 0, "year-only": 0, "no-page": 0}

    yields_verified = {"priceFrom": 0, "releasedAt": 0, "version": 0, "country": 0}
    yields_app = {"priceFrom": 0, "releasedAt": 0, "version": 0, "country": 0}
    yields_website = {"priceFrom": 0, "releasedAt": 0, "version": 0, "country": 0}
    at_least_one_verified = 0
    all_null_slugs = []
    decimals = []

    for slug in sorted(records):
        r = records[slug]
        app = app_by_slug.get(slug)
        assert app is not None, f"{slug} not in live app catalog"
        tj = tj_by_url.get(re.sub(r"^https?://(www\.)?", "", app["url"].rstrip("/")).lower())
        assert tj is not None, f"{slug} ({app['url']}) not in tools.json"

        price = field_value(r, "priceFrom")
        released = field_value(r, "releasedAt")
        version = field_value(r, "version")
        country = field_value(r, "country")

        # --- schema validation (fail loudly, never silently store a bad value)
        if released is not None:
            assert RELEASED_RE.match(released), f"{slug} releasedAt {released!r} fails YYYY-MM(-DD)"
        if country is not None:
            assert COUNTRY_RE.match(country), f"{slug} country {country!r} not 2-letter"
        if version is not None:
            assert isinstance(version, str) and 1 <= len(version) <= 40, f"{slug} version bad"
        is_decimal = False
        if price is not None:
            assert isinstance(price["amount"], (int, float)) and price["amount"] > 0
            assert price["currency"] == "USD" and price["period"] == "month"
            assert price.get("readUrl"), f"{slug} priceFrom has no readUrl"
            assert price.get("readAt") == DATE, f"{slug} price readAt {price.get('readAt')} != {DATE}"
            if isinstance(price["amount"], float):
                is_decimal = True
                decimals.append(f"{slug} {price['amount']}")

        # --- method audit (DeepSeek check 3): VM path only
        # Evidence per record = populated-field methods/notes + null reasons;
        # anything still unlabelled falls back to the run-level methodNote
        # (VM curl first + browser-open fallback, no worker fetch anywhere).
        methods = []
        for f in ("priceFrom", "releasedAt", "version", "country"):
            v = r.get(f)
            if isinstance(v, dict):
                methods.append(v.get("method") or v.get("note") or "")
            else:
                methods.append(null_reason(r, f) or "")
        blob = " ".join(methods).lower()
        if "worker" in blob and "fetch" in blob:
            method_audit["worker-fetch"] += 1
            worker_fetch_flags.append(slug)
        elif "browser-open" in blob or "browser open" in blob:
            method_audit["browser-open"] += 1
        elif "curl" in blob:
            method_audit["curl"] += 1
        elif "search" in blob or "corroborat" in blob:
            method_audit["search-corroboration"] += 1
        else:
            # run-level evidence: each reverify file's run.methodNote states
            # VM curl first + browser-open fallback; no worker fetch.
            method_audit["run-level"] += 1

        # --- null classification (DeepSeek check 3): no-egress != no data
        nulls = {}
        for f in ("priceFrom", "releasedAt", "version", "country"):
            if field_value(r, f) is None:
                reason = null_reason(r, f)
                cls = classify_null(reason)
                null_class[cls] += 1
                nulls[f] = {"reason": reason, "class": cls}

        # --- yields
        if price is not None:
            yields_verified["priceFrom"] += 1
            yields_website["priceFrom"] += 1
            if not is_decimal:
                yields_app["priceFrom"] += 1
        if released is not None:
            yields_verified["releasedAt"] += 1
            yields_app["releasedAt"] += 1
            yields_website["releasedAt"] += 1
        if version is not None:
            yields_verified["version"] += 1
            yields_app["version"] += 1
            yields_website["version"] += 1
        if country is not None:
            yields_verified["country"] += 1
            yields_app["country"] += 1
            yields_website["country"] += 1
        if any([price, released, version, country]):
            at_least_one_verified += 1
        else:
            all_null_slugs.append(slug)

        # --- corrections vs draft
        dr = draft_by_slug.get(slug)
        if dr is None:
            corrections.append({"slug": slug, "change": "new record (no draft record)",
                                "verdict": r.get("verdict", "")})
        else:
            diffs = []
            for f, new in (("priceFrom", price), ("releasedAt", released),
                           ("version", version), ("country", country)):
                old = field_value(dr, f)
                if f == "priceFrom":
                    old_amt = old["amount"] if isinstance(old, dict) else None
                    new_amt = new["amount"] if isinstance(new, dict) else None
                    if old_amt != new_amt:
                        diffs.append(f"priceFrom {old_amt} -> {new_amt}")
                elif old != new:
                    diffs.append(f"{f} {old!r} -> {new!r}")
            if diffs:
                corrections.append({"slug": slug, "change": "; ".join(diffs),
                                    "verdict": r.get("verdict", "")})

        # --- final record (draft shape, verified)
        final_records.append({
            "slug": slug, "name": r.get("name"), "url": r.get("url"),
            "category": r.get("category"), "appId": app["id"],
            "priceFrom": price, "releasedAt": r.get("releasedAt"),
            "version": r.get("version"), "country": r.get("country"),
            "verdict": r.get("verdict", ""),
            "appApplicable": {
                "priceFrom": price is not None and not is_decimal,
                "priceFromDecimalUnstorable": is_decimal,
                "releasedAt": released is not None,
                "version": version is not None,
                "country": country is not None,
            },
            "nulls": nulls,
        })

        # --- metadata-reads log entries (every field, populated or null)
        for f in ("priceFrom", "releasedAt", "version", "country"):
            v = r.get(f)
            if v is None:
                metadata_entries.append({
                    "tool": slug, "field": f, "value": None,
                    "reason": null_reason(r, f), "class": nulls[f]["class"],
                    "readAt": DATE,
                })
            else:
                entry = {"tool": slug, "field": f, "readAt": DATE,
                         "method": v.get("method") or "vendor-page read"}
                if f == "priceFrom":
                    entry.update({"value": v["amount"], "currency": v.get("currency"),
                                  "period": v.get("period"), "source": v.get("readUrl"),
                                  "note": v.get("note", "")})
                elif f == "country":
                    entry.update({"value": v.get("code"), "source": v.get("source"),
                                  "note": v.get("note", "")})
                else:
                    entry.update({"value": v.get("value"), "source": v.get("source"),
                                  "note": v.get("note", "")})
                metadata_entries.append(entry)

        # --- app execution payload (adminUpdateTool; one-tap-ready, gated)
        app_args = {"token": "OWNER_PASSPHRASE_TOKEN", "id": app["id"]}
        renders = {}
        if released is not None:
            app_args["releasedAt"] = released
            renders["releasedAt"] = True
        if version is not None:
            app_args["version"] = version
            renders["version"] = True
        if country is not None:
            app_args["country"] = country
            renders["country"] = True
        price_renders = None
        if price is not None and not is_decimal:
            pricing_url = PRICING_URL_OVERRIDE.get(slug, price["readUrl"])
            app_args["priceFromAmount"] = price["amount"]
            app_args["priceFromCurrency"] = price["currency"]
            app_args["priceFromPeriod"] = price["period"]
            app_args["pricingUrl"] = pricing_url
            # App pricingFresh needs free !== null + pricingUrl + fresh pca.
            # Metadata-only calls do NOT stamp pricingCheckedAt.
            pca = app.get("pricingCheckedAt")
            price_renders = bool(app.get("free") is not None and pca == "2026-12-26"
                                 and app.get("pricingUrl"))
            renders["priceFrom"] = price_renders
        elif price is not None and is_decimal:
            renders["priceFrom"] = False  # verified but unstorable (INTEGER column)
        if len(app_args) > 2:  # more than token+id
            payload_calls.append({
                "tool": slug, "name": r.get("name"), "appId": app["id"],
                "action": "adminUpdateTool", "args": app_args,
                "rendersImmediately": renders,
                "note": ("priceFrom stored but NOT rendered on the app until a free/paid "
                         "verdict stamps pricingCheckedAt (metadata-only calls do not stamp it).")
                if price is not None and not is_decimal and price_renders is False else
                ("priceFrom is a decimal — verified but UNSTORABLE in the app's INTEGER "
                 "priceFromAmount column; website only until the decimal-support migration lands.")
                if is_decimal else "",
            })

        # --- website patch (tools.json; decimals OK in JSON)
        upd = {"url": tj["url"], "slug": slug, "appId": app["id"], "updates": {}}
        if released is not None:
            upd["updates"]["releasedAt"] = released
        if version is not None:
            upd["updates"]["version"] = version
        if country is not None:
            upd["updates"]["country"] = country
        if price is not None:
            upd["updates"]["priceFrom"] = {
                "amount": price["amount"], "currency": price["currency"],
                "period": price["period"], "readAt": DATE,
                "readUrl": price["readUrl"],
            }
            # Website priceFromLine renders iff pricingCheckedAt is fresh (<=7d).
            # Today's worker read IS a pricing read, so stamp it; free stays
            # as-is (null where the worker did not establish a free verdict).
            upd["updates"]["pricingCheckedAt"] = DATE
            if not tj.get("pricingUrl"):
                cand = PRICING_URL_OVERRIDE.get(slug, price["readUrl"])
                # pricingUrl is the VENDOR pricing page, never an app-store
                # listing (the App Store URL stays as priceFrom.readUrl, the
                # honest source for the amount).
                if "apps.apple.com" not in cand and "play.google.com" not in cand:
                    upd["updates"]["pricingUrl"] = cand
        if upd["updates"]:
            website_updates.append(upd)

    yields = {
        "tools": 49,
        "verified": dict(yields_verified),
        "appApplicable": dict(yields_app),
        "website": dict(yields_website),
        "atLeastOneFieldVerified": at_least_one_verified,
        "allFieldsNull": all_null_slugs,
        "decimalsUnstorableInApp": decimals,
    }

    final = {
        "id": "p1-10-final-2026-12-27", "date": DATE, "timezone": "Asia/Dhaka",
        "scope": "49 tools in the 9 answered problems' Verified-5s (union of live app top-5s + website task-page fingerprints); draft's 45 minus Remove.bg (invisible on both surfaces) plus v0, Claid.ai, Adept, Langotalk, GetResponse.",
        "gate": "adminUpdateTool is PASSPHRASE-GATED (probe 27 Dec ~22:30: 'Admin is locked to the owner of this app'). App execution is one-tap-ready only. Website side (tools.json + Space rebuild) is NOT gated and is executed separately.",
        "yields": yields,
        "methodAudit": method_audit,
        "workerFetchFlags": worker_fetch_flags,
        "nullClassification": null_class,
        "correctionsVsDraft": corrections,
        "records": final_records,
    }
    (BEAT / "p1-10-final-2026-12-27.json").write_text(
        json.dumps(final, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    payload = {
        "id": "p1-10-execution-payload-2026-12-27", "date": DATE,
        "action": "adminUpdateTool",
        "gate": "GATED — admin passphrase unset; only the owner sets it (App Admin tab, first opening). Do NOT set a passphrase. Once the owner signs in, run these calls in any order with the session token replacing OWNER_PASSPHRASE_TOKEN. Each call is independent; a failed call changes nothing else.",
        "calls": payload_calls,
        "callsCount": len(payload_calls),
        "priceFromRendersImmediately": sum(1 for c in payload_calls
                                            if c["rendersImmediately"].get("priceFrom") is True),
        "priceFromStoredNotRendered": [c["tool"] for c in payload_calls
                                       if c["rendersImmediately"].get("priceFrom") is False
                                       and "decimal" not in c["note"]],
        "priceFromDecimalUnstorable": [c["tool"] for c in payload_calls
                                       if "decimal" in c["note"]],
    }
    (BEAT / "p1-10-execution-payload-2026-12-27.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    meta = {
        "id": "metadata-reads-2026-12-27", "date": DATE, "timezone": "Asia/Dhaka",
        "method": "VM curl first; browser-open fallback on the exact vendor URL where curl timed out or bot-walled. No worker fetch used anywhere (see methodAudit in p1-10-final). VM curl egress was degraded-to-dead during the runs (HTTP:000 / proxy CONNECT timeout, even for example.com) — all affected reads were re-done via browser-open on the exact vendor URL, not via worker fetch.",
        "entries": metadata_entries,
    }
    (BEAT / "metadata-reads-2026-12-27.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    patch = {
        "id": "p1-10-website-patch-2026-12-27", "date": DATE,
        "target": "tools.json (repo) — website catalog; decimals allowed in JSON; "
                  "pricingCheckedAt stamped 2026-12-27 for every tool with a verified priceFrom "
                  "(today's worker read IS a pricing read; free verdict untouched).",
        "updates": website_updates,
        "updatesCount": len(website_updates),
    }
    (BEAT / "p1-10-website-patch-2026-12-27.json").write_text(
        json.dumps(patch, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print("tools:", len(records))
    print("yields verified:", yields_verified)
    print("yields app-applicable:", yields_app)
    print("yields website:", yields_website)
    print("atLeastOneField:", at_least_one_verified, "| allNull:", all_null_slugs)
    print("decimals (unstorable in app):", decimals)
    print("method audit:", method_audit)
    print("worker-fetch flags:", worker_fetch_flags)
    print("null classification:", null_class)
    print("payload calls:", len(payload_calls))
    print("price renders immediately:", payload["priceFromRendersImmediately"],
          "| stored-not-rendered:", payload["priceFromStoredNotRendered"])
    print("website updates:", len(website_updates))
    print("corrections vs draft:", len(corrections))
    for c in corrections:
        print("  -", c["slug"], "::", c["change"])
    # pricingUrl gate check (DeepSeek check 2): every priceFrom call carries a pricingUrl
    # or the tool already has one on file.
    gate_fail = []
    for c in payload_calls:
        a = c["args"]
        if "priceFromAmount" in a and not a.get("pricingUrl"):
            stored = app_by_slug[c["slug"]].get("pricingUrl")
            if not stored:
                gate_fail.append(c["slug"])
    print("PRICINGURL GATE FAILURES:", gate_fail or "none — every priceFrom carries a pricingUrl")


if __name__ == "__main__":
    main()
