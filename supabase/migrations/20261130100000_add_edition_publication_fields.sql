alter table public.portal_settings
  add column if not exists edition_published boolean not null default false,
  add column if not exists edition_pdf_url text,
  add column if not exists edition_cover_url text,
  add column if not exists edition_page_count integer;

alter table public.portal_settings
  add constraint portal_settings_edition_page_count_check
  check (edition_page_count is null or edition_page_count between 1 and 10000);

grant select (edition_published, edition_pdf_url, edition_cover_url, edition_page_count)
  on table public.portal_settings to anon, authenticated;

grant insert (edition_published, edition_pdf_url, edition_cover_url, edition_page_count),
  update (edition_published, edition_pdf_url, edition_cover_url, edition_page_count)
  on table public.portal_settings to authenticated;
