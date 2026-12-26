#!/usr/bin/env python3
"""P0-3 group-C pricing reads: fetch each vendor pricing page with browser-grade
headers, record HTTP status + final URL + pricing-signal text. Evidence only;
verdicts are assigned by the agent from the saved text, never by this script.
"""
import json, re, subprocess, sys, time
from urllib.parse import urlparse

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
HDRS = ['-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        '-H', 'Accept-Language: en-US,en;q=0.9',
        '-H', 'Sec-Ch-Ua: "Chromium";v="120", "Not-A.Brand";v="99"',
        '-H', 'Sec-Ch-Ua-Mobile: ?0', '-H', 'Sec-Ch-Ua-Platform: "Windows"',
        '-H', 'Sec-Fetch-Dest: document', '-H', 'Sec-Fetch-Mode: navigate',
        '-H', 'Sec-Fetch-Site: none', '-H', 'Sec-Fetch-User: ?1',
        '-H', 'Upgrade-Insecure-Requests: 1']

# tool name -> ordered candidate pricing URLs (first readable one wins)
OVERRIDES = {
    'Adobe Firefly': ['https://www.adobe.com/products/firefly/plans.html',
                      'https://firefly.adobe.com/pricing'],
    'Afforai': ['https://logically.app/pricing', 'https://afforai.com/pricing',
                'https://logically.app/'],
    'Connected Papers': ['https://www.connectedpapers.com/pricing',
                         'https://www.connectedpapers.com/'],
    'Coolors': ['https://coolors.co/pricing', 'https://coolors.co/'],
    'DaVinci Resolve': ['https://www.blackmagicdesign.com/products/davinciresolve'],
    'Fontjoy': ['https://fontjoy.com/'],
    'Hostinger AI': ['https://www.hostinger.com/pricing',
                     'https://www.hostinger.com/website-builder'],
    'Inciteful': ['https://incitefulmed.com/pricing',
                  'https://incitefulmed.com/academic/'],
    'Khroma': ['https://www.khroma.co/'],
    'Microsoft Designer': ['https://designer.microsoft.com/'],
    'NotebookLM': ['https://notebooklm.google.com/'],
    'Semantic Scholar': ['https://www.semanticscholar.org/'],
    'Vercel v0': ['https://v0.app/pricing', 'https://v0.dev/pricing'],
}

def origin(u):
    p = urlparse(u)
    return f"{p.scheme}://{p.netloc}".replace(':443', '').replace(':80', '')

def fetch(url):
    try:
        r = subprocess.run(['curl', '-skL', '--http2', '-A', UA] + HDRS +
                           ['-w', '\n%{http_code} %{url_effective}', '--max-time', '20', url],
                           capture_output=True, text=True, timeout=30)
    except Exception as e:
        return 0, url, ''
    body = r.stdout
    m = re.search(r'\n(\d{3}) (\S+)\s*$', body)
    if m:
        code, final = int(m.group(1)), m.group(2)
        body = body[:m.start()]
    else:
        code, final = 0, url
    return code, final, body

def strip_text(html):
    html = re.sub(r'<(script|style|noscript)[^>]*>.*?</\1>', ' ', html, flags=re.S | re.I)
    html = re.sub(r'<[^>]+>', '\n', html)
    import html as h
    txt = h.unescape(html)
    lines = [re.sub(r'\s+', ' ', ln).strip() for ln in txt.split('\n')]
    return [ln for ln in lines if ln]

SIG = re.compile(r'free|\$0|0\s*/\s*mo|plan|per month|/mo|trial|price|pricing|starter|basic|pro\b|premium|enterprise', re.I)

def main():
    tools = json.load(open('tools.json'))
    priced = [t for t in tools if t.get('verified') is True and t.get('free') is not None]
    read_names = {r['name'] for r in json.load(open('pricing-reads-2026-12-26.json'))['tools']}
    p01 = set(json.load(open('/tmp/p01_names.json'))) if False else None
    # group C = priced verified minus canonical reads minus P0-1 priced
    p01_names = {'Attio','Close','EngageBay','FlowCV','Kickresume','Novoresume','Pipedrive',
                 'Resume.io','Rezi','Salesforce','Streak','Clipdrop','Clipping Magic','Erase.bg',
                 'PhotoScissors','Pixian.AI','Removal.ai','Slazzer','ActiveCampaign','GetResponse',
                 'Klaviyo','Mailchimp','MailerLite','Mailmodo','Omnisend','Lingvist','Foxit','UPDF','iLovePDF'}
    group_c = [t for t in priced if t['name'] not in read_names and t['name'] not in p01_names]
    group_c.sort(key=lambda t: (t['category'], t['name']))
    print(f"group C: {len(group_c)} tools", file=sys.stderr)
    out = []
    for t in group_c:
        cands = OVERRIDES.get(t['name'])
        if not cands:
            o = origin(t['url'])
            cands = [o + '/pricing', o + '/pricing/', o + '/']
        rec = {'name': t['name'], 'url': t['url'], 'category': t['category'],
               'sub': t['sub'], 'catalogFree': t['free'], 'attempts': []}
        for cand in cands:
            code, final, body = fetch(cand)
            lines = strip_text(body) if body else []
            sig = [ln for ln in lines if SIG.search(ln)][:40]
            att = {'pricingUrl': cand, 'httpStatus': code, 'finalUrl': final,
                   'bodyBytes': len(body),
                   'signalLines': sig,
                   'textSample': ' | '.join(lines[:60])[:4000]}
            rec['attempts'].append(att)
            # stop at first 200 with pricing signal or first 200 at all for homepage-only tools
            if code == 200 and (sig or cand == cands[-1]):
                break
            if code == 200 and len(lines) > 30 and cand == cands[-1]:
                break
            time.sleep(0.5)
        out.append(rec)
        print(f"{t['name']}: " + "; ".join(
            f"{a['pricingUrl']}->{a['httpStatus']}" for a in rec['attempts']), file=sys.stderr)
    json.dump(out, open('.p03-work/group-c-fetches.json', 'w'), indent=1, ensure_ascii=False)
    print(f"saved {len(out)} records", file=sys.stderr)

if __name__ == '__main__':
    main()
