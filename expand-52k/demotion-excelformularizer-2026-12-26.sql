-- SolveFind demotion: Excelformularizer (https://excelformularizer.com/)
-- Date: 2026-12-26 (Dhaka). Demoted by the Excelformularizer demotion task.
-- Evidence (re-verified live 26 Dec 2026 ~20:17 Dhaka, both ways):
--   * curl: HTTP 200, but the entire 452-byte body is only a Cafe24
--     "service expired" redirect script:
--     window.location.href = "//hostinfo.cafe24.com/serviceExpire/expiration.html?domain=" + hostname
--   * browser fetch: the domain no longer serves any Excel tool — the
--     crawled page is unrelated Korean debt-rehabilitation (대구개인회생) spam.
--     The Excel formula tool is gone; the hosting is expired.
-- Verdict: DEAD. Demoted so it can never appear in a Verified-5 again.
--
-- Method: mirrors the app's own liveness-failure path (server/src/actions.ts
-- applyCheck) and adminUpdateTool: status 'failed' + review reason + review
-- date + last-check stamp, and the catalog_version bump that every admin
-- tool write performs (settings.catalog_version 7 -> 8).
-- NOT a numbered migration file: migration 0010 belongs to the sibling
-- dupe-cleanup agent and 0011 is reserved for the Kaggle agent.
-- Target row: tools.id = 27, slug 'excelformularizer' (the original verified
-- 692 entry). Row id 21689 (slug 'excel-formularizer', the 52k-expansion
-- duplicate of the same URL) was already status 'failed' and is untouched.

BEGIN IMMEDIATE;
UPDATE tools
SET status = 'failed',
    http_status = 200,
    last_check_at = '2026-12-26',
    review_reason = 'Demoted 2026-12-26: site dead — HTTP 200 body is only a Cafe24 service-expired redirect script (hostinfo.cafe24.com/serviceExpire/expiration.html); browser fetch shows the domain now serves unrelated Korean debt-rehabilitation spam, no Excel tool. Removed from Verified-5 until restored.',
    review_since = '2026-12-26',
    updated_at = (strftime('%s','now') * 1000)
WHERE id = 27 AND slug = 'excelformularizer';

UPDATE settings SET value = '8' WHERE key = 'catalog_version';
COMMIT;
