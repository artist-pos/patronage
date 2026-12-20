-- 241 — Institutional collections, conservation and maintenance (domains 2 and 3 of
-- prototypes/culture-mode/data/SCHEMA.md). Needs 223 (partner_members) and 240 (public art registry).
--
-- The registry record (public_artworks) stays the one canonical public record. Organisations never own it:
-- they hold a dated relationship with it (owner, custodian, commissioner, maintainer...), and keep their own
-- condition assessments, maintenance history, tasks and documents against it. All of that is private to the
-- organisation. Nothing here adds a column to public_artworks.
--
-- Organisations are partner profiles (profiles.role = 'partner'); staff are partner_members. This migration
-- gives members a role, so contractors and assessors can have narrower access than owners.
--
-- Private data reaches public pages only by an explicit step that writes NEW public rows:
--   - a completed maintenance event with a public_summary adds a public timeline event (that wording only);
--   - a public ownership or commissioning relationship shows through public_artwork_organisations
--     (organisation, role and dates only, never notes or accession numbers) and adds a timeline event.
-- Photos taken by organisations stay visibility = 'organisation'; making one public is a reviewed server step.
--
-- Two organisations on one work never see each other's records.
--
-- Run manually in the Supabase SQL Editor after 240. Safe to re-run.

-- ── 1. Member roles ─────────────────────────────────────────────────────────
-- Everyone added so far stays an owner, so nothing changes for existing organisations.
alter table public.partner_members
  add column if not exists role text not null default 'owner';
do $$ begin
  alter table public.partner_members
    add constraint partner_members_role_check check (role in ('owner', 'collection-manager', 'assessor', 'viewer'));
exception when duplicate_object then null; end $$;

