-- 244: security hardening (audit of 23 December 2026)
--
-- Closes every database-side finding in docs/security-audit-2026-12.md:
--   1. One definition of "admin" (admin or owner), used by SQL and the app alike.
--   2. Private profile columns are no longer readable through the public API.
--   3. Profiles of under-18s and private supporters are hidden from everyone but
--      themselves and Patronage. Their pages still open from a direct link because
--      the app loads them server-side.
--   4. Privileged profile columns (role, verification, Stripe, spotlight,
--      account status, …) can only be changed by Patronage, never by the user.
--   5. Claim tokens and claim-invite details on opportunities are no longer
--      readable through the public API.
--   6. Artworks: creator_id is immutable; current_owner_id moves only through a
--      real transfer. Messages: users can only send plain text, and can only mark
--      messages they received as read.
--   7. Saved-opportunity rows are private again; the public count view reads past
--      RLS but exposes counts only.
--   8. Tables that let anyone insert straight through the API (bypassing the
--      app's bot guard and rate limits) are closed; the app writes them
--      server-side.
--   9. SECURITY DEFINER functions: fixed search_path, and EXECUTE closed to
--      anon/authenticated unless the app or a policy needs it.
--  10. Storage: no more "anyone can list this bucket", no anonymous uploads.
--  11. An append-only security audit log, fed by triggers.
--
-- ORDER: deploy the app code from the same commit FIRST, then run this file in
-- the Supabase SQL Editor. The code works against both the old and new schema;
-- the old code does not work against the new schema. Safe to re-run.

begin;

-- ── 0. Helpers ───────────────────────────────────────────────────────────────

-- True for trusted server code: the service-role key, or a session with no JWT
-- at all (SQL Editor, cron jobs inside Postgres). Never true for a browser.
create or replace function public.is_service_call()
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(auth.role(), '') not in ('anon', 'authenticated');
$$;

-- One definition of admin. The app's isAdmin() (src/lib/admin.ts) matches it.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'owner')
  );
$$;

-- ── 1. Security audit log ────────────────────────────────────────────────────
-- Written only by triggers and the service role. No client policies at all.
create table if not exists public.security_audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor_id    uuid,
  actor_kind  text not null,          -- 'user' | 'admin' | 'service'
  action      text not null,          -- e.g. 'profile.role_changed'
  target_table text,
  target_id   text,
  detail      jsonb not null default '{}'::jsonb,
  alerted_at  timestamptz
);
create index if not exists security_audit_log_at_idx on public.security_audit_log (at desc);
create index if not exists security_audit_log_unalerted_idx on public.security_audit_log (at) where alerted_at is null;
alter table public.security_audit_log enable row level security;
revoke all on public.security_audit_log from anon, authenticated;

-- Stops anyone (even the service role by mistake) rewriting history.
create or replace function public.security_audit_log_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.id = old.id and new.at = old.at and new.action = old.action
     and new.detail = old.detail and new.alerted_at is not null and old.alerted_at is null then
    return new; -- the alerts cron may stamp alerted_at, nothing else
  end if;
  raise exception 'security_audit_log is append-only';
end;
$$;
drop trigger if exists security_audit_log_append_only on public.security_audit_log;
create trigger security_audit_log_append_only
  before update or delete on public.security_audit_log
  for each row execute function public.security_audit_log_append_only();

