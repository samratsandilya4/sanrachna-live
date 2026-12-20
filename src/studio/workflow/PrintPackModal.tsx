import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Download, Loader2, Package, X } from 'lucide-react';
import type { SubmissionRow } from '../types';

interface PrintPackModalProps {
  open: boolean;
  onClose: () => void;
  submissions: SubmissionRow[];
  avgScoreMap: Record<string, { avg: number; count: number }>;
  isBlindViewer?: boolean;
  onAuditExport: (count: number, filterMode: string) => void;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

function getCategoryFolder(category: string): string {
  const c = (category || '').toLowerCase();
  if (/poet|shayari|kavita|poem|verse/.test(c)) return '02_Poetry';
  if (/photo|camera|visual/.test(c)) return '03_Photography';
  if (/art|sketch|paint|calligraph|draw|illustrat|design/.test(c)) return '04_Artwork';
  if (/article|essay|tech|story|literary|prose/.test(c)) return '01_Articles';
  return '05_Other';
}

function sanitizeFileName(raw: string): string {
  return (raw || 'entry')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 50);
}

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

function getExtFromUrl(url: string): string {
  try {
    const clean = url.split('?')[0].split('#')[0];
    const dot = clean.lastIndexOf('.');
    return dot >= 0 ? clean.slice(dot).toLowerCase() : '.bin';
  } catch {
    return '.bin';
  }
}

export const PrintPackModal = React.memo(function PrintPackModal({
  open,
  onClose,
  submissions,
  avgScoreMap,
  isBlindViewer = false,
  onAuditExport,
  onNotify,
}: PrintPackModalProps) {
  const [filterMode, setFilterMode] = useState<'both' | 'Accepted' | 'Published'>('both');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });

  const eligible = useMemo(() => {
    return submissions.filter((s) => {
      const st = (s.status || '').trim();
      if (filterMode === 'both') return st === 'Accepted' || st === 'Published';
      return st === filterMode;
    });
  }, [filterMode, submissions]);

  const handleExportZip = async () => {
    if (eligible.length === 0 || exporting) return;
    setExporting(true);
    setProgress({ current: 0, total: eligible.length });

    try {
      const zip = new JSZip();
      const manifestRows: string[] = [
        [
          'Reference ID',
          'Category',
          'Title',
          'Contributor Name',
          'Branch',
          'Semester',
          'Average Score',
          'Status',
          'File Path',
          'Notes',
        ]
          .map(csvCell)
          .join(','),
      ];

      for (let i = 0; i < eligible.length; i++) {
        const item = eligible[i];
        setProgress({ current: i + 1, total: eligible.length });

        const folder = getCategoryFolder(item.submission_type || item.submission_category);
        const bodyText = (item.edited_content || item.title_description || '').trim();
        const titleLine = bodyText.split('\n')[0]?.trim() || item.submission_type || item.reference_id;
        const safeSlug = sanitizeFileName(titleLine);
        const baseName = `${item.reference_id}_${safeSlug}`;

        const author = isBlindViewer ? 'Anonymous Contributor' : item.full_name;
        const branch = isBlindViewer ? 'Masked' : item.designation || item.contributed_by || '';
        const semester = isBlindViewer ? '' : item.semester_class || '';
        const key = item.id || item.reference_id;
        const scoreInfo = avgScoreMap[key] || avgScoreMap[item.reference_id];
        const avgStr = scoreInfo ? `${scoreInfo.avg.toFixed(1)} (${scoreInfo.count})` : 'Unscored';

        // 1. Add UTF-8 .txt
        const txtPath = `${folder}/${baseName}.txt`;
        const txtContent = [
          `Reference ID: ${item.reference_id}`,
          `Category: ${item.submission_type || item.submission_category}`,
          `Title: ${titleLine}`,
          `Author: ${author}`,
          `Branch / Role: ${branch}`,
          `Semester: ${semester}`,
          `Average Score: ${avgStr}`,
          `Status: ${item.status}`,
          '==================================================',
          '',
          bodyText,
        ].join('\n');
        zip.file(txtPath, txtContent);

        // 2. Fetch & bundle attachment if present
        const attachmentUrl = item.edited_file_url || item.content_file_1_url;
        let bundledPaths = txtPath;
        let note = '';

        if (attachmentUrl) {
          try {
            const resp = await fetch(attachmentUrl, { mode: 'cors' });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const blob = await resp.blob();
            const ext = getExtFromUrl(attachmentUrl);
            const assetPath = `${folder}/${baseName}${ext}`;
            zip.file(assetPath, blob);
            bundledPaths = `${txtPath}; ${assetPath}`;
          } catch {
            note = `Attachment skipped (CORS/fetch blocked): ${attachmentUrl}`;
          }
        }

        manifestRows.push(
          [
            item.reference_id,
            item.submission_type || item.submission_category,
            titleLine,
            author,
            branch,
            semester,
            avgStr,
            item.status,
            bundledPaths,
            note,
          ]
            .map(csvCell)
            .join(',')
        );
      }

      zip.file('sanrachna-print-manifest.csv', '\uFEFF' + manifestRows.join('\n'));
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const dateStr = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sanrachna-print-pack-${dateStr}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      onAuditExport(eligible.length, filterMode);
      onNotify('success', `Exported Print Pack (${eligible.length} works) as ZIP.`);
      onClose();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Print Pack export failed.');
    } finally {
      setExporting(false);
    }
  };

  if (!open) return null;

  const pct =
    progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-[9200] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export Print-Ready Pack"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#FFFDF9] border border-[#DECBB0] shadow-2xl p-5 space-y-4 text-[#241715]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E6DAC6] pb-3">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-[#5C0F1B]" />
            <div>
              <h3 className="text-sm font-bold text-[#5C0F1B]">
                1-Click Print-Ready Export Pack
              </h3>
              <p className="text-[11px] text-[#7A5E4D]">
                Category folders + UTF-8 manuscripts + manifest CSV
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#7A5E4D] hover:text-[#5C0F1B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase text-[#5C0F1B]">
            Include Statuses
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['both', 'Accepted + Published'],
                ['Accepted', 'Accepted Only'],
                ['Published', 'Published Only'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilterMode(val)}
                className={`py-2 px-2 rounded-xl text-[11px] font-bold border ${
                  filterMode === val
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#E6DAC6] text-xs">
          <strong>{eligible.length}</strong> eligible{' '}
          {eligible.length === 1 ? 'submission' : 'submissions'} will be bundled into{' '}
          <code className="font-mono">01_Articles/</code>,{' '}
          <code className="font-mono">02_Poetry/</code>,{' '}
          <code className="font-mono">03_Photography/</code>, and{' '}
          <code className="font-mono">04_Artwork/</code>.
        </div>

        {exporting && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-semibold text-[#5C0F1B]">
              <span>
                Bundling {progress.current} / {progress.total} works...
              </span>
              <span>{pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#EFE4D2] overflow-hidden">
              <div
                className="h-full bg-[#5C0F1B] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            className="px-4 py-2 rounded-xl border border-[#DECBB0] bg-white text-xs font-semibold text-[#5C0F1B]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleExportZip()}
            disabled={exporting || eligible.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14] disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Export Print Pack (.zip)
          </button>
        </div>
      </div>
    </div>
  );
});

export default PrintPackModal;
