import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCheck } from 'lucide-react';

interface PreFlightCheckerCardProps {
  submissionType: string;
  titleDescription: string;
  file1: File | null;
  file2: File | null;
  hasRequiredDetails: boolean;
}

export const PreFlightCheckerCard = React.memo(function PreFlightCheckerCard({
  submissionType,
  titleDescription,
  file1,
  file2,
  hasRequiredDetails,
}: PreFlightCheckerCardProps) {
  const [imageDims, setImageDims] = useState<{ w: number; h: number } | null>(null);

  const primaryImageFile = useMemo(() => {
    if (file1 && file1.type.startsWith('image/')) return file1;
    if (file2 && file2.type.startsWith('image/')) return file2;
    return null;
  }, [file1, file2]);

  useEffect(() => {
    if (!primaryImageFile) {
      setImageDims(null);
      return;
    }
    const url = URL.createObjectURL(primaryImageFile);
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setImageDims({ w: img.naturalWidth, h: img.naturalHeight });
      }
    };
    img.onerror = () => {
      if (active) setImageDims(null);
    };
    img.src = url;
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [primaryImageFile]);

  const wordCount = useMemo(() => {
    const clean = (titleDescription || '').trim();
    return clean ? clean.split(/\s+/).filter(Boolean).length : 0;
  }, [titleDescription]);

  const isPoetry = /poet|shayari|kavita/i.test(submissionType);
  const isVisual = /photo|art|design|calligraph|sketch/i.test(submissionType);

  const wordFeedback = useMemo(() => {
    if (isVisual) return null;
    const [minW, maxW] = isPoetry ? [40, 350] : [700, 900];
    if (wordCount === 0) {
      return {
        tone: 'amber',
        text: `0 words entered in title/description (Target: ${minW}–${maxW} words if pasting text directly).`,
      };
    }
    if (wordCount >= minW && wordCount <= maxW) {
      return {
        tone: 'green',
        text: `${wordCount} words — within ideal ${minW}–${maxW} word range.`,
      };
    }
    return {
      tone: 'amber',
      text: `${wordCount} words (Target: ${minW}–${maxW} words; uploaded .docx/.pdf files are also accepted).`,
    };
  }, [isPoetry, isVisual, wordCount]);

  const imageFeedback = useMemo(() => {
    if (!primaryImageFile || !imageDims) return null;
    const minSide = Math.min(imageDims.w, imageDims.h);
    if (minSide >= 1000) {
      return {
        tone: 'green',
        text: `${imageDims.w}×${imageDims.h}px — Print-Ready High Resolution`,
      };
    }
    return {
      tone: 'amber',
      text: `${imageDims.w}×${imageDims.h}px — Low resolution (<1000px). Avoid WhatsApp-compressed photos for better print quality.`,
    };
  }, [imageDims, primaryImageFile]);

  const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

  return (
    <div className="my-4 p-3.5 rounded-2xl bg-[#FAF5EB] border border-[#DECBB0] space-y-2 text-xs text-[#241715]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#5C0F1B]">
          <FileCheck className="w-4 h-4 text-[#C8A24A]" />
          Pre-Flight Readiness Check
        </span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            hasRequiredDetails && file1
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-100 text-amber-800'
          }`}
        >
          {hasRequiredDetails && file1 ? 'Ready to Submit' : 'Check Required Fields'}
        </span>
      </div>

      {wordFeedback && (
        <div
          className={`flex items-start gap-1.5 text-[11px] font-medium ${
            wordFeedback.tone === 'green' ? 'text-emerald-800' : 'text-amber-800'
          }`}
        >
          {wordFeedback.tone === 'green' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span>{wordFeedback.text}</span>
        </div>
      )}

      {imageFeedback && (
        <div
          className={`flex items-start gap-1.5 text-[11px] font-medium ${
            imageFeedback.tone === 'green' ? 'text-emerald-800' : 'text-amber-800'
          }`}
        >
          {imageFeedback.tone === 'green' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span>{imageFeedback.text}</span>
        </div>
      )}

      {file1 && (
        <div className="text-[11px] text-[#5C4639]">
          <strong>Primary File:</strong> {file1.name} ({file1.type || 'document'},{' '}
          {formatMb(file1.size)})
          {file2 ? ` • Secondary: ${file2.name} (${formatMb(file2.size)})` : ''}
        </div>
      )}
    </div>
  );
});

export default PreFlightCheckerCard;