create or replace function public.audit(p_action text, p_table text, p_id text, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.security_audit_log (actor_id, actor_kind, action, target_table, target_id, detail)
  values (
    auth.uid(),
    case when public.is_service_call() then 'service' when public.is_admin() then 'admin' else 'user' end,
    p_action, p_table, p_id, coalesce(p_detail, '{}'::jsonb)
  );
end;
$$;

-- ── 2. Profiles: privileged columns ──────────────────────────────────────────
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  provider text := coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '');
begin
  -- Log every change to who someone is, whoever makes it.
  if tg_op = 'UPDATE' then
    if new.role is distinct from old.role then
      perform public.audit('profile.role_changed', 'profiles', new.id::text,
        jsonb_build_object('from', old.role, 'to', new.role));
    end if;
    if new.account_status is distinct from old.account_status
       or new.stripe_account_id is distinct from old.stripe_account_id
       or new.verified_at is distinct from old.verified_at then
      perform public.audit('profile.privileged_changed', 'profiles', new.id::text, jsonb_build_object(
        'account_status', jsonb_build_array(old.account_status, new.account_status),
        'stripe_account_changed', new.stripe_account_id is distinct from old.stripe_account_id,
        'verified_changed', new.verified_at is distinct from old.verified_at));
    end if;
  elsif new.role in ('admin', 'owner') then
    perform public.audit('profile.created_privileged', 'profiles', new.id::text, jsonb_build_object('role', new.role));
  end if;

  if public.is_service_call() or public.is_admin() then
    return new;
  end if;

  -- is_minor is always derived from the year of birth for user writes.
  new.is_minor := public.profile_is_minor(new.year_of_birth, new.age_confirmed_adult);

  if tg_op = 'INSERT' then
    if new.role not in ('artist', 'patron', 'partner') then
      raise exception 'That role cannot be chosen' using errcode = '42501';
    end if;
    -- Only an OAuth sign-in has already proved its address.
    if provider in ('', 'email') then
      new.email_verified_at := null;
    end if;
    new.verified_at := null;
    new.is_spotlight := false;
    new.spotlight_until := null;
    new.is_patronage_supported := false;
    new.donation_enabled := false;
    new.stripe_account_id := null;
    new.stripe_connect_status := null;
    new.email_verify_hash := null;
    new.email_verify_sent_at := null;
    new.account_status := 'active';
    new.is_active := true;
    new.digest_unsubscribe_token := gen_random_uuid();
    -- An invitation is kept only if it names a real organisation, and a cohort
    -- only if it is an active cohort of that organisation (the app checks the
    -- same in validCohortId; this stops a direct API insert skipping it).
    if new.invited_by_org_id is not null and not exists (
      select 1 from public.profiles o where o.id = new.invited_by_org_id and o.role = 'partner'
    ) then
      new.invited_by_org_id := null;
    end if;
    if new.cohort_id is not null and not exists (
      select 1 from public.org_cohorts c
      where c.id = new.cohort_id and c.org_profile_id = new.invited_by_org_id and c.is_active
    ) then
      new.cohort_id := null;
    end if;
    return new;
  end if;

  -- UPDATE by the user themselves (or an organisation member).
  if new.role is distinct from old.role then
    if new.role not in ('artist', 'patron', 'partner') or old.role not in ('artist', 'patron', 'partner') then
      raise exception 'role cannot be changed to %', new.role using errcode = '42501';
    end if;
  end if;
  if new.verified_at          is distinct from old.verified_at
  or new.is_spotlight         is distinct from old.is_spotlight
  or new.spotlight_until      is distinct from old.spotlight_until
  or new.is_patronage_supported is distinct from old.is_patronage_supported
  -- Switching donations off is the organisation's own call; switching on is ours.
  or (new.donation_enabled and not coalesce(old.donation_enabled, false))
  or new.stripe_account_id    is distinct from old.stripe_account_id
  or new.stripe_connect_status is distinct from old.stripe_connect_status
  or new.email_verified_at    is distinct from old.email_verified_at
  or new.email_verify_hash    is distinct from old.email_verify_hash
  or new.email_verify_sent_at is distinct from old.email_verify_sent_at
  or new.digest_unsubscribe_token is distinct from old.digest_unsubscribe_token
  or new.account_status       is distinct from old.account_status
  or new.signup_source        is distinct from old.signup_source
  or new.signup_source_ref    is distinct from old.signup_source_ref
  or new.signup_source_opportunity_id is distinct from old.signup_source_opportunity_id
  or (new.invited_by_org_id   is distinct from old.invited_by_org_id and (
        old.invited_by_org_id is not null
        or not exists (select 1 from public.profiles o where o.id = new.invited_by_org_id and o.role = 'partner')))
  or (new.cohort_id is distinct from old.cohort_id and new.cohort_id is not null)
  or (new.is_active and not old.is_active)
  then
    raise exception 'Only Patronage can change that' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_columns on public.profiles;
-- "zz_" so it runs after profiles_set_is_minor (BEFORE triggers fire by name).
drop trigger if exists zz_protect_profile_columns on public.profiles;
create trigger zz_protect_profile_columns
  before insert or update on public.profiles
  for each row execute function public.protect_profile_columns();