-- True when the signed-in user may act for the organisation in one of the given roles. The organisation's
-- own login is always an owner. security definer for the same reason as is_org_member (223).
create or replace function public.has_org_role(org uuid, roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select org is not null and (
    (org = auth.uid() and 'owner' = any(roles))
    or exists (
      select 1 from public.partner_members m
      where m.partner_id = org and m.user_id = auth.uid() and m.role = any(roles)
    )
  );
$$;
grant execute on function public.has_org_role(uuid, text[]) to authenticated;

-- Role sets used below.
--   manage:  owner, collection-manager            relationships, tasks, maintenance, documents
--   assess:  + assessor                           condition assessments and their photos
--   read:    + viewer                             everything the organisation holds

-- ── 2. Organisation ↔ artwork relationships ─────────────────────────────────
create table if not exists public.organisation_artworks (
  id                uuid primary key default gen_random_uuid(),
  organisation_id   uuid not null references public.profiles(id) on delete cascade,
  artwork_id        uuid not null references public.public_artworks(id) on delete cascade,
  role              text not null check (role in ('owner', 'custodian', 'commissioner', 'maintainer', 'funder', 'landowner', 'lender')),
  starts_on         date,
  ends_on           date,                    -- ended rows stay as history
  accession_number  text check (accession_number is null or char_length(accession_number) <= 100),
  is_public         boolean not null,         -- shown on the public page (organisation, role, dates); defaults by role
  notes             text check (notes is null or char_length(notes) <= 4000),  -- private
  created_by        uuid references public.profiles(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
-- One current row per organisation, work and role.
create unique index if not exists organisation_artworks_current_key
  on public.organisation_artworks (organisation_id, artwork_id, role) where ends_on is null;
create index if not exists organisation_artworks_artwork_idx on public.organisation_artworks (artwork_id);
create index if not exists organisation_artworks_org_idx on public.organisation_artworks (organisation_id, role);

-- True when the organisation currently holds the work in any role, so it can only keep records about works
-- it is responsible for.
create or replace function public.org_holds_artwork(org uuid, artwork uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organisation_artworks oa
    where oa.organisation_id = org and oa.artwork_id = artwork
      and (oa.ends_on is null or oa.ends_on >= current_date)
  );
$$;

-- Owner and commissioner relationships are public by default; the rest private.
create or replace function public.organisation_artworks_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = new.organisation_id and p.role = 'partner') then
    raise exception 'organisation_artworks: % is not an organisation (partner) profile', new.organisation_id;
  end if;
  -- Left out: owner and commissioner are public, other roles private. Pass false to keep one private.
  if new.is_public is null then
    new.is_public := new.role in ('owner', 'commissioner');
  end if;
  return new;
end $$;

drop trigger if exists organisation_artworks_defaults on public.organisation_artworks;
create trigger organisation_artworks_defaults before insert or update of organisation_id on public.organisation_artworks
  for each row execute function public.organisation_artworks_defaults();
drop trigger if exists organisation_artworks_touch on public.organisation_artworks;
create trigger organisation_artworks_touch before update on public.organisation_artworks
  for each row execute function public.pa_touch_updated_at();

-- A public ownership starting or ending adds a public timeline event.
create or replace function public.organisation_artworks_timeline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare org_name text;
begin
  if not new.is_public or new.role not in ('owner', 'commissioner') then return new; end if;
  select coalesce(p.full_name, p.username) into org_name from public.profiles p where p.id = new.organisation_id;
  if tg_op = 'INSERT' then
    insert into public.public_artwork_events (artwork_id, kind, occurred_on, occurred_on_precision, summary, details, created_by)
    values (new.artwork_id,
            case new.role when 'owner' then 'ownership-changed' else 'commissioned' end,
            new.starts_on, case when new.starts_on is null then 'year' else 'day' end,
            case new.role when 'owner' then 'Owned by ' else 'Commissioned by ' end || org_name,
            jsonb_build_object('organisation_id', new.organisation_id, 'role', new.role, 'relationship_id', new.id),
            new.created_by);
  elsif new.role = 'owner' and old.ends_on is null and new.ends_on is not null then
    insert into public.public_artwork_events (artwork_id, kind, occurred_on, summary, details)
    values (new.artwork_id, 'ownership-changed', new.ends_on, 'No longer owned by ' || org_name,
            jsonb_build_object('organisation_id', new.organisation_id, 'role', new.role, 'relationship_id', new.id));
  end if;
  return new;
end $$;

drop trigger if exists organisation_artworks_timeline on public.organisation_artworks;
create trigger organisation_artworks_timeline after insert or update of ends_on on public.organisation_artworks
  for each row execute function public.organisation_artworks_timeline();

-- What the public may see of relationships: organisation, role and dates. Never notes or accession numbers.
-- A definer view (not security_invoker), so it reads past the table's member-only RLS.
create or replace view public.public_artwork_organisations as
select oa.artwork_id, oa.organisation_id, oa.role, oa.starts_on, oa.ends_on
from public.organisation_artworks oa
where oa.is_public;
grant select on public.public_artwork_organisations to anon, authenticated;

-- ── 3. Condition assessments (append-only) ──────────────────────────────────
-- Never updated or deleted by clients: a correction is a new assessment that supersedes the old one.
create table if not exists public.artwork_condition_assessments (
  id                   uuid primary key default gen_random_uuid(),
  artwork_id           uuid not null references public.public_artworks(id) on delete cascade,
  organisation_id      uuid not null references public.profiles(id) on delete cascade,
  assessed_on          date not null,
  assessor_name        text not null check (char_length(assessor_name) <= 200),
  assessor_profile_id  uuid references public.profiles(id) on delete set null,  -- external conservators may have no account
  condition            text not null check (condition in ('excellent', 'good', 'fair', 'poor', 'critical')),
  observations         text check (observations is null or char_length(observations) <= 10000),
  risks                text[] not null default '{}' check (risks <@ array[
                         'structural', 'public-safety', 'vandalism', 'corrosion', 'weathering', 'vegetation',
                         'water', 'fading', 'cracking', 'loose-parts', 'electrical', 'other']::text[]),
  recommended_action   text check (recommended_action is null or char_length(recommended_action) <= 4000),
  next_assessment_on   date,
  supersedes_id        uuid,
  created_by           uuid references public.profiles(id) on delete set null,
  created_at           timestamptz not null default now(),
  unique (id, organisation_id, artwork_id),
  check (next_assessment_on is null or next_assessment_on >= assessed_on),
  foreign key (supersedes_id, organisation_id, artwork_id)
    references public.artwork_condition_assessments (id, organisation_id, artwork_id)
);
create index if not exists artwork_condition_assessments_latest_idx
  on public.artwork_condition_assessments (organisation_id, artwork_id, assessed_on desc, created_at desc);
create index if not exists artwork_condition_assessments_due_idx
  on public.artwork_condition_assessments (organisation_id, next_assessment_on) where next_assessment_on is not null;

-- The current condition per organisation and work: the latest assessment not superseded by a later one.
-- security_invoker, so each organisation sees only its own.
create or replace view public.artwork_current_condition
with (security_invoker = true) as
select distinct on (a.organisation_id, a.artwork_id)
  a.organisation_id, a.artwork_id, a.id as assessment_id, a.assessed_on, a.condition, a.risks,
  a.recommended_action, a.next_assessment_on
from public.artwork_condition_assessments a
where not exists (select 1 from public.artwork_condition_assessments s where s.supersedes_id = a.id)
order by a.organisation_id, a.artwork_id, a.assessed_on desc, a.created_at desc;

-- ── 4. Maintenance tasks (what needs to happen) ─────────────────────────────
create table if not exists public.artwork_maintenance_tasks (
  id                      uuid primary key default gen_random_uuid(),
  artwork_id              uuid not null references public.public_artworks(id) on delete cascade,
  organisation_id         uuid not null references public.profiles(id) on delete cascade,
  title                   text not null check (char_length(title) <= 200),
  description             text check (description is null or char_length(description) <= 4000),
  kind                    text check (kind is null or kind in (
                            'inspection', 'cleaning', 'repair', 'restoration', 'conservation', 'graffiti-removal',
                            'component-replacement', 'relocation', 'deinstallation', 'other')),
  priority                text not null default 'normal' check (priority in ('urgent', 'high', 'normal', 'low')),
  due_on                  date,
  assigned_to_profile_id  uuid references public.profiles(id) on delete set null,
  assigned_to_name        text check (assigned_to_name is null or char_length(assigned_to_name) <= 200),
  status                  text not null default 'open' check (status in ('open', 'scheduled', 'in-progress', 'done', 'cancelled')),
  completed_on            date,
  source_assessment_id    uuid,
  recurrence_months       smallint check (recurrence_months is null or recurrence_months between 1 and 120),
  follows_task_id         uuid references public.artwork_maintenance_tasks(id) on delete set null,
  created_by              uuid references public.profiles(id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (id, organisation_id, artwork_id),
  check ((status = 'done') = (completed_on is not null)),
  foreign key (source_assessment_id, organisation_id, artwork_id)
    references public.artwork_condition_assessments (id, organisation_id, artwork_id)
);
create index if not exists artwork_maintenance_tasks_open_idx
  on public.artwork_maintenance_tasks (organisation_id, due_on) where status in ('open', 'scheduled', 'in-progress');
create index if not exists artwork_maintenance_tasks_artwork_idx on public.artwork_maintenance_tasks (artwork_id);
create index if not exists artwork_maintenance_tasks_assignee_idx
  on public.artwork_maintenance_tasks (assigned_to_profile_id) where assigned_to_profile_id is not null;

drop trigger if exists artwork_maintenance_tasks_touch on public.artwork_maintenance_tasks;
create trigger artwork_maintenance_tasks_touch before update on public.artwork_maintenance_tasks
  for each row execute function public.pa_touch_updated_at();

-- Completing a recurring task schedules the next one.
create or replace function public.artwork_maintenance_tasks_recur()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'done' and old.status <> 'done' and new.recurrence_months is not null
     and not exists (select 1 from public.artwork_maintenance_tasks t where t.follows_task_id = new.id) then
    insert into public.artwork_maintenance_tasks
      (artwork_id, organisation_id, title, description, kind, priority, due_on,
       assigned_to_profile_id, assigned_to_name, recurrence_months, follows_task_id, created_by)
    values
      (new.artwork_id, new.organisation_id, new.title, new.description, new.kind, new.priority,
       (coalesce(new.due_on, new.completed_on) + make_interval(months => new.recurrence_months))::date,
       new.assigned_to_profile_id, new.assigned_to_name, new.recurrence_months, new.id, new.created_by);
  end if;
  return new;
end $$;

drop trigger if exists artwork_maintenance_tasks_recur on public.artwork_maintenance_tasks;
create trigger artwork_maintenance_tasks_recur after update of status on public.artwork_maintenance_tasks
  for each row execute function public.artwork_maintenance_tasks_recur();

-- ── 5. Maintenance events (what was done) ───────────────────────────────────
create table if not exists public.artwork_maintenance_events (
  id               uuid primary key default gen_random_uuid(),
  artwork_id       uuid not null references public.public_artworks(id) on delete cascade,
  organisation_id  uuid not null references public.profiles(id) on delete cascade,
  kind             text not null check (kind in (
                     'inspection', 'cleaning', 'repair', 'restoration', 'conservation', 'graffiti-removal',
                     'component-replacement', 'relocation', 'deinstallation', 'other')),
  started_on       date,
  completed_on     date,
  performed_by     text check (performed_by is null or char_length(performed_by) <= 200),  -- contractor or conservator
  performed_by_profile_id uuid references public.profiles(id) on delete set null,
  description      text check (description is null or char_length(description) <= 10000),
  cost_amount      numeric(12, 2) check (cost_amount is null or cost_amount >= 0),
  cost_currency    text check (cost_currency is null or cost_currency ~ '^[A-Z]{3}$'),  -- ISO 4217, per event
  task_id          uuid,
  public_summary   text check (public_summary is null or char_length(public_summary) <= 300),
  public_event_id  uuid references public.public_artwork_events(id) on delete set null,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, organisation_id, artwork_id),
  check (completed_on is null or started_on is null or completed_on >= started_on),
  check ((cost_amount is null) = (cost_currency is null)),
  foreign key (task_id, organisation_id, artwork_id)
    references public.artwork_maintenance_tasks (id, organisation_id, artwork_id)
);
create index if not exists artwork_maintenance_events_artwork_idx
  on public.artwork_maintenance_events (organisation_id, artwork_id, completed_on desc);

drop trigger if exists artwork_maintenance_events_touch on public.artwork_maintenance_events;
create trigger artwork_maintenance_events_touch before update on public.artwork_maintenance_events
  for each row execute function public.pa_touch_updated_at();

-- A completed event with a public summary puts one milestone on the public timeline, with that wording only.
-- Changing the summary updates the milestone; clearing it removes the milestone.
create or replace function public.artwork_maintenance_events_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare ev uuid;
begin
  if new.public_summary is not null and new.completed_on is not null then
    if new.public_event_id is null then
      insert into public.public_artwork_events (artwork_id, kind, occurred_on, summary, details, created_by)
      values (new.artwork_id,
              case new.kind when 'relocation' then 'relocated' when 'deinstallation' then 'removed' else 'restored' end,
              new.completed_on, new.public_summary,
              jsonb_build_object('organisation_id', new.organisation_id, 'maintenance_kind', new.kind),
              new.created_by)
      returning id into ev;
      new.public_event_id := ev;
    else
      update public.public_artwork_events
      set summary = new.public_summary, occurred_on = new.completed_on
      where id = new.public_event_id;
    end if;
  elsif new.public_event_id is not null then
    delete from public.public_artwork_events where id = new.public_event_id;
    new.public_event_id := null;
  end if;
  return new;
end $$;

drop trigger if exists artwork_maintenance_events_publish on public.artwork_maintenance_events;
create trigger artwork_maintenance_events_publish before insert or update of public_summary, completed_on, kind
  on public.artwork_maintenance_events
  for each row execute function public.artwork_maintenance_events_publish();

-- Completing a task through an event marks the task done.
create or replace function public.artwork_maintenance_events_close_task()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.task_id is not null and new.completed_on is not null then
    update public.artwork_maintenance_tasks
    set status = 'done', completed_on = new.completed_on
    where id = new.task_id and status not in ('done', 'cancelled');
  end if;
  return new;
end $$;

drop trigger if exists artwork_maintenance_events_close_task on public.artwork_maintenance_events;
create trigger artwork_maintenance_events_close_task after insert or update of completed_on, task_id
  on public.artwork_maintenance_events
  for each row execute function public.artwork_maintenance_events_close_task();

-- ── 6. Photos on assessments and maintenance ────────────────────────────────
-- Media rows (240) gain links to the record they document. Organisation photos stay visibility = 'organisation'.
alter table public.public_artwork_media
  add column if not exists assessment_id uuid references public.artwork_condition_assessments(id) on delete set null,
  add column if not exists maintenance_event_id uuid references public.artwork_maintenance_events(id) on delete set null,
  add column if not exists stage text check (stage is null or stage in ('before', 'during', 'after'));
create index if not exists public_artwork_media_assessment_idx on public.public_artwork_media (assessment_id) where assessment_id is not null;
create index if not exists public_artwork_media_event_idx on public.public_artwork_media (maintenance_event_id) where maintenance_event_id is not null;

-- ── 7. Documents ────────────────────────────────────────────────────────────
create table if not exists public.collection_documents (
  id                    uuid primary key default gen_random_uuid(),
  organisation_id       uuid not null references public.profiles(id) on delete cascade,
  artwork_id            uuid references public.public_artworks(id) on delete cascade,
  assessment_id         uuid references public.artwork_condition_assessments(id) on delete set null,
  maintenance_event_id  uuid references public.artwork_maintenance_events(id) on delete set null,
  task_id               uuid references public.artwork_maintenance_tasks(id) on delete set null,
  kind                  text not null check (kind in ('quote', 'invoice', 'report', 'contract', 'risk-assessment', 'drawing', 'correspondence', 'other')),
  title                 text not null check (char_length(title) <= 200),
  -- Private bucket "collection-documents", always under org/<organisation_id>/.
  storage_path          text not null,
  uploaded_by           uuid references public.profiles(id) on delete set null,
  uploaded_at           timestamptz not null default now(),
  check (storage_path like 'org/' || organisation_id::text || '/%')
);
create index if not exists collection_documents_org_idx on public.collection_documents (organisation_id, uploaded_at desc);
create index if not exists collection_documents_artwork_idx on public.collection_documents (artwork_id) where artwork_id is not null;

-- Linked records must belong to the same organisation.
create or replace function public.collection_documents_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.assessment_id is not null and not exists (select 1 from public.artwork_condition_assessments x where x.id = new.assessment_id and x.organisation_id = new.organisation_id))
     or (new.maintenance_event_id is not null and not exists (select 1 from public.artwork_maintenance_events x where x.id = new.maintenance_event_id and x.organisation_id = new.organisation_id))
     or (new.task_id is not null and not exists (select 1 from public.artwork_maintenance_tasks x where x.id = new.task_id and x.organisation_id = new.organisation_id)) then
    raise exception 'collection_documents: linked record belongs to another organisation';
  end if;
  return new;
end $$;

drop trigger if exists collection_documents_check on public.collection_documents;
create trigger collection_documents_check before insert or update on public.collection_documents
  for each row execute function public.collection_documents_check();

-- ── 8. Private storage ──────────────────────────────────────────────────────
-- Documents and organisation-only photos. Served by short-lived signed links, never public URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('collection-documents', 'collection-documents', false, 52428800, array[
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv'])
on conflict (id) do update set public = false;

-- The organisation an object belongs to, from its org/<uuid>/ path; null for any other path.
create or replace function public.collection_object_org(object_name text)
returns uuid
language sql
immutable
set search_path = public
as $$
  select case when split_part(object_name, '/', 1) = 'org'
               and split_part(object_name, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(object_name, '/', 2)::uuid end;
$$;

drop policy if exists "collection documents: members read" on storage.objects;
create policy "collection documents: members read" on storage.objects for select
  using (bucket_id = 'collection-documents'
         and public.has_org_role(public.collection_object_org(name), array['owner', 'collection-manager', 'assessor', 'viewer']));

drop policy if exists "collection documents: assessors upload" on storage.objects;
create policy "collection documents: assessors upload" on storage.objects for insert
  with check (bucket_id = 'collection-documents'
              and public.has_org_role(public.collection_object_org(name), array['owner', 'collection-manager', 'assessor']));

drop policy if exists "collection documents: managers delete" on storage.objects;
create policy "collection documents: managers delete" on storage.objects for delete
  using (bucket_id = 'collection-documents'
         and public.has_org_role(public.collection_object_org(name), array['owner', 'collection-manager']));

-- ── 9. Row level security ───────────────────────────────────────────────────
alter table public.organisation_artworks          enable row level security;
alter table public.artwork_condition_assessments  enable row level security;
alter table public.artwork_maintenance_tasks      enable row level security;
alter table public.artwork_maintenance_events     enable row level security;
alter table public.collection_documents           enable row level security;

-- Relationships: members read; managers write. Any partner may add a relationship to a work (that is how a
-- work enters a collection); admins check disputed ownership.
drop policy if exists "org artworks: members read" on public.organisation_artworks;
create policy "org artworks: members read" on public.organisation_artworks for select
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor', 'viewer']) or public.is_admin());
drop policy if exists "org artworks: managers insert" on public.organisation_artworks;
create policy "org artworks: managers insert" on public.organisation_artworks for insert
  with check (public.has_org_role(organisation_id, array['owner', 'collection-manager']));
drop policy if exists "org artworks: managers update" on public.organisation_artworks;
create policy "org artworks: managers update" on public.organisation_artworks for update
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager']))
  with check (public.has_org_role(organisation_id, array['owner', 'collection-manager']));
-- No delete: end a relationship with ends_on so the history stays.

-- Assessments: members read; assessors and managers add, for works the organisation holds. No update or delete.
drop policy if exists "assessments: members read" on public.artwork_condition_assessments;
create policy "assessments: members read" on public.artwork_condition_assessments for select
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor', 'viewer']) or public.is_admin());
drop policy if exists "assessments: assessors add" on public.artwork_condition_assessments;
create policy "assessments: assessors add" on public.artwork_condition_assessments for insert
  with check (public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor'])
              and public.org_holds_artwork(organisation_id, artwork_id));

-- Tasks: members read; managers write. Assessors may raise tasks from their assessments.
drop policy if exists "tasks: members read" on public.artwork_maintenance_tasks;
create policy "tasks: members read" on public.artwork_maintenance_tasks for select
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor', 'viewer']) or public.is_admin());
drop policy if exists "tasks: assessors add" on public.artwork_maintenance_tasks;
create policy "tasks: assessors add" on public.artwork_maintenance_tasks for insert
  with check (public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor'])
              and public.org_holds_artwork(organisation_id, artwork_id));
drop policy if exists "tasks: managers update" on public.artwork_maintenance_tasks;
create policy "tasks: managers update" on public.artwork_maintenance_tasks for update
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager']))
  with check (public.has_org_role(organisation_id, array['owner', 'collection-manager']));
drop policy if exists "tasks: managers delete" on public.artwork_maintenance_tasks;
create policy "tasks: managers delete" on public.artwork_maintenance_tasks for delete
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager']) and status in ('open', 'cancelled'));

-- Maintenance events: members read; managers write, for works the organisation holds.
drop policy if exists "maintenance: members read" on public.artwork_maintenance_events;
create policy "maintenance: members read" on public.artwork_maintenance_events for select
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor', 'viewer']) or public.is_admin());
drop policy if exists "maintenance: managers add" on public.artwork_maintenance_events;
create policy "maintenance: managers add" on public.artwork_maintenance_events for insert
  with check (public.has_org_role(organisation_id, array['owner', 'collection-manager'])
              and public.org_holds_artwork(organisation_id, artwork_id));
drop policy if exists "maintenance: managers update" on public.artwork_maintenance_events;
create policy "maintenance: managers update" on public.artwork_maintenance_events for update
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager']))
  with check (public.has_org_role(organisation_id, array['owner', 'collection-manager']));

-- Documents: members read; assessors upload; managers delete.
drop policy if exists "documents: members read" on public.collection_documents;
create policy "documents: members read" on public.collection_documents for select
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor', 'viewer']) or public.is_admin());
drop policy if exists "documents: assessors add" on public.collection_documents;
create policy "documents: assessors add" on public.collection_documents for insert
  with check (public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor']));
drop policy if exists "documents: managers delete" on public.collection_documents;
create policy "documents: managers delete" on public.collection_documents for delete
  using (public.has_org_role(organisation_id, array['owner', 'collection-manager']));

-- Organisation photos: members read (240's policy now also covers all roles through is_org_member);
-- assessors and managers add photos of works their organisation holds, always as organisation-only.
drop policy if exists "media: org members add private photos" on public.public_artwork_media;
create policy "media: org members add private photos" on public.public_artwork_media for insert
  with check (visibility = 'organisation'
              and public.has_org_role(organisation_id, array['owner', 'collection-manager', 'assessor'])
              and public.org_holds_artwork(organisation_id, artwork_id)
              and (storage_path is null or public.collection_object_org(storage_path) = organisation_id));
drop policy if exists "media: org managers update private photos" on public.public_artwork_media;
create policy "media: org managers update private photos" on public.public_artwork_media for update
  using (visibility = 'organisation' and public.has_org_role(organisation_id, array['owner', 'collection-manager']))
  with check (visibility = 'organisation' and public.has_org_role(organisation_id, array['owner', 'collection-manager']));
