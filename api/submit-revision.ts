import { createClient } from '@supabase/supabase-js';

function getAdminClient() {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function isTokenValid(row: any, token: string): { ok: true } | { ok: false; reason: string } {
  if (!row) return { ok: false, reason: 'Submission not found.' };
  if (row.status !== 'Needs Revision') {
    return {
      ok: false,
      reason: `This submission is currently "${row.status}" and is not open for revision.`,
    };
  }
  if (!row.revision_token || row.revision_token !== token) {
    return { ok: false, reason: 'Invalid or already used revision link.' };
  }
  if (
    row.revision_token_expires_at &&
    new Date(row.revision_token_expires_at).getTime() < Date.now()
  ) {
    return {
      ok: false,
      reason: 'This revision link has expired. Please contact the Editorial Desk for a fresh link.',
    };
  }
  return { ok: true };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const admin = getAdminClient();
  if (!admin) {
    return res.status(500).json({ error: 'Missing Supabase server configuration.' });
  }

  try {
    if (req.method === 'GET') {
      const ref = String(req.query?.ref || '').trim();
      const token = String(req.query?.token || '').trim();
      if (!ref || !token) {
        return res.status(400).json({ error: 'Missing reference ID or revision token.' });
      }

      const { data: row, error } = await admin
        .from('submissions')
        .select(
          'reference_id, submission_type, title_description, content_file_1_url, status, editorial_note, revision_token, revision_token_expires_at, revision_count'
        )
        .eq('reference_id', ref)
        .maybeSingle();

      if (error) {
        return res.status(400).json({ error: error.message });
      }

      if (!row) {
        return res.status(404).json({ error: 'Submission not found.' });
      }
      const check = isTokenValid(row, token);
      if (!check.ok) {
        return res.status(403).json({ error: check.reason });
      }

      // Never return contributor email, phone, or PII
      return res.status(200).json({
        ok: true,
        reference_id: row.reference_id,
        submission_type: row.submission_type,
        title_description: row.title_description,
        content_file_1_url: row.content_file_1_url,
        editorial_note: row.editorial_note,
        revision_count: row.revision_count || 0,
      });
    }

    if (req.method === 'POST') {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const ref = String(body.ref || '').trim();
      const token = String(body.token || '').trim();
      const nextText = String(body.title_description || '').trim();
      const nextFileUrl = body.content_file_1_url
        ? String(body.content_file_1_url).trim()
        : null;

      if (!ref || !token || !nextText) {
        return res.status(400).json({
          error: 'Reference ID, revision token, and revised content are required.',
        });
      }

      const { data: row, error: readErr } = await admin
        .from('submissions')
        .select(
          'reference_id, title_description, content_file_1_url, status, revision_token, revision_token_expires_at, revision_count, previous_versions'
        )
        .eq('reference_id', ref)
        .maybeSingle();

      if (readErr) return res.status(400).json({ error: readErr.message });

      if (!row) {
        return res.status(404).json({ error: 'Submission not found.' });
      }
      const check = isTokenValid(row, token);
      if (!check.ok) {
        return res.status(403).json({ error: check.reason });
      }

      const existingVersions = Array.isArray(row.previous_versions)
        ? row.previous_versions
        : [];
      const currentCount = Number(row.revision_count || 0);

      const archivedSnapshot = {
        version: currentCount + 1,
        archived_at: new Date().toISOString(),
        title_description: row.title_description,
        content_file_1_url: row.content_file_1_url,
      };

      const updatePayload: Record<string, unknown> = {
        title_description: nextText,
        status: 'Under Review',
        revision_count: currentCount + 1,
        previous_versions: [...existingVersions, archivedSnapshot],
        revision_token: null,
        revision_token_expires_at: null,
        updated_at: new Date().toISOString(),
      };
      if (nextFileUrl) {
        updatePayload.content_file_1_url = nextFileUrl;
      }

      const { error: updateErr } = await admin
        .from('submissions')
        .update(updatePayload)
        .eq('reference_id', ref);

      if (updateErr) {
        return res.status(400).json({ error: updateErr.message });
      }

      return res.status(200).json({
        ok: true,
        reference_id: ref,
        revision_count: currentCount + 1,
        status: 'Under Review',
      });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    console.error('[submit-revision]', err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to process revision.',
    });
  }
}