-- ── 3. Profiles: who can see which rows ──────────────────────────────────────
-- Under-18s and private supporters are not listable. Their own row, admins, and
-- the organisations they belong to still see them; public pages load them
-- server-side by direct link.
do $$
declare p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'profiles' and cmd = 'SELECT'
             and coalesce(qual, '') in ('true', '(true)')
  loop
    execute format('drop policy %I on public.profiles', p.policyname);
  end loop;
end $$;

drop policy if exists "profiles_select_listable" on public.profiles;
create policy "profiles_select_listable" on public.profiles
  for select using (
    (not is_minor and not (private_supporter and role not in ('artist', 'owner', 'partner')))
    or id = auth.uid()
    or public.is_admin()
  );

-- ── 4. Profiles: private columns ─────────────────────────────────────────────
-- Column grants: the browser roles may read only these. Everything else
-- (email, year_of_birth, gst_number, stripe_account_id, tokens, signup source,
-- notification preferences, organisation invite copy, signature path) is read
-- server-side through the service role after an ownership check.
revoke select on public.profiles from anon, authenticated;
grant select (
  id, username, full_name, bio, country, role, career_stage, medium, cv_url, avatar_url,
  is_active, is_patronage_supported, created_at, featured_image_url, website_url,
  instagram_handle, banner_focus_y, exhibition_history, press_bibliography, acquired_works,
  hide_sold_section, collection_public, received_grants, professional_cv_url, support_enabled,
  disciplines, verified_at, city, identity_tags, provenance_logo_url, provenance_template_theme,
  account_status, provenance_primary_color, provenance_accent_color, provenance_font_pair,
  provenance_orientation, show_taste, show_follows, show_location, show_previously_collected,
  show_supporting, organisation_type, charitable_registration, donation_enabled, donation_url,
  gallery_row_height, gallery_gutter, works_row_height, works_h_gap, works_v_gap,
  stripe_connect_status, is_spotlight, works_last_row_align, patron_embed_config, gst_registered,
  hide_blog_card, open_for_commissions, commission_info, spotlight_until, private_supporter,
  region_id, city_id, org_category, arts_org_id, local_board_id, is_minor, education,
  cohort_id, is_nationwide, email_verified_at
) on public.profiles to anon, authenticated;

-- ── 5. Opportunities: claim columns ──────────────────────────────────────────
-- Writes are unchanged (UPDATE/INSERT grants stay); only reading these columns
-- through the public API is closed.
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'opportunities'
    and column_name not in (
      'claim_token', 'claim_token_expires_at', 'claim_email', 'submitter_email',
      'claim_invite_email', 'claim_invite_sent_at', 'claim_invite_scheduled_for',
      'claim_invite_template', 'claim_link_opened_at', 'claim_link_open_count',
      'claim_contact_name', 'claim_current_tool', 'claim_invite_auto'
    );
  execute 'revoke select on public.opportunities from anon, authenticated';
  execute format('grant select (%s) on public.opportunities to anon, authenticated', cols);
end $$;

-- ── 5b. Views over private columns ───────────────────────────────────────────
-- A view runs with its owner's rights unless it is security_invoker, so it can
-- hand out a column the table itself no longer does (vw_claim_tokens did).
-- Close every public view that reads a private profile or opportunity column;
-- the app reads those only with the service role.
do $$
declare v record;
begin
  for v in
    select distinct vcu.view_name
    from information_schema.view_column_usage vcu
    where vcu.view_schema = 'public' and vcu.table_schema = 'public'
      and (
        (vcu.table_name = 'profiles' and vcu.column_name in (
          'email', 'year_of_birth', 'age_confirmed_adult', 'gst_number', 'stripe_account_id',
          'digest_unsubscribe_token', 'email_verify_hash', 'email_verify_sent_at', 'signup_source',
          'signup_source_opportunity_id', 'signup_source_ref', 'invited_by_org_id', 'ui_prefs',
          'deadline_reminders', 'profile_view_emails', 'opportunity_alerts', 'marketing_subscription',
          'weekly_digest', 'location_needs_review', 'org_invite_subject', 'org_invite_headline',
          'org_invite_subhead', 'org_invite_message', 'org_invite_reply_to', 'provenance_signature_url'))
        or (vcu.table_name = 'opportunities' and vcu.column_name in (
          'claim_token', 'claim_token_expires_at', 'claim_email', 'submitter_email',
          'claim_invite_email', 'claim_invite_sent_at', 'claim_invite_scheduled_for',
          'claim_invite_template', 'claim_link_opened_at', 'claim_link_open_count',
          'claim_contact_name', 'claim_current_tool', 'claim_invite_auto'))
      )
  loop
    execute format('revoke all on public.%I from anon, authenticated', v.view_name);
    raise notice 'Closed view public.% (reads private columns)', v.view_name;
  end loop;
