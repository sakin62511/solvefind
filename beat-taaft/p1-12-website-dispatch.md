# P1-12 Performance — website dispatch (`solvefind`)

## 1. What this is

Removes the 8.4 MB `tools-extended.json` background fetch from every
homepage load and replaces it with per-niche MiniSearch shard files +
a Web Worker. Homepage: 9,268,090 B (8.84 MiB, FAIL) → **823,991 B
(0.79 MB, PASS)**. Ranking / Verified-5 byte-identical (probe suite +
sim parity, §3). Full detail: `beat-taaft/p1-12/build-report-2026-12-27.md`.

## 2. Files to commit + push FIRST (apply order §6 of the build report)

The patch fetches shards relative-first with the `REPO_RAW` fallback,
so the shards must resolve at
`https://raw.githubusercontent.com/sakin62511/solvefind/main/shards/manifest.json`
**before** the patch lands. Verify with curl first.

- `~/workspace/solvefind/build-index.mjs` (new)
- `~/workspace/solvefind/shards/` — 9 shard files + 13 intent lists +
  `manifest.json` (new; 6,279,821 B total; largest shard
  research-papers 2,682,521 B / 576,060 B gz — over the 400 KB target,
  on-demand only, see build report §4.8)
- `~/workspace/solvefind/perf-measurement.json` (app section updated to
  measured numbers; website section is P2-20's pre-patch 9.28 MB read —
  re-measure after this lands)
- `~/workspace/solvefind/beat-taaft/p1-12/` (worker source, vendored
  MiniSearch 7.3.0, parity check, sim test, before-measure)
- `~/workspace/solvefind/beat-taaft/p1-12-performance-live-patch.py`
  (applier), `p1-12-performance-live.patch`,
  `p1-12-sim-test.js`, `p1-12-app-measure.ts/json`,
  `p1-12-app-fixture.test.ts`, `p1-12-debug.js`, `p1-12-debug-cv.js`

## 3. Test evidence

- Applier `--check-only`: 16/16 anchors match the live export exactly once.
- Sim test `beat-taaft/p1-12-sim-test.js`: **12 pass, 0 fail** —
  no `tools-extended.json` fetch; Verified-5 identical to the ORIGINAL
  live file on all 35 queries; More-tools top-10 identical to BEFORE on
  all 35 queries via worker path, Worker-disabled fallback, and
  MiniSearch-missing worker; manifest-fail and shard-fail hide
  More-tools (Verified-5 renders, no error box); stale-cache discard;
  no second shard fetch on repeat search; methodology numbers match
  the manifest.
- Worker parity `beat-taaft/p1-12/worker-parity-check.mjs`: **35 pass,
  0 fail**.
- Repo probe suite `node probe-verify.js`: **90 PASS, 0 FAIL, then a
  pre-existing crash at SF13a** (`votes.json` is the P0-4 shape, no
  `tools` array; reproduces at git HEAD; this round touches neither
  file). No probe changed result.
- `node build-index.mjs --verify`: VERIFY OK (9 shards + 13 intent
  lists + totals).

## 4. Exact artifact.edit request (parent: apply this)

> Apply `~/workspace/solvefind/beat-taaft/p1-12-performance-live.patch`
> (73,714 B, 13 hunks) to live artifact `solvefind` with `artifact.edit`.
> The patch replaces `loadExtended()` (the 8.4 MB background fetch) with
> shard machinery: manifest fetch, sha-verified per-niche shard files
> (`shards/*.json`, committed to GitHub `main` first — see §2), a Blob-URL
> Web Worker running vendored MiniSearch 7.3.0 + the worker source
> (both embedded as JSON strings in the page; the artifact ships no
> sibling files), main-thread re-scoring of worker top-50 candidates
> through the page's own More-tools loop, manifest-driven trust strip /
> logline / performance line, and methodology article 5 "Light by
> design" (impl §6) with the measured numbers (0.79 MB, 799,230 B).
> Do NOT touch `votes.json`, `just-landed.json`, the verification ledger,
> the admin passphrase, Share links, or the Verified-5 selection/order.
> Do NOT reintroduce `typeDemo()`. Do NOT use the stale count 35,111 —
> the real directory total is 35,107.
>
> If `artifact.edit` cannot apply the patch, apply the patched file's
> contents wholesale instead: `/tmp/solvefind-p1-12-patched.html`
> (799,230 B — the applier's verified output; `--check-only` 16/16,
> sim test 12/12, worker parity 35/35, probe suite 90/0 before the
> pre-existing SF13a crash).
>
> After applying, re-export the live artifact to
> `~/workspace/ts-spaces/solvefind/index.html` and verify: no
> `tools-extended.json` fetch string remains as a URL; no
> `loadExtended` / `extendedLoaded`; search placeholder is
> `Type your problem…`; the methodology paragraph reads
> "0.79 MB transferred, largest file index.html (799,230 B)"; then
> re-run `node beat-taaft/p1-12-sim-test.js` against the fresh export
> (it reads `/tmp/solvefind-p1-12-patched.html` — point it at the fresh
> export first).

## 5. Live browser checks still needed (parent, browser required)

1. **Cold homepage network panel:** no `tools-extended.json` request;
   only `index.html` + `just-landed.json` + `verification-ledger.json` +
   `shards/manifest.json` (few KB); total ≈ 0.79 MB. If the manifest
   404s, the page degrades gracefully (Verified-5 renders, More-tools
   hidden) — but that means the shards were not pushed; fix the push,
   not the page.
2. **Blob worker constructs:** search "Excel formula problem" → the
   Verified-5 renders immediately; "More tools" fills in from the
   worker (expect `Excelformularizer` first, then `Excel Formula GPT`,
   `Free AI Excel Formula Generator`, `AI Excel Bot`, `Formulas HQ` —
   the BEFORE top-10). This is the one check Node could NOT prove.
3. **Intent queries:** "write a CV" → More-tools top-10 is
   `Cvtoblind`, `Chat Cv`, `Bamble AI Cv Creator`, `Mycvcreator`,
   `Cvroasted`, `Cv Maker AI`, `Cvscoring`, `Cvnow AI`, `Oneclickcv`,
   `Cv Ranker AI`. "compress a pdf" → More-tools is just `Gemini PDF`.
   "remove background" → 10 background-removal tools, `Removebackgroundai` first.
4. **Shard-blocked fallback:** with the shard fetch blocked (network
   panel / offline), Verified-5 renders normally and "More tools" is
   hidden — no error box.
5. **390px audit, 0px overflow**, with the new methodology paragraph
   rendered. This was NOT verifiable from this session (no live browser).
6. **No regression spot-check:** P0-3 badges, trust strip (35,107 /
   733 / 34,374), P1-5 Just Landed, P1-6 compare, P1-7 show-all, votes,
   search placeholder `Type your problem…`.

## 6. Design decisions (confirm or overturn — all flagged, none silent)

- Runtime-built MiniSearch index in the worker, not prebuilt index JSON
  (measured 1.5–2.5× larger; research stored-fields index alone is
  1.75 MB gz). Index builds are deferred off the critical path.
- Blob-URL worker (artifact ships no sibling files).
- 13 build-time intent lists — the only way to find a tool that matches
  an intent query only in its description (found by the sim test: the
  CV top-10 was silently partial without them).
- Failure mode is HIDE, never a partial top-10 (impl §5).
- research-papers shard is 576,060 B gz — over the 400 KB target,
  on-demand only.
- Trust strip / logline / performance line are manifest-driven; a
  failed manifest leaves the static values in place.
