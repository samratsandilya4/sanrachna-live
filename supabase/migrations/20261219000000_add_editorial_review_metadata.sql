alter table public.submissions
  add column if not exists editorial_scores jsonb,
  add column if not exists prepress_checklist jsonb;
