# SolveFind MVP — build spec for the artifact builder

## What it is
SolveFind — "Verified 5" AI problem-solving discovery engine. A visitor types a PROBLEM
(e.g. "Excel formula problem", "website problem", "prompt engineering problem", "এক্সেল সমস্যা")
and gets the 5 best VERIFIED AI tools that solve it, first to last. Each result links out to the
tool itself — the visitor uses the tool there. SolveFind does NOT build the tools; it lists other
people's tools by name + public link only. No logos. No copied descriptions — every description
on the site is an original one-liner written for SolveFind.

## Data (MUST use exactly this — do not invent tools, do not fetch other lists)
- File: `~/workspace/solvefind/tools.json` — curated, link-verified tools.
  Each record: name, url, category, sub, free (true/false/null), desc, best, limits,
  steps (array of strings), source (flagship/dataset/awesome), checked ("2026-12-26"), http.
- Categories (exactly 5): excel ("Excel & spreadsheets"), website ("Website development"),
  video ("Video editing"), design ("Graphic design"), research ("Research").
- Sub-intents per category: excel: formula/clean/dashboard/automate; website: build/fix/seo/design;
  video: edit/captions/generate/repurpose; design: logo/image/social/photo;
  research: papers/summarize/search/notes.
- Embed the whole tools.json in the page (client-side search, no server needed).
- Free flag meaning: true = usable free tier, no card needed (verified by hand for flagships);
  false = paid only, no free tier; null = pricing not verified — show as "Pricing not verified"
  and NEVER show null tools when the Actually-Free filter is on.

## Search logic (implement exactly as in ~/workspace/solvefind/search.js)
- Tokenize the query; translate Bangla tokens via the BANGLA_MAP in search.js
  (e.g. এক্সেল→excel, ওয়েবসাইট→website, ভিডিও→video, ডিজাইন→design, গবেষণা→research,
  ফর্মুলা→formula, প্রম্পট→prompt); drop stopwords (problem, ai, tool, best, help...).
- Detect category by keyword match; detect sub-intent by keyword match.
- Score tools: +10 same category, +8 same sub-intent, +2 name contains token, +1 desc/best
  contains token, +2 tag match (prompt/chatbot/writing/code tags on ChatGPT, Claude, Gemini,
  Perplexity, You.com), +5 flagship source, +1 if query says "free" and tool is free.
  If the query contains a problem word (problem, issue, broken, error, fix, crash, slow,
  "not working", or Bangla সমস্যা) and no sub-intent was detected, use the problem default
  sub-intent for the category: website→fix, excel→formula, video→edit, design→photo,
  research→search.
- Return the top 5 with score > 0. If no category is detected, search all tools by token score.
- Qualification (anti-fabrication rule): a tool may only appear if it genuinely matches — (a) its category is the detected category, or (b) its name contains a query token corroborated by a topical token (a known single-word category/sub keyword, or a general tag), or (c) one of its general tags matches a query token. Description/best-only matches NEVER qualify. A bare generic verb ('remove') must not drag in an unrelated tool. Name matches use prefix matching only, both sides ≥3 chars.
- Result count: return count + total (5). When 1–4 qualify, the UI must say "Showing X of 5 verified tools" — never silently show fewer as if that were the Verified-5. When 0 qualify, show the friendly empty state ("No verified match for that yet") + the 5 category cards. Never invent tools to fill the 5.
- Actually-Free toggle: when on, only tools with free === true are eligible.
- Ambiguous query (category detected, no sub-intent — e.g. "Excel problem"): show sub-intent
  chips above the results (Formula / Clean data / Charts / Automate) and show the top 5 across
  sub-intents; clicking a chip re-ranks with that sub-intent first — if fewer than 5 tools
  match it, fill the remaining slots with the category's next best tools (never show fewer
  than 5 when the category has them).
- If a query matches nothing, show a friendly empty state + the 5 category cards.

## Page structure
1. Header: "SolveFind" wordmark + tagline "Type your problem. Get the 5 verified tools that solve it."
   + a small line: "Every tool checked alive on 26 Dec 2026."
2. Hero: BIG problem-search box front and centre (autofocus, large type), Actually-Free toggle
   beside/under it, and example chips underneath: "Excel formula problem", "Website problem",
   "Video editing problem", "Prompt engineering problem", "এক্সেল সমস্যা".
3. Category browse: 5 cards (one per category) with an icon, name, one-line description and
   tool count. Clicking a card shows that category's sub-intent chips + its top tools.
4. Results ("Verified 5"): up to 5 tool cards. Each card shows: rank number (1–5), tool name,
   category tag, free badge (green "Actually free — no card" / amber "Paid" / grey
   "Pricing not verified"), the one-line description, "Best for: …", a green check
   "✓ Verified alive — checked 26 Dec 2026", a "Visit tool ↗" button (external link,
   opens in a new tab), and an expandable "How to solve it with this tool" section with the
   numbered steps.
5. Tool detail: clicking a tool name/card opens a detail view (modal or dedicated panel) with
   the full description, best use case, limits, all steps, the verified date, and the direct link.
6. Bangla support: the search box accepts Bangla input (placeholder shows an example in Bangla
   too, e.g. "সমস্যা লিখুন… যেমন: এক্সেল সমস্যা"). A small note under the box:
   "বাংলায় লিখলেও চলবে — you can search in Bangla too."
7. Footer: "Data: open AI-tools datasets (Hugging Face everyinfra/global-16k-ai-tools-directory-dataset,
   awesome-ai-tools CC0) + hand-verified flagship tools. Listings show name + public link only.
   solvefind.ai is our future home — the site currently runs on free hosting."
   + "Not affiliated with any listed tool."

## Design
Clean, fast, mobile-first. Light theme, white cards on a soft background, one accent colour
(teal/green for verified). Big readable type. No images/logos from other brands. No trackers,
no cookies banner, no sign-up, no paywall — the whole site is free to use.

## What NOT to do
- Do not add tools that are not in tools.json. Do not invent descriptions, prices or ratings.
- Do not show a tool as free unless free === true in the data.
- Do not copy text from the tools' own websites. Do not hotlink any tool's logo.
- Do not buy/register any domain, do not add any paid service or API key.
