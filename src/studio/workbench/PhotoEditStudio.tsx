import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FlipHorizontal2,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  RotateCw,
  Save,
  Sliders,
  Sparkles,
  Sun,
  Moon,
  ZoomIn,
  ZoomOut,
  Maximize2,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

export interface PhotoFilterState {
  preset: string;
  brightness: number; // 50-150
  contrast: number; // 50-150
  saturation: number; // 0-180
  warmth: number; // 0-60 (sepia %)
  fade: number; // 0-40 (exposure/soft fade)
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
}

const DEFAULT_FILTERS: PhotoFilterState = {
  preset: 'Original',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  fade: 0,
  rotation: 0,
  flipH: false,
};

const PRESETS: Array<{ name: string; values: Partial<PhotoFilterState> }> = [
  { name: 'Original', values: { brightness: 100, contrast: 100, saturation: 100, warmth: 0, fade: 0 } },
  { name: 'Editorial Crisp', values: { brightness: 104, contrast: 116, saturation: 108, warmth: 4, fade: 0 } },
  { name: 'Warm Print', values: { brightness: 103, contrast: 106, saturation: 102, warmth: 24, fade: 6 } },
  { name: 'B&W Classic', values: { brightness: 102, contrast: 122, saturation: 0, warmth: 0, fade: 4 } },
  { name: 'High Contrast', values: { brightness: 100, contrast: 136, saturation: 114, warmth: 0, fade: 0 } },
  { name: 'Soft Matte', values: { brightness: 106, contrast: 92, saturation: 94, warmth: 12, fade: 18 } },
];

interface PhotoEditStudioProps {
  referenceId: string;
  originalUrl: string;
  editedFileUrl?: string | null;
  editorialEditsMeta?: Record<string, unknown> | null;
  canSave: boolean;
  onSaveEditedImage: (patch: {
    edited_file_url: string;
    editorial_edits_meta: Record<string, unknown>;
  }) => Promise<boolean>;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

function parseMetaFilters(meta?: Record<string, unknown> | null): PhotoFilterState {
  if (!meta || typeof meta !== 'object') return DEFAULT_FILTERS;
  const raw = (meta.photo_filters as Record<string, unknown> | undefined) || meta;
  const num = (key: keyof PhotoFilterState, fallback: number, min: number, max: number) => {
    const val = Number(raw[key]);
    return Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;
  };
  const rot = Number(raw.rotation);
  const rotation: 0 | 90 | 180 | 270 =
    rot === 90 || rot === 180 || rot === 270 ? rot : 0;
  return {
    preset: typeof raw.preset === 'string' && raw.preset ? raw.preset : 'Original',
    brightness: num('brightness', 100, 50, 150),
    contrast: num('contrast', 100, 50, 150),
    saturation: num('saturation', 100, 0, 180),
    warmth: num('warmth', 0, 0, 60),
    fade: num('fade', 0, 0, 40),
    rotation,
    flipH: Boolean(raw.flipH),
  };
}

function buildCssFilter(f: PhotoFilterState): string {
  const effectiveBrightness = Math.round(f.brightness + f.fade * 0.25);
  const effectiveContrast = Math.round(f.contrast - f.fade * 0.35);
  return `brightness(${effectiveBrightness}%) contrast(${effectiveContrast}%) saturate(${f.saturation}%) sepia(${f.warmth}%)`;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export const PhotoEditStudio = React.memo(function PhotoEditStudio({
  referenceId,
  originalUrl,
  editedFileUrl,
  editorialEditsMeta,
  canSave,
  onSaveEditedImage,
  onNotify,
}: PhotoEditStudioProps) {
  const [filters, setFilters] = useState<PhotoFilterState>(() => parseMetaFilters(editorialEditsMeta));
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [darkroom, setDarkroom] = useState<boolean>(true);
  const [compareOriginal, setCompareOriginal] = useState<boolean>(false);
  const [activeSource, setActiveSource] = useState<'original' | 'saved_edit'>(
    editedFileUrl ? 'saved_edit' : 'original'
  );
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);
  const [busyAction, setBusyAction] = useState<'download' | 'save' | null>(null);

  useEffect(() => {
    setFilters(parseMetaFilters(editorialEditsMeta));
    setZoom('fit');
    setCompareOriginal(false);
    setActiveSource(editedFileUrl ? 'saved_edit' : 'original');
    setDimensions(null);
  }, [referenceId, originalUrl, editedFileUrl, editorialEditsMeta]);

  const displayedUrl =
    activeSource === 'saved_edit' && editedFileUrl ? editedFileUrl : originalUrl;

  const isSavedViewWithoutExtraFilters =
    activeSource === 'saved_edit' && Boolean(editedFileUrl);

  const cssFilter = useMemo(() => {
    if (compareOriginal || isSavedViewWithoutExtraFilters) return 'none';
    return buildCssFilter(filters);
  }, [compareOriginal, filters, isSavedViewWithoutExtraFilters]);

  const printReadiness = useMemo(() => {
    if (!dimensions) return null;
    const { w, h } = dimensions;
    const minSide = Math.min(w, h);
    const maxSide = Math.max(w, h);
    const divisor = gcd(w, h);
    const ratio = `${Math.round(w / divisor)}:${Math.round(h / divisor)}`;
    if (maxSide >= 1800 && minSide >= 1000) {
      return {
        label: 'Print Ready (High-Res)',
        tone: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        ratio,
        lowRes: false,
      };
    }
    if (minSide >= 1000) {
      return {
        label: 'Medium Res',
        tone: 'bg-amber-50 text-amber-800 border-amber-200',
        ratio,
        lowRes: false,
      };
    }
    return {
      label: 'Low Res Warning (<1000px)',
      tone: 'bg-rose-50 text-rose-800 border-rose-200',
      ratio,
      lowRes: true,
    };
  }, [dimensions]);

  const renderEditedBlob = useCallback(async (): Promise<Blob> => {
    const response = await fetch(originalUrl, { mode: 'cors' });
    if (!response.ok) {
      throw new Error(`Could not fetch source image (${response.status})`);
    }
    const sourceBlob = await response.blob();
    const objectUrl = URL.createObjectURL(sourceBlob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decoding failed'));
        el.src = objectUrl;
      });

      const rad = (filters.rotation * Math.PI) / 180;
      const swap = filters.rotation === 90 || filters.rotation === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swap ? img.naturalHeight : img.naturalWidth;
      canvas.height = swap ? img.naturalWidth : img.naturalHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(rad);
      ctx.scale(filters.flipH ? -1 : 1, 1);
      ctx.filter = buildCssFilter(filters);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      ctx.restore();

      const outBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
      );
      if (!outBlob) throw new Error('Failed to encode edited JPEG');
      return outBlob;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }, [filters, originalUrl]);

