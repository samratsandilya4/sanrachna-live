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

export const DEFAULT_ROLE_PRESETS: string[] = [
  'Director, GEC Godda',
  'Faculty In-Charge, Sanrachna',
  'Faculty Advisor',
  'Editor',
  'Chief Editor',
  'Associate Editor',
  'Sub-Editor',
  'Coordinator | Review',
  'Reviewer',
  'Web Master',
  'Technical Lead',
  'Coordinator | Photography',
  'Coordinator | Fine Arts',
  'Coordinator | Graphic Content',
  'Coordinator | Public Relation',
  'Member',
];

export const DEFAULT_SECTION_PRESETS: string[] = [
  'Patron',
  'Faculty Advisor',
  'Editorial Core',
  'Review Team',
  'Web Master',
  'Photography Team',
  'Fine Arts Team',
  'Graphic Content Team',
  'Public Relations Team',
];

export function slugifySectionGroup(raw: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug ? `custom-${slug}` : 'custom-section';
}

export function getCanonicalSectionGroupId(raw: string | null | undefined): string | null {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'faculty' || s === 'patron' || s.includes('patron') || s.includes('faculty') || s.includes('advisor')) {
    return 'faculty';
  }
  if (s === 'editor' || s === 'editorial core' || s.includes('editorial core') || s.includes('chief editor') || s === 'editorial leadership') {
    return 'editor';
  }
  if (s === 'review' || s === 'review team' || s.includes('review & evaluation') || s.includes('review team')) {
    return 'review';
  }
  if (s === 'web-master' || s === 'web master' || s.includes('web master') || s.includes('technical & web')) {
    return 'web-master';
  }
  if (s === 'photography' || s === 'photography team' || s.includes('photography')) {
    return 'photography';
  }
  if (s === 'fine-arts' || s === 'fine arts' || s === 'fine arts team' || s.includes('fine art')) {
    return 'fine-arts';
  }
  if (s === 'graphic-content' || s === 'graphic content' || s === 'graphic content team' || s.includes('graphic content') || s.includes('graphic design')) {
    return 'graphic-content';
  }
  if (s === 'public-relations' || s === 'public relations' || s === 'public relation' || s === 'public relations team' || s === 'pr') {
    return 'public-relations';
  }
  return null;
}

export function normalizeSectionGroupId(raw: string | null | undefined): string {
  const canonical = getCanonicalSectionGroupId(raw);
  if (canonical) return canonical;
  const trimmed = (raw || '').trim();
  return trimmed ? slugifySectionGroup(trimmed) : 'review';
}

export function getBoardSectionMeta(raw: string | null | undefined): BoardSectionMeta {
  const canonical = getCanonicalSectionGroupId(raw);
  if (canonical) {
    return BOARD_SECTION_GROUPS.find((g) => g.id === canonical) || BOARD_SECTION_GROUPS[2];
  }
  const label = (raw || '').trim() || 'Editorial Committee';
  return {
    id: slugifySectionGroup(label),
    label,
    category: label,
    subtitle: `Official ${label} members of संRACHNA at Government Engineering College, Godda.`,
  };
}

export function getBoardBadgeLabel(member: Pick<EditorialBoardMemberRow, 'section_group' | 'role'>): string {
  const roleLower = (member.role || '').toLowerCase();
  if (roleLower.includes('director')) return 'Patron';
  if (roleLower.includes('faculty')) return 'Faculty Lead';
  const canonical = getCanonicalSectionGroupId(member.section_group);
  if (canonical === 'editor') return 'Chief Editor';
  if (canonical === 'web-master') return 'Web Master';
  if (canonical === 'photography') return 'Photography';
  if (canonical === 'fine-arts') return 'Fine Arts';
  if (canonical === 'graphic-content') return 'Graphic Design';
  if (canonical === 'public-relations') return 'Public Relations';
  if (canonical === 'faculty') return 'Faculty Mentor';
  if (canonical === 'review') return 'Review Team';
  return (member.section_group || '').trim() || 'Editorial Board';
}

export interface DynamicBoardGroup {
  id: string;
  filterLabel: string;
  category: string;
  subtitle: string;
  members: Array<{
    name: string;
    role: string;
    badge: string;
    bio: string;
    avatarVariant: number;
    photoUrl?: string | null;
    department?: string | null;
    batchYear?: string | null;
    linkedinUrl?: string | null;
  }>;
}

export function buildBoardTeamGroups(rows: EditorialBoardMemberRow[]): DynamicBoardGroup[] {
  const ordered = [...rows].sort((a, b) => {
    if (a.display_order !== b.display_order) return a.display_order - b.display_order;
    return (a.created_at || '').localeCompare(b.created_at || '');
  });

  const groupMap = new Map<string, DynamicBoardGroup>();

  // Pre-seed canonical slots in order so canonical sections always appear first.
  for (const grp of BOARD_SECTION_GROUPS) {
    groupMap.set(grp.id, {
      id: grp.id,
      filterLabel: grp.id === 'faculty' ? 'Faculty In-Charge' : grp.label === 'Editorial Core' ? 'Chief Editor' : grp.label,
      category: grp.category,
      subtitle: grp.subtitle,
      members: [],
    });
  }

  for (const row of ordered) {
    const meta = getBoardSectionMeta(row.section_group);
    let bucket = groupMap.get(meta.id);
    if (!bucket) {
      bucket = {
        id: meta.id,
        filterLabel: meta.label,
        category: meta.category,
        subtitle: meta.subtitle,
        members: [],
      };
      groupMap.set(meta.id, bucket);
    }
    bucket.members.push({
      name: row.name,
      role: row.role,
      badge: getBoardBadgeLabel(row),
      bio: row.bio || '',
      avatarVariant: bucket.members.length % 4,
      photoUrl: row.photo_url,
      department: row.department,
      batchYear: row.batch_year,
      linkedinUrl: row.linkedin_url,
    });
  }

  return Array.from(groupMap.values()).filter((g) => g.members.length > 0);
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
