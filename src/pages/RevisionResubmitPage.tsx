import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, FileText, Loader2, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { compressImage } from '../utils/compressImage';

interface RevisionInfo {
  reference_id: string;
  submission_type: string;
  title_description: string;
  content_file_1_url: string;
  editorial_note: string | null;
  revision_count: number;
}

export default function RevisionResubmitPage() {
  const { refId = '' } = useParams<{ refId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState<RevisionInfo | null>(null);
  const [revisedText, setRevisedText] = useState('');
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!refId || !token) {
        setError('Invalid revision link. Reference ID or token is missing.');
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(
          `/api/submit-revision?ref=${encodeURIComponent(refId)}&token=${encodeURIComponent(token)}`
        );
        const data = (await res.json()) as RevisionInfo & { error?: string };
        if (!res.ok) throw new Error(data.error || 'Revision link is invalid or expired.');
        if (active) {
          setInfo(data);
          setRevisedText(data.title_description || '');
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to verify revision link.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [refId, token]);

  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!info || !revisedText.trim() || submitting) return;
    setSubmitting(true);
    setError('');

    try {
      let uploadedFileUrl: string | null = null;
      if (replacementFile) {
        let fileToUpload: File | Blob = replacementFile;
        if (replacementFile.type.startsWith('image/')) {
          const compressed = await compressImage(replacementFile);
          fileToUpload = compressed.file;
        }
        const safeRef = info.reference_id.replace(/[^a-zA-Z0-9_-]/g, '_');
        const ext = replacementFile.name.split('.').pop() || 'bin';
        const path = `revisions/${safeRef}-v${info.revision_count + 2}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('sanrachna-uploads')
          .upload(path, fileToUpload, {
            contentType: replacementFile.type || 'application/octet-stream',
            upsert: true,
          });
        if (upErr) throw upErr;
        const { data: urlData } = supabase.storage.from('sanrachna-uploads').getPublicUrl(path);
        uploadedFileUrl = urlData.publicUrl;
      }

      const res = await fetch('/api/submit-revision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ref: info.reference_id,
          token,
          title_description: revisedText.trim(),
          content_file_1_url: uploadedFileUrl,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to submit revision.');
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit revision.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5EFE4] text-[#241715] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-3xl bg-[#FFFDF9] border border-[#DECBB0] shadow-xl p-6 sm:p-8 space-y-5">
        <div className="border-b border-[#E6DAC6] pb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#9A7428]">
              संRACHNA • GEC GODDA
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#5C0F1B]">
              Submit Revised Manuscript
            </h1>
          </div>
          {refId && (
            <span className="font-mono text-xs font-bold px-3 py-1 rounded-full bg-[#5C0F1B] text-[#F4D993]">
              {refId}
            </span>
          )}
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center gap-2 text-sm text-[#6B5648]">
            <Loader2 className="w-6 h-6 animate-spin text-[#5C0F1B]" />
            <span>Verifying your secure revision link...</span>
          </div>
        ) : submitted ? (
          <div className="py-8 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
            <h2 className="text-xl font-bold text-[#5C0F1B]">Revision Submitted!</h2>
            <p className="text-sm text-[#4A372F] max-w-md mx-auto">
              Your revised draft for <strong>{refId}</strong> has been archived as the latest
              version and moved back to <strong>Under Review</strong>.
            </p>
            <Link
              to={`/track/${encodeURIComponent(refId)}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#5C0F1B] text-white text-sm font-bold"
            >
              Track Submission Status
            </Link>
          </div>
        ) : error ? (
          <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-4 h-4" />
              Revision Link Unavailable
            </div>
            <p className="text-xs leading-relaxed">{error}</p>
            <Link
              to="/track"
              className="inline-block text-xs font-bold underline text-[#5C0F1B]"
            >
              Go to Submission Tracker
            </Link>
          </div>
        ) : info ? (
          <form onSubmit={handleSubmitRevision} className="space-y-4">
            {info.editorial_note && (
              <div className="p-4 rounded-2xl bg-[#FAF5EB] border border-[#C8A24A]/60 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9A7428]">
                  Editorial Feedback Note
                </div>
                <p className="text-xs sm:text-sm text-[#241715] whitespace-pre-wrap leading-relaxed">
                  {info.editorial_note}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#5C0F1B]">
                Revised Title &amp; Content ({info.submission_type})
              </label>
              <textarea
                rows={8}
                required
                value={revisedText}
                onChange={(e) => setRevisedText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DECBB0] bg-white text-sm leading-relaxed focus:outline-none focus:border-[#5C0F1B]"
                style={{ fontFamily: "'Noto Serif Devanagari', Georgia, serif" }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#5C0F1B]">
                Replace Attachment (Optional)
              </label>
              <label className="flex items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-[#C8A24A] bg-[#FAF5EB]/50 cursor-pointer hover:bg-[#FAF5EB] text-xs font-semibold text-[#5C0F1B]">
                <Upload className="w-4 h-4" />
                <span>
                  {replacementFile
                    ? `Selected: ${replacementFile.name}`
                    : 'Upload revised .docx, .pdf, or high-res image'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setReplacementFile(e.target.files?.[0] || null)}
                />
              </label>
              {info.content_file_1_url && !replacementFile && (
                <div className="text-[11px] text-[#7A5E4D] flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" />
                  Current file will be preserved if no replacement is uploaded.
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !revisedText.trim()}
              className="w-full py-3 rounded-xl bg-[#5C0F1B] text-white text-sm font-bold hover:bg-[#470B14] disabled:opacity-50"
            >
              {submitting ? 'Submitting Revision...' : 'Submit Revised Version (v2)'}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
