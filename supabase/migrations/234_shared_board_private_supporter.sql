-- 234: A shared board must not name a private supporter.
--
-- get_shared_board() (224) returned the owner's username and full name to
-- anyone holding the link. A private supporter (170) is masked everywhere
-- else for everyone but themselves, so the shared page now gets no name or
-- username for them, plus owner_masked = true. Same rule as
-- isMaskedSupporter() in src/lib/patron-privacy.ts: artists, owners and
-- partners can't be private supporters.
--
-- The return type changes (new column), so the function is dropped first.

drop function if exists public.get_shared_board(text);

create function public.get_shared_board(token text)
returns table (
  board_id uuid, title text, description text, owner_username text, owner_name text,
  owner_masked boolean, item_type text, item_id uuid, item_created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with o as (
    select b.id, b.title, b.description, p.username, p.full_name,
           (p.private_supporter and p.role not in ('artist', 'owner', 'partner')) as masked
    from boards b
    join profiles p on p.id = b.owner_id
    where b.share_token = token and b.visibility = 'link'
  )
  select o.id, o.title, o.description,
         case when o.masked then null else o.username end,
         case when o.masked then null else o.full_name end,
         o.masked,
         i.item_type, i.item_id, i.created_at
  from o
  left join board_items i on i.board_id = o.id
    and not (i.item_type = 'update' and exists (
      select 1 from project_updates u where u.id = i.item_id and u.admin_hidden))
    and not (i.item_type = 'artwork' and exists (
      select 1 from artworks a where a.id = i.item_id and a.hide_from_archive))
  order by i.created_at desc nulls last;
$$;

grant execute on function public.get_shared_board(text) to anon, authenticated;
