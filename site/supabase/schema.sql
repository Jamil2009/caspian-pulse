-- Caspian Pulse: the ideas wall. Run once in Supabase → SQL Editor.
--
-- Open wall (no approval), with guards in the database so they cannot be skipped by
-- calling the API directly:
--   * text 10–500 characters, name up to 40;
--   * one post per minute per network address (stored only as a salted hash);
--   * one vote and one report per browser per idea;
--   * three reports hide an idea.
-- The anonymous key can read visible ideas, insert new ones and call the two functions,
-- nothing else.

create extension if not exists pgcrypto;

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(btrim(text)) between 10 and 500),
  name text check (name is null or char_length(name) <= 40),
  lang text not null default 'en' check (lang in ('az', 'ru', 'en', 'zh')),
  created_at timestamptz not null default now(),
  votes integer not null default 0,
  reports integer not null default 0,
  hidden boolean not null default false,
  ip_hash text
);

create index if not exists ideas_visible on public.ideas (created_at desc) where not hidden;

create table if not exists public.idea_votes (
  idea uuid references public.ideas (id) on delete cascade,
  voter uuid not null,
  primary key (idea, voter)
);

create table if not exists public.idea_reports (
  idea uuid references public.ideas (id) on delete cascade,
  voter uuid not null,
  primary key (idea, voter)
);

-- Who is posting: a hash of the caller's address, so the minute limit works without storing
-- addresses. Change the salt to any random text before running.
create or replace function public.caller_hash() returns text
language sql stable as $$
  select encode(digest(
    coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'unknown')
    || 'change-this-salt', 'sha256'), 'hex');
$$;

create or replace function public.ideas_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.ip_hash := public.caller_hash();
  new.votes := 0;
  new.reports := 0;
  new.hidden := false;
  new.created_at := now();
  new.text := btrim(new.text);
  if exists (
    select 1 from public.ideas
    where ip_hash = new.ip_hash and created_at > now() - interval '1 minute'
  ) then
    raise exception 'wait a minute before posting again' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists ideas_before_insert on public.ideas;
create trigger ideas_before_insert before insert on public.ideas
for each row execute function public.ideas_before_insert();

create or replace function public.vote_idea(idea uuid, voter uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.idea_votes (idea, voter) values (vote_idea.idea, vote_idea.voter)
  on conflict do nothing;
  if found then
    update public.ideas set votes = votes + 1 where id = vote_idea.idea;
  end if;
end;
$$;

create or replace function public.report_idea(idea uuid, voter uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.idea_reports (idea, voter) values (report_idea.idea, report_idea.voter)
  on conflict do nothing;
  if found then
    update public.ideas set reports = reports + 1, hidden = (reports + 1 >= 3)
    where id = report_idea.idea;
  end if;
end;
$$;

alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;
alter table public.idea_reports enable row level security;

drop policy if exists "read visible ideas" on public.ideas;
create policy "read visible ideas" on public.ideas for select to anon using (not hidden);

drop policy if exists "post ideas" on public.ideas;
create policy "post ideas" on public.ideas for insert to anon with check (true);

-- The anonymous role sees only these columns (never ip_hash or report counts).
revoke all on public.ideas from anon;
grant select (id, text, name, lang, created_at, votes) on public.ideas to anon;
grant insert (text, name, lang) on public.ideas to anon;
revoke all on public.idea_votes, public.idea_reports from anon;
grant execute on function public.vote_idea(uuid, uuid) to anon;
grant execute on function public.report_idea(uuid, uuid) to anon;
