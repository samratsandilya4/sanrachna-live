import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const allowedRoles = new Set([
  'webmaster',
  'chief_editor',
  'editor',
  'reviewer',
  'photography',
  'design',
]);
const eligibleStatuses = new Set(['Accepted', 'Needs Revision', 'Published', 'Rejected']);
const certificateEligibleStatuses = new Set(['Accepted', 'Published']);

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

function resolvePublicSiteUrl(): string {
  const rawCandidate = (
    process.env.PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    process.env.PUBLIC_APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    'https://sanrachna-live.vercel.app'
  )
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\/+$/, '');

  if (!rawCandidate) return 'https://sanrachna-live.vercel.app';
  if (/^https?:\/\//i.test(rawCandidate)) return rawCandidate;
  return `https://${rawCandidate}`;
}

interface StatusPresentation {
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  headline: string;
  intro: string;
}

function getStatusPresentation(status: string): StatusPresentation {
  switch (status) {
    case 'Published':
      return {
        badgeBg: '#EBF7EE',
        badgeBorder: '#86C999',
        badgeText: '#14532D',
        headline: 'Your work is officially published!',
        intro:
          'Congratulations! Your submission has been published in the inaugural Collectors’ Edition of संRACHNA (2026). Your official E-Certificate is now ready to verify and download.',
      };
    case 'Accepted':
      return {
        badgeBg: '#FEF7E6',
        badgeBorder: '#D4A847',
        badgeText: '#78490A',
        headline: 'Your submission has been accepted!',
        intro:
          'Congratulations! The Editorial Board has selected your work for संRACHNA (Edition I — The Zero). You can track its progress and access your certificate using the links below.',
      };
    case 'Needs Revision':
      return {
        badgeBg: '#FFF4E5',
        badgeBorder: '#E6A259',
        badgeText: '#8A3B08',
        headline: 'Revision requested by the Editorial Board',
        intro:
          'Our review team appreciated your effort and has suggested a few refinements before final selection. Please review the editorial note below and track your status online.',
      };
    case 'Rejected':
      return {
        badgeBg: '#FDF0F1',
        badgeBorder: '#DFA3A8',
        badgeText: '#7F1D1D',
        headline: 'Update on your संRACHNA submission',
        intro:
          'Thank you for sharing your creative voice with संRACHNA. After careful review, we are unable to include this entry in the current edition, and we warmly encourage you to submit again.',
      };
    default:
      return {
        badgeBg: '#F4EFE6',
        badgeBorder: '#C8A24A',
        badgeText: '#5C0F1B',
        headline: 'Submission status updated',
        intro:
          'There is a new update on your submission to संRACHNA, the official annual magazine of Government Engineering College, Godda.',
      };
  }
}

