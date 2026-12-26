#!/usr/bin/env python3
"""P0-3 verdict table: the single source of truth for this run's pricing reads.
Group A: reused from pricing-reads-2026-12-26.json (25 canonical tools).
Group B: P0-1 expansion log (29 priced of the 46).
Group C: fresh curl reads 26 Dec 2026 (64 tools) + search-index excerpts of the
vendor's own page where the pricing page is a JS shell / empty body.
"""
import json

DATE = "2026-12-26"

# --- Group B pricing URLs (from p0-coverage-expansion-log-2026-12-26.md) ---
GROUP_B_URL = {
    "Attio": "https://attio.com/pricing",
    "Close": "https://close.com/pricing",
    "EngageBay": "https://engagebay.com/pricing",
    "FlowCV": "https://flowcv.com/pricing",
    "Kickresume": "https://kickresume.com/en/pricing",
    "Novoresume": "https://novoresume.com/pricing",
    "Pipedrive": "https://pipedrive.com/pricing",
    "Resume.io": "https://resume.io/pricing",
    "Rezi": "https://rezi.ai/pricing",
    "Salesforce": "https://salesforce.com/platform",
    "Streak": "https://streak.com/ai",
    "Clipdrop": "https://clipdrop.co/pricing",
    "Clipping Magic": "https://clippingmagic.com/pricing",
    "Erase.bg": "https://erase.bg/pricing",
    "PhotoScissors": "https://photoscissors.com/pricing",
    "Pixian.AI": "https://pixian.ai/pricing",
    "Removal.ai": "https://removal.ai/pricing",
    "Slazzer": "https://slazzer.com/pricing",
    "ActiveCampaign": "https://activecampaign.com/pricing",
    "GetResponse": "https://getresponse.com/pricing",
    "Klaviyo": "https://klaviyo.com/pricing",
    "Mailchimp": "https://mailchimp.com/pricing",
    "MailerLite": "https://mailerlite.com/pricing",
    "Mailmodo": "https://mailmodo.com/pricing",
    "Omnisend": "https://omnisend.com/pricing",
    "Lingvist": "https://lingvist.com/pricing",
    "Foxit": "https://foxit.com/pricing",
    "UPDF": "https://updf.com/pricing",
    "iLovePDF": "https://ilovepdf.com/pricing",
}
GROUP_B_NOTE = {
    "Pipedrive": "Pricing page returns 403 to curl (re-checked 26 Dec); no free plan per multiple Dec 2026 reads of the vendor page (14-day trial only, plans from $14/user/mo) — needs a browser read to confirm from the vendor page itself.",
    "Salesforce": "Verdict read from the tool page itself (salesforce.com/platform); no free tier, Sales Cloud from $25/user/mo.",
    "Streak": "Verdict read from the tool page itself (streak.com/ai); free plan listed there.",
}