end $$;

-- ── 6. Artworks: provenance cannot be rewritten by one party ─────────────────
create or replace function public.protect_artwork_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and (new.creator_id is distinct from old.creator_id
                           or new.current_owner_id is distinct from old.current_owner_id) then
    perform public.audit('artwork.provenance_changed', 'artworks', new.id::text, jsonb_build_object(
      'creator', jsonb_build_array(old.creator_id, new.creator_id),
      'owner', jsonb_build_array(old.current_owner_id, new.current_owner_id)));
  end if;

  if public.is_service_call() or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.current_owner_id is distinct from auth.uid() then
      raise exception 'A new work starts with its maker' using errcode = '42501';
    end if;
    new.ledger_id := null;
    return new;
  end if;

  if new.creator_id is distinct from old.creator_id then
    raise exception 'The maker of a work cannot be changed' using errcode = '42501';
  end if;
  if new.current_owner_id is distinct from old.current_owner_id
     and not (new.current_owner_id = auth.uid() and public.has_pending_transfer(old.id, auth.uid())) then
    raise exception 'Ownership moves only through a transfer' using errcode = '42501';
  end if;
  if new.profile_id is distinct from old.profile_id
  or new.ledger_id is distinct from old.ledger_id
  or new.source is distinct from old.source
  or new.attributed_artist_id is distinct from old.attributed_artist_id
  or new.attributed_pending_artist_id is distinct from old.attributed_pending_artist_id then
    raise exception 'Only Patronage can change that' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists zz_protect_artwork_columns on public.artworks;
create trigger zz_protect_artwork_columns
  before insert or update on public.artworks
  for each row execute function public.protect_artwork_columns();

-- ── 6b. Provenance links: only for works the artist holds ────────────────────
-- The old "artists manage own provenance" policy let anyone write a link row
-- for any artwork as long as they named themselves the artist. Confirming such
-- a link is now checked server-side too (verifyProvenanceLink), but the row
-- itself should never exist. Sale webhooks write links with the service role.
drop policy if exists "artists manage own provenance" on public.provenance_links;
drop policy if exists "artists read own provenance links" on public.provenance_links;
drop policy if exists "artists link works they hold" on public.provenance_links;
drop policy if exists "artists withdraw own provenance links" on public.provenance_links;
create policy "artists read own provenance links" on public.provenance_links
  for select to authenticated using (artist_id = (select auth.uid()));
create policy "artists link works they hold" on public.provenance_links
  for insert to authenticated with check (
    artist_id = (select auth.uid())
    and patron_id is distinct from (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.artworks a
      where a.id = artwork_id and a.current_owner_id = (select auth.uid())
    )
  );
create policy "artists withdraw own provenance links" on public.provenance_links
  for delete to authenticated using (artist_id = (select auth.uid()) and status <> 'verified');
drop policy if exists "patrons decline provenance links" on public.provenance_links;
create policy "patrons decline provenance links" on public.provenance_links
  for delete to authenticated using (patron_id = (select auth.uid()) and status <> 'verified');

-- ── 7. Messages: plain text only, read receipts only ─────────────────────────
create or replace function public.protect_message_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_service_call() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.message_type <> 'text' or new.is_system_message or new.metadata is not null
       or new.offer_amount is not null or new.offer_currency is not null
       or new.work_id is not null or new.source_action is not null or new.is_read then
      raise exception 'Only plain messages can be sent directly' using errcode = '42501';
    end if;
    return new;
  end if;
  -- UPDATE: only the recipient, only to mark as read.
  if new.sender_id = auth.uid() then
    raise exception 'Sent messages cannot be edited' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'is_read') is distinct from (to_jsonb(old) - 'is_read') then
    raise exception 'Only read receipts can change' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists zz_protect_message_columns on public.messages;
create trigger zz_protect_message_columns
  before insert or update on public.messages
  for each row execute function public.protect_message_columns();

