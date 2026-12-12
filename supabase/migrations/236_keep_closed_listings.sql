-- Migration 236: closed listings keep their URL
--
-- Requires 235 (opportunity_slug_redirects).
--
-- 1. The daily cleanup job (031, 058) DELETEd every published listing the day
--    after its deadline. Google had indexed those pages, so each one turned into
--    "Opportunity not found" (hundreds in Search Console). The opportunity page
--    already has a proper closed state ("Applications for this opportunity have
--    closed" plus similar open listings), and every public list already hides
--    past deadlines, so the row only needs marking inactive, not removing.
--    Rejected scraper rows are still purged exactly as before.
--
-- 2. The scraper's dedupe pass demotes a cross-posted copy to status 'rejected'
--    with duplicate_of set. Its URL now redirects to the listing it was merged
--    into, instead of dying.

-- ── 1. Cleanup job: close, don't delete ────────────────────────────────────

SELECT cron.unschedule('cleanup-expired-opportunities')
WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'cleanup-expired-opportunities'
);

SELECT cron.schedule(
  'cleanup-expired-opportunities',
  '0 3 * * *',
  $$
    -- Published non-recurring listings past their deadline: closed, kept.
    UPDATE opportunities
    SET is_active = false
    WHERE status = 'published'
      AND is_active = true
      AND deadline IS NOT NULL AND deadline < current_date
      AND (is_recurring = false OR is_recurring IS NULL);

    -- Rejected rows are a scraper block-list and never public: purge as before.
    DELETE FROM opportunities
    WHERE
      (status = 'rejected' AND deadline IS NOT NULL AND deadline < current_date)
      OR
      (status = 'rejected' AND deadline IS NULL AND created_at < now() - interval '90 days');
  $$
);

-- ── 2. Duplicates redirect to the listing they were merged into ────────────

CREATE OR REPLACE FUNCTION record_opportunity_duplicate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.duplicate_of IS NOT NULL AND NEW.duplicate_of <> NEW.id
     AND NEW.duplicate_of IS DISTINCT FROM OLD.duplicate_of THEN
    IF NEW.slug IS NOT NULL AND NEW.slug <> '' THEN
      INSERT INTO opportunity_slug_redirects (old_slug, opportunity_id)
      VALUES (NEW.slug, NEW.duplicate_of)
      ON CONFLICT (old_slug) DO UPDATE SET opportunity_id = EXCLUDED.opportunity_id;
    END IF;
    -- Anything that redirected here now follows on to the surviving listing.
    UPDATE opportunity_slug_redirects
    SET opportunity_id = NEW.duplicate_of
    WHERE opportunity_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS opportunities_record_duplicate ON opportunities;
CREATE TRIGGER opportunities_record_duplicate
  AFTER UPDATE OF duplicate_of ON opportunities
  FOR EACH ROW
  EXECUTE FUNCTION record_opportunity_duplicate();

-- Backfill: duplicates the dedupe pass has already demoted.
INSERT INTO opportunity_slug_redirects (old_slug, opportunity_id)
SELECT d.slug, d.duplicate_of
FROM opportunities d
JOIN opportunities c ON c.id = d.duplicate_of
WHERE d.duplicate_of IS NOT NULL
  AND d.status <> 'published'
  AND d.slug IS NOT NULL AND d.slug <> ''
ON CONFLICT (old_slug) DO NOTHING;
