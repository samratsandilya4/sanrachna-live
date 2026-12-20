import { supabase } from './supabase';

export interface PublishedWork {
  reference_id: string;
  full_name: string;
  author_slug: string;
  designation: string | null;
  semester_class: string | null;
  submission_type: string;
  title_description: string;
  edited_content?: string | null;
  content_file_1_url?: string | null;
  edited_file_url?: string | null;
  applause_count: number;
  created_at: string;
}

export function toAuthorSlug(name: string): string {
  return (name || 'contributor')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'contributor';
}

export function getBrowserVoterHash(): string {
  const key = 'sanrachna_reader_voter_id';
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `reader-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, created);
    return created;
  } catch {
    return 'reader-anon';
  }
}

export function getLocalApplaudedSet(): Set<string> {
  try {
    const raw = localStorage.getItem('sanrachna_applauded_refs');
    const arr = raw ? (JSON.parse(raw) as string[]) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveLocalApplauded(refId: string) {
  try {
    const set = getLocalApplaudedSet();
    set.add(refId);
    localStorage.setItem('sanrachna_applauded_refs', JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

export async function fetchPublishedShowcase(): Promise<PublishedWork[]> {
  // Prefer strict PII-free public view `published_showcase`
  const viewRes = await supabase
    .from('published_showcase')
    .select('*')
    .order('created_at', { ascending: false });

  if (!viewRes.error && Array.isArray(viewRes.data)) {
    return viewRes.data.map((row: any) => ({
      reference_id: row.reference_id,
      full_name: row.full_name,
      author_slug: row.author_slug || toAuthorSlug(row.full_name),
      designation: row.designation ?? null,
      semester_class: row.semester_class ?? null,
      submission_type: row.submission_type,
      title_description: row.title_description,
      edited_content: row.edited_content ?? null,
      content_file_1_url: row.content_file_1_url ?? null,
      edited_file_url: row.edited_file_url ?? null,
      applause_count: Number(row.applause_count || 0),
      created_at: row.created_at,
    }));
  }

  // Graceful fallback to safe non-PII columns on submissions
  const fallbackRes = await supabase
    .from('submissions')
    .select(
      'reference_id, full_name, designation, semester_class, submission_type, title_description, edited_content, content_file_1_url, edited_file_url, applause_count, created_at'
    )
    .eq('status', 'Published')
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (fallbackRes.error || !Array.isArray(fallbackRes.data)) {
    return [];
  }

  return fallbackRes.data.map((row: any) => ({
    reference_id: row.reference_id,
    full_name: row.full_name,
    author_slug: toAuthorSlug(row.full_name),
    designation: row.designation ?? null,
    semester_class: row.semester_class ?? null,
    submission_type: row.submission_type,
    title_description: row.title_description,
    edited_content: row.edited_content ?? null,
    content_file_1_url: row.content_file_1_url ?? null,
    edited_file_url: row.edited_file_url ?? null,
    applause_count: Number(row.applause_count || 0),
    created_at: row.created_at,
  }));
}

export async function recordReaderApplause(
  referenceId: string
): Promise<{ ok: boolean; alreadyVoted?: boolean }> {
  const local = getLocalApplaudedSet();
  if (local.has(referenceId)) {
    return { ok: false, alreadyVoted: true };
  }

  const voterHash = getBrowserVoterHash();
  try {
    const { error } = await supabase
      .from('submission_applause')
      .insert({ submission_ref: referenceId, voter_hash: voterHash });

    if (error) {
      if (error.code === '23505') {
        saveLocalApplauded(referenceId);
        return { ok: false, alreadyVoted: true };
      }
      // If table not created yet, still allow local UI appreciation gracefully
    }
    saveLocalApplauded(referenceId);
    return { ok: true };
  } catch {
    saveLocalApplauded(referenceId);
    return { ok: true };
  }
}
