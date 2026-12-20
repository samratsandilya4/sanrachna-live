import React, { useCallback, useState } from 'react';
import { Loader2, MessageSquare, Send } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingTableError } from '../../lib/maintenance';
import type { SubmissionCommentRow } from '../types';

const MENTION_CHIPS = ['@Design', '@Photography', '@Editor', '@ChiefEditor', '@Webmaster'];

interface SubmissionCommentsProps {
  submissionKey: string;
  currentUserEmail: string;
  currentUserRole: string;
  comments: SubmissionCommentRow[];
  onCommentAdded: (row: SubmissionCommentRow) => void;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

function extractMentionedRoles(text: string): string[] {
  const matches = text.match(/@[A-Za-z_]+/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

export const SubmissionComments = React.memo(function SubmissionComments({
  submissionKey,
  currentUserEmail,
  currentUserRole,
  comments,
  onCommentAdded,
  onNotify,
}: SubmissionCommentsProps) {
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);

  const handleAppendMention = (chip: string) => {
    setBody((prev) => (prev.trim() ? `${prev.trim()} ${chip} ` : `${chip} `));
  };

  const handlePost = useCallback(async () => {
    const trimmed = body.trim();
    if (!trimmed || posting) return;
    setPosting(true);
    try {
      const payload = {
        submission_id: submissionKey,
        author_email: currentUserEmail.trim().toLowerCase(),
        author_role: currentUserRole,
        body: trimmed,
        mentioned_roles: extractMentionedRoles(trimmed),
      };

      const { data, error } = await supabase
        .from('submission_comments')
        .insert(payload)
        .select()
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          onNotify(
            'error',
            'Run the Wave 1 SQL migration in Supabase to create submission_comments.'
          );
          return;
        }
        throw error;
      }

      onCommentAdded((data as SubmissionCommentRow) || payload);
      setBody('');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setPosting(false);
    }
  }, [body, currentUserEmail, currentUserRole, onCommentAdded, onNotify, posting, submissionKey]);

  return (
    <div className="space-y-3 text-xs text-[#241715]">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#5C0F1B]">
          <MessageSquare className="w-3.5 h-3.5 text-[#C8A24A]" />
          Private Team Discussion ({comments.length})
        </span>
        <span className="text-[10px] text-[#7A5E4D]">Internal only</span>
      </div>

      {/* Quick Mention Chips */}
      <div className="flex flex-wrap gap-1">
        {MENTION_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => handleAppendMention(chip)}
            className="px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#DECBB0] text-[10.5px] font-semibold text-[#5C0F1B] hover:border-[#C8A24A]"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="flex gap-1.5">
        <textarea
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add private editorial note or @mention a desk..."
          className="flex-1 px-3 py-2 rounded-xl border border-[#DECBB0] bg-white text-xs focus:outline-none focus:border-[#5C0F1B]"
        />
        <button
          type="button"
          onClick={() => void handlePost()}
          disabled={posting || !body.trim()}
          className="px-3 rounded-xl bg-[#5C0F1B] text-white disabled:opacity-45 shrink-0"
          aria-label="Post team comment"
        >
          {posting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Thread */}
      <div className="space-y-2 max-h-64 overflow-y-auto">
        {comments.length === 0 ? (
          <p className="text-[11px] text-[#7A5E4D] italic py-2">
            No internal comments yet. Mention @Design or @Photography to coordinate.
          </p>
        ) : (
          comments.map((c, idx) => (
            <div
              key={c.id || `${c.author_email}-${idx}`}
              className="p-2.5 rounded-xl bg-[#FAF5EB]/70 border border-[#E6DAC6] space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#5C0F1B] truncate">
                  {c.author_email}{' '}
                  <span className="text-[10px] font-semibold uppercase text-[#9A7428]">
                    • {c.author_role}
                  </span>
                </span>
                {c.created_at && (
                  <span className="text-[10px] text-[#7A5E4D] shrink-0">
                    {new Date(c.created_at).toLocaleDateString()}
                  </span>
                )}
              </div>
              <p className="whitespace-pre-wrap text-[11.5px] leading-relaxed text-[#241715]">
                {c.body}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
});

export default SubmissionComments;
