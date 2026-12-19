alter table public.portal_settings
  add column if not exists public_certificates_enabled boolean not null default false;
