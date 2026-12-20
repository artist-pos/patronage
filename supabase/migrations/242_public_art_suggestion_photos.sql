-- 242 — Public art: storage for suggested photos, a source for community contributions, type counts.
-- Needs 240. Run manually in the Supabase SQL Editor. Safe to re-run.
--
-- Photos sent with "Suggest a work" go to a PRIVATE bucket and stay there until an admin reviews them.
-- Accepting one copies it to the PUBLIC public-art-media bucket and adds a public_artwork_media row with
-- the photographer's credit and permission = 'granted'. Both buckets are written only by the server
-- (service role), so neither has client write policies.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-art-suggestions', 'public-art-suggestions', false, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-art-media', 'public-art-media', true, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true;

-- Works and facts added from accepted suggestions are credited to this source.
insert into public.public_art_sources (slug, name, country_code, licence, use, rank)
values ('community', 'Patronage community', null, 'Contributed to Patronage', 'contributor', 60)
on conflict (slug) do nothing;

-- Published works per country and type, for the "By type" row on a country page.
create or replace view public.public_art_type_counts
with (security_invoker = true) as
select country_code, type_slug, count(*)::int as works
from public.public_artworks
where is_published and merged_into is null
group by country_code, type_slug;
grant select on public.public_art_type_counts to anon, authenticated;
