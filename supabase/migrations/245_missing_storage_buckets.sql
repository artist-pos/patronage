-- 245 — Create the three storage buckets the app uses but the project never had.
--
-- Uploads to these have been failing with "Bucket not found":
--   production-assets         high-res files a selected artist uploads for a pipeline opportunity
--                             (UploadHighResButton); partners open them via a signed link.
--   campaign-files            print/production files on a QR campaign (CampaignConfigPanel);
--                             shown back by public link in the studio.
--   artwork-source-documents  proof-of-ownership documents in the collection vault and on appeals.
--                             It was created by hand as "artwork-source-documents," (trailing comma),
--                             so the name the code uses never existed. The comma bucket is empty.
--
-- Who may upload is already decided: migration 244 created owner-folder upload/replace/remove
-- policies for production-assets and campaign-files, and 105 created the policies for
-- artwork-source-documents. This only adds the buckets, with size and type limits.
-- Safe to re-run.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('production-assets', 'production-assets', false, 209715200,  -- 200 MB: print-resolution TIFFs
    array['image/jpeg', 'image/png', 'image/webp', 'image/tiff', 'application/pdf']),
  ('campaign-files', 'campaign-files', true, 10485760,          -- 10 MB, matches the form's limit
    array['image/jpeg', 'image/png', 'image/webp', 'image/tiff', 'application/pdf',
          'application/postscript', 'application/illustrator', 'application/zip']),
  ('artwork-source-documents', 'artwork-source-documents', false, 20971520,  -- 20 MB
    -- octet-stream: the vault upload sends it when the browser reports no type. Private bucket,
    -- so an unknown file can't be served to anyone as a web page.
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf',
          'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/octet-stream'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Check (expect 3 rows):
--   select id, public, file_size_limit from storage.buckets
--   where id in ('production-assets', 'campaign-files', 'artwork-source-documents');
--
-- Afterwards, delete the empty "artwork-source-documents," bucket in the dashboard
-- (Storage → the bucket → Delete). Supabase blocks deleting buckets from SQL.
