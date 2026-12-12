-- Migration 235: keep old opportunity slugs working
--
-- A listing's slug is rebuilt from organiser + title + year, so editing the
-- organiser ("Waikato Society of Arts" -> "WSA") or regenerating the slug moves
-- the listing to a new URL. Search engines and shared links still hold the old
-- one, which then answers "Opportunity not found".
--
-- This records every slug a listing has had, and the opportunity page redirects
-- an old slug to the listing's current one.

CREATE TABLE IF NOT EXISTS opportunity_slug_redirects (
  old_slug        text PRIMARY KEY,
  opportunity_id  uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS opportunity_slug_redirects_opportunity_id_idx
  ON opportunity_slug_redirects (opportunity_id);

-- Old slugs are already public URLs: anyone may read the mapping. Only the
-- trigger below writes to it.
ALTER TABLE opportunity_slug_redirects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read slug redirects" ON opportunity_slug_redirects;
CREATE POLICY "Anyone can read slug redirects"
  ON opportunity_slug_redirects FOR SELECT
  USING (true);

CREATE OR REPLACE FUNCTION record_opportunity_slug_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.slug IS NOT NULL AND OLD.slug <> '' AND OLD.slug IS DISTINCT FROM NEW.slug THEN
    INSERT INTO opportunity_slug_redirects (old_slug, opportunity_id)
    VALUES (OLD.slug, NEW.id)
    ON CONFLICT (old_slug) DO UPDATE SET opportunity_id = EXCLUDED.opportunity_id;
  END IF;
  -- A slug that is live again belongs to its listing, not to a redirect.
  IF NEW.slug IS NOT NULL THEN
    DELETE FROM opportunity_slug_redirects WHERE old_slug = NEW.slug;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS opportunities_record_slug_change ON opportunities;
CREATE TRIGGER opportunities_record_slug_change
  AFTER UPDATE OF slug ON opportunities
  FOR EACH ROW
  EXECUTE FUNCTION record_opportunity_slug_change();

-- A new listing that takes a slug someone once redirected from owns it now.
CREATE OR REPLACE FUNCTION clear_opportunity_slug_redirect()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.slug IS NOT NULL THEN
    DELETE FROM opportunity_slug_redirects WHERE old_slug = NEW.slug;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS opportunities_clear_slug_redirect ON opportunities;
CREATE TRIGGER opportunities_clear_slug_redirect
  AFTER INSERT ON opportunities
  FOR EACH ROW
  EXECUTE FUNCTION clear_opportunity_slug_redirect();

-- Backfill: old slugs Google Search Console reported as "not found" whose
-- listing is still live under a new slug (matched by title, December 2026).
INSERT INTO opportunity_slug_redirects (old_slug, opportunity_id)
SELECT v.old_slug, o.id
FROM (VALUES
  ('waikato-society-of-arts-2027-new-zealand-painting-and-printmaking-awards-2027', 'wsa-2027-new-zealand-painting-and-printmaking-awards-2027'),
  ('the-kind-press-literary-women-s-prize-for-fiction-2027-2027',                    'the-kind-press-literary-womens-prize-for-fiction-2027')
) AS v(old_slug, new_slug)
JOIN opportunities o ON o.slug = v.new_slug
ON CONFLICT (old_slug) DO NOTHING;