-- ── 8. Saved opportunities: rows private, counts public ──────────────────────
drop policy if exists "read save counts" on public.user_saved_opportunities;
-- Runs as its owner so it can count everyone's saves, but returns counts only.
alter view public.opportunity_save_counts set (security_invoker = off);
revoke all on public.opportunity_save_counts from anon, authenticated;
grant select on public.opportunity_save_counts to anon, authenticated;

-- ── 9. Close direct-API inserts; the app writes these server-side ────────────
-- Some of these tables were dropped by later migrations (opportunity_submissions
-- is gone live), so each drop runs only when its table exists.
do $$
declare d record;
begin
  for d in select * from (values
    ('subscribers', 'subscribers_insert_public'),
    ('opportunity_submissions', 'submissions_insert_public'),
    ('analytics_events', 'Public insert'),
    ('engagement_logs', 'Anyone can log engagement'),
    ('support_intents', 'Anyone can register support intent'),
    ('campaign_email_captures', 'Anyone can submit email capture'),
    ('enquiries', 'Anyone can submit enquiry'),
    ('pending_ownership_claims', 'poc_public_insert')
  ) as t(tbl, pol)
  loop
    if to_regclass('public.' || d.tbl) is not null then
      execute format('drop policy if exists %I on public.%I', d.pol, d.tbl);
    end if;
  end loop;
end $$;
-- Any other insert-anything policy on these tables (171 re-created one under a
-- different name).
do $$
declare p record;
begin
  for p in select tablename, policyname from pg_policies
           where schemaname = 'public' and cmd = 'INSERT'
             and coalesce(with_check, '') in ('true', '(true)')
             and tablename in ('subscribers', 'opportunity_submissions', 'analytics_events',
                               'engagement_logs', 'support_intents', 'campaign_email_captures',
                               'enquiries', 'pending_ownership_claims')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- ── 10. SECURITY DEFINER functions ───────────────────────────────────────────
-- a) Every definer function gets a fixed search_path.
-- b) EXECUTE is closed to anon/authenticated unless the function is used by a
--    policy (RLS needs it) or called by the app from a browser-role client.
do $$
declare
  f record;
  anon_ok  text[] := array['search_opportunities', 'get_shared_board', 'get_opportunity_outcomes',
                           'get_opportunity_tips', 'thanks_by_token', 'decline_thanks',
                           'set_thanks_anonymous_by_token', 'is_admin', 'is_service_call'];
  auth_ok  text[] := array['accept_thanks', 'board_save_counts', 'pending_thanks_for_me',
                           'set_my_thanks', 'is_org_member', 'is_collective_member',
                           'is_collective_admin', 'has_org_role', 'has_prior_message',
                           'has_pending_transfer', 'other_participant_role'];
  in_policy boolean;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname, p.proconfig, p.prorettype
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  loop
    if f.proconfig is null or not exists (select 1 from unnest(f.proconfig) c where c like 'search_path=%') then
      execute format('alter function %s set search_path = public, extensions, pg_temp', f.sig);
    end if;

    continue when f.prorettype = 'trigger'::regtype;  -- triggers don't need EXECUTE

    -- "In use" means something running as the caller reaches it: an RLS
    -- policy (any schema, storage included), a column default, a view, or a
    -- function that is not itself a definer (invoker triggers included).
    select exists (
      select 1 from pg_policies
      where coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ ('\m' || f.proname || '\(')
    ) or exists (
      select 1 from pg_attrdef d
      where pg_get_expr(d.adbin, d.adrelid) ~ ('\m' || f.proname || '\(')
    ) or exists (
      select 1 from pg_views v
      where v.schemaname in ('public', 'storage') and v.definition ~ ('\m' || f.proname || '\(')
    ) or exists (
      select 1 from pg_proc q join pg_namespace qn on qn.oid = q.pronamespace
      where qn.nspname = 'public' and not q.prosecdef and q.oid <> f.sig::oid
        and q.prosrc ~ ('\m' || f.proname || '\(')
    ) into in_policy;

    if f.proname = any(anon_ok) or in_policy then
      continue;
    elsif f.proname = any(auth_ok) then
      execute format('revoke execute on function %s from public, anon', f.sig);
      execute format('grant execute on function %s to authenticated, service_role', f.sig);
    else
      execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end $$;

