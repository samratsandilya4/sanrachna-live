import { memo, useRef, useState } from 'react';
import { ExternalLink, FileText, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { compressImage } from '../../utils/compressImage';
import { isSafeExternalResourceUrl } from '../../lib/utils';

export type StudioMediaKind = 'image' | 'pdf';
export type StudioMediaPreviewShape = 'circle' | 'cover' | 'banner';

export interface StudioMediaUploadProps {
  kind: StudioMediaKind;
  label: string;
  badge?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  bucket?: string;
  folder: string;
  filePrefix?: string;
  previewShape?: StudioMediaPreviewShape;
  placeholder?: string;
  hint?: string;
  disabled?: boolean;
  canUpload?: boolean;
  onNotify?: (title: string, message: string, tone: 'emerald' | 'maroon' | 'gold') => void;
  onUploaded?: (info: {
    publicUrl: string;
    path: string;
    fileName: string;
    sizeBytes: number;
    kind: StudioMediaKind;
  }) => void;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB standard Supabase upload limit
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB`;
}

function sanitizeSegment(raw: string, fallback: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return clean || fallback;
}

function getFileLabelFromUrl(url: string): string {
  if (!url) return '';
  try {
    const clean = url.split('?')[0].split('#')[0];
    const parts = clean.split('/');
    return decodeURIComponent(parts[parts.length - 1] || 'document.pdf');
  } catch {
    return 'document.pdf';
  }
}

const StudioMediaUpload = memo(function StudioMediaUpload({
  kind,
  label,
  badge,
  value,
  onChange,
  bucket,
  folder,
  filePrefix,
  previewShape = kind === 'image' ? 'cover' : 'banner',
  placeholder,
  hint,
  disabled = false,
  canUpload = true,
  onNotify,
  onUploaded,
}: StudioMediaUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [localError, setLocalError] = useState('');
  const [previewBroken, setPreviewBroken] = useState(false);

  const resolvedBucket = bucket || (kind === 'pdf' ? 'edition-pdfs' : 'sanrachna-uploads');
  const safeValue = value.trim();
  const hasValidPreview = safeValue.length > 0 && isSafeExternalResourceUrl(safeValue);

  const notify = (title: string, message: string, tone: 'emerald' | 'maroon' | 'gold') => {
    onNotify?.(title, message, tone);
    if (tone === 'maroon') setLocalError(message);
    else setLocalError('');
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file || !canUpload || disabled) return;
    setLocalError('');
    setPreviewBroken(false);

    if (kind === 'image') {
      const isAllowedImage =
        ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase()) ||
        /\.(jpe?g|png|webp)$/i.test(file.name);
      if (!isAllowedImage) {
        notify('Invalid Image Type', 'Please upload a JPG, PNG, or WebP image.', 'maroon');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        notify(
          'Image Too Large',
          `Selected image is ${formatMb(file.size)}. Please choose an image under 10 MB.`,
          'maroon'
        );
        return;
      }
    } else {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (!isPdf) {
        notify('Invalid PDF File', 'Please select a valid .pdf file.', 'maroon');
        return;
      }
      if (file.size > MAX_PDF_BYTES) {
        notify(
          'PDF Exceeds 50 MB Limit',
          `This PDF is ${formatMb(file.size)}, which exceeds Supabase’s 50 MB standard limit. Compress it or paste an external URL below.`,
          'maroon'
        );
        return;
      }
    }

    setUploading(true);
    setStatusText(`Uploading ${file.name} (${formatMb(file.size)})…`);

    try {
      let uploadFile: File = file;
      let contentType = kind === 'pdf' ? 'application/pdf' : file.type || 'image/jpeg';

      if (kind === 'image') {
        try {
          const compression = await compressImage(file);
          if (compression?.file && compression.file.size > 0) {
            uploadFile = compression.file;
            contentType = uploadFile.type || file.type || 'image/jpeg';
          }
        } catch {
          // Gracefully fall back to the original file if compression isn't needed or fails.
          uploadFile = file;
        }
      }

      const ext =
        kind === 'pdf'
          ? 'pdf'
          : (uploadFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const safeFolder = sanitizeSegment(folder, kind === 'pdf' ? 'editions' : 'media');
      const baseName = sanitizeSegment(
        filePrefix || uploadFile.name.replace(/\.[^.]+$/, ''),
        kind === 'pdf' ? 'document' : 'image'
      );
      const path = `${safeFolder}/${baseName}-${Date.now()}.${ext}`;

      const { error } = await supabase.storage
        .from(resolvedBucket)
        .upload(path, uploadFile, {
          contentType,
          upsert: true,
        });

      if (error) throw error;

      const { data } = supabase.storage.from(resolvedBucket).getPublicUrl(path);
      const publicUrl = data.publicUrl;
      onChange(publicUrl);
      setPreviewBroken(false);

      const finalSizeLabel = formatMb(uploadFile.size);
      notify(
        kind === 'pdf' ? 'PDF Uploaded' : 'Image Uploaded',
        `${file.name} (${finalSizeLabel}) uploaded successfully.${hint ? ` ${hint}` : ''}`,
        'emerald'
      );
      onUploaded?.({
        publicUrl,
        path,
        fileName: file.name,
        sizeBytes: uploadFile.size,
        kind,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `Upload failed for bucket "${resolvedBucket}".`;
      notify('Upload Failed', msg, 'maroon');
    } finally {
      setUploading(false);
      setStatusText('');
    }
  };

  const previewDimensions =
    previewShape === 'circle'
      ? { width: '58px', height: '58px', borderRadius: '50%' }
      : previewShape === 'banner'
        ? { width: '96px', height: '54px', borderRadius: '8px' }
        : { width: '52px', height: '68px', borderRadius: '8px' };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '10px 12px',
        borderRadius: '12px',
        border: '1px solid var(--sx-border)',
        background: 'var(--sx-panel-solid)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            {label}
          </span>
          {badge && (
            <span
              style={{
                fontSize: '9.5px',
                fontWeight: 700,
                padding: '1px 7px',
                borderRadius: '999px',
                border: '1px solid var(--sx-border)',
                color: 'var(--sx-muted)',
              }}
            >
              {badge}
            </span>
          )}
        </div>

        {canUpload && (
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="sx2-btn-ghost"
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                fontSize: '11.5px',
                cursor: disabled || uploading ? 'wait' : 'pointer',
              }}
            >
              {uploading ? (
                <Loader2 size={13} className="st-spin" />
              ) : kind === 'pdf' ? (
                <FileText size={13} />
              ) : (
                <Upload size={13} />
              )}
              <span>
                {uploading
                  ? 'Uploading…'
                  : safeValue
                    ? kind === 'pdf'
                      ? 'Replace PDF'
                      : 'Replace Image'
                    : kind === 'pdf'
                      ? 'Upload PDF'
                      : 'Upload Image'}
              </span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              hidden
              disabled={disabled || uploading}
              accept={kind === 'pdf' ? 'application/pdf,.pdf' : 'image/jpeg,image/png,image/webp'}
              onChange={(event) => {
                void handleFileSelected(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
            />

            {hasValidPreview && (
              <a
                href={safeValue}
                target="_blank"
                rel="noreferrer"
                className="sx2-btn-ghost"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 9px',
                  fontSize: '11.5px',
                }}
              >
                <span>{kind === 'pdf' ? 'Preview PDF' : 'Open'}</span>
                <ExternalLink size={11} />
              </a>
            )}

            {safeValue && !disabled && (
              <button
                type="button"
                className="sx2-btn-ghost"
                aria-label={`Clear ${label}`}
                onClick={() => {
                  onChange('');
                  setLocalError('');
                  setPreviewBroken(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '5px 8px',
                  fontSize: '11.5px',
                  color: '#B91C1C',
                }}
              >
                <X size={12} />
                <span>Clear</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Preview + URL Fallback Row */}
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        {kind === 'image' && (
          <div
            style={{
              ...previewDimensions,
              flexShrink: 0,
              border: '1.5px solid #C8A24A',
              background: '#F5EFE4',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {hasValidPreview && !previewBroken ? (
              <img
                src={safeValue}
                alt={`${label} preview`}
                onError={() => setPreviewBroken(true)}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <ImageIcon size={18} style={{ color: '#9A7428', opacity: 0.75 }} />
            )}
          </div>
        )}

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <input
            type="text"
            inputMode="url"
            className="sx2-input"
            style={{ width: '100%', boxSizing: 'border-box' }}
            disabled={disabled || uploading}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setPreviewBroken(false);
            }}
            placeholder={
              placeholder ||
              (kind === 'pdf'
                ? 'Paste PDF URL or upload a .pdf file (max 50 MB)'
                : 'Paste image URL or upload JPG / PNG / WebP (max 10 MB)')
            }
          />
          {kind === 'pdf' && hasValidPreview && !uploading && (
            <div className="sx2-muted" style={{ fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Attached: <strong style={{ color: 'var(--sx-text)' }}>{getFileLabelFromUrl(safeValue)}</strong>
            </div>
          )}
          {uploading && statusText && (
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#9A7428' }}>
              {statusText}
            </div>
          )}
          {!uploading && localError && (
            <div role="alert" style={{ fontSize: '11px', fontWeight: 700, color: '#B91C1C' }}>
              {localError}
            </div>
          )}
          {!uploading && !localError && hint && (
            <div className="sx2-muted" style={{ fontSize: '10.5px' }}>
              {hint}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default StudioMediaUpload;
