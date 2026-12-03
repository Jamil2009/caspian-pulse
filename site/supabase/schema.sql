-- Caspian Pulse: ideas, comments, likes and moderation. Run once in Supabase → SQL Editor.
--
-- Every idea and comment passes the website's word filter, then starts as 'pending' and is
-- visible only after the moderator (a signed-in user listed in public.moderators) approves
-- it on the site's #/moderate page.
-- Visitors can only insert text and read approved items: they cannot set a status or see
-- pending items. Guards in the database:
--   * text 10–500 characters (comments 2–300), name up to 40;
--   * one post per minute per network address (stored only as a salted hash);
--   * one like per browser per idea (a second click takes it back);
--   * one report per browser per item: every report shows on the moderator's Reports tab,
--     and three reports also hide the item until the moderator decides.

-- Supabase keeps extensions in their own schema, so pgcrypto's functions are called as
-- extensions.digest / extensions.gen_random_bytes below.
create extension if not exists pgcrypto with schema extensions;

-- ── Tables ──────────────────────────────────────────────────────────────────

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(btrim(text)) between 10 and 500),
  name text check (name is null or char_length(name) <= 40),
  lang text not null default 'en' check (lang in ('az', 'ru', 'en', 'zh')),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  likes integer not null default 0,
  comments integer not null default 0,
  reports integer not null default 0,
  ip_hash text
);

create table if not exists public.idea_comments (
  id uuid primary key default gen_random_uuid(),
  idea uuid not null references public.ideas (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 2 and 300),
  name text check (name is null or char_length(name) <= 40),
  lang text not null default 'en' check (lang in ('az', 'ru', 'en', 'zh')),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reports integer not null default 0,
  ip_hash text
);

create index if not exists ideas_approved on public.ideas (created_at desc) where status = 'approved';
create index if not exists ideas_pending on public.ideas (created_at) where status = 'pending';
create index if not exists comments_by_idea on public.idea_comments (idea, created_at) where status = 'approved';
create index if not exists comments_pending on public.idea_comments (created_at) where status = 'pending';

create table if not exists public.idea_likes (
  idea uuid references public.ideas (id) on delete cascade,
  voter uuid not null,
  primary key (idea, voter)
);

create table if not exists public.item_reports (
  item uuid not null,
  voter uuid not null,
  primary key (item, voter)
);

-- Who may moderate: after creating your account in Authentication → Users, run
--   insert into public.moderators (user_id) select id from auth.users where email = 'you@example.com';
create table if not exists public.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.moderators where user_id = auth.uid());
$$;

-- ── Posting rules ───────────────────────────────────────────────────────────

-- A hash of the caller's address, so the minute limit works without storing addresses.
-- The salt is random, made once here and readable by no visitor (no policy on the table).
create table if not exists public.app_secret (salt text not null);
alter table public.app_secret enable row level security;
revoke all on public.app_secret from anon, authenticated;
insert into public.app_secret (salt)
select encode(extensions.gen_random_bytes(16), 'hex')
where not exists (select 1 from public.app_secret);

create or replace function public.caller_hash() returns text
language sql stable security definer set search_path = public as $$
  select encode(extensions.digest(
    coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'unknown')
    || (select salt from public.app_secret limit 1), 'sha256'), 'hex');
$$;

create or replace function public.before_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Whatever the client sent, a new item starts unmoderated.
  new.ip_hash := public.caller_hash();
  new.status := 'pending';
  new.reports := 0;
  new.created_at := now();
  new.text := btrim(new.text);
  if tg_table_name = 'ideas' then
    new.likes := 0;
    new.comments := 0;
  end if;
  if exists (select 1 from public.ideas where ip_hash = new.ip_hash and created_at > now() - interval '1 minute')
     or exists (select 1 from public.idea_comments where ip_hash = new.ip_hash and created_at > now() - interval '1 minute') then
    raise exception 'wait a minute before posting again' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists ideas_before_post on public.ideas;
create trigger ideas_before_post before insert on public.ideas
for each row execute function public.before_post();

drop trigger if exists comments_before_post on public.idea_comments;
create trigger comments_before_post before insert on public.idea_comments
for each row execute function public.before_post();

