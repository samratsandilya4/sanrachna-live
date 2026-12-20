import { supabase } from './supabase';
import { compressImage } from '../utils/compressImage';

export type EditionStatus = 'upcoming' | 'current' | 'archived';

export interface MagazineEditionRow {
  id: string;
  edition_number: number;
  slug: string;
  title: string;
  theme_subtitle: string | null;
  release_year: string;
  status: EditionStatus;
  description: string | null;
  cover_image_url: string | null;
  pdf_url: string | null;
  flipbook_url: string | null;
  is_featured: boolean;
  display_order: number;
  created_at?: string;
}

export const FALLBACK_EDITION_ONE: Omit<MagazineEditionRow, 'id' | 'created_at'> = {
  edition_number: 1,
  slug: 'edition-i-the-zero-2026',
  title: 'Edition I — The Zero (शून्य)',
  theme_subtitle: 'Before the first word hits paper, there is silence.',
  release_year: '2026',
  status: 'current',
  description:
    'The inaugural collectors’ edition of संRACHNA at Government Engineering College, Godda — gathering essays, poetry, journalism, photography, and fine art around the theme of The Zero (शून्य).',
  cover_image_url: '/the-zero-poster.jpeg',
  pdf_url: null,
  flipbook_url: null,
  is_featured: true,
  display_order: 1,
};

export function slugifyEdition(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);
}

export function formatEditionBadge(num: number): string {
  return `ED. ${String(Math.max(1, num)).padStart(2, '0')}`;
}

export function getEditionStatusLabel(status: EditionStatus): string {
  if (status === 'upcoming') return 'UPCOMING';
  if (status === 'archived') return 'ARCHIVED';
  return 'CURRENT EDITION';
}

export async function uploadEditionCover(file: File): Promise<string> {
  const compression = await compressImage(file);
  const uploadFile = compression.file;
  const cleanName = uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `editions/${Date.now()}_${cleanName}`;
  const { error } = await supabase.storage
    .from('sanrachna-uploads')
    .upload(path, uploadFile, { upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from('sanrachna-uploads').getPublicUrl(path);
  return data.publicUrl;
}