# --- Group C verdicts: name -> (free, pricingUrl, httpStatus, finalUrl, method, note) ---
# free=True/False = verdict from this read; free='FAIL' = read failed, verdict+date unchanged.
CURL = "curl fetch of vendor pricing page"
CURL_SEARCH = "curl fetch of vendor pricing page + search-index excerpt of the same vendor page (plan data renders via JavaScript)"
SEARCH = "search-index excerpt of vendor pricing page (direct fetch returned a JavaScript shell with no plan data)"
GROUP_C = {
    "Adobe Firefly": (True, "https://firefly.adobe.com/pricing", 200, "https://firefly.adobe.com/pricing", SEARCH, "Vendor plans page lists Firefly Free at $0 (limited free daily generations for images, video and audio); paid from $9.99/mo."),
    "Brandmark": (False, "https://brandmark.io/pricing", 200, "https://brandmark.io/pricing/", CURL, "Pricing page lists only one-time packages: Basic $35, Designer $95, Enterprise $195; designing is free but downloads are paid, so no usable free tier."),
    "Canva": ("FAIL", "https://www.canva.com/pricing", 403, "https://www.canva.com/pricing", CURL, "Pricing page and homepage both return 403 to curl (bot-blocked); blocked read, not evidence — verdict and date unchanged, retry next run."),
    "Coolors": (True, "https://coolors.co/pricing", 200, "https://coolors.co/pricing", CURL, "Pricing page lists a Free plan (downgrade to Free offered); Pro is the paid tier."),
    "Fontjoy": (True, "https://fontjoy.com/", 200, "https://fontjoy.com/", "curl fetch of vendor homepage (no pricing page exists)", "No pricing page exists; the whole tool is free with no paywall, account or paid tier anywhere on the site."),
    "Ideogram": (False, "https://ideogram.ai/pricing", 200, "https://ideogram.ai/pricing/", CURL_SEARCH, "Pricing page lists Plus $20/mo, Pro $60/mo, Team and pay-as-you-go with no Free plan card; new accounts get zero free credits since 26 Nov 2026 (older eligible social-sign-in accounts keep 30/week per Ideogram docs)."),
    "Khroma": (True, "https://www.khroma.co/", 200, "https://www.khroma.co/", "curl fetch of vendor homepage (no pricing page exists)", "No pricing page exists; the whole tool is free with no paywall, account or paid tier anywhere on the site."),
    "Kittl": (True, "https://www.kittl.com/pricing", 200, "https://www.kittl.com/pricing", CURL, "Pricing page compares Free, Pro, Expert and Max plans; FAQ confirms the free plan is the starting point."),
    "Leonardo AI": ("FAIL", "https://leonardo.ai/pricing", 403, "https://leonardo.ai/pricing", CURL, "Pricing page and homepage both return 403 to curl (bot-blocked); blocked read, not evidence — verdict and date unchanged, retry next run."),
    "Let's Enhance": (True, "https://letsenhance.io/pricing", 200, "https://letsenhance.io/pricing", CURL, "Pricing page lists a Free plan with free credits; Starter from $12/mo."),
    "Looka": ("FAIL", "https://looka.com/pricing", 403, "https://looka.com/pricing", CURL, "Pricing page and homepage both return 403 to curl (bot-blocked); blocked read, not evidence — verdict and date unchanged, retry next run."),
    "Microsoft Designer": (True, "https://designer.microsoft.com/", 200, "https://designer.microsoft.com/", SEARCH, "No pricing page exists for Designer itself; Microsoft's FAQ states Designer is free to use with a Microsoft account (15 AI credits/mo), higher usage via Microsoft 365."),
    "Midjourney": ("FAIL", "https://www.midjourney.com/pricing", 403, "https://www.midjourney.com/pricing", CURL, "Pricing page and homepage both return 403 to curl (bot-blocked); blocked read, not evidence — verdict and date unchanged, retry next run."),
    "Playground AI": (True, "https://playgroundai.com/pricing", 200, "https://playgroundai.com/design/pricing", CURL, "Pricing page lists a Free plan alongside Pro."),
    "Recraft": (True, "https://www.recraft.ai/pricing", 200, "https://www.recraft.ai/pricing", CURL, "Pricing page FAQ refers to the Free plan (images owned by Recraft, public gallery, not licensed for commercial use)."),
    "VistaCreate": (True, "https://create.vista.com/plans/", 200, "https://create.vista.com/plans/", "search-index excerpt of vendor plans page (direct fetch of /plans returned an empty body; /pricing 404s)", "Vendor plans page lists Starter at $0 (100K templates, 1M assets, 1 Brand Kit, 10 GB storage); Pro $10/mo billed annually."),
    "Ajelix": (True, "https://ajelix.com/pricing", 200, "https://ajelix.com/pricing/", CURL_SEARCH, "Pricing page plan cards list Lite $39, Pro $99, Max $199 per user/mo; the page FAQ describes the free plan (10 requests/mo, all tools)."),
    "Coefficient": (True, "https://coefficient.io/pricing", 200, "https://coefficient.io/pricing", CURL, "Pricing page lists a Free plan at $0/mo; Pro trial 30 days."),
    "Julius AI": ("FAIL", "https://julius.ai/pricing", 403, "https://julius.ai/pricing", CURL, "Pricing page and homepage both return 403 to curl (bot-blocked); blocked read, not evidence — verdict and date unchanged, retry next run."),
    "Numerous.ai": (False, "https://numerous.ai/pricing", 200, "https://numerous.ai/", CURL_SEARCH, "Pricing page redirects to the homepage, which lists no free plan; multiple Dec 2026 reads of the vendor page confirm no permanent free tier (60 one-time free tokens on install, 7-day $1 trial; Personal $8/mo billed yearly)."),
    "Rows": (True, "https://rows.com/pricing", 200, "https://rows.com/pricing", CURL, "Pricing page lists Free at $0, then Plus, Pro and Enterprise."),
    "SheetAI": (True, "https://www.sheetai.app/pricing", 200, "https://www.sheetai.app/pricing", CURL, "Pricing page lists a Free tier at $0 (your own key); paid tiers from $0.30/mo."),
    "Afforai": (True, "https://logically.app/pricing", 200, "https://logically.app/pricing/", CURL, "Pricing page (Logically, the Afforai rebrand) states 'Use Logically for Free. No Credit Card Required.' and lists a Free plan."),
    "AskYourPDF": (True, "https://askyourpdf.com/pricing", 200, "https://askyourpdf.com/pricing", CURL, "Pricing page lists a Free plan (free AI chatbot and PDF plans)."),
    "ChatPDF": (True, "https://www.chatpdf.com/", 200, "https://www.chatpdf.com/", "curl fetch of vendor homepage (/pricing returns 404)", "Homepage FAQ: 'Is ChatPDF free? Absolutely! We offer a free plan that lets you analyze 2 documents every day.' No pricing page exists."),
    "Connected Papers": (True, "https://www.connectedpapers.com/pricing", 200, "https://www.connectedpapers.com/pricing", SEARCH, "Vendor pricing page lists Free at $0 (5 graphs/mo, all features); Academic $6/mo, Business $20/mo billed annually."),
    "Consensus": (True, "https://consensus.app/pricing", 200, "https://consensus.app/pricing", CURL_SEARCH, "Pricing page plan cards render via JavaScript; Consensus docs list Free at $0 (unlimited paper searches, 10 Pro messages, 3 Deep reviews/mo); Pro $20/mo."),
    "Elicit": ("FAIL", "https://elicit.com/pricing", 500, "https://elicit.com/pricing", CURL, "Pricing page returns 500, /pricing/ returns 403 and the homepage 500; failed read, not evidence — verdict and date unchanged, retry next run."),
    "Explainpaper": (True, "https://www.explainpaper.com/pricing", 200, "https://www.explainpaper.com/pricing", CURL, "Pricing page lists a Free plan at $0 ('Free for everyone, forever'); Pro starts a 7-day free trial."),
    "Humata": (True, "https://www.humata.ai/pricing", 200, "https://www.humata.ai/pricing", CURL, "Pricing page lists a Free plan (basic features, up to 60 free pages)."),
    "Inciteful": (True, "https://incitefulmed.com/pricing", 200, "https://incitefulmed.com/pricing", CURL, "Pricing page lists a Free plan at $0 ('The Free plan costs nothing and needs no credit card'); Personal $10/mo."),
    "Jenni AI": (True, "https://jenni.ai/pricing", 200, "https://jenni.ai/pricing", CURL, "Pricing page lists a Free plan at $0/mo; paid tiers add autocompletes."),
    "Litmaps": (True, "https://www.litmaps.com/pricing", 200, "https://www.litmaps.com/pricing", CURL, "Pricing page lists a Free plan (basic search) alongside Pro."),
    "NotebookLM": (True, "https://notebooklm.google.com/", 200, "https://notebook.google.com/", SEARCH, "No standalone pricing page; Google's plans page lists Free at $0 with any Google account (100 notebooks, 50 sources each); higher limits via Google AI plans from $4.99/mo. Product renamed Gemini Notebook Jul 2026."),
    "OpenRead": (True, "https://www.openread.academy/pricing", 200, "https://www.openread.academy/pricing", CURL, "Pricing page lists a Free plan at $0/mo; Basic and paid tiers above."),
    "Paperpal": (True, "https://paperpal.com/pricing", 200, "https://paperpal.com/pricing", CURL_SEARCH, "Pricing page plan cards render via JavaScript; the page lists Free at $0/mo ('No credit card required', 200 edits/mo, 5 AI uses/day); Prime $25/mo."),
    "Research Rabbit": (True, "https://www.researchrabbit.ai/pricing", 200, "https://www.researchrabbit.ai/pricing", CURL, "Pricing page lists Free at $0, Forever; RR+ is the paid tier."),
    "SciSpace": (True, "https://scispace.com/pricing", 200, "https://scispace.com/pricing", CURL_SEARCH, "Pricing page plan cards render via JavaScript; the vendor credit guide lists Basic at $0 (100 Agent credits/mo, Lite model); Premium $20/mo."),
    "Semantic Scholar": (True, "https://www.semanticscholar.org/", 200, "https://www.semanticscholar.org/", "curl fetch of vendor homepage (no pricing page exists)", "No pricing page exists; the homepage states it is 'a free, AI-powered research tool for scientific literature'."),
    "DaVinci Resolve": (True, "https://www.blackmagicdesign.com/products/davinciresolve", 200, "https://www.blackmagicdesign.com/products/davinciresolve", "curl fetch of vendor product page (no separate pricing page; free version listed on the product page)", "Product page: 'there's a free version of DaVinci Resolve' with free download; Studio is the paid version."),
    "FlexClip": (True, "https://www.flexclip.com/pricing", 200, "https://www.flexclip.com/pricing", SEARCH, "Vendor pricing page lists Free at $0 (720p watermarked exports, videos up to 10 min, 12 projects); Plus $11.99/mo billed annually."),
    "Hailuo": (True, "https://hailuoai.video/pricing", 200, "https://hailuoai.video/pricing", SEARCH, "Vendor plan page lists a Free plan at $0, but it carries no monthly credits — only a one-time 150-credit welcome pack expiring after 3 days, watermarked downloads; Standard $10.50/mo."),
    "HeyGen": (True, "https://www.heygen.com/pricing", 200, "https://www.heygen.com/pricing", CURL, "Pricing page lists a Free plan at $0/mo alongside Pro and higher tiers."),
    "InVideo": (False, "https://invideo.io/pricing", 200, "https://invideo.io/pricing/", CURL_SEARCH, "Pricing page lists only paid per-seat plans (Starter $20, Plus $60, Max $250/mo); InVideo's terms effective 19 Nov 2026 no longer describe a Free Plan. Conflict noted: the vendor help centre still lists a Free $0 row with limited credits."),
    "Kling": (True, "https://kling.ai/pricing", 200, "https://kling.ai/pricing", SEARCH, "Vendor plan page lists Basic at $0, free forever, with sign-up/login credits (66/month in tests) and a watermark; Standard from $8.80/mo for 660 credits."),
    "Luma Dream Machine": (False, "https://lumalabs.ai/pricing", 200, "https://lumalabs.ai/pricing", CURL_SEARCH, "Current pricing page lists only Plus $30, Pro $90 and Ultra $300/mo — no free plan; the legacy Dream Machine free tier (~250 credits/day) still appears in the help centre but its status for new sign-ups is unresolved."),
    "Lumen5": (True, "https://lumen5.com/pricing", 200, "https://lumen5.com/pricing/", CURL, "Pricing page lists a Free plan ('Start free, upgrade anytime'); paid tiers above it."),
    "Pika": (True, "https://pika.art/pricing", 200, "https://pika.art/pricing", CURL, "Pricing page title lists 'Free, Starter, Creator & Fancy Plans'; a Free plan is offered."),
    "Riverside": (True, "https://riverside.com/pricing", 200, "https://riverside.com/pricing", CURL_SEARCH, "Pricing page lists a Free plan at $0 (2 hours of separate-track recording as a one-time allowance, 720p, watermarked); Pro $24/mo billed annually."),
    "Runway": (True, "https://runway.com/pricing", 200, "https://runway.com/pricing", CURL, "Pricing page lists a Free plan ('Free forever') alongside Standard, Pro and higher tiers."),
    "Veed.io": (True, "https://www.veed.io/pricing", 200, "https://www.veed.io/pricing", CURL_SEARCH, "Pricing page lists a Free plan at $0 (720p exports up to 10 min, 50 AI credits/mo, watermark); Creator $25/seat/mo."),
    "Wisecut": (True, "https://wisecut.ai/pricing", 200, "https://wisecut.ai/pricing", CURL, "Pricing page lists a Free plan ('Always free', 30 min/mo, 480p); Starter+ and higher tiers are paid."),
    "Bolt.new": (True, "https://bolt.new/pricing", 200, "https://bolt.new/pricing", CURL, "Pricing page lists a Free plan at $0 ('Build for free with usage and hosting limits')."),
    "Framer": (True, "https://www.framer.com/pricing", 200, "https://www.framer.com/pricing", CURL, "Pricing page lists a Free plan at $0 (free Framer domain); paid tiers above."),
    "Hostinger AI": (False, "https://www.hostinger.com/pricing", 200, "https://www.hostinger.com/pricing", CURL, "Pricing page lists paid hosting plans only (AI Builder is bundled inside paid hosting); no $0 plan for the builder."),
    "Jimdo AI": (True, "https://www.jimdo.com/pricing", 200, "https://www.jimdo.com/pricing/", CURL, "Pricing page offers 'Start for free'; Jimdo's free plan (Play) is the entry tier."),
    "Lovable": (True, "https://lovable.dev/pricing", 200, "https://lovable.dev/pricing", CURL, "Pricing page lists a Free plan at $0 ('Start for free'); paid tiers above."),
    "Relume": (True, "https://www.relume.ai/pricing", 200, "https://www.relume.ai/pricing", CURL, "Pricing page refers to the free plan ('available in the free plan', 'Downgrade to Free'); Starter is the paid entry."),
    "Replit": ("FAIL", "https://replit.com/pricing", 403, "https://replit.com/pricing", CURL, "Pricing page and homepage both return 403 to curl (bot-blocked); blocked read, not evidence — verdict and date unchanged, retry next run."),
    "TeleportHQ": (False, "https://teleporthq.io/pricing", 200, "https://teleporthq.io/pricing", CURL, "Pricing page offers a 7-day free trial only ('Free for 7 days per project, then Pro or a slot for $19.99/mo'); the vendor help centre states 'There is no free plan'."),
    "Uizard": (True, "https://uizard.io/pricing", 200, "https://uizard.io/pricing/", CURL, "Pricing page lists a Free plan at $0 ('Free for everyone', 3 AI generations/mo); Pro above."),
    "Vercel v0": (True, "https://v0.app/pricing", 200, "https://v0.app/pricing", CURL, "Pricing page lists a Free plan at $0 ('Free access to v0', $2 of free daily credits on login)."),
    "Webflow": (True, "https://webflow.com/pricing", 200, "https://webflow.com/pricing", CURL, "Pricing page offers 'Start building with Webflow's AI-native platform for free'; the free Starter site plan is the entry tier."),
    "Wix AI": (True, "https://www.wix.com/pricing", 200, "https://www.wix.com/pricing", SEARCH, "Vendor pricing page lists a Free plan at $0/mo ('No credit card required', hosting + editor + templates); Light $17/mo billed annually."),
}

if __name__ == "__main__":
    print(len(GROUP_C), "group-C tools;",
          sum(1 for v in GROUP_C.values() if v[0] is True), "true,",
          sum(1 for v in GROUP_C.values() if v[0] is False), "false,",
          sum(1 for v in GROUP_C.values() if v[0] == "FAIL"), "failed")
    print(len(GROUP_B_URL), "group-B priced tools")
