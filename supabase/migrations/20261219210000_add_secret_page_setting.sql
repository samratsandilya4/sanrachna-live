alter table public.portal_settings
  add column if not exists secret_page_enabled boolean not null default true;