function buildStatusEmailHtml(params: {
  referenceId: string;
  contributorName: string;
  workTitle: string;
  category: string;
  status: string;
  editorialNote: string;
  trackUrl: string;
  verifyUrl: string;
  reviseUrl?: string | null;
  showCertificateButton: boolean;
}): string {
  const {
    referenceId,
    contributorName,
    workTitle,
    category,
    status,
    editorialNote,
    trackUrl,
    verifyUrl,
    reviseUrl,
    showCertificateButton,
  } = params;

  const meta = getStatusPresentation(status);
  const safeReviseUrl = reviseUrl ? escapeHtml(reviseUrl) : '';
  const safeName = escapeHtml(contributorName);
  const safeRef = escapeHtml(referenceId);
  const safeTitle = escapeHtml(workTitle);
  const safeCategory = escapeHtml(category);
  const safeStatus = escapeHtml(status);
  const safeNote = editorialNote
    ? escapeHtml(editorialNote).replace(/\r?\n/g, '<br />')
    : '';
  const safeTrackUrl = escapeHtml(trackUrl);
  const safeVerifyUrl = escapeHtml(verifyUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>संRACHNA — Submission Status Update</title>
</head>
<body style="margin:0;padding:0;background-color:#F5EFE4;font-family:Georgia,'Times New Roman',serif;color:#2B1E1A;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F5EFE4;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#FFFDF9;border:1px solid #D9C398;border-radius:10px;overflow:hidden;box-shadow:0 4px 18px rgba(92,15,27,0.08);">
          <!-- Maroon Header -->
          <tr>
            <td style="background-color:#5C0F1B;padding:26px 28px 22px 28px;text-align:center;border-bottom:3px solid #C8A24A;">
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:2.4px;text-transform:uppercase;color:#E7CE93;margin-bottom:6px;">
                Government Engineering College, Godda
              </div>
              <div style="font-family:Georgia,'Times New Roman',serif;font-size:30px;font-weight:700;letter-spacing:1.5px;color:#FFFDF9;line-height:1.15;">
                संRACHNA
              </div>
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:1.8px;text-transform:uppercase;color:#E7CE93;margin-top:6px;">
                Official Annual Magazine &bull; Edition I &mdash; The Zero (शून्य)
              </div>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:28px 28px 24px 28px;">
              <!-- Status Pill -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:18px;">
                <tr>
                  <td style="background-color:${meta.badgeBg};border:1px solid ${meta.badgeBorder};border-radius:999px;padding:6px 14px;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${meta.badgeText};">
                    Status: ${safeStatus}
                  </td>
                </tr>
              </table>

              <h1 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:700;color:#5C0F1B;line-height:1.3;">
                ${escapeHtml(meta.headline)}
              </h1>

              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#3B2C27;">
                Dear <strong>${safeName}</strong>,
              </p>

              <p style="margin:0 0 22px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#3B2C27;">
                ${escapeHtml(meta.intro)}
              </p>

              <!-- Submission Summary Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAF5EC;border:1px solid #E4D4B5;border-radius:8px;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#8C6A2E;margin-bottom:12px;">
                      Submission Summary
                    </div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#735E56;width:36%;vertical-align:top;">
                          Reference ID
                        </td>
                        <td style="padding:5px 0;font-family:'Courier New',Courier,monospace;font-size:13px;font-weight:700;color:#5C0F1B;vertical-align:top;">
                          ${safeRef}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#735E56;vertical-align:top;">
                          Work Title
                        </td>
                        <td style="padding:5px 0;font-family:Georgia,'Times New Roman',serif;font-size:14px;font-weight:700;color:#2B1E1A;vertical-align:top;">
                          ${safeTitle}
                        </td>
                      </tr>
                      ${
                        safeCategory
                          ? `<tr>
                        <td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#735E56;vertical-align:top;">
                          Category
                        </td>
                        <td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#3B2C27;vertical-align:top;">
                          ${safeCategory}
                        </td>
                      </tr>`
                          : ''
                      }
                      <tr>
                        <td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#735E56;vertical-align:top;">
                          Current Status
                        </td>
                        <td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:${meta.badgeText};vertical-align:top;">
                          ${safeStatus}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              ${
                safeNote
                  ? `<!-- Editorial Note -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FFF9EE;border:1px solid #EBD8B0;border-left:4px solid #C8A24A;border-radius:6px;margin-bottom:22px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#8C6A2E;margin-bottom:6px;">
                      Editorial Note
                    </div>
                    <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#3B2C27;">
                      ${safeNote}
                    </div>
                  </td>
                </tr>
              </table>`
                  : ''
              }

              <!-- Action Buttons -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 18px 0;">
                <tr>
                  <td style="padding:0 10px 10px 0;">
                    <a href="${safeTrackUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#5C0F1B;color:#FFFDF9;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;letter-spacing:0.4px;text-decoration:none;padding:12px 20px;border-radius:6px;border:1px solid #5C0F1B;">
                      Track Your Submission
                    </a>
                  </td>
                  ${
                    showCertificateButton
                      ? `<td style="padding:0 0 10px 0;">
                    <a href="${safeVerifyUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#FFFDF9;color:#5C0F1B;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;letter-spacing:0.4px;text-decoration:none;padding:12px 20px;border-radius:6px;border:1.5px solid #C8A24A;">
                      Verify &amp; Download Certificate
                    </a>
                  </td>`
                      : safeReviseUrl
                        ? `<td style="padding:0 0 10px 0;">
                    <a href="${safeReviseUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#FFFDF9;color:#5C0F1B;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;letter-spacing:0.4px;text-decoration:none;padding:12px 20px;border-radius:6px;border:1.5px solid #C8A24A;">
                      Submit Revised Draft
                    </a>
                  </td>`
                        : ''
                  }
                </tr>
              </table>

              <!-- Fallback Links -->
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#7A6A63;word-break:break-all;">
                If the buttons above do not open, copy and paste this link into your browser:<br />
                Track: <a href="${safeTrackUrl}" style="color:#5C0F1B;text-decoration:underline;">${safeTrackUrl}</a>
                ${
                  showCertificateButton
                    ? `<br />Certificate: <a href="${safeVerifyUrl}" style="color:#5C0F1B;text-decoration:underline;">${safeVerifyUrl}</a>`
                    : safeReviseUrl
                      ? `<br />Submit Revision: <a href="${safeReviseUrl}" style="color:#5C0F1B;text-decoration:underline;">${safeReviseUrl}</a>`
                      : ''
                }
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F7F0E3;border-top:1px solid #E4D4B5;padding:18px 28px;text-align:center;">
              <div style="font-family:Georgia,'Times New Roman',serif;font-size:13px;font-weight:700;color:#5C0F1B;margin-bottom:4px;">
                Editorial Board &bull; संRACHNA
              </div>
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6E5C54;line-height:1.5;">
                Official Annual Magazine, Government Engineering College, Godda<br />
                This is an automated notification from the Sanrachna Editorial Portal.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildStatusEmailText(params: {
  referenceId: string;
  contributorName: string;
  workTitle: string;
  category: string;
  status: string;
  editorialNote: string;
  trackUrl: string;
  verifyUrl: string;
  reviseUrl?: string | null;
  showCertificateButton: boolean;
}): string {
  const meta = getStatusPresentation(params.status);
  const lines = [
    'संRACHNA — Official Annual Magazine, Government Engineering College, Godda',
    'Edition I — The Zero (शून्य)',
    '',
    `Dear ${params.contributorName},`,
    '',
    meta.intro,
    '',
    `Reference ID: ${params.referenceId}`,
    `Work Title: ${params.workTitle}`,
    ...(params.category ? [`Category: ${params.category}`] : []),
    `Current Status: ${params.status}`,
  ];

  if (params.editorialNote) {
    lines.push('', 'Editorial Note:', params.editorialNote);
  }

  lines.push('', `Track your submission: ${params.trackUrl}`);
  if (params.showCertificateButton) {
    lines.push(`Verify & download certificate: ${params.verifyUrl}`);
  } else if (params.reviseUrl) {
    lines.push(`Submit your revised draft (valid 7 days): ${params.reviseUrl}`);
  }

  lines.push('', '— Editorial Board, संRACHNA (GEC Godda)');
  return lines.join('\n');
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
    const baseUrl = resolvePublicSiteUrl();
    const trackUrl = `${baseUrl}/track/${encodedRef}`;
    const verifyUrl = `${baseUrl}/verify/${encodedRef}`;
    const showCertificateButton = certificateEligibleStatuses.has(status);

    let reviseUrl: string | null = null;
    if (status === 'Needs Revision') {
      try {
        const revisionToken = randomUUID();
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const { error: revErr } = await supabaseAdmin
          .from('submissions')
          .update({
            revision_token: revisionToken,
            revision_token_expires_at: expiresAt,
          })
          .eq('reference_id', referenceId);
        if (!revErr) {
          reviseUrl = `${baseUrl}/revise/${encodedRef}?token=${encodeURIComponent(revisionToken)}`;
        } else if (!isMissingOptionalColumnError(revErr)) {
          console.warn('[notify-submission-status] revision token save skipped:', revErr.message);
        }
      } catch {
        // Graceful fallback if revision columns are not yet added
      }
    }

    const fromEmail =
      process.env.RESEND_FROM_EMAIL ||
      process.env.NOTIFY_FROM_EMAIL ||
      process.env.FROM_EMAIL ||
      'Sanrachna Editorial <onboarding@resend.dev>';
    const workTitle =
      submission.title_description || submission.submission_type || 'Sanrachna submission';
    const category =
      submission.submission_type && submission.submission_type !== workTitle
        ? submission.submission_type
        : '';
    const contributorName = submission.full_name || 'Contributor';

    const emailPayload = {
      referenceId,
      contributorName,
      workTitle,
      category,
      status,
      editorialNote,
      trackUrl,
      verifyUrl,
      reviseUrl,
      showCertificateButton,
    };

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        subject: `संRACHNA Update: ${status} — ${referenceId}`,
        html: buildStatusEmailHtml(emailPayload),
        text: buildStatusEmailText(emailPayload),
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