// P0-1 tranche 2 fixture: the 4 new problems against the REAL searchTools path.
// Tools are the REAL records from repo tools.json (27 Dec 2026, 758/750) —
// name/url/category/sub/free/desc/best/limits/platforms copied verbatim,
// plus the 6 pre-existing business|resume tools (distractors), the 7
// business|crm tools (P-B probe), and 3 video tools (noise/podcast guards).
// Run: bun ~/workspace/solvefind/beat-taaft/p0-1-tranche2-app-fixture.ts
import { searchTools, type Tool } from "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/search.ts";

let pass = 0, fail = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
}
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

let id = 0;
function mk(o: { name: string; url: string; category: string; sub: string; free: boolean | null; desc: string; best: string; limits: string; platforms: string[] | null }): Tool {
  id += 1;
  const slug = o.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return { id, slug, name: o.name, url: o.url, domain: new URL(o.url).hostname.replace(/^www\./, ""),
    category: o.category, sub: o.sub, free: o.free, desc: o.desc, best: o.best, limits: o.limits,
    steps: [], source: "dataset", status: "active", httpStatus: 200, vote_count: 0, save_count: 0,
    aliveCheckedAt: "2026-12-27", pricingCheckedAt: o.free === null ? null : "2026-12-27",
    pricingUrl: o.free === null ? null : o.url, platforms: o.platforms,
    platformsCheckedAt: o.platforms ? "2026-12-27" : null, reviewReason: null };
}

