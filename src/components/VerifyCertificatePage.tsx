import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { SubmissionRow } from '../studio/types';
import { toAuthorSlug } from '../lib/publishedShowcase';
import { PublishedShareCardModal } from './PublishedShareCardModal';
import {
  downloadCertificatePng,
  downloadCertificatePdf,
  getCertificateCategoryVariant,
  getVerificationSerial,
} from '../utils/certificatePrint';

interface PublicVerifiedSubmission {
  reference_id: string;
  full_name: string;
  submission_type: string;
  submission_category?: string | null;
  contributed_by?: string | null;
  semester_class?: string | null;
  designation?: string | null;
  institution_name?: string | null;
  title_description?: string | null;
  status: string;
  created_at: string;
  updated_at?: string | null;
}

export default function VerifyCertificatePage() {
  const { refId } = useParams<{ refId: string }>();
  const normalizedRef = (refId || '').trim().toUpperCase();
  const [loading, setLoading] = useState(true);
  const [submission, setSubmission] = useState<PublicVerifiedSubmission | null>(null);
  const [publicCertificatesEnabled, setPublicCertificatesEnabled] = useState(false);
  const [certificatePreparing, setCertificatePreparing] = useState(false);
  const [certificateError, setCertificateError] = useState('');
  const [shareCardOpen, setShareCardOpen] = useState(false);

  useEffect(() => {
    let active = true;
    if (!normalizedRef) {
      setLoading(false);
      return;
    }

    const load = async () => {
      setLoading(true);
      const [statusResult, settingsResult] = await Promise.all([
        supabase.rpc('get_submission_status', { p_ref_id: normalizedRef }),
        supabase
          .from('portal_settings')
          .select('public_certificates_enabled')
          .eq('id', 'sanrachna_2026')
          .order('id', { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);
      if (!active) return;

      const statusData = statusResult.data;
      const entry = Array.isArray(statusData)
        ? statusData[0] as (PublicVerifiedSubmission & { deleted_at?: string | null }) | undefined
        : statusData as (PublicVerifiedSubmission & { deleted_at?: string | null }) | null;
      setSubmission(entry && !entry.deleted_at ? entry : null);
      setPublicCertificatesEnabled(
        typeof settingsResult.data?.public_certificates_enabled === 'boolean'
          ? settingsResult.data.public_certificates_enabled
          : false
      );
      setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [normalizedRef]);

  const eligible =
    submission?.status?.trim().toLowerCase() === 'published';

  const printEntry: SubmissionRow | null = submission
    ? {
        reference_id: submission.reference_id,
        submission_category: submission.submission_category || 'Non-Technical/Non-Scientific content',
        contributed_by: submission.contributed_by || '',
        full_name: submission.full_name,
        email: '',
        parent_name: '',
        semester_class: submission.semester_class || null,
        id_number: '',
        designation: submission.designation || null,
        institution_name: submission.institution_name || '',
        phone: '',
        author_photo_url: '',
        title_description: submission.title_description || submission.submission_type,
        submission_type: submission.submission_type,
        content_file_1_url: '',
        content_file_2_url: null,
        status: submission.status,
        editorial_note: null,
        internal_note: null,
        created_at: submission.created_at,
        updated_at: submission.updated_at || null,
      }
    : null;

  const verificationSerial = printEntry ? getVerificationSerial(printEntry) : '';
  const categoryVariant = printEntry ? getCertificateCategoryVariant(printEntry) : 'Submission';

  return (
    <main
      className="verify-certificate-page"
      style={{
        minHeight: '100dvh',
        background: 'linear-gradient(145deg, #FAF7EF 0%, #F3EBDD 100%)',
        color: '#152238',
        padding: '28px 20px',
        boxSizing: 'border-box',
      }}
    >
      <style>{`
        @media print {
          .verify-certificate-page,
          .verify-certificate-card { display: none !important; }
        }
      `}</style>
      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            color: '#152238',
            textDecoration: 'none',
            fontWeight: 800,
            fontSize: '13px',
            marginBottom: '28px',
          }}
        >
          ← Back to Sanrachna
        </Link>

        <section
          className="verify-certificate-card"
          style={{
            background: 'rgba(255,255,255,0.78)',
            border: '1px solid rgba(30,58,95,0.14)',
            borderRadius: '24px',
            boxShadow: '0 18px 50px rgba(30,58,95,0.10)',
            padding: 'clamp(24px, 6vw, 44px)',
          }}
        >
          {loading ? (
            <div style={{ textAlign: 'center', padding: '34px 0', color: '#64748B' }}>
              Verifying certificate…
            </div>
          ) : eligible && submission && printEntry ? (
            <>
              <div
                style={{
                  display: 'inline-flex',
                  padding: '7px 12px',
                  borderRadius: '999px',
                  background: 'rgba(22,163,74,0.10)',
                  color: '#15803D',
                  border: '1px solid rgba(22,163,74,0.28)',
                  fontSize: '11px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                }}
              >
                ✓ Verified Official Contribution
              </div>
              <div
                style={{
                  display: 'inline-flex',
                  marginLeft: '8px',
                  padding: '7px 12px',
                  borderRadius: '999px',
                  background: 'rgba(212,175,55,0.10)',
                  color: '#7A1628',
                  border: '1px solid rgba(184,134,34,0.32)',
                  fontSize: '11px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                }}
              >
                {categoryVariant}
              </div>
              <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 'clamp(30px, 7vw, 44px)', margin: '18px 0 8px' }}>
                Certificate Verified
              </h1>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginTop: '24px' }}>
                {[
                  ['Reference ID', submission.reference_id],
                  ['Contributor', submission.full_name],
                  ['Department / Year', submission.semester_class || submission.designation || '—'],
                  ['Work Title', submission.title_description || submission.submission_type],
                  ['Category', submission.submission_category || '—'],
                  ['Status', submission.status],
                  ['Publication Date', new Date(submission.updated_at || submission.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })],
                ].map(([label, value]) => (
                  <div key={label} style={{ borderTop: '1px solid rgba(30,58,95,0.12)', paddingTop: '10px' }}>
                    <div style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.10em', color: '#7A1628', textTransform: 'uppercase' }}>{label}</div>
                    <div style={{ marginTop: '4px', fontWeight: 700, lineHeight: 1.45 }}>{value}</div>
                  </div>
                ))}
              </div>
              <div
                style={{
                  marginTop: '16px',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '11px',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                  color: '#8E6A1D',
                }}
              >
                Verification Serial: {verificationSerial}
              </div>
              {publicCertificatesEnabled && (
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '26px' }}>
                  <button
                    type="button"
                    disabled={certificatePreparing}
                    onClick={async () => {
                      if (!printEntry) return;
                      setCertificatePreparing(true);
                      setCertificateError('');
                      try {
                        await downloadCertificatePdf(printEntry);
                      } catch (error) {
                        setCertificateError(
                          error instanceof Error
                            ? `Unable to prepare certificate: ${error.message}`
                            : 'Unable to prepare the E-Certificate.'
                        );
                      } finally {
                        setCertificatePreparing(false);
                      }
                    }}
                    style={{
                      border: 'none',
                      borderRadius: '10px',
                      background: '#7A1628',
                      color: '#fff',
                      padding: '12px 16px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {certificatePreparing
                      ? 'Preparing PDF...'
                      : 'Download Certificate (PDF)'}
                  </button>
                  <button
                    type="button"
                    disabled={certificatePreparing}
                    onClick={async () => {
                      if (!printEntry) return;
                      setCertificatePreparing(true);
                      setCertificateError('');
                      try {
                        await downloadCertificatePng(printEntry);
                      } catch (error) {
                        setCertificateError(
                          error instanceof Error
                            ? `PNG export unavailable: ${error.message}`
                            : 'PNG export is unavailable.'
                        );
                      } finally {
                        setCertificatePreparing(false);
                      }
                    }}
                    style={{
                      border: '1px solid rgba(122,22,40,0.28)',
                      borderRadius: '10px',
                      background: '#fff',
                      color: '#7A1628',
                      padding: '12px 16px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {certificatePreparing ? 'Preparing PNG...' : 'Download PNG'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareCardOpen(true)}
                    style={{
                      border: '1px solid #C8A24A',
                      borderRadius: '10px',
                      background: '#FAF5EB',
                      color: '#5C0F1B',
                      padding: '12px 16px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Download Share Card
                  </button>
                  {submission.status === 'Published' && (
                    <Link
                      to={`/author/${encodeURIComponent(toAuthorSlug(submission.full_name))}`}
                      style={{
                        border: '1px solid rgba(122,22,40,0.28)',
                        borderRadius: '10px',
                        background: '#fff',
                        color: '#5C0F1B',
                        padding: '12px 16px',
                        fontWeight: 800,
                        textDecoration: 'none',
                      }}
                    >
                      Author Archive
                    </Link>
                  )}
                </div>
              )}
              {submission && (
                <PublishedShareCardModal
                  open={shareCardOpen}
                  onClose={() => setShareCardOpen(false)}
                  referenceId={submission.reference_id}
                  contributorName={submission.full_name}
                  workTitle={
                    (submission.title_description || '').split('\n')[0] ||
                    submission.submission_type
                  }
                  category={submission.submission_type}
                  status={submission.status}
                />
              )}
              {certificateError && (
                <div style={{ marginTop: '10px', color: '#B91C1C', fontSize: '12px', fontWeight: 700 }}>
                  {certificateError}
                </div>
              )}
            </>
          ) : (
            <>
              <div
                style={{
                  display: 'inline-flex',
                  padding: '7px 12px',
                  borderRadius: '999px',
                  background: 'rgba(185,28,28,0.08)',
                  color: '#B91C1C',
                  border: '1px solid rgba(185,28,28,0.22)',
                  fontSize: '11px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                }}
              >
                Certificate Not Verified
              </div>
              <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 'clamp(28px, 7vw, 40px)', margin: '18px 0 8px' }}>
                Invalid or Not Issued Yet
              </h1>
              <p style={{ color: '#64748B', lineHeight: 1.7 }}>
                This Reference ID is invalid or the certificate has not been issued yet.
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '20px' }}>
                <Link to="/" style={{ color: '#fff', background: '#7A1628', borderRadius: '10px', padding: '11px 14px', textDecoration: 'none', fontWeight: 800 }}>
                  Return Home
                </Link>
                <Link to="/track" style={{ color: '#7A1628', border: '1px solid rgba(122,22,40,0.25)', borderRadius: '10px', padding: '11px 14px', textDecoration: 'none', fontWeight: 800 }}>
                  Check Submission Status
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
