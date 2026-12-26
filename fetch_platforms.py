#!/usr/bin/env python3
"""P1-9 platform reads: fetch vendor homepages (curl) and extract
platform evidence from links + visible text. Link-based evidence only
for non-web values; snippets saved per tool for QA review."""
import json, re, sys, html as htmllib
from urllib.parse import urljoin, urlparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import urllib.request

UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}

def fetch(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read(1_500_000).decode("utf-8", "ignore")
            return r.status, r.geturl(), body
    except urllib.error.HTTPError as e:
        try:
            body = e.read(200_000).decode("utf-8", "ignore")
        except Exception:
            body = ""
        return e.code, url, body
    except Exception as e:
        return None, url, f"ERROR: {e}"

def visible_text(body):
    body = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", body)
    body = re.sub(r"(?is)<[^>]+>", " ", body)
    body = htmllib.unescape(body)
    return re.sub(r"\s+", " ", body)

def links(body, base):
    out = []
    for m in re.finditer(r'''(?i)<a[^>]+href=["']([^"']+)["'][^>]*>(.*?)</a>''', body):
        href, txt = m.group(1), re.sub(r"<[^>]+>", "", m.group(2)).strip()
        out.append((urljoin(base, href), txt))
    # also bare hrefs (badges often in img-wrapped anchors already caught; catch all hrefs)
    for m in re.finditer(r'''(?i)href=["']([^"']+)["']''', body):
        out.append((urljoin(base, m.group(1)), ""))
    return out

def scan(url, body):
    """Return (platforms_set, evidence dict value->snippet, notes)."""
    text = visible_text(body)
    hrefs = links(body, url)
    href_str = " ".join(h for h, _ in hrefs).lower()
    txt_low = text.lower()
    plats, ev = set(), {}

    def add(v, snippet):
        plats.add(v)
        ev.setdefault(v, snippet[:220])

    # web: page loads with real content
    if len(text.strip()) > 300:
        add("web", "homepage loads with content")
    # chrome
    if "chromewebstore.google.com" in href_str or "chrome.google.com/webstore" in href_str:
        add("chrome", next(h for h, _ in hrefs if "chromewebstore" in h.lower() or "chrome.google.com/webstore" in h.lower()))
    elif re.search(r"chrome (web store|extension)", txt_low):
        add("chrome", re.search(r".{0,60}chrome (web store|extension).{0,60}", txt_low).group(0))
    # ios
    if "apps.apple.com" in href_str:
        add("ios", next(h for h, _ in hrefs if "apps.apple.com" in h.lower()))
    elif re.search(r"download on the app store|available on the app store|get it on the app store", txt_low):
        add("ios", re.search(r".{0,60}(app store).{0,60}", txt_low).group(0))
    # android
    if "play.google.com" in href_str:
        add("android", next(h for h, _ in hrefs if "play.google.com" in h.lower()))
    elif re.search(r"get it on google play|download on google play|available on google play", txt_low):
        add("android", re.search(r".{0,60}google play.{0,60}", txt_low).group(0))
    # api: link to api/docs/developers, or api subdomain link
    api_link = [h for h, t in hrefs if re.search(r"(^|/)(api|docs|developers)(/|$|\?)", urlparse(h).path.lower()) or re.search(r"^https?://api\.", h.lower()) or "api" in t.lower() and "documentation" in t.lower()]
    api_link = [h for h in api_link if urlparse(h).netloc and urlparse(h).netloc.replace("www.", "") == urlparse(url).netloc.replace("www.", "") or "api" in h.lower()]
    if api_link:
        add("api", api_link[0])
    elif re.search(r"\bapi (documentation|docs|reference|access)\b", txt_low) or re.search(r"\bdeveloper api\b", txt_low):
        add("api", re.search(r".{0,60}api (documentation|docs|reference|access).{0,60}", txt_low).group(0) if re.search(r".{0,60}api (documentation|docs|reference|access).{0,60}", txt_low) else "developer api mentioned")
    # slack
    if "slack.com" in href_str and re.search(r"slack", txt_low):
        add("slack", next(h for h, _ in hrefs if "slack.com" in h.lower()))
    elif re.search(r"slack (app|integration|bot|workspace)|add to slack|works with slack", txt_low):
        add("slack", re.search(r".{0,60}slack.{0,60}", txt_low).group(0))
    # gmail
    if re.search(r"gmail (add-on|addon|integration|extension)|works with gmail|for gmail", txt_low):
        add("gmail", re.search(r".{0,60}gmail.{0,60}", txt_low).group(0))
    elif "workspace.google.com/marketplace" in href_str and "gmail" in txt_low:
        add("gmail", "Google Workspace Marketplace link on vendor site")
    # zapier
    if "zapier.com" in href_str:
        add("zapier", next(h for h, _ in hrefs if "zapier.com" in h.lower()))
    elif re.search(r"zapier (integration|app)|works with zapier|connect (to|with) zapier", txt_low):
        add("zapier", re.search(r".{0,60}zapier.{0,60}", txt_low).group(0))
    # excel
    if re.search(r"excel (add-in|addin|add-on|addon)|microsoft 365 add-in|office add-in", txt_low):
        add("excel", re.search(r".{0,60}excel (add-in|addin|add-on|addon).{0,60}", txt_low).group(0) if re.search(r".{0,60}excel (add-in|addin|add-on|addon).{0,60}", txt_low) else "office add-in mentioned")
    elif "appsource.microsoft.com" in href_str and "excel" in txt_low:
        add("excel", "Microsoft AppSource link on vendor site")
    return plats, ev, text

def integrations_url(body, base):
    for m in re.finditer(r'''(?i)<a[^>]+href=["']([^"']*(integrations|integration|apps|connect)[^"']*)["']''', body):
        u = urljoin(base, m.group(1))
        if urlparse(u).netloc.replace("www.", "") == urlparse(base).netloc.replace("www.", ""):
            return u
    return None

def read_tool(t):
    url = t["url"]
    status, final, body = fetch(url)
    if status is None:
        return {"name": t["name"], "url": url, "category": t["category"], "sub": t["sub"],
                "platforms": None, "platformsCheckedAt": None, "evidenceUrl": None,
                "method": "curl", "note": f"fetch failed: {body[:120]}", "_snippets": {}}
    if status != 200:
        return {"name": t["name"], "url": url, "category": t["category"], "sub": t["sub"],
                "platforms": None, "platformsCheckedAt": None, "evidenceUrl": None,
                "method": "curl", "note": f"HTTP {status} to curl", "_snippets": {}}
    plats, ev, text = scan(final, body)
    ev_url = final
    # follow one same-domain integrations link for a second pass
    iu = integrations_url(body, final)
    if iu and iu != final:
        s2, f2, b2 = fetch(iu)
        if s2 == 200:
            p2, e2, _ = scan(f2, b2)
            new = p2 - plats
            if new:
                plats |= p2
                for k, v in e2.items():
                    ev.setdefault(k, v)
                ev_url = iu  # evidence page for the extra values
                # keep per-value evidence: store in note
    if len(text.strip()) <= 300 and not plats:
        return {"name": t["name"], "url": url, "category": t["category"], "sub": t["sub"],
                "platforms": None, "platformsCheckedAt": None, "evidenceUrl": None,
                "method": "curl", "note": "JS shell / too little text for curl — needs browser re-check", "_snippets": {}}
    if not plats:
        plats_list = []
    else:
        order = ["web", "chrome", "gmail", "slack", "api", "ios", "android", "zapier", "excel"]
        plats_list = [p for p in order if p in plats]
    note = "evidence: " + "; ".join(f"{k}={v}" for k, v in ev.items()) if ev else "homepage read; no listed platform applies"
    return {"name": t["name"], "url": url, "category": t["category"], "sub": t["sub"],
            "platforms": plats_list, "platformsCheckedAt": "2026-12-27",
            "evidenceUrl": ev_url, "method": "curl", "note": note, "_snippets": ev}

if __name__ == "__main__":
    tools = json.load(open("/home/hatch/workspace/solvefind/tools.json"))
    mode = sys.argv[1]
    if mode == "canonical":
        import subprocess
        out = subprocess.run(["node", "-e", """
const {search}=require('./search.js');
const qs=['Excel formulas','remove video background','write a CV','compress a PDF','plan a trip','learn a language','find a free CRM','automate emails','build a website','clean messy data','Excel formula problem','clean messy Excel spreadsheet','Excel dashboard chart','automate repetitive Excel work','fix my broken website','website SEO ranking','redesign my website','edit a video','add captions to video','generate video from text','repurpose video into clips','make a logo','generate an image','design social media post','remove background from photo','find research papers','summarize a pdf','search for answers','organize my notes'];
const s=new Set(); for(const q of qs){for(const t of search(q).results) s.add(t.url);} console.log([...s].join('\\n'));
"""], capture_output=True, text=True, cwd="/home/hatch/workspace/solvefind")
        urls = set(out.stdout.split())
        targets = [t for t in tools if t["url"] in urls]
    elif mode == "all-verified":
        targets = [t for t in tools if t.get("verified") is True]
    elif mode == "rest":
        done = set()
        try:
            done = {e["url"] for e in json.load(open("/tmp/platform-reads-draft.json"))}
        except Exception:
            pass
        targets = [t for t in tools if t.get("verified") is True and t["url"] not in done]
    else:
        raise SystemExit("usage: canonical|all-verified|rest")
    print(f"targets: {len(targets)}", file=sys.stderr)
    results = []
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(read_tool, t): t for t in targets}
        for i, f in enumerate(as_completed(futs)):
            r = f.result()
            results.append(r)
            if i % 25 == 0:
                print(f"{i+1}/{len(targets)} {r['name']} -> {r['platforms']}", file=sys.stderr)
    # keep input order
    by_url = {r["url"]: r for r in results}
    ordered = [by_url[t["url"]] for t in targets if t["url"] in by_url]
    json.dump(ordered, open("/tmp/platform-reads-draft.json", "w"), indent=1, ensure_ascii=False)
    n_read = sum(1 for r in ordered if r["platforms"] is not None)
    print(f"read={n_read} unread={len(ordered)-n_read}")
    from collections import Counter
    c = Counter()
    for r in ordered:
        for p in (r["platforms"] or []):
            c[p] += 1
    print(dict(c))
