create table if not exists public.edition_waitlist (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text not null check (
    email = lower(email)
    and char_length(email) between 3 and 320
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  edition text not null check (edition = 'vol-01-2026'),
  created_at timestamptz not null default now()
);

create unique index if not exists edition_waitlist_email_edition_key
  on public.edition_waitlist (lower(email), edition);

alter table public.edition_waitlist enable row level security;

drop policy if exists "Public can register for an edition" on public.edition_waitlist;
create policy "Public can register for an edition"
  on public.edition_waitlist
  for insert
  to anon, authenticated
  with check (
    edition = 'vol-01-2026'
    and char_length(btrim(name)) between 1 and 120
    and email = lower(email)
    and char_length(email) between 3 and 320
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  );

grant insert (name, email, edition) on public.edition_waitlist to anon, authenticated;
