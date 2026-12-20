import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Loader2, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingTableError } from '../../lib/maintenance';
import type { SubmissionScoreRow } from '../types';

interface SubmissionScorecardProps {
  submissionKey: string; // submission.id || submission.reference_id
  referenceId: string;
  currentUserEmail: string;
  currentUserRole: string;
  canScore: boolean;
  scores: SubmissionScoreRow[];
  onScoreSaved: (row: SubmissionScoreRow) => void;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

const CRITERIA: Array<{ key: keyof Pick<SubmissionScoreRow, 'originality' | 'theme_fit' | 'craft_quality' | 'language_impact'>; label: string }> = [
  { key: 'originality', label: 'Originality' },
  { key: 'theme_fit', label: 'Theme Fit ("The Zero")' },
  { key: 'craft_quality', label: 'Craft & Structure' },
  { key: 'language_impact', label: 'Language & Impact' },
];

export const SubmissionScorecard = React.memo(function SubmissionScorecard({
  submissionKey,
  referenceId,
  currentUserEmail,
  currentUserRole,
  canScore,
  scores,
  onScoreSaved,
  onNotify,
}: SubmissionScorecardProps) {
  const myExisting = useMemo(
    () =>
      scores.find(
        (s) => s.reviewer_email.toLowerCase() === currentUserEmail.trim().toLowerCase()
      ) || null,
    [currentUserEmail, scores]
  );

  const [originality, setOriginality] = useState<number>(8);
  const [themeFit, setThemeFit] = useState<number>(8);
  const [craftQuality, setCraftQuality] = useState<number>(8);
  const [languageImpact, setLanguageImpact] = useState<number>(8);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (myExisting) {
      setOriginality(myExisting.originality);
      setThemeFit(myExisting.theme_fit);
      setCraftQuality(myExisting.craft_quality);
      setLanguageImpact(myExisting.language_impact);
    } else {
      setOriginality(8);
      setThemeFit(8);
      setCraftQuality(8);
      setLanguageImpact(8);
    }
  }, [myExisting, submissionKey]);

  const myAvg = useMemo(
    () => Number(((originality + themeFit + craftQuality + languageImpact) / 4).toFixed(2)),
    [craftQuality, languageImpact, originality, themeFit]
  );

  const aggregate = useMemo(() => {
    if (scores.length === 0) return null;
    const sum = scores.reduce((acc, s) => acc + Number(s.total_avg || 0), 0);
    return {
      avg: (sum / scores.length).toFixed(1),
      count: scores.length,
    };
  }, [scores]);

  const handleSave = useCallback(async () => {
    if (!canScore || !currentUserEmail) return;
    setSaving(true);
    try {
      const payload: SubmissionScoreRow = {
        submission_id: submissionKey,
        reviewer_email: currentUserEmail.trim().toLowerCase(),
        reviewer_role: currentUserRole,
        originality,
        theme_fit: themeFit,
        craft_quality: craftQuality,
        language_impact: languageImpact,
        total_avg: myAvg,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from('submission_scores')
        .upsert(payload, { onConflict: 'submission_id,reviewer_email' })
        .select()
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          onNotify(
            'error',
            'Run the Wave 1 SQL migration in Supabase to create submission_scores.'
          );
          return;
        }
        throw error;
      }

      onScoreSaved((data as SubmissionScoreRow) || payload);
      onNotify('success', `Saved your ${myAvg.toFixed(1)}/10 score for ${referenceId}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save score.');
    } finally {
      setSaving(false);
    }
  }, [
    canScore,
    craftQuality,
    currentUserEmail,
    currentUserRole,
    languageImpact,
    myAvg,
    onNotify,
    onScoreSaved,
    originality,
    referenceId,
    submissionKey,
    themeFit,
  ]);

  const values: Record<string, number> = {
    originality,
    theme_fit: themeFit,
    craft_quality: craftQuality,
    language_impact: languageImpact,
  };

  const setters: Record<string, (v: number) => void> = {
    originality: setOriginality,
    theme_fit: setThemeFit,
    craft_quality: setCraftQuality,
    language_impact: setLanguageImpact,
  };

  return (
    <div className="space-y-4 text-xs text-[#241715]">
      {/* Aggregate Banner */}
      <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAF5EB] border border-[#DECBB0]">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#C8A24A]" />
          <span className="font-bold text-[#5C0F1B]">Aggregate Score</span>
        </div>
        {aggregate ? (
          <span className="px-2.5 py-0.5 rounded-full bg-[#5C0F1B] text-[#F4D993] font-bold">
            {aggregate.avg} / 10 • {aggregate.count}{' '}
            {aggregate.count === 1 ? 'review' : 'reviews'}
          </span>
        ) : (
          <span className="text-[#7A5E4D] font-medium">No scores yet</span>
        )}
      </div>

      {/* Reviewer's 4-Axis Rubric */}
      {canScore && (
        <div className="p-3.5 rounded-xl bg-white border border-[#E6DAC6] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C0F1B]">
              Your Rubric Score
            </span>
            <span className="font-mono font-bold text-[#5C0F1B]">{myAvg.toFixed(1)} / 10</span>
          </div>

          {CRITERIA.map((c) => (
            <label key={c.key} className="block space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-[#4A372F]">
                <span>{c.label}</span>
                <span className="font-mono text-[#5C0F1B]">{values[c.key]}/10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={values[c.key]}
                onChange={(e) => setters[c.key](Number(e.target.value))}
                className="w-full accent-[#5C0F1B]"
              />
            </label>
          ))}

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#5C0F1B] text-white font-bold hover:bg-[#470B14] disabled:opacity-55"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {myExisting ? 'Update My Score' : 'Save My Score'}
          </button>
        </div>
      )}

      {/* Breakdown by Reviewer */}
      {scores.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A5E4D]">
            Reviewer Breakdown
          </div>
          {scores.map((s) => (
            <div
              key={`${s.submission_id}-${s.reviewer_email}`}
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FAF5EB]/70 border border-[#E6DAC6]"
            >
              <div className="min-w-0">
                <div className="font-semibold text-[#241715] truncate">{s.reviewer_email}</div>
                <div className="text-[10px] text-[#7A5E4D] uppercase">{s.reviewer_role}</div>
              </div>
              <span className="font-mono font-bold text-[#5C0F1B] shrink-0">
                {Number(s.total_avg).toFixed(1)}/10
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

export default SubmissionScorecard;
