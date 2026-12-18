-- 239: "All NZ" for organisations.
--
-- National bodies (Creative NZ, national societies, funders) work across the
-- whole country rather than in one region. Choosing "All NZ" sets this flag
-- and leaves region_id null, so they are not pinned to one regional page.
-- Organisations only; artists still pick a town and region.

alter table public.profiles
  add column if not exists is_nationwide boolean not null default false;

comment on column public.profiles.is_nationwide is
  'Organisation works across all of NZ ("All NZ"). region_id is null when set.';
