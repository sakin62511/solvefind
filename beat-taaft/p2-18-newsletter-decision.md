# P2-18 — Newsletter provider decision (27 Dec 2026 ~17:20 Dhaka — owner-authorized best pick)

The owner authorized Muse to make the open calls ("তুমি তোমার বেস্ট পিকটা
করে এগিয়ে যাও", 27 Dec ~17:12 voice). The newsletter provider gate from
`beat-taaft/README.md` ("Newsletter provider (free tier only) — gates P2-18")
is decided here.

## Decision: beehiiv Free

| Provider | Free tier (verified from vendor pricing pages, Dec 2026 reads) |
|---|---|
| **beehiiv Free — PICK** | **$0, up to 2,500 subscribers, unlimited sends, 1 seat, 1 publication, recommendation network included, API + integrations included on Free, no card required.** |
| Buttondown Free | $0 for first 100 subscribers only, then $9/mo Basic (1,000 subs). Markdown editor, custom domain, hosted archives. |
| Kit Free | $0 up to 10,000 subscribers, unlimited broadcasts/forms, no automations on free. |
| Substack | No subscriber cap on free publishing, but 10% take on paid subs and no API-first automation story. |

Why beehiiv over the others:
1. **25x the free headroom of Buttondown** (2,500 vs 100) — the list will
   not hit a paywall while it is still small.
2. **API included on Free** — the weekly "new verified tools" send can be
   driven from liveness/Just-Landed data instead of hand-built each week.
3. **Recommendation network on Free** — the growth loop TAAFT gets from its
   2.5M/day newsletter starts here for free.
4. Kit's 10,000 cap is bigger but has no automations on free and no
   recommendation network; beehiiv's automation + network fit the
   retention-loop job better.

## What is NOT done (blocked — needs his tap)

- **Account creation: his tap only.** Sign up at beehiiv.com with his email
  (sakin62511@gmail.com), Free plan, no card. Muse cannot create the
  account for him.
- **API key: secure flow only.** After signup, the beehiiv API key comes
  through the Secure Vault flow — never in chat, never pasted in a file.
  (Same rule as all tokens: no token-page lookups by Muse.)
- **Publication name:** "SolveFind" (matches the product). Subdomain on
  beehiiv's free hosting until/unless a custom domain is decided later —
  no domain buy (free-only rule).

## What the build is (when the account exists)

- Weekly send: newly verified tools from the Just Landed feed (P1-5 data),
  same honesty rules as the site — verified-alive only, checked dates
  shown, 0 paid placements, no invented counts.
- Signup form on the SolveFind website (P1-15 collections area or footer —
  builder's call at build time) posting to the beehiiv subscribe API.
- Cadence: weekly, same day as the pricing re-read run, so the send never
  claims a freshness the site does not have.

## Sources

- beehiiv pricing page (Dec 2026 reads via comparison roundups):
  Free $0/mo to 2,500 subs, unlimited sends.
- Buttondown pricing page (re-checked 1 Dec 2026): free first 100 subs.
- Kit free help page: up to 10,000 subs, broadcasts + forms, no automations.
- Comparison pages consulted 27 Dec 2026:
  https://newsletterprices.com/guides/best-free-newsletter-platforms/,
  https://1saas.io/compare/beehiiv-vs-buttondown,
  https://rigkit.pages.dev/kit-vs-beehiiv-vs-buttondown-newsletter-for-developers/
