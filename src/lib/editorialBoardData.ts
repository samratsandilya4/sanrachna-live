import { supabase } from './supabase';
import { compressImage } from '../utils/compressImage';

export interface EditorialBoardMemberRow {
  id: string;
  name: string;
  role: string;
  section_group: string;
  department: string | null;
  batch_year: string | null;
  bio: string | null;
  photo_url: string | null;
  linkedin_url: string | null;
  display_order: number;
  is_active: boolean;
  created_at?: string;
}

export interface BoardSectionMeta {
  id: string;
  label: string;
  category: string;
  subtitle: string;
}

export const BOARD_SECTION_GROUPS: BoardSectionMeta[] = [
  {
    id: 'faculty',
    label: 'Patron / Faculty In-Charge',
    category: 'Leadership & Faculty In-Charge',
    subtitle: 'Guiding the institutional vision, academic integrity, and publication standards of Sanrachna.',
  },
  {
    id: 'editor',
    label: 'Editorial Core',
    category: 'Editorial Leadership',
    subtitle: 'Leads manuscript selection, editing, layout decisions, and final publication checks.',
  },
  {
    id: 'review',
    label: 'Review Team',
    category: 'Review & Evaluation Team',
    subtitle: 'Ensuring literary quality, grammatical precision, originality, and ethical compliance.',
  },
  {
    id: 'web-master',
    label: 'Web Master',
    category: 'Web Master / Technical & Web',
    subtitle: 'Maintaining the publication platform, technical infrastructure, and digital experience.',
  },
  {
    id: 'photography',
    label: 'Photography Team',
    category: 'Photography Team',
    subtitle: 'Capturing campus milestones, institutional events, and visual stories across GEC Godda.',
  },
  {
    id: 'fine-arts',
    label: 'Fine Arts Team',
    category: 'Fine Arts Team',
    subtitle: 'Showcasing illustrations, traditional paintings, sketches, and creative visual artistry.',
  },
  {
    id: 'graphic-content',
    label: 'Graphic Content Team',
    category: 'Graphic Content Team',
    subtitle: 'Crafting digital layouts, typography systems, and visual design for print and digital editions.',
  },
  {
    id: 'public-relations',
    label: 'Public Relations Team',
    category: 'Public Relations Team',
    subtitle: 'Managing campus outreach, official communications, and contributor engagement.',
  },
];

export function normalizeSectionGroupId(raw: string | null | undefined): string {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return 'review';
  if (s === 'faculty' || s.includes('patron') || s.includes('faculty') || s.includes('advisor')) {
    return 'faculty';
  }
  if (s === 'editor' || s.includes('editorial core') || s.includes('chief editor') || s.includes('editor')) {
    return 'editor';
  }
  if (s === 'web-master' || s.includes('web') || s.includes('tech')) {
    return 'web-master';
  }
  if (s === 'photography' || s.includes('photo')) {
    return 'photography';
  }
  if (s === 'fine-arts' || s.includes('fine art') || s === 'art' || s.includes('artist')) {
    return 'fine-arts';
  }
  if (s === 'graphic-content' || s.includes('graphic') || s.includes('design')) {
    return 'graphic-content';
  }
  if (s === 'public-relations' || s.includes('public relation') || s === 'pr' || s.includes('outreach')) {
    return 'public-relations';
  }
  return 'review';
}

export function getBoardSectionMeta(raw: string | null | undefined): BoardSectionMeta {
  const id = normalizeSectionGroupId(raw);
  return BOARD_SECTION_GROUPS.find((g) => g.id === id) || BOARD_SECTION_GROUPS[2];
}

export function getBoardBadgeLabel(member: Pick<EditorialBoardMemberRow, 'section_group' | 'role'>): string {
  const roleLower = (member.role || '').toLowerCase();
  if (roleLower.includes('director')) return 'Patron';
  if (roleLower.includes('faculty')) return 'Faculty Lead';
  const groupId = normalizeSectionGroupId(member.section_group);
  if (groupId === 'editor') return 'Chief Editor';
  if (groupId === 'web-master') return 'Web Master';
  if (groupId === 'photography') return 'Photography';
  if (groupId === 'fine-arts') return 'Fine Arts';
  if (groupId === 'graphic-content') return 'Graphic Design';
  if (groupId === 'public-relations') return 'Public Relations';
  if (groupId === 'faculty') return 'Faculty Mentor';
  return 'Review Team';
}

