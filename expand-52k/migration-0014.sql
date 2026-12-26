-- migration-0014: SolveFind P0-3 'Actually free' pricing data (26 Dec 2026) —
-- apply the first weekly pricing read to the app DB: pricing_checked_at +
-- pricing_url + free for every tool whose pricing data is new or changed.
--
-- SCOPE: 104 tools get a fresh pricing read (pricing_checked_at = '2026-12-26',
-- pricing_url = the exact vendor page read) — the 18 canonical Verified-5 tools
-- (group A, incl. the 5 spec §5 diffs), the 29 priced P0-1 tools (group B) and
-- the 57 group-C tools read in this run. 2 more tools (Remove.bg, Pixlr) are
-- downgraded to free=NULL with pricing fields NULLed (their free tier is no
-- longer established — see pricing-reads-2026-12-26.json).
-- NOT included: the 7 group-C reads that failed (Canva, Leonardo AI, Looka,
-- Midjourney, Julius AI, Elicit, Replit — all 403/500 to curl). A failed read
-- never extends the date and never changes the verdict, so those rows are
-- untouched here; they are stale by the spec's rule until re-read.
--
-- FREE-VALUE CHANGES in this migration (10): Flair AI null->1, Deep Research
-- null->1, Pebblely 1->0, Ideogram 1->0, Numerous.ai 1->0, InVideo 1->0,
-- Luma Dream Machine 1->0, TeleportHQ 1->0, Remove.bg 1->NULL, Pixlr 1->NULL.
-- All other UPDATEs set free to its existing value (no-op) plus the new date/URL.
--
-- PRICING_URL COLUMN: added here because server/src/schema.ts has no pricingUrl
-- field yet (spec §2). If the column already exists in the target DB, DELETE
-- the ALTER TABLE statement below before applying. The companion schema.ts
-- change (pricingUrl: text("pricing_url")) is a separate app-code edit, NOT
-- part of this migration.
--
-- DATE FORMAT: pricing_checked_at is YYYY-MM-DD text in this app (see schema.ts).
-- The applied drizzle 0012 already corrected the source file's epoch-ms values
-- to '2026-12-26'; this file uses date strings throughout. pricing_hash is
-- reset to NULL on every updated row (re-baselines the daily pricing
-- fingerprint tripwire, same as adminUpdateTool does on a manual verdict).
--
-- STATUS NOTE: 3 of these rows are currently status='failed' in the app DB
-- (0011 demotions, bot-wall blocks pending a browser re-check): Claude,
-- Lovable, SciSpace. This migration does NOT change status — it only sets the
-- pricing fields. The parent decides separately whether to re-promote them.
--
-- VALIDATION: verified on a disposable copy of the live app DB (35,171 rows,
-- catalog_version 12): all 106 UPDATEs hit exactly 1 row each; after applying,
-- 104 rows carry pricing_checked_at='2026-12-26' with a non-null pricing_url;
-- catalog_version 12 -> 13. NOT APPLIED by this task — the parent applies it.
BEGIN IMMEDIATE;
ALTER TABLE tools ADD COLUMN pricing_url TEXT;
--> statement-breakpoint
-- Attio (business|crm, free=True) — app slug 'attio'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://attio.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'attio';
--> statement-breakpoint
-- Close (business|crm, free=False) — app slug 'close'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://close.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'close';
--> statement-breakpoint
-- EngageBay (business|crm, free=True) — app slug 'engagebay'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://engagebay.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'engagebay';
--> statement-breakpoint
-- FlowCV (business|resume, free=True) — app slug 'flowcv'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://flowcv.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'flowcv';
--> statement-breakpoint
-- Kickresume (business|resume, free=True) — app slug 'kickresume'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://kickresume.com/en/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'kickresume';
--> statement-breakpoint
-- Novoresume (business|resume, free=True) — app slug 'novoresume'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://novoresume.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'novoresume';
--> statement-breakpoint
-- Pipedrive (business|crm, free=False) — app slug 'pipedrive'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://pipedrive.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'pipedrive';
--> statement-breakpoint
-- Resume.io (business|resume, free=True) — app slug 'resume-io'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://resume.io/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'resume-io';
--> statement-breakpoint
-- Rezi (business|resume, free=True) — app slug 'rezi'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://rezi.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'rezi';
--> statement-breakpoint
-- Salesforce (business|crm, free=False) — app slug 'salesforce-platform'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://salesforce.com/platform', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'salesforce-platform';
--> statement-breakpoint
-- Streak (business|crm, free=True) — app slug 'streak-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://streak.com/ai', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'streak-ai';
--> statement-breakpoint
-- Adobe Firefly (design|image, free=True) — app slug 'adobe-firefly'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://firefly.adobe.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'adobe-firefly';
--> statement-breakpoint
-- Brandmark (design|logo, free=False) — app slug 'brandmark'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://brandmark.io/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'brandmark';
--> statement-breakpoint
-- Clipdrop (design|background, free=True) — app slug 'clipdrop'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://clipdrop.co/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'clipdrop';
--> statement-breakpoint
-- Clipping Magic (design|background, free=False) — app slug 'clipping-magic'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://clippingmagic.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'clipping-magic';
--> statement-breakpoint
-- Coolors (design|social, free=True) — app slug 'coolors'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://coolors.co/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'coolors';
--> statement-breakpoint
-- Erase.bg (design|background, free=True) — app slug 'erase-bg'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://erase.bg/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'erase-bg';
--> statement-breakpoint
-- Flair AI (design|photo, free=True) — app slug 'flair-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://flair.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'flair-ai';
--> statement-breakpoint
-- Fontjoy (design|social, free=True) — app slug 'fontjoy'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://fontjoy.com/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'fontjoy';
--> statement-breakpoint
-- Fotor (design|photo, free=True) — app slug 'fotor'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.fotor.com/pricing/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'fotor';
--> statement-breakpoint
-- Ideogram (design|image, free=False) — app slug 'ideogram'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://ideogram.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'ideogram';
--> statement-breakpoint
-- Khroma (design|social, free=True) — app slug 'khroma'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.khroma.co/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'khroma';
--> statement-breakpoint
-- Kittl (design|social, free=True) — app slug 'kittl'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.kittl.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'kittl';
--> statement-breakpoint
-- Let's Enhance (design|photo, free=True) — app slug 'let-s-enhance'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://letsenhance.io/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'let-s-enhance';
--> statement-breakpoint
-- Microsoft Designer (design|social, free=True) — app slug 'microsoft-designer'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://designer.microsoft.com/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'microsoft-designer';
--> statement-breakpoint
-- Pebblely (design|photo, free=False) — app slug 'pebblely'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://pebblely.com/pricing/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'pebblely';
--> statement-breakpoint
-- PhotoScissors (design|background, free=True) — app slug 'photoscissors'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://photoscissors.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'photoscissors';
--> statement-breakpoint
-- Pixian.AI (design|background, free=True) — app slug 'pixian-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://pixian.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'pixian-ai';
--> statement-breakpoint
-- Playground AI (design|image, free=True) — app slug 'playground-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://playgroundai.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'playground-ai';
--> statement-breakpoint
-- Recraft (design|image, free=True) — app slug 'recraft'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.recraft.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'recraft';
--> statement-breakpoint
-- Removal.ai (design|background, free=False) — app slug 'removal-ai'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://removal.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'removal-ai';
--> statement-breakpoint
-- Slazzer (design|background, free=True) — app slug 'slazzer-3-0'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://slazzer.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'slazzer-3-0';
--> statement-breakpoint
-- VistaCreate (design|social, free=True) — app slug 'vistacreate'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://create.vista.com/plans/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'vistacreate';
--> statement-breakpoint
-- ActiveCampaign (email|automation, free=False) — app slug 'activecampaign-ai'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://activecampaign.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'activecampaign-ai';
--> statement-breakpoint
-- GetResponse (email|automation, free=False) — app slug 'getresponse-fr'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://getresponse.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'getresponse-fr';
--> statement-breakpoint
-- Klaviyo (email|automation, free=True) — app slug 'klaviyo-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://klaviyo.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'klaviyo-ai';
--> statement-breakpoint
-- Mailchimp (email|automation, free=True) — app slug 'mailchimp'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://mailchimp.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'mailchimp';
--> statement-breakpoint
-- MailerLite (email|automation, free=True) — app slug 'mailerlite'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://mailerlite.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'mailerlite';
--> statement-breakpoint
-- Mailmodo (email|automation, free=False) — app slug 'mailmodo-2-0-yc-s21'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://mailmodo.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'mailmodo-2-0-yc-s21';
--> statement-breakpoint
-- Omnisend (email|automation, free=True) — app slug 'omnisend'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://omnisend.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'omnisend';
--> statement-breakpoint
-- Ajelix (excel|dashboard, free=True) — app slug 'ajelix'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://ajelix.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'ajelix';
--> statement-breakpoint
-- ChatGPT (excel|formula, free=True) — app slug 'chatgpt'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://chatgpt.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'chatgpt';
--> statement-breakpoint
-- Claude (excel|formula, free=True) — app slug 'claude'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://claude.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'claude';
--> statement-breakpoint
-- Coefficient (excel|automate, free=True) — app slug 'coefficient'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://coefficient.io/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'coefficient';
--> statement-breakpoint
-- Formula Bot (excel|formula, free=True) — app slug 'formula-bot'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://betteranalyst.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'formula-bot';
--> statement-breakpoint
-- GPTExcel (excel|formula, free=True) — app slug 'gptexcel'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://gptexcel.uk/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'gptexcel';
--> statement-breakpoint
-- Numerous.ai (excel|automate, free=False) — app slug 'numerous-ai'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://numerous.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'numerous-ai';
--> statement-breakpoint
-- Rows (excel|dashboard, free=True) — app slug 'rows'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://rows.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'rows';
--> statement-breakpoint
-- SheetAI (excel|clean, free=True) — app slug 'sheetai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.sheetai.app/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'sheetai';
--> statement-breakpoint
-- Lingvist (language|learn, free=False) — app slug 'lingvist'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://lingvist.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'lingvist';
--> statement-breakpoint
-- Afforai (research|papers, free=True) — app slug 'afforai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://logically.app/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'afforai';
--> statement-breakpoint
-- AskYourPDF (research|summarize, free=True) — app slug 'askyourpdf'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://askyourpdf.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'askyourpdf';
--> statement-breakpoint
-- ChatPDF (research|summarize, free=True) — app slug 'chatpdf'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.chatpdf.com/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'chatpdf';
--> statement-breakpoint
-- Connected Papers (research|papers, free=True) — app slug 'connected-papers'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.connectedpapers.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'connected-papers';
--> statement-breakpoint
-- Consensus (research|papers, free=True) — app slug 'consensus'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://consensus.app/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'consensus';
--> statement-breakpoint
-- Deep Research (research|search, free=True) — app slug 'deep-research'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://openai.com/index/introducing-deep-research/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'deep-research';
--> statement-breakpoint
-- Explainpaper (research|summarize, free=True) — app slug 'explainpaper'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.explainpaper.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'explainpaper';
--> statement-breakpoint
-- Foxit (research|pdf, free=False) — app slug 'foxit'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://foxit.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'foxit';
--> statement-breakpoint
-- Humata (research|summarize, free=True) — app slug 'humata'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.humata.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'humata';
--> statement-breakpoint
-- Inciteful (research|papers, free=True) — app slug 'inciteful'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://incitefulmed.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'inciteful';
--> statement-breakpoint
-- Jenni AI (research|papers, free=True) — app slug 'jenni-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://jenni.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'jenni-ai';
--> statement-breakpoint
-- Litmaps (research|papers, free=True) — app slug 'litmaps'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.litmaps.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'litmaps';
--> statement-breakpoint
-- NotebookLM (research|notes, free=True) — app slug 'notebooklm'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://notebooklm.google.com/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'notebooklm';
--> statement-breakpoint
-- OpenRead (research|papers, free=True) — app slug 'openread'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.openread.academy/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'openread';
--> statement-breakpoint
-- Paperpal (research|papers, free=True) — app slug 'paperpal'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://paperpal.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'paperpal';
--> statement-breakpoint
-- Perplexity (research|search, free=True) — app slug 'perplexity'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.perplexity.ai/enterprise/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'perplexity';
--> statement-breakpoint
-- Research Rabbit (research|papers, free=True) — app slug 'research-rabbit'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.researchrabbit.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'research-rabbit';
--> statement-breakpoint
-- SciSpace (research|papers, free=True) — app slug 'scispace'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://scispace.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'scispace';
--> statement-breakpoint
-- Semantic Scholar (research|papers, free=True) — app slug 'semantic-scholar'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.semanticscholar.org/', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'semantic-scholar';
--> statement-breakpoint
-- UPDF (research|pdf, free=True) — app slug 'updf-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://updf.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'updf-ai';
--> statement-breakpoint
-- You.com (research|search, free=True) — app slug 'you-com'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://you.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'you-com';
--> statement-breakpoint
-- iLovePDF (research|pdf, free=True) — app slug 'ilovepdf'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://ilovepdf.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'ilovepdf';
--> statement-breakpoint
-- Animoto (video|edit, free=True) — app slug 'animoto'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://animoto.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'animoto';
--> statement-breakpoint
-- CapCut (video|edit, free=True) — app slug 'capcut'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.capcut.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'capcut';
--> statement-breakpoint
-- Clipchamp (video|edit, free=True) — app slug 'clipchamp'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://clipchamp.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'clipchamp';
--> statement-breakpoint
-- DaVinci Resolve (video|edit, free=True) — app slug 'davinci-resolve'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.blackmagicdesign.com/products/davinciresolve', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'davinci-resolve';
--> statement-breakpoint
-- Descript (video|edit, free=True) — app slug 'descript'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.descript.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'descript';
--> statement-breakpoint
-- FlexClip (video|edit, free=True) — app slug 'flexclip'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.flexclip.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'flexclip';
--> statement-breakpoint
-- Hailuo (video|generate, free=True) — app slug 'hailuo'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://hailuoai.video/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'hailuo';
--> statement-breakpoint
-- HeyGen (video|generate, free=True) — app slug 'heygen'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.heygen.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'heygen';
--> statement-breakpoint
-- InVideo (video|generate, free=False) — app slug 'invideo'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://invideo.io/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'invideo';
--> statement-breakpoint
-- Kapwing (video|edit, free=True) — app slug 'kapwing'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.kapwing.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'kapwing';
--> statement-breakpoint
-- Kling (video|generate, free=True) — app slug 'kling'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://kling.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'kling';
--> statement-breakpoint
-- Luma Dream Machine (video|generate, free=False) — app slug 'luma-dream-machine'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://lumalabs.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'luma-dream-machine';
--> statement-breakpoint
-- Lumen5 (video|generate, free=True) — app slug 'lumen5'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://lumen5.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'lumen5';
--> statement-breakpoint
-- Pika (video|generate, free=True) — app slug 'pika'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://pika.art/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'pika';
--> statement-breakpoint
-- Riverside (video|edit, free=True) — app slug 'riverside'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://riverside.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'riverside';
--> statement-breakpoint
-- Runway (video|generate, free=True) — app slug 'runway'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://runway.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'runway';
--> statement-breakpoint
-- Veed.io (video|captions, free=True) — app slug 'veed-io'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.veed.io/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'veed-io';
--> statement-breakpoint
-- Wisecut (video|edit, free=True) — app slug 'wisecut'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://wisecut.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'wisecut';
--> statement-breakpoint
-- Bolt.new (website|build, free=True) — app slug 'bolt-new'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://bolt.new/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'bolt-new';
--> statement-breakpoint
-- Cursor (website|fix, free=True) — app slug 'cursor'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://cursor.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'cursor';
--> statement-breakpoint
-- Framer (website|build, free=True) — app slug 'framer'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.framer.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'framer';
--> statement-breakpoint
-- GitHub Copilot (website|fix, free=True) — app slug 'github-copilot'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://github.com/features/copilot', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'github-copilot';
--> statement-breakpoint
-- Hostinger AI (website|build, free=False) — app slug 'hostinger-ai'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.hostinger.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'hostinger-ai';
--> statement-breakpoint
-- Jimdo AI (website|build, free=True) — app slug 'jimdo-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.jimdo.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'jimdo-ai';
--> statement-breakpoint
-- Lovable (website|build, free=True) — app slug 'lovable'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://lovable.dev/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'lovable';
--> statement-breakpoint
-- Relume (website|build, free=True) — app slug 'relume'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.relume.ai/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'relume';
--> statement-breakpoint
-- TeleportHQ (website|build, free=False) — app slug 'teleporthq'
UPDATE tools SET free = 0, pricing_checked_at = '2026-12-26', pricing_url = 'https://teleporthq.io/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'teleporthq';
--> statement-breakpoint
-- Uizard (website|design, free=True) — app slug 'uizard'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://uizard.io/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'uizard';
--> statement-breakpoint
-- Vercel v0 (website|build, free=True) — app slug 'v0'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://v0.app/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'v0';
--> statement-breakpoint
-- Webflow (website|build, free=True) — app slug 'webflow'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://webflow.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'webflow';
--> statement-breakpoint
-- Windsurf (website|fix, free=True) — app slug 'windsurf'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://windsurf.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'windsurf';
--> statement-breakpoint
-- Wix AI (website|build, free=True) — app slug 'wix-ai'
UPDATE tools SET free = 1, pricing_checked_at = '2026-12-26', pricing_url = 'https://www.wix.com/pricing', pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'wix-ai';
--> statement-breakpoint
-- Pixlr (design|photo, free=None) — app slug 'pixlr' — spec §5 downgrade: free tier no longer established
UPDATE tools SET free = NULL, pricing_checked_at = NULL, pricing_url = NULL, pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'pixlr';
--> statement-breakpoint
-- Remove.bg (design|photo, free=None) — app slug 'remove-bg' — spec §5 downgrade: free tier no longer established
UPDATE tools SET free = NULL, pricing_checked_at = NULL, pricing_url = NULL, pricing_monitored_at = NULL, pricing_hash = NULL, updated_at = (strftime('%s','now')*1000)
WHERE slug = 'remove-bg';
--> statement-breakpoint
INSERT INTO settings (key, value) VALUES ('catalog_version', '4') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(settings.value AS INTEGER) + 1 AS TEXT);
COMMIT;