-- Keep each idea's approved-comment count current.
create or replace function public.count_comments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.ideas i
  set comments = (select count(*) from public.idea_comments c where c.idea = i.id and c.status = 'approved')
  where i.id = coalesce(new.idea, old.idea);
  return null;
end;
$$;

drop trigger if exists comments_count on public.idea_comments;
create trigger comments_count after insert or update of status or delete on public.idea_comments
for each row execute function public.count_comments();

-- ── Likes and reports ───────────────────────────────────────────────────────

create or replace function public.like_idea(idea uuid, voter uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.ideas where id = like_idea.idea and status = 'approved') then
    return;
  end if;
  insert into public.idea_likes (idea, voter) values (like_idea.idea, like_idea.voter) on conflict do nothing;
  if found then
    update public.ideas set likes = likes + 1 where id = like_idea.idea;
  end if;
end;
$$;

-- A second click takes the like back.
create or replace function public.unlike_idea(idea uuid, voter uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.idea_likes l where l.idea = unlike_idea.idea and l.voter = unlike_idea.voter;
  if found then
    update public.ideas set likes = greatest(likes - 1, 0) where id = unlike_idea.idea;
  end if;
end;
$$;

-- Every report reaches the moderator (Reports tab); three also hide the item until decided.
create or replace function public.report_item(item uuid, voter uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.item_reports (item, voter) values (report_item.item, report_item.voter) on conflict do nothing;
  if not found then
    return;
  end if;
  update public.ideas set reports = reports + 1,
    status = case when reports + 1 >= 3 then 'pending' else status end
  where id = report_item.item;
  update public.idea_comments set reports = reports + 1,
    status = case when reports + 1 >= 3 then 'pending' else status end
  where id = report_item.item;
end;
$$;

-- ── Access ──────────────────────────────────────────────────────────────────

alter table public.ideas enable row level security;
alter table public.idea_comments enable row level security;
alter table public.idea_likes enable row level security;
alter table public.item_reports enable row level security;
alter table public.moderators enable row level security;

drop policy if exists "read approved ideas" on public.ideas;
create policy "read approved ideas" on public.ideas for select
  using (status = 'approved' or public.is_moderator());
drop policy if exists "post ideas" on public.ideas;
create policy "post ideas" on public.ideas for insert to anon, authenticated with check (true);
drop policy if exists "moderate ideas" on public.ideas;
create policy "moderate ideas" on public.ideas for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());

drop policy if exists "read approved comments" on public.idea_comments;
create policy "read approved comments" on public.idea_comments for select
  using (status = 'approved' or public.is_moderator());
-- Comments only under approved ideas. Visitors may not read an idea's status, so the
-- check runs with the database's rights inside this function, revealing only yes/no.
create or replace function public.idea_is_open(idea uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ideas i where i.id = idea_is_open.idea and i.status = 'approved');
$$;
grant execute on function public.idea_is_open(uuid) to anon, authenticated;

drop policy if exists "post comments" on public.idea_comments;
create policy "post comments" on public.idea_comments for insert to anon, authenticated
  with check (public.idea_is_open(idea));
drop policy if exists "moderate comments" on public.idea_comments;
create policy "moderate comments" on public.idea_comments for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());

drop policy if exists "moderators see themselves" on public.moderators;
create policy "moderators see themselves" on public.moderators for select to authenticated
  using (user_id = auth.uid());

-- Visitors: insert text, read public columns. Never status, reports or ip_hash.
revoke all on public.ideas, public.idea_comments from anon, authenticated;
grant select (id, text, name, lang, created_at, likes, comments) on public.ideas to anon;
grant insert (id, text, name, lang) on public.ideas to anon;
grant select (id, idea, text, name, lang, created_at) on public.idea_comments to anon;
grant insert (id, idea, text, name, lang) on public.idea_comments to anon;

-- Moderators (signed in): everything they need to decide.
grant select, insert on public.ideas, public.idea_comments to authenticated;
grant update (status, reports) on public.ideas, public.idea_comments to authenticated;

revoke all on public.idea_likes, public.item_reports, public.moderators from anon;
grant execute on function public.like_idea(uuid, uuid) to anon, authenticated;
grant execute on function public.unlike_idea(uuid, uuid) to anon, authenticated;
grant execute on function public.report_item(uuid, uuid) to anon, authenticated;