export const FALLBACK_BOARD_SEED: Omit<EditorialBoardMemberRow, 'id' | 'created_at'>[] = [
  {
    name: 'Dr. Madan Gopal Tiary',
    role: 'Director, GEC Godda',
    section_group: 'Patron',
    department: null,
    batch_year: null,
    bio: 'Supports student writing, research, and publication across GEC Godda.',
    photo_url: null,
    linkedin_url: null,
    display_order: 1,
    is_active: true,
  },
  {
    name: 'Dr. Amit Kumar Choudhary',
    role: 'Faculty In-Charge, Sanrachna',
    section_group: 'Faculty Advisor',
    department: null,
    batch_year: null,
    bio: 'Spearheading the official student committee formation and overseeing the annual magazine publication.',
    photo_url: null,
    linkedin_url: null,
    display_order: 2,
    is_active: true,
  },
  {
    name: 'Ms. Sumbul',
    role: 'Faculty In-Charge, Sanrachna',
    section_group: 'Faculty Advisor',
    department: null,
    batch_year: null,
    bio: 'Guides editorial review and helps students prepare strong submissions.',
    photo_url: null,
    linkedin_url: null,
    display_order: 3,
    is_active: true,
  },
  {
    name: 'Prof. Gourav Banerjee',
    role: 'Faculty In-Charge, Sanrachna',
    section_group: 'Faculty Advisor',
    department: null,
    batch_year: null,
    bio: 'Advising on publication workflow, structural quality, and institutional documentation.',
    photo_url: null,
    linkedin_url: null,
    display_order: 4,
    is_active: true,
  },
  {
    name: 'Priya Kumari',
    role: 'Editor',
    section_group: 'Editorial Core',
    department: null,
    batch_year: null,
    bio: 'Leads manuscript selection, editing, layout decisions, and final publication checks.',
    photo_url: null,
    linkedin_url: null,
    display_order: 5,
    is_active: true,
  },
  {
    name: 'Anannya Singh',
    role: 'Coordinator | Review',
    section_group: 'Review Team',
    department: null,
    batch_year: null,
    bio: 'Reviews manuscripts, checks grammar and originality, and prepares copy for editing.',
    photo_url: null,
    linkedin_url: null,
    display_order: 6,
    is_active: true,
  },
  {
    name: 'Samrat Sandilya',
    role: 'Web Master',
    section_group: 'Web Master',
    department: null,
    batch_year: null,
    bio: 'Maintains the website, digital publishing infrastructure, and technical quality of the platform.',
    photo_url: null,
    linkedin_url: null,
    display_order: 7,
    is_active: true,
  },
  {
    name: 'Akanksha Chouhan',
    role: 'Coordinator | Photography',
    section_group: 'Photography Team',
    department: null,
    batch_year: null,
    bio: 'Selects campus photographs and checks technical quality for print.',
    photo_url: null,
    linkedin_url: null,
    display_order: 8,
    is_active: true,
  },
  {
    name: 'Nitu Kumari',
    role: 'Coordinator | Photography',
    section_group: 'Photography Team',
    department: null,
    batch_year: null,
    bio: 'Documents college events and organises photographs for the edition.',
    photo_url: null,
    linkedin_url: null,
    display_order: 9,
    is_active: true,
  },
  {
    name: 'Aliya Naaz',
    role: 'Coordinator | Fine Arts',
    section_group: 'Fine Arts Team',
    department: null,
    batch_year: null,
    bio: 'Reviews student illustrations and selects artwork for the print edition.',
    photo_url: null,
    linkedin_url: null,
    display_order: 10,
    is_active: true,
  },
  {
    name: 'Satyam Pandey',
    role: 'Coordinator | Fine Arts',
    section_group: 'Fine Arts Team',
    department: null,
    batch_year: null,
    bio: 'Coordinates art submissions, captions, and reproduction quality.',
    photo_url: null,
    linkedin_url: null,
    display_order: 11,
    is_active: true,
  },
  {
    name: 'Rukhsar Parween',
    role: 'Coordinator | Graphic Content',
    section_group: 'Graphic Content Team',
    department: null,
    batch_year: null,
    bio: 'Designs page layouts and places text, art, and photographs for print.',
    photo_url: null,
    linkedin_url: null,
    display_order: 12,
    is_active: true,
  },
  {
    name: 'Sachin Kumar Mahato',
    role: 'Coordinator | Graphic Content',
    section_group: 'Graphic Content Team',
    department: null,
    batch_year: null,
    bio: 'Creates digital graphics and prepares visual elements for publication.',
    photo_url: null,
    linkedin_url: null,
    display_order: 13,
    is_active: true,
  },
  {
    name: 'Anubhav Kumar',
    role: 'Coordinator | Public Relation',
    section_group: 'Public Relations Team',
    department: null,
    batch_year: null,
    bio: 'Shares submission updates and answers contributor queries.',
    photo_url: null,
    linkedin_url: null,
    display_order: 14,
    is_active: true,
  },
  {
    name: 'Prince Kumar',
    role: 'Coordinator | Public Relation',
    section_group: 'Public Relations Team',
    department: null,
    batch_year: null,
    bio: 'Coordinates departments, announcements, and contributor records.',
    photo_url: null,
    linkedin_url: null,
    display_order: 15,
    is_active: true,
  },
];

export async function uploadBoardPhoto(file: File): Promise<string> {
  const compression = await compressImage(file);
  const uploadFile = compression.file;
  const cleanName = uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `editorial-board/${Date.now()}_${cleanName}`;
  const { error } = await supabase.storage
    .from('sanrachna-uploads')
    .upload(path, uploadFile, { upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from('sanrachna-uploads').getPublicUrl(path);
  return data.publicUrl;
}
