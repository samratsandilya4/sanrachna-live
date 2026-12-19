alter table public.portal_settings
  add column if not exists submission_deadline timestamptz,
  add column if not exists submission_closed_note text not null default 'Submissions are currently closed.';