-- New functions in public start closed. Grant EXECUTE explicitly in the
-- migration that creates them (helpers used inside RLS policies included).
alter default privileges in schema public revoke execute on functions from public, anon;

-- ── 11. Storage ──────────────────────────────────────────────────────────────
-- Public buckets serve files by URL without any policy; a SELECT policy of just
-- "bucket_id = X" only adds the ability to LIST every file. Replace each with
-- owner-only listing (needed for upsert), and drop uploads that never check who
-- is uploading.
do $$
declare p record; b text;
begin
  for p in select policyname, qual from pg_policies
           where schemaname = 'storage' and tablename = 'objects' and cmd = 'SELECT'
             and qual ~ '^\(?\s*\(?bucket_id = ''[^'']+''::text\)?\s*\)?$'
  loop
    b := substring(p.qual from '''([^'']+)''');
    execute format('drop policy %I on storage.objects', p.policyname);
    execute format(
      'create policy %I on storage.objects for select to authenticated using (bucket_id = %L and auth.uid()::text = (storage.foldername(name))[1])',
      b || ' owner list', b);
  end loop;

  for p in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT'
             and coalesce(with_check, '') ~ '^\(?\s*\(?bucket_id = ''[^'']+''::text\)?\s*\)?$'
  loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;

-- Buckets the browser uploads to directly, other than the ones that already
-- had owner-folder rules: writes only inside the uploader's own folder. The
-- app builds every such path with ownedUploadPath() (src/lib/storage-path.ts).
do $$
declare p record; b text;
begin
  foreach b in array array['opportunity-images', 'campaign-files', 'production-assets', 'application-docs'] loop
    for p in select policyname from pg_policies
             where schemaname = 'storage' and tablename = 'objects' and cmd in ('INSERT', 'UPDATE')
               and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) like '%''' || b || '''%'
    loop
      execute format('drop policy %I on storage.objects', p.policyname);
    end loop;
    execute format('drop policy if exists %I on storage.objects', b || ' owner upload');
    execute format('create policy %I on storage.objects for insert to authenticated with check (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text)', b || ' owner upload', b);
    execute format('drop policy if exists %I on storage.objects', b || ' owner replace');
    execute format('create policy %I on storage.objects for update to authenticated using (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text)', b || ' owner replace', b, b);
    execute format('drop policy if exists %I on storage.objects', b || ' owner remove');
    execute format('create policy %I on storage.objects for delete to authenticated using (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text)', b || ' owner remove', b);
  end loop;
end $$;

-- File types. A public bucket that accepts any type will host an HTML or SVG
-- page at a public URL for anyone who can upload: a ready-made phishing page.
-- Browser-writable buckets take media and documents only. (SVG is left out on
-- purpose: it can carry script.)
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif', 'image/tiff',
  'video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm', 'audio/flac',
  'application/pdf', 'application/msword', 'application/rtf', 'text/plain', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel', 'application/vnd.ms-powerpoint', 'application/vnd.oasis.opendocument.text',
  'application/octet-stream'
]
where id in ('portfolio', 'cvs', 'audio', 'video', 'documents', 'opportunity-images', 'campaign-files',
             'production-assets', 'application-docs', 'artwork-documentation', 'artwork-source-documents',
             'provenance-signatures', 'provenance-assets')
  and allowed_mime_types is null;

commit;

-- ── Afterwards: check ────────────────────────────────────────────────────────
-- Expect no rows from each of these.
--   select policyname from pg_policies where tablename = 'profiles' and qual = 'true';
--   select has_column_privilege('anon', 'public.profiles', 'email', 'select');      -- false
--   select has_column_privilege('anon', 'public.opportunities', 'claim_token', 'select'); -- false
--   select has_function_privilege('anon', 'public.get_profiles_by_emails(text[])', 'execute'); -- false
--   -- Definer functions anyone can call without signing in. Each row should be one
--   -- you meant to leave open (listed in section 10's allowlist):
--   select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute');
--   -- Public views that still read private columns:
--   select distinct view_name from information_schema.view_column_usage
--   where table_schema = 'public' and table_name = 'profiles' and column_name in ('email', 'gst_number', 'year_of_birth')
--     and has_table_privilege('anon', format('public.%I', view_name), 'select');
--   -- Unalerted audit entries (the security-alerts cron empties this every 15 minutes):
--   select action, count(*) from public.security_audit_log where alerted_at is null group by 1;