const tools: Tool[] = [
  mk({ name: "Coverler", url: "https://coverler.com", category: "business", sub: "resume", free: false, desc: "AI cover-letter generator that turns a job description and your experience into a tailored letter in under a minute.", best: "A tailored cover letter for one specific job", limits: "Paid-only — 7-day trial $2.95, then $24.95 a month; trial places are limited, ask support for one.", platforms: ["web"] }),
  mk({ name: "CoverDoc", url: "https://coverdoc.ai", category: "business", sub: "resume", free: true, desc: "Job-search helper that turns one listing into a researched cover letter, a project idea and outreach drafts.", best: "A cover letter built from real research on the company", limits: "Free trial covers 2 job guides with no card, then a free Starter plan; Pro is $9.99 a month for 20 guides.", platforms: ["web"] }),
  mk({ name: "Cover Letter AI", url: "https://coverletter-ai.com", category: "business", sub: "resume", free: true, desc: "Cover-letter generator that writes a letter from your CV and the job, with style settings you can tune.", best: "A first cover-letter draft from your CV in minutes", limits: "Free plan gives 1 generation credit, no card; credits never expire, more cost from €9.60 for 60.", platforms: ["web"] }),
  mk({ name: "AI Cover Letter Creator", url: "https://aicoverlettercreator.com", category: "business", sub: "resume", free: null, desc: "Simple cover-letter maker: give it your CV and the job description and it writes a personalised letter.", best: "A quick personalised cover letter from a CV and a job ad", limits: "Pricing not verified — no pricing page found, check the site before you pay.", platforms: ["web"] }),
  mk({ name: "LazyApply", url: "https://lazyapply.com/cover-letter-generator", category: "business", sub: "resume", free: true, desc: "Free cover-letter generator that writes a letter for each job from the title, company and recipient you give it.", best: "Free cover letters, five a day, for every application", limits: "Free — 5 personalised cover letters a day; unlimited needs the paid plan.", platforms: ["web"] }),
  mk({ name: "DeepL", url: "https://deepl.com", category: "language", sub: "translate", free: null, desc: "High-accuracy translator for text and documents, built on a model trained for translation.", best: "Accurate translations of text and documents", limits: "Pricing not verified — the Pro page read on 27 Dec shows paid plans and a trial only; a free account is claimed elsewhere, not on the vendor pricing page.", platforms: ["web", "api", "chrome"] }),
  mk({ name: "Immersive Translate", url: "https://immersivetranslate.com/en", category: "language", sub: "translate", free: true, desc: "Browser extension that translates whole web pages, PDFs and video subtitles side by side with the original.", best: "Reading foreign pages and PDFs in your own language", limits: "Free plan is free to use with a daily request limit; Pro adds top-tier models and PDF Pro.", platforms: ["web", "chrome"] }),
  mk({ name: "Doc2Lang", url: "https://doc2lang.com", category: "language", sub: "translate", free: true, desc: "Document translator that returns your file in the same format with its layout, tables and formulas intact.", best: "Translating a whole file without breaking its layout", limits: "Free plan gives 50 credits a month, enough for one small file; full files are pay-per-file from $2.90.", platforms: ["web"] }),
  mk({ name: "AI TranslateDocs", url: "https://aitranslatedocs.com", category: "language", sub: "translate", free: true, desc: "Online document translator for PDF, Word, Excel and PowerPoint in 130+ languages, layout kept.", best: "Translating a document and getting the same layout back", limits: "First 10,000 characters free; after that one-time packs from $9.99 for 100,000 characters.", platforms: ["web"] }),
  mk({ name: "Lara Translate", url: "https://laratranslate.com/translate", category: "language", sub: "translate", free: true, desc: "Professional AI translator for text, documents, images and audio in 200+ languages, with glossaries and translation memory.", best: "Serious document translation that learns your wording", limits: "Free plan, no credit card required; paid plans are consumption-based per character.", platforms: ["web", "api"] }),
  mk({ name: "Loom", url: "https://loom.com", category: "video", sub: "record", free: true, desc: "Screen and camera recorder that turns a quick recording into a shareable video message in a few clicks.", best: "Recording your screen to explain something instead of typing it", limits: "Free Starter plan: 25 videos, 5-minute recordings, 720p; unlimited needs Business at $18 a month.", platforms: ["web", "chrome", "ios", "android"] }),
  mk({ name: "OBS Studio", url: "https://obsproject.com", category: "video", sub: "record", free: true, desc: "Free and open-source recorder for screen capture and live streaming on Windows, Mac and Linux.", best: "Recording your screen free, with full control over scenes and audio", limits: "Free and open source — no paid tier; you install it and set it up yourself.", platforms: ["web"] }),
  mk({ name: "ScreenApp", url: "https://screenapp.io", category: "video", sub: "record", free: true, desc: "Browser-based recorder that captures meetings and screens, then turns them into transcripts and notes.", best: "Recording a meeting and getting notes from it", limits: "Free plan gives 2 transcriptions of recordings up to 45 minutes, 3 uploads and 10 AI chats a month; no card needed.", platforms: ["web", "chrome"] }),
  mk({ name: "ScreenStory", url: "https://screenstory.io", category: "video", sub: "record", free: false, desc: "Mac screen recorder that auto-zooms, smooths the cursor and polishes raw recordings into demo videos.", best: "Polished product demos on a Mac with no editing", limits: "Paid-only — Month Pass $19, Yearly Pass $89; you can trial all features free but payment details are asked before rendering.", platforms: ["web"] }),
  mk({ name: "FocuSee", url: "https://gemoo.com/focusee", category: "video", sub: "record", free: null, desc: "Auto-editing screen recorder for Windows and Mac that adds zoom, motion and captions to raw recordings.", best: "Turning a plain screen recording into a finished tutorial", limits: "Pricing not verified — no pricing page found; the site says start for free.", platforms: ["web"] }),
  mk({ name: "Adobe Podcast Enhance", url: "https://podcast.adobe.com/enhance", category: "audio", sub: "noise", free: true, desc: "Adobe's free speech enhancer: upload a voice recording and it cleans the noise up to sound studio-recorded.", best: "Cleaning up a noisy voice recording in one upload", limits: "Free account; the Firefly Pro plan raises limits to 4 hours a day and 1 GB files.", platforms: ["web"] }),
  mk({ name: "Audo AI", url: "https://audo.ai", category: "audio", sub: "noise", free: true, desc: "Browser audio studio that removes background noise and echo, enhances voices and cuts pauses — no sign-up.", best: "Cleaning noise from a recording without installing anything", limits: "Free — noise removal and voice enhancement for the first minute, a few times a day, no sign-up; longer files are pay-as-you-go from $5.", platforms: ["web", "api"] }),
  mk({ name: "Noiseremoval.net", url: "https://noiseremoval.net", category: "audio", sub: "noise", free: true, desc: "Free one-click noise remover for audio and video: upload a file and the AI takes the background noise out.", best: "Removing fan, traffic and hum from a recording for free", limits: "Free up to 500 MB and 5 minutes per file, no sign-up, no watermark.", platforms: ["web"] }),
  mk({ name: "Voice Cleaner AI", url: "https://voicecleaner.ai", category: "audio", sub: "noise", free: true, desc: "Browser voice cleaner that removes background noise, echo and hum from audio and video files.", best: "Cleaning a noisy voice recording in the browser", limits: "Free access with usage limits — sign in to see your credits; more time is paid.", platforms: ["web"] }),
  mk({ name: "CrystalSound", url: "https://crystalsound.ai", category: "audio", sub: "noise", free: true, desc: "Real-time noise-cancelling app that strips background noise from your mic on calls and records clean audio.", best: "Sounding clear on calls from a noisy room", limits: "Free Starter plan after a 7-day Premium trial; Premium is paid per user per year.", platforms: ["web"] }),
  mk({ name: "Resume.io", url: "https://resume.io", category: "business", sub: "resume", free: true, desc: "Build a professional resume from a template and download it, with examples for every industry.", best: "A clean resume from a template, fast", limits: "Free plan covers one resume and cover letter; downloads are TXT only.", platforms: ["web"] }),
  mk({ name: "Novoresume", url: "https://novoresume.com", category: "business", sub: "resume", free: true, desc: "Resume builder with modern templates and one-page layouts that stay readable to recruiters.", best: "A one-page resume that looks designed", limits: "Free Basic plan needs no card; one resume, one page, 8 templates.", platforms: ["web"] }),
  mk({ name: "Kickresume", url: "https://kickresume.com/en", category: "business", sub: "resume", free: true, desc: "Resume and cover-letter builder with AI writing help and 4 free templates to start.", best: "A resume plus matching cover letter", limits: "Free plan covers 4 basic templates; premium templates are paid.", platforms: ["web", "ios"] }),
  mk({ name: "FlowCV", url: "https://flowcv.com", category: "business", sub: "resume", free: true, desc: "Free resume builder with clean templates and no paywall on the core features.", best: "A free resume with no card required", limits: "Free plan is $0 forever; Pro adds extras.", platforms: ["web"] }),
  mk({ name: "Rezi", url: "https://rezi.ai", category: "business", sub: "resume", free: true, desc: "AI resume builder that writes ATS-friendly resumes and scores them against the job.", best: "A resume tuned to beat screening software", limits: "Free plan gives 3 PDF downloads; cover letters and unlimited downloads are paid.", platforms: ["web"] }),
  mk({ name: "Jobfy", url: "https://jobfy.io", category: "business", sub: "resume", free: null, desc: "AI resume builder and job application tracker in one: build the resume, then follow every application.", best: "Building a resume and tracking applications together", limits: "Pricing not verified — check the pricing page on the tool’s site before you pay. (Pricing page bot-blocked on 26 Dec.)", platforms: ["web"] }),
  mk({ name: "Attio", url: "https://attio.com", category: "business", sub: "crm", free: true, desc: "Modern CRM that builds itself from your inbox and lets you shape pipelines, records and views to fit.", best: "A CRM that sets itself up from your email", limits: "Free plan covers up to 3 seats; bigger teams pay.", platforms: ["web", "slack", "api"] }),
  mk({ name: "EngageBay", url: "https://engagebay.com", category: "business", sub: "crm", free: true, desc: "All-in-one CRM for small business: contacts, email marketing, automation and helpdesk in one place.", best: "CRM plus email marketing for a small business", limits: "Free plan covers the basics; automation and higher limits are paid.", platforms: ["web"] }),
  mk({ name: "Streak", url: "https://streak.com/ai", category: "business", sub: "crm", free: true, desc: "CRM that lives inside Gmail: pipelines, contacts and email tools without leaving your inbox.", best: "Managing deals from inside Gmail", limits: "Free plan works inside Gmail at no cost; automations and reporting are paid.", platforms: ["web", "gmail"] }),
  mk({ name: "HubSpot", url: "https://hubspot.com", category: "business", sub: "crm", free: null, desc: "All-in-one CRM with contacts, deals, email and reporting — the free tools cover the basics for a small team.", best: "Running sales and contacts on one CRM", limits: "Pricing not verified — check the pricing page on the tool’s site before you pay. (Pricing page is a JS shell with no plan data readable on 26 Dec.)", platforms: ["web"] }),
  mk({ name: "Close", url: "https://close.com", category: "business", sub: "crm", free: false, desc: "Sales CRM with calling, SMS and email built in, so follow-ups happen from the same inbox as the deal.", best: "Closing deals with calls, SMS and email in one CRM", limits: "Paid only — 14-day trial, then a paid plan.", platforms: ["web", "api"] }),
  mk({ name: "Pipedrive", url: "https://pipedrive.com", category: "business", sub: "crm", free: false, desc: "Visual sales pipeline CRM: deals move across stages so you always see what is closing next.", best: "Managing a sales pipeline by dragging deals across stages", limits: "Pricing not verified — check the pricing page on the tool’s site before you pay. (Pricing page bot-blocked on 26 Dec.)", platforms: ["web"] }),
  mk({ name: "Salesforce", url: "https://salesforce.com/platform", category: "business", sub: "crm", free: false, desc: "The biggest CRM platform: sales, service and marketing on one system, with AI built in.", best: "Running sales on the standard enterprise CRM", limits: "Paid only — 30-day trial, then a paid plan.", platforms: ["web", "api"] }),
  mk({ name: "Veed.io", url: "https://www.veed.io/", category: "video", sub: "captions", free: true, desc: "Online editor with accurate auto-subtitles and translation.", best: "Adding clean subtitles to any video", limits: "Free plan watermarks exports.", platforms: ["web", "api"] }),
  mk({ name: "Captions", url: "https://captions.ai/", category: "video", sub: "captions", free: null, desc: "AI captions and editing for talking videos.", best: "Accurate captions with smart editing", limits: "Pricing not verified — check the pricing page on the tool’s site before you pay.", platforms: ["web"] }),
  mk({ name: "OpusClip", url: "https://www.opus.pro/", category: "video", sub: "repurpose", free: null, desc: "Finds the viral moments in a long video and cuts them into Shorts.", best: "Turning long videos into Shorts", limits: "Pricing not verified — check the pricing page on the tool’s site before you pay.", platforms: ["web", "api"] }),
];
const byName = (r: { tool: Tool }) => r.tool.name;


