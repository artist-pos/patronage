-- Migration 237: Rabobank Te Puke delivery
--
-- The commissioned artist hands over the finished work in one go: the final
-- artwork with its full details, plus the process photos and videos, each with
-- a caption and the date it actually happened. Submitting goes straight
-- through, no approval step: the server makes the work on the artist's
-- profile, a project thread of the process (backdated), and transfers the work
-- to the client's patron account. That account is managed by Patronage in
-- trust until the client decides whether to take it over. The transfer gives
-- the work its provenance record, which the QR code on the back points to.
--
-- Same access model as 209/210/216: RLS on, no policies, service-role server
-- code only. The draft lives here until submit, so the artist can save and
-- come back.

create table if not exists public.rabobank_delivery (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid not null references public.profiles(id) on delete cascade,

  -- The client's patron account the work goes to, set up from admin.
  owner_profile_id uuid not null references public.profiles(id),
  thread_title text not null default ''
    check (char_length(thread_title) <= 120),

  -- The finished work.
  work_title text check (work_title is null or char_length(work_title) <= 200),
  work_year text check (work_year is null or char_length(work_year) <= 20),
  work_medium text check (work_medium is null or char_length(work_medium) <= 200),
  work_dimensions text check (work_dimensions is null or char_length(work_dimensions) <= 100),
  work_description text check (work_description is null or char_length(work_description) <= 5000),
  work_completed_on date,
  work_image_url text,
  work_thumb_url text,
  work_width integer,
  work_height integer,

  -- Process items:
  -- [{ id, kind: 'image'|'video', url, thumb_url, width, height, caption, date }]
  items jsonb not null default '[]'::jsonb,

  status text not null default 'draft' check (status in ('draft', 'submitted')),
  submitted_at timestamptz,
  artwork_id uuid references public.artworks(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  ledger_id text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.rabobank_delivery enable row level security;

create index if not exists rabobank_delivery_artist_idx on public.rabobank_delivery (artist_profile_id);

-- A work's page says "Sold" once it changes hands and never names the owner.
-- This opts one work in to naming its collection ("In the collection of …",
-- linked to the owner's page). Off for every existing work.
alter table public.artworks add column if not exists owner_public boolean not null default false;