  const handleDownloadEdited = useCallback(async () => {
    setBusyAction('download');
    try {
      const blob = await renderEditedBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${referenceId}-edited.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify('success', `Downloaded edited copy for ${referenceId}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to render edited copy.');
    } finally {
      setBusyAction(null);
    }
  }, [onNotify, referenceId, renderEditedBlob]);

  const handleSaveToSubmission = useCallback(async () => {
    if (!canSave) return;
    setBusyAction('save');
    try {
      const blob = await renderEditedBlob();
      const safeRef = referenceId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filePath = `edited-submissions/${safeRef}-${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('sanrachna-uploads')
        .upload(filePath, blob, {
          contentType: 'image/jpeg',
          upsert: true,
        });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('sanrachna-uploads')
        .getPublicUrl(filePath);
      const publicUrl = urlData.publicUrl;

      const ok = await onSaveEditedImage({
        edited_file_url: publicUrl,
        editorial_edits_meta: {
          photo_filters: filters,
          saved_at: new Date().toISOString(),
        },
      });
      if (ok) {
        setActiveSource('saved_edit');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save edited image.');
    } finally {
      setBusyAction(null);
    }
  }, [canSave, filters, onNotify, onSaveEditedImage, referenceId, renderEditedBlob]);

  const applyPreset = (name: string, values: Partial<PhotoFilterState>) => {
    setActiveSource('original');
    setFilters((prev) => ({
      ...prev,
      ...values,
      preset: name,
    }));
  };

  const updateSlider = (key: keyof PhotoFilterState, value: number) => {
    setActiveSource('original');
    setFilters((prev) => ({
      ...prev,
      preset: 'Custom',
      [key]: value,
    }));
  };

  const resetFilters = () => {
    setActiveSource('original');
    setFilters(DEFAULT_FILTERS);
  };

  const rotateLeft = () => {
    setActiveSource('original');
    setFilters((p) => ({ ...p, rotation: ((p.rotation + 270) % 360) as 0 | 90 | 180 | 270 }));
  };

  const rotateRight = () => {
    setActiveSource('original');
    setFilters((p) => ({ ...p, rotation: ((p.rotation + 90) % 360) as 0 | 90 | 180 | 270 }));
  };

  const toggleFlip = () => {
    setActiveSource('original');
    setFilters((p) => ({ ...p, flipH: !p.flipH }));
  };

  const transformCss =
    compareOriginal || isSavedViewWithoutExtraFilters
      ? 'none'
      : `rotate(${filters.rotation}deg) scaleX(${filters.flipH ? -1 : 1})`;

  return (
    <div className="flex flex-col h-full bg-[#FFFDF9] rounded-2xl border border-[#E6DAC6] overflow-hidden">
      {/* Top Viewer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#FAF5EB] border-b border-[#E6DAC6]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => (z === 'fit' ? 100 : Math.max(50, z - 25)))}
            className="p-1.5 rounded-lg border border-[#DECBB0] bg-white text-[#5C0F1B] hover:bg-[#F5EFE4]"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono font-semibold text-[#5C0F1B] min-w-[44px] text-center">
            {zoom === 'fit' ? 'FIT' : `${zoom}%`}
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => (z === 'fit' ? 125 : Math.min(300, z + 25)))}
            className="p-1.5 rounded-lg border border-[#DECBB0] bg-white text-[#5C0F1B] hover:bg-[#F5EFE4]"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom('fit')}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
              zoom === 'fit'
                ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
            }`}
          >
            <Maximize2 className="w-3 h-3 inline mr-1" />
            Fit
          </button>

          <span className="h-4 w-px bg-[#DECBB0] mx-1" />

          <button
            type="button"
            onClick={rotateLeft}
            className="p-1.5 rounded-lg border border-[#DECBB0] bg-white text-[#5C0F1B] hover:bg-[#F5EFE4]"
            title="Rotate 90° Left"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={rotateRight}
            className="p-1.5 rounded-lg border border-[#DECBB0] bg-white text-[#5C0F1B] hover:bg-[#F5EFE4]"
            title="Rotate 90° Right"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleFlip}
            className={`p-1.5 rounded-lg border ${
              filters.flipH
                ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
            }`}
            title="Flip Horizontal"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-[#DECBB0] mx-1" />

          <button
            type="button"
            onClick={() => setDarkroom((d) => !d)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DECBB0] bg-white text-[#5C0F1B] text-[11px] font-semibold hover:bg-[#F5EFE4]"
            title="Toggle Darkroom / Ivory Canvas"
          >
            {darkroom ? <Sun className="w-3.5 h-3.5 text-[#C8A24A]" /> : <Moon className="w-3.5 h-3.5" />}
            {darkroom ? 'Ivory' : 'Darkroom'}
          </button>

          <button
            type="button"
            onMouseDown={() => setCompareOriginal(true)}
            onMouseUp={() => setCompareOriginal(false)}
            onMouseLeave={() => setCompareOriginal(false)}
            onClick={() => setCompareOriginal((c) => !c)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
              compareOriginal
                ? 'bg-[#C8A24A] text-[#2A090F] border-[#B48C33]'
                : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
            }`}
            title="Hold or click to compare Original vs Edited"
          >
            <Eye className="w-3.5 h-3.5" />
            {compareOriginal ? 'Showing Original' : 'Compare Original'}
          </button>
        </div>

        {/* Source Switcher + Print Readiness */}
        <div className="flex flex-wrap items-center gap-2">
          {editedFileUrl && (
            <div className="inline-flex rounded-lg border border-[#DECBB0] bg-white p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setActiveSource('original')}
                className={`px-2 py-0.5 rounded-md ${
                  activeSource === 'original' ? 'bg-[#5C0F1B] text-white' : 'text-[#6B5648]'
                }`}
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setActiveSource('saved_edit')}
                className={`px-2 py-0.5 rounded-md ${
                  activeSource === 'saved_edit' ? 'bg-[#5C0F1B] text-white' : 'text-[#6B5648]'
                }`}
              >
                Saved Print Edit
              </button>
            </div>
          )}

          {dimensions && printReadiness && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${printReadiness.tone}`}
            >
              {printReadiness.lowRes ? (
                <AlertTriangle className="w-3 h-3" />
              ) : (
                <CheckCircle2 className="w-3 h-3" />
              )}
              {dimensions.w}×{dimensions.h}px ({printReadiness.ratio}) • {printReadiness.label}
            </span>
          )}
        </div>
      </div>

      {/* Main Image Stage */}
      <div
        className="relative flex-1 min-h-[300px] overflow-auto flex items-center justify-center p-4 transition-colors"
        style={{ backgroundColor: darkroom ? '#141210' : '#F7F2E8' }}
      >
        {compareOriginal && (
          <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full bg-black/70 text-[#F4D993] text-[10px] font-bold uppercase tracking-wider">
            Original Unedited
          </div>
        )}
        <img
          src={compareOriginal ? originalUrl : displayedUrl}
          alt={`Submission ${referenceId}`}
          crossOrigin="anonymous"
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
            }
          }}
          className="rounded shadow-lg transition-all duration-150 select-none"
          style={{
            maxWidth: zoom === 'fit' ? '100%' : 'none',
            maxHeight: zoom === 'fit' ? '100%' : 'none',
            width: zoom === 'fit' ? 'auto' : `${zoom}%`,
            height: 'auto',
            objectFit: 'contain',
            filter: cssFilter,
            transform: transformCss,
          }}
        />
      </div>

      {/* Editorial Filter Controls */}
      <div className="p-4 bg-[#FAF5EB] border-t border-[#E6DAC6] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5C0F1B]">
            <Sparkles className="w-3.5 h-3.5 text-[#C8A24A]" />
            Editorial Presets (Non-Destructive)
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="text-[11px] font-semibold text-[#7A5E4D] hover:text-[#5C0F1B] underline"
          >
            Reset Filters
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => {
            const active = filters.preset === p.name && activeSource === 'original';
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => applyPreset(p.name, p.values)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  active
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-white text-[#5C0F1B] border-[#DECBB0] hover:border-[#C8A24A]'
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
          <label className="block text-[11px] font-semibold text-[#5C4639]">
            <span className="flex justify-between">
              <span>Brightness</span>
              <span className="font-mono">{filters.brightness}%</span>
            </span>
            <input
              type="range"
              min={50}
              max={150}
              value={filters.brightness}
              onChange={(e) => updateSlider('brightness', Number(e.target.value))}
              className="w-full accent-[#5C0F1B] mt-1"
            />
          </label>
          <label className="block text-[11px] font-semibold text-[#5C4639]">
            <span className="flex justify-between">
              <span>Contrast</span>
              <span className="font-mono">{filters.contrast}%</span>
            </span>
            <input
              type="range"
              min={50}
              max={150}
              value={filters.contrast}
              onChange={(e) => updateSlider('contrast', Number(e.target.value))}
              className="w-full accent-[#5C0F1B] mt-1"
            />
          </label>
          <label className="block text-[11px] font-semibold text-[#5C4639]">
            <span className="flex justify-between">
              <span>Saturation</span>
              <span className="font-mono">{filters.saturation}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={180}
              value={filters.saturation}
              onChange={(e) => updateSlider('saturation', Number(e.target.value))}
              className="w-full accent-[#5C0F1B] mt-1"
            />
          </label>
          <label className="block text-[11px] font-semibold text-[#5C4639]">
            <span className="flex justify-between">
              <span>Warmth</span>
              <span className="font-mono">{filters.warmth}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={60}
              value={filters.warmth}
              onChange={(e) => updateSlider('warmth', Number(e.target.value))}
              className="w-full accent-[#5C0F1B] mt-1"
            />
          </label>
          <label className="block text-[11px] font-semibold text-[#5C4639]">
            <span className="flex justify-between">
              <span>Fade / Soft</span>
              <span className="font-mono">{filters.fade}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={40}
              value={filters.fade}
              onChange={(e) => updateSlider('fade', Number(e.target.value))}
              className="w-full accent-[#5C0F1B] mt-1"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6DAC6]">
          <span className="text-[11px] text-[#7A5E4D] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#C8A24A]" />
            Original contributor file stays untouched in archive.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DECBB0] bg-white text-[#5C0F1B] text-xs font-semibold hover:bg-[#F5EFE4]"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Open Original
            </a>
            <button
              type="button"
              onClick={handleDownloadEdited}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C8A24A] bg-white text-[#5C0F1B] text-xs font-semibold hover:bg-[#FAF5EB] disabled:opacity-60"
            >
              {busyAction === 'download' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Download Edited Copy
            </button>
            {canSave && (
              <button
                type="button"
                onClick={handleSaveToSubmission}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-semibold hover:bg-[#470B14] disabled:opacity-60"
              >
                {busyAction === 'save' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save Edited to Submission
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
