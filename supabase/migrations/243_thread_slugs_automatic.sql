-- Migration 243: every thread gets a readable address automatically.
--
-- Migration 128 gave the threads of the day a slug ([username]-[title]) but
-- nothing made one for new threads, so most use their long id. This sets one
-- whenever a thread is saved without a slug, however it was made, then fills
-- in the ones missing. A slug is never changed once set, so a shared link
-- keeps working even if the thread is renamed. Old id links redirect to it.

CREATE OR REPLACE FUNCTION set_project_slug()
RETURNS TRIGGER AS $$
DECLARE
  v_username  TEXT;
  v_base      TEXT;
  v_candidate TEXT;
  v_counter   INT := 1;
BEGIN
  IF NEW.slug IS NOT NULL AND NEW.slug <> '' THEN
    RETURN NEW;
  END IF;

  SELECT username INTO v_username FROM profiles WHERE id = NEW.artist_id;

  v_base := LEFT(
    TRIM(BOTH '-' FROM REGEXP_REPLACE(
      LOWER(TRIM(COALESCE(v_username, '') || ' ' || COALESCE(NEW.title, ''))),
      '[^a-z0-9]+', '-', 'g'
    )),
    90
  );
  v_base := TRIM(BOTH '-' FROM v_base);
  IF v_base = '' THEN
    v_base := 'thread-' || LEFT(NEW.id::text, 8);
  END IF;

  v_candidate := v_base;
  LOOP
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM projects WHERE slug = v_candidate AND id IS DISTINCT FROM NEW.id
    );
    v_counter   := v_counter + 1;
    v_candidate := v_base || '-' || v_counter;
  END LOOP;

  NEW.slug := v_candidate;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_project_slug_on_save ON projects;
CREATE TRIGGER set_project_slug_on_save
  BEFORE INSERT OR UPDATE ON projects
  FOR EACH ROW
  WHEN (NEW.slug IS NULL OR NEW.slug = '')
  EXECUTE FUNCTION set_project_slug();

-- Fill in the threads without one, one at a time, oldest first, so each
-- sees the slugs given before it and two threads never collide.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM projects WHERE slug IS NULL OR slug = '' ORDER BY created_at LOOP
    UPDATE projects SET slug = NULL WHERE id = r.id;
  END LOOP;
END $$;

-- Check: should return 0.
SELECT COUNT(*) AS threads_without_slug FROM projects WHERE slug IS NULL OR slug = '';
