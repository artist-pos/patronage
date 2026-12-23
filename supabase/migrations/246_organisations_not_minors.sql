-- 246: organisations are never minors.
--
-- profiles.year_of_birth doubles as the year an organisation was established
-- (the profile form labels it that way for partner accounts). Migration 202
-- read it as a birth year for everyone, so an organisation founded within the
-- last 18 years was flagged is_minor and, since 244, hidden from public lists.
-- Life in Vacant Spaces (est. 2012) dropped off the homepage count that way.
--
-- The year stays as entered. Only the minor flag ignores it for partners.

-- Runs last among the BEFORE triggers (they fire by name), after
-- profiles_set_is_minor and zz_protect_profile_columns have both derived the
-- flag from the year.
create or replace function public.partner_not_minor()
returns trigger
language plpgsql
as $$
begin
  if new.role = 'partner' then
    new.is_minor := false;
    new.age_confirmed_adult := false;
  end if;
  return new;
end;
$$;

drop trigger if exists zzz_partner_not_minor on public.profiles;
create trigger zzz_partner_not_minor
  before insert or update on public.profiles
  for each row execute function public.partner_not_minor();

-- The nightly refresh leaves organisations alone.
create or replace function public.refresh_minor_flags()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  update public.profiles
     set is_minor = public.profile_is_minor(year_of_birth, age_confirmed_adult)
   where role is distinct from 'partner'
     and is_minor is distinct from public.profile_is_minor(year_of_birth, age_confirmed_adult);
  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function public.refresh_minor_flags() from public, anon, authenticated;

-- Fix the ones already flagged (Life in Vacant Spaces).
update public.profiles
   set is_minor = false
 where role = 'partner' and is_minor;

comment on column public.profiles.year_of_birth is
  'People: year of birth (drives is_minor, migration 202). Organisations (role = partner): year established, never a minor (migration 246).';