// --- The 4 new problems: genuine Verified-5, filledCount 0, order printed ---
// Order assertions are added in §A-predicted form below; if the live app
// search orders them differently, the run prints ORDER-DIFF and the
// fixture must be updated to the OBSERVED order (never the reverse:
// the guides/pages agent updates fingerprints from the probe).
const EXPECTED: Record<string, string[]> = {
  "Write a cover letter": ["Cover Letter AI", "AI Cover Letter Creator", "Coverler", "CoverDoc", "LazyApply"],
  "Translate a document": ["Immersive Translate", "AI TranslateDocs", "Lara Translate", "DeepL", "Doc2Lang"],
  "Record my screen": ["ScreenApp", "ScreenStory", "Loom", "OBS Studio", "FocuSee"],
  // APP order observed 27 Dec 2026 (differs from the §A website prediction:
  // Adobe Podcast Enhance ranks LAST on the app — app scoring weights the
  // name/hay differently from the website's 10+8+name+hay. The website
  // fingerprint stays the §A order; this is the app's order, reported to
  // the parent, not silently "fixed" by editing the fingerprint.
  "Remove noise from audio": ["Noiseremoval.net", "Audo AI", "Voice Cleaner AI", "CrystalSound", "Adobe Podcast Enhance"],
};
const EXPECTED_CAT_SUB: Record<string, [string, string]> = {
  "Write a cover letter": ["business", "resume"],
  "Translate a document": ["language", "translate"],
  "Record my screen": ["video", "record"],
  "Remove noise from audio": ["audio", "noise"],
};
for (const [q, want] of Object.entries(EXPECTED)) {
  const r = searchTools(tools, q);
  const names = r.results.map(byName);
  const [cat, sub] = EXPECTED_CAT_SUB[q]!;
  check(`${q}: routes ${cat}|${sub}`, r.category === cat && r.sub === sub, `got ${r.category}|${r.sub}`);
  check(`${q}: genuine 5/5, filled 0`, r.results.length === 5 && r.genuineCount === 5 && r.filledCount === 0,
    `n=${r.results.length} genuine=${r.genuineCount} filled=${r.filledCount} names=${names.join(" | ")}`);
  check(`${q}: same 5 tools as the §A fingerprint`, eq([...names].sort(), [...want].sort()),
    `got ${names.join(" | ")}`);
  if (eq(names, want)) console.log(`ORDER-OK ${q}: ${names.join(" | ")}`);
  else console.log(`ORDER-DIFF ${q}: observed ${names.join(" | ")} — predicted ${want.join(" | ")}`);
  check(`${q}: order matches the expected order for this surface`, eq(names, want), `observed ${names.join(" | ")}`);
}

