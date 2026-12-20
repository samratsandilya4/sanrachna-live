export type StudioTab =
  | 'submissions'
  | 'toc'
  | 'announcements'
  | 'waitlist'
  | 'board'
  | 'editions'
  | 'analytics'
  | 'creative'
  | 'recycle_bin'
  | 'audit_log'
  | 'controls';

export type EditorialRole =
  | 'webmaster'
  | 'chief_editor'
  | 'editor'
  | 'reviewer'
  | 'photography'
  | 'design'
  | 'pr';

export interface EditorialRoleRow {
  email: string;
  full_name: string;
  role: EditorialRole;
  created_at: string;
  user_id?: string | null;
  last_sign_in_at?: string | null;
  has_auth_account?: boolean;
}

export type StudioTheme = 'parchment' | 'espresso';

export type ViewMode = 'split' | 'kanban' | 'gallery';

export type PrintMode =
  | 'none'
  | 'certificate'
  | 'author_card'
  | 'shortlist';

export type SubmissionStatus =
  | 'Received'
  | 'Read'
  | 'Under Review'
  | 'Edited'
  | 'Reviewed'
  | 'Revision Needed'
  | 'Published';

export interface EditorialScores {
  originality: number;
  themeZero: number;
  craft: number;
}

export interface PrePressChecklist {
  plagiarismChecked: boolean;
  grammarProofed: boolean;
  highResMediaOk: boolean;
  layoutReady: boolean;
}

export interface ActivityEntry {
  id: string;
  action: string;
  by: string;
  at: string;
}

export interface SubmissionRow {
  id?: string;
  reference_id: string;
  submission_category: string;
  contributed_by: string;
  full_name: string;
  email: string;
  parent_name: string;
  semester_class: string | null;
  id_number: string;
  designation: string | null;
  institution_name: string;
  phone: string;
  author_photo_url: string;
  title_description: string;
  submission_type: string;
  content_file_1_url: string;
  content_file_2_url: string | null;
  status: string;
  editorial_note: string | null;
  internal_note?: string | null;
  editorial_scores?: EditorialScores | null;
  prepress_checklist?: PrePressChecklist | null;
  created_at: string;
  updated_at: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  edited_content?: string | null;
  edited_file_url?: string | null;
  editorial_edits_meta?: Record<string, unknown> | null;
  revision_token?: string | null;
  revision_token_expires_at?: string | null;
  revision_count?: number;
  previous_versions?: Array<{
    version: number;
    archived_at: string;
    title_description: string;
    content_file_1_url?: string | null;
  }> | null;
}

export interface SubmissionScoreRow {
  id?: string;
  submission_id: string;
  reviewer_email: string;
  reviewer_role: string;
  originality: number;
  theme_fit: number;
  craft_quality: number;
  language_impact: number;
  total_avg: number;
  updated_at?: string;
}

export interface SubmissionCommentRow {
  id?: string;
  submission_id: string;
  author_email: string;
  author_role: string;
  body: string;
  mentioned_roles?: string[];
  created_at?: string;
}

export interface SubmissionMetaLocal {
  scores: EditorialScores;
  checklist: PrePressChecklist;
  tocOrder: number | null;
  activity: ActivityEntry[];
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  tag: 'Notice' | 'Deadline' | 'Event' | 'Urgent';
  display_type: 'both' | 'notice' | 'ticker';
  is_active: boolean;
  is_pinned: boolean;
  created_at: string;
}

export interface WaitlistEntry {
  id?: string | number;
  name?: string | null;
  email: string;
  edition?: string | null;
  department?: string | null;
  created_at?: string | null;
  [key: string]: unknown;
}

export interface LiveToast {
  id: string;
  title: string;
  subtitle: string;
  tone: 'gold' | 'emerald' | 'maroon';
}