import { createClient } from '@supabase/supabase-js';

const allowedRoles = new Set(['webmaster', 'chief_editor', 'reviewer', 'pr']);
const eligibleStatuses = new Set(['Accepted', 'Needs Revision', 'Published', 'Rejected']);

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function isMissingOptionalColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { code?: string; message?: string; details?: string };
  const combined = `${record.code || ''} ${record.message || ''} ${record.details || ''}`;
  return (
    record.code === '42703' ||
    record.code === 'PGRST204' ||
    record.code === 'PGRST202' ||
    /column.*(does not exist|not found)|last_notified_status.*(does not exist|not found)/i.test(combined)
  );
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
  ).trim().replace(/^['"]|['"]$/g, '');
  const serviceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  ).trim().replace(/^['"]|['"]$/g, '');
  if (!supabaseUrl) {
    return res.status(500).json({
      ok: false,
      step: 'env_check',
      error: 'Missing Supabase URL env var',
    });
  }
  if (!serviceRoleKey) {
    return res.status(500).json({
      ok: false,
      step: 'env_check',
      error: 'Missing service role key env var',
    });
  }
  if (!supabaseUrl.startsWith('https://')) {
    return res.status(500).json({
      ok: false,
      step: 'env_check',
      error: 'SUPABASE_URL must start with https://',
    });
  }

  const authorization = req.headers?.authorization;
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return res.status(401).json({
      ok: false,
      step: 'auth_check',
      error: 'Authentication required.',
    });
  }
  const token = authorization.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({
      ok: false,
      step: 'auth_check',
      error: 'Authentication required.',
    });
  }

  let body: any = req.body || {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({
        ok: false,
        step: 'auth_check',
        error: 'Invalid JSON request body.',
      });
    }
  }

  const referenceId = typeof body.reference_id === 'string'
    ? body.reference_id.trim().toUpperCase()
    : '';
  const status = typeof body.status === 'string' ? body.status.trim() : '';
  const editorialNote = typeof body.editorial_note === 'string'
    ? body.editorial_note.trim()
    : '';
  if (!referenceId) {
    return res.status(400).json({
      ok: false,
      step: 'db_read',
      error: 'Reference ID is required.',
    });
  }

  if (!eligibleStatuses.has(status)) {
    return res.status(200).json({ skipped: 'not_eligible' });
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.getUser(token);
    if (authError || !authData?.user?.email) {
      return res.status(401).json({
        ok: false,
        step: 'auth_check',
        error: authError?.message || 'Invalid or expired session.',
      });
    }

    const callerEmail = authData.user.email.trim().toLowerCase();
    const { data: callerRoles, error: callerRoleError } = await supabaseAdmin
      .from('editorial_roles')
      .select('role')
      .ilike('email', callerEmail)
      .limit(1);
    if (callerRoleError) {
      return res.status(500).json({
        ok: false,
        step: 'auth_check',
        error: callerRoleError.message,
      });
    }
    const callerAllowed = (callerRoles || []).some((row: { role?: string }) =>
      allowedRoles.has(String(row.role || '').trim().toLowerCase())
    );
    if (!callerAllowed) {
      return res.status(403).json({
        ok: false,
        step: 'auth_check',
        error: 'Editorial Studio access is required.',
      });
    }

    const { data: submission, error: submissionError } = await supabaseAdmin
      .from('submissions')
      .select(
        'reference_id, full_name, email, submission_type, title_description, status, editorial_note'
      )
      .eq('reference_id', referenceId)
      .maybeSingle();
    if (submissionError) {
      return res.status(400).json({
        ok: false,
        step: 'db_read',
        error: submissionError.message,
      });
    }
    if (!submission) {
      return res.status(404).json({
        ok: false,
        step: 'db_read',
        error: 'Submission not found.',
      });
    }

    let trackingColumnAvailable = true;
    const { data: tracking, error: trackingError } = await supabaseAdmin
      .from('submissions')
      .select('last_notified_status')
      .eq('reference_id', referenceId)
      .maybeSingle();
    if (trackingError) {
      if (isMissingOptionalColumnError(trackingError)) {
        trackingColumnAvailable = false;
      } else {
        return res.status(400).json({
          ok: false,
          step: 'db_read',
          error: trackingError.message,
        });
      }
    } else if (tracking?.last_notified_status === status) {
      return res.status(200).json({ skipped: 'already_notified' });
    }

    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendApiKey) {
      return res.status(200).json({
        ok: true,
        step: 'resend_send',
        skipped: 'no_resend_key',
      });
    }

    const recipientEmail = typeof submission.email === 'string'
      ? submission.email.trim()
      : '';
    if (!recipientEmail) {
      return res.status(200).json({
        ok: true,
        step: 'db_read',
        skipped: 'missing_recipient',
      });
    }

    const encodedRef = encodeURIComponent(referenceId);
    const configuredBase =
      process.env.SITE_URL ||
      process.env.PUBLIC_APP_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
    const baseUrl = configuredBase.replace(/\/$/, '');
    const trackUrl = baseUrl ? `${baseUrl}/track/${encodedRef}` : `/track/${encodedRef}`;
    const verifyUrl = baseUrl ? `${baseUrl}/verify/${encodedRef}` : `/verify/${encodedRef}`;
    const fromEmail =
      process.env.RESEND_FROM_EMAIL ||
      process.env.NOTIFY_FROM_EMAIL ||
      process.env.FROM_EMAIL ||
      'Sanrachna Editorial <onboarding@resend.dev>';
    const workTitle =
      submission.title_description || submission.submission_type || 'Sanrachna submission';
    const contributorName = submission.full_name || 'Contributor';

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        subject: `Sanrachna submission status: ${status} — ${referenceId}`,
        html: `
          <div style="font-family:Georgia,'Times New Roman',serif;color:#1f2937">
            <h2>संRACHNA — Submission Status Update</h2>
            <p><strong>Reference ID:</strong> ${escapeHtml(referenceId)}</p>
            <p><strong>Contributor:</strong> ${escapeHtml(contributorName)}</p>
            <p><strong>Work Title:</strong> ${escapeHtml(workTitle)}</p>
            <p><strong>New Status:</strong> ${escapeHtml(status)}</p>
            ${editorialNote ? `<p><strong>Editorial Note:</strong><br>${escapeHtml(editorialNote).replace(/\n/g, '<br>')}</p>` : ''}
            <p>
              <a href="${trackUrl}">Track your submission</a><br>
              <a href="${verifyUrl}">Verify certificate</a>
            </p>
          </div>
        `,
      }),
    });

    if (!resendResponse.ok) {
      const resendError = await resendResponse.text();
      return res.status(502).json({
        ok: false,
        step: 'resend_send',
        error: `Resend rejected the message: ${resendError.slice(0, 300)}`,
      });
    }

    if (trackingColumnAvailable) {
      const notifiedUpdate = await supabaseAdmin
        .from('submissions')
        .update({ last_notified_status: status })
        .eq('reference_id', referenceId);
      if (
        notifiedUpdate.error &&
        !isMissingOptionalColumnError(notifiedUpdate.error)
      ) {
        return res.status(200).json({
          ok: true,
          sent: true,
          step: 'db_update',
          duplicate_guard: 'update_failed',
          error: notifiedUpdate.error.message,
        });
      }
    }

    return res.status(200).json({ ok: true, sent: true, step: 'db_update' });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      step: 'db_read',
      error: error instanceof Error ? error.message : 'Unable to send status email.',
    });
  }
}
