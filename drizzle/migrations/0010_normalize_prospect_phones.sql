-- Prospect phones were stored as typed ("555-555-0104"); new ones are saved as digits only, the
-- 10-digit national number (the value phone_normalized already holds). This rewrites the existing
-- ones the same way.
--  * Only well-formed numbers are touched: 10 digits with an optional Mexican prefix
--    (52, 521, 052, 0521, 01, 044, 045), exactly what isValidPhone() accepts. Anything else stays
--    as it is.
--  * Soft-deleted prospects included, so every stored phone follows one format.
--  * updated_at is NOT touched on purpose: it feeds the inactivity rules (auto-deletion of Frío
--    leads, stale-lead alerts), and a format change is not activity.
--  * phone_normalized is already that value, so the duplicate checks do not change.
UPDATE "prospects"
SET "phone" = right(regexp_replace("phone", '\D', '', 'g'), 10)
WHERE "phone" IS NOT NULL
  AND "phone" <> right(regexp_replace("phone", '\D', '', 'g'), 10)
  AND regexp_replace("phone", '\D', '', 'g') ~ '^(52|521|052|0521|01|044|045)?[0-9]{10}$';