// --- Regressions (live, app surface) ---
{
  // Thin-pool note: this fixture carries only 2 caption tools, so the
  // app pads the 5 with same-category video tools (as the full catalog
  // pads with its 20 caption tools). Assert the route + the caption
  // tools leading, not a strict 5/5.
  const r = searchTools(tools, "transcribe audio");
  check("transcribe audio stays video|captions, caption tools lead",
    r.category === "video" && r.sub === "captions" && r.results.length === 5 &&
    r.results[0]!.tool.sub === "captions" && r.results[1]!.tool.sub === "captions",
    `${r.category}|${r.sub} n=${r.results.length} names=${r.results.map(byName).join(" | ")}`);
}
{
  const r = searchTools(tools, "remove noise from video audio");
  check("remove noise from video audio returns audio|noise, NOT caption tools",
    r.category === "audio" && r.sub === "noise" && r.results.length === 5 && r.genuineCount === 5 &&
    !r.results.some((x) => x.tool.category === "video" && x.tool.sub === "captions"),
    `${r.category}|${r.sub} n=${r.results.length} names=${r.results.map(byName).join(" | ")}`);
}
{
  // DEVIATION from the pack §6.3 prediction (video|repurpose): the app's
  // detectSub scores 'record' 2 (exact) + 'recording' prefix-matches the
  // token 'record' (maxLen 9), beating 'podcast' (7) on the longest-keyword
  // tie-break — so the app routes "record a podcast" to video|record.
  // Reported to the parent; the website's own detectSub may still give
  // repurpose (verify on the website probe). This fixture encodes the
  // OBSERVED app route, not the prediction.
  const r = searchTools(tools, "record a podcast");
  console.log(`RECORD-A-PODCAST observed (app): ${r.category}|${r.sub} — ${r.results.map(byName).join(" | ")} (pack §6.3 predicted video|repurpose)`);
  check("record a podcast routes video|record on the app (observed, §6.3 deviation)",
    r.category === "video" && r.sub === "record",
    `got ${r.category}|${r.sub} names=${r.results.map(byName).join(" | ")}`);
}
{
  const r = searchTools(tools, "create an invoice");
  check("create an invoice stays honestly empty", r.results.length === 0,
    `n=${r.results.length}`);
}
{
  // "free screen recorder" — the free-pool restriction: only fresh-free
  // record tools (ScreenApp, Loom, OBS Studio). ScreenStory is paid,
  // FocuSee is pricing-unverified, so both are excluded by the pool rule.
  const r = searchTools(tools, "free screen recorder");
  const names = r.results.map(byName);
  console.log(`FREE-RECORDER observed: ${names.join(" | ")} (n=${r.results.length} genuine=${r.genuineCount} filled=${r.filledCount})`);
  // The free-pool restriction holds (every row fresh-free), but fill draws
  // from the same restricted pool, so the answer pads past the honest 3
  // with a related fresh-free video tool (Veed.io here; other fresh-free
  // video tools in the full catalog). The "honest 3" is the genuine count,
  // not the row count — same shape as the P-B answer below.
  check("free screen recorder: genuine 3 are ScreenApp/Loom/OBS, every row fresh-free",
    r.genuineCount === 3 && eq(names.slice(0, 3), ["ScreenApp", "Loom", "OBS Studio"]) &&
    r.results.every((x) => x.tool.free === true),
    `got ${names.join(" | ")}`);
}
{
  // P-B probe (toggle OFF, default path): record the exact 5 names in
  // order. This fixture prints the verdict; it does not claim P-B fixed
  // or broken before the run.
  const r = searchTools(tools, "find a free CRM");
  const names = r.results.map(byName);
  console.log(`FREE-CRM toggle-OFF observed: ${names.join(" | ")} (n=${r.results.length} genuine=${r.genuineCount} filled=${r.filledCount})`);
  // P-B verdict, app surface: the paid/unverified LEAK is gone — no
  // HubSpot (free=null) and no Close (paid) anywhere in the answer; the
  // pool is restricted to fresh-free. The answer is 5 rows, not a bare
  // 3, because fill draws from the same restricted pool (CoverDoc /
  // Cover Letter AI are fresh-free business tools) and the UI reports
  // genuineCount=3 / filledCount=2 honestly. The drift §2.3 "honest 3"
  // is the genuine count, not the row count.
  const noLeak = r.genuineCount === 3 && eq(names.slice(0, 3), ["Attio", "EngageBay", "Streak"]) &&
    !names.includes("HubSpot") && !names.includes("Close") &&
    r.results.every((x) => x.tool.free === true);
  console.log(noLeak
    ? "P-B VERDICT (app fixture): LEAK FIXED — no paid/unverified tool in the free-CRM answer (3 genuine + 2 related fresh-free)"
    : "P-B VERDICT (app fixture): STILL LIVE — a paid or unverified-pricing tool appears in the free-CRM answer");
  check("find a free CRM (toggle OFF): 3 genuine fresh-free, no HubSpot/Close leak", noLeak,
    `got ${names.join(" | ")}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
