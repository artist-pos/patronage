-- 238: Thanks.
--
-- A way to recognise everyone who helped bring a work into the world: someone
-- who designed, fabricated, funded or installed it, made an introduction, gave
-- advice or perspective, or was simply part of the conversations around it.
-- Thanks replaces credits for this; the per-update "Credit" chip stays as is.
--
-- A thanks belongs to the work (an artwork or a project thread), not to the
-- person thanked. It stays whether or not they join, accept or respond.
--
-- Privacy rules this file enforces:
--   * recipient_email is never public. The base table has no public read;
--     visitors read thanks_public, which has no email column.
--   * Anonymity is the person thanked's choice alone (anonymous_by_recipient),
--     made from the emailed link or in Studio. It protects identity, not just
--     the label: thanks_public gives
--     "Anonymous" and nulls the profile id and username, so no link, handle or
--     id leaks. The private record keeps the person for matching and notices.
--   * Matching an email to an existing account never links automatically: the
--     account holder is offered the thanks and chooses. So an artist can't use
--     Thanks to find out whether an email is registered.

create table if not exists public.thanks (
  id                      uuid primary key default gen_random_uuid(),
  giver_id                uuid not null references public.profiles(id) on delete cascade,
  artwork_id              uuid references public.artworks(id) on delete cascade,
  project_id              uuid references public.projects(id) on delete cascade,
  recipient_profile_id    uuid references public.profiles(id) on delete set null,
  recipient_name          text not null check (length(trim(recipient_name)) between 1 and 80),
  recipient_email         text check (recipient_email is null or recipient_email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  message                 text check (message is null or length(message) <= 500),
  -- Which of the three ways into the arts the artist files them under:
  -- artist (makes art), patron (supports art), partner (takes part in the arts).
  -- Optional. Shown as groups on the work, and pre-selects the account type
  -- if the person joins from the email.
  kind                    text check (kind is null or kind in ('artist', 'patron', 'partner')),
  anonymous_by_recipient  boolean not null default false,  -- they asked not to be named
  hidden_by_recipient     boolean not null default false,  -- off their own Studio thread only
  on_profile              boolean not null default true,   -- shown under Thanks received
  accepted_at             timestamptz,
  declined_at             timestamptz,                     -- "Maybe next time"
  token                   text not null unique
                            default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  position                int not null default 0,
  created_at              timestamptz not null default now(),
  constraint thanks_one_target check ((artwork_id is not null) <> (project_id is not null))
);

create index if not exists thanks_artwork_idx   on public.thanks (artwork_id, position);
create index if not exists thanks_project_idx   on public.thanks (project_id, position);
create index if not exists thanks_recipient_idx on public.thanks (recipient_profile_id, created_at desc);
create index if not exists thanks_email_idx     on public.thanks (lower(recipient_email)) where recipient_profile_id is null;

alter table public.thanks enable row level security;

-- The artist manages thanks on their own works and threads.
drop policy if exists "thanks_giver_all" on public.thanks;
create policy "thanks_giver_all" on public.thanks
  for all
  using (giver_id = auth.uid())
  with check (
    giver_id = auth.uid()
    and (
      (artwork_id is not null and exists (select 1 from public.artworks a where a.id = artwork_id and a.creator_id = auth.uid()))
      or (project_id is not null and exists (select 1 from public.projects p where p.id = project_id and p.artist_id = auth.uid()))
    )
  );

-- The person thanked reads their own (their Studio thread). Changes go through
-- set_my_thanks below, so they can't edit the artist's message or name.
drop policy if exists "thanks_recipient_select" on public.thanks;
create policy "thanks_recipient_select" on public.thanks
  for select
  using (recipient_profile_id = auth.uid());

-- ── What visitors see ────────────────────────────────────────────────────────
create or replace view public.thanks_public as
select
  t.id,
  t.giver_id,
  t.artwork_id,
  t.project_id,
  t.message,
  t.kind,
  t.position,
  t.created_at,
  t.anonymous_by_recipient as is_anonymous,
  case when t.anonymous_by_recipient then 'Anonymous'
       else coalesce(p.full_name, p.username, t.recipient_name) end as display_name,
  case when t.anonymous_by_recipient then null else p.username end as recipient_username,
  case when t.anonymous_by_recipient then null else t.recipient_profile_id end as recipient_profile_id,
  (not t.anonymous_by_recipient and t.recipient_profile_id is not null and t.on_profile) as on_profile
from public.thanks t
left join public.profiles p on p.id = t.recipient_profile_id;

grant select on public.thanks_public to anon, authenticated;

-- ── Following an emailed link ────────────────────────────────────────────────
-- The token is the proof: it was only ever sent to the person thanked.
-- is_anonymous: whether the person thanked has chosen to be Anonymous.
drop function if exists public.thanks_by_token(text);
create or replace function public.thanks_by_token(p_token text)
returns table (
  id uuid, artwork_id uuid, project_id uuid, giver_id uuid, recipient_name text,
  message text, kind text, is_open boolean, is_mine boolean, declined boolean,
  is_anonymous boolean
)
language sql
security definer
set search_path = public
as $$
  select t.id, t.artwork_id, t.project_id, t.giver_id, t.recipient_name, t.message, t.kind,
         t.recipient_profile_id is null,
         t.recipient_profile_id is not null and t.recipient_profile_id = auth.uid(),
         t.declined_at is not null,
         t.anonymous_by_recipient
  from public.thanks t
  where t.token = p_token;
$$;

-- Accept: link a thanks to the signed-in account, by emailed token or, for
-- thanks sent to the account's own email, by id.
create or replace function public.accept_thanks(p_token text default null, p_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_email text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select email into v_email from auth.users where id = auth.uid();
  update public.thanks t
     set recipient_profile_id = auth.uid(), accepted_at = now(), declined_at = null
   where (t.recipient_profile_id is null or t.recipient_profile_id = auth.uid())
     and t.giver_id <> auth.uid()
     and (
       (p_token is not null and t.token = p_token)
       or (p_id is not null and t.id = p_id and t.recipient_email is not null and lower(t.recipient_email) = lower(v_email))
     )
  returning t.id into v_id;
  return v_id;
end;
$$;

-- "Maybe next time": leaves the thanks on the work, just not linked to anyone.
create or replace function public.decline_thanks(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.thanks set declined_at = now()
   where token = p_token and recipient_profile_id is null;
$$;

-- Thanks sent to the signed-in account's email that aren't linked yet, for
-- the Studio thread to offer.
create or replace function public.pending_thanks_for_me()
returns table (id uuid, artwork_id uuid, project_id uuid, giver_id uuid, message text, created_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select t.id, t.artwork_id, t.project_id, t.giver_id, t.message, t.created_at
  from public.thanks t
  where t.recipient_profile_id is null
    and t.recipient_email is not null
    and lower(t.recipient_email) = (select lower(email) from auth.users where id = auth.uid())
    and t.giver_id <> auth.uid()
  order by t.created_at desc;
$$;

-- The person thanked manages how it appears for them. None of this changes
-- the artist's record, and the artist isn't told.
create or replace function public.set_my_thanks(
  p_id uuid,
  p_hidden boolean default null,
  p_on_profile boolean default null,
  p_anonymous boolean default null
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.thanks
     set hidden_by_recipient    = coalesce(p_hidden, hidden_by_recipient),
         on_profile             = coalesce(p_on_profile, on_profile),
         anonymous_by_recipient = coalesce(p_anonymous, anonymous_by_recipient)
   where id = p_id and recipient_profile_id = auth.uid();
$$;

-- The person thanked chooses whether they're named, from the emailed link,
-- with or without an account. The token is the proof it's them.
create or replace function public.set_thanks_anonymous_by_token(p_token text, p_anonymous boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.thanks set anonymous_by_recipient = coalesce(p_anonymous, false)
   where token = p_token
     and (recipient_profile_id is null or recipient_profile_id = auth.uid());
$$;
revoke all on function public.thanks_by_token(text) from public;
revoke all on function public.accept_thanks(text, uuid) from public;
revoke all on function public.decline_thanks(text) from public;
revoke all on function public.pending_thanks_for_me() from public;
revoke all on function public.set_my_thanks(uuid, boolean, boolean, boolean) from public;
revoke all on function public.set_thanks_anonymous_by_token(text, boolean) from public;
grant execute on function public.thanks_by_token(text) to anon, authenticated;
grant execute on function public.accept_thanks(text, uuid) to authenticated;
grant execute on function public.decline_thanks(text) to anon, authenticated;
grant execute on function public.pending_thanks_for_me() to authenticated;
grant execute on function public.set_my_thanks(uuid, boolean, boolean, boolean) to authenticated;
grant execute on function public.set_thanks_anonymous_by_token(text, boolean) to anon, authenticated;

-- ── Notification type ────────────────────────────────────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in (
    'sale', 'support', 'transfer_request', 'transfer_accepted', 'note',
    'roster_invite', 'roster_accepted', 'roster_declined', 'roster_left', 'roster_removed',
    'org_opportunity', 'opportunity_invite',
    'note_reply', 'notice_reply',
    'thanks'
  ));

-- ── Tags become Thanks ───────────────────────────────────────────────────
-- The old collaborator tags on works and on updates inside a project thread
-- move into Thanks, given by the work's or thread's artist. Tags on
-- standalone updates have no work or thread to move to, so they stay as
-- they are. Patronage blog updates keep their featured-artist tag.

insert into public.thanks (giver_id, artwork_id, recipient_profile_id, recipient_name, kind, position)
select a.creator_id, a.id, p.id,
       left(coalesce(nullif(p.full_name, ''), p.username, 'Unnamed'), 80),
       case p.role when 'patron' then 'patron' when 'partner' then 'partner'
                   when 'artist' then 'artist' when 'owner' then 'artist' end,
       (c.ord - 1)::int
  from public.artworks a
  cross join lateral unnest(a.collaborator_ids) with ordinality as c(pid, ord)
  join public.profiles p on p.id = c.pid
 where a.creator_id is not null
   and p.id <> a.creator_id
   and not exists (select 1 from public.thanks t
                    where t.artwork_id = a.id and t.recipient_profile_id = p.id);

with tagged as (
  select pr.id as project_id, pr.artist_id, p.id as pid, p.full_name, p.username, p.role,
         min(u.created_at) as first_at
    from public.project_updates u
    join public.projects pr on pr.id = u.project_id
    cross join lateral unnest(u.collaborator_ids) as c(pid)
    join public.profiles p on p.id = c.pid
   where coalesce(u.embed_provider, '') <> 'Patronage'
     and p.id <> pr.artist_id
   group by pr.id, pr.artist_id, p.id, p.full_name, p.username, p.role
)
insert into public.thanks (giver_id, project_id, recipient_profile_id, recipient_name, kind, position, created_at)
select artist_id, project_id, pid,
       left(coalesce(nullif(full_name, ''), username, 'Unnamed'), 80),
       case role when 'patron' then 'patron' when 'partner' then 'partner'
                 when 'artist' then 'artist' when 'owner' then 'artist' end,
       (row_number() over (partition by project_id order by first_at) - 1)::int,
       first_at
  from tagged g
 where not exists (select 1 from public.thanks t
                    where t.project_id = g.project_id and t.recipient_profile_id = g.pid);

-- Moved: clear them from the updates so they aren't shown twice.
update public.project_updates
   set collaborator_ids = '{}'
 where project_id is not null
   and coalesce(embed_provider, '') <> 'Patronage'
   and collaborator_ids <> '{}';