import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCheck2,
  Loader2,
  PenLine,
  Send,
  ShieldAlert,
  Wand2,
} from 'lucide-react';
import { SamLogo } from '../../components/SamLogo';
import { supabase } from '../../lib/supabase';

interface ForensicResult {
  aiLikelihoodScore: number;
  aiVerdict: 'Low' | 'Moderate' | 'High';
  plagiarismRiskScore: number;
  plagiarismVerdict: 'Low' | 'Moderate' | 'High';
  signals: string[];
  flaggedPassages: Array<{
    excerpt: string;
    issueType: 'ai_pattern' | 'originality_risk' | 'cliche';
    reason: string;
    suggestion: string;
  }>;
  honestNote: string;
}

interface HumaniseResult {
  humanisedText: string;
  changesSummary: string[];
  preservedLanguage: string;
}

interface ProofreadResult {
  polishedText: string;
  fixes: string[];
}

interface EditorialKitResult {
  themeFitScore: number;
  themeFitRationale: string;
  headlineSuggestions: string[];
  deckSuggestion: string;
  summary: string;
  draftNoteAccept: string;
  draftNoteRevision: string;
}

type HumaniseStyle =
  | 'natural_magazine'
  | 'literary_poetic'
  | 'crisp_editorial'
  | 'keep_hinglish_soul';

const HUMANISE_STYLES: Array<{ id: HumaniseStyle; label: string }> = [
  { id: 'natural_magazine', label: 'Natural Magazine' },
  { id: 'literary_poetic', label: 'Literary' },
  { id: 'crisp_editorial', label: 'Crisp Editorial' },
  { id: 'keep_hinglish_soul', label: 'Hinglish Soul' },
];

interface SamWorkbenchPanelProps {
  referenceId: string;
  category: string;
  activeText: string;
  internalDuplicateBadge?: string | null;
  canEdit: boolean;
  onApplyTextToEditor: (nextText: string) => void;
  onInsertEditorialNote: (noteText: string) => void;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

function getMeterColor(score: number): string {
  if (score >= 65) return '#B91C1C';
  if (score >= 35) return '#B45309';
  return '#15803D';
}

export const SamWorkbenchPanel = React.memo(function SamWorkbenchPanel({
  referenceId,
  category,
  activeText,
  internalDuplicateBadge,
  canEdit,
  onApplyTextToEditor,
  onInsertEditorialNote,
  onNotify,
}: SamWorkbenchPanelProps) {
  const [busyTool, setBusyTool] = useState<string | null>(null);
  const [activeToolTab, setActiveToolTab] = useState<
    'scan' | 'humanise' | 'proofread' | 'kit'
  >('scan');

  const [forensic, setForensic] = useState<ForensicResult | null>(null);
  const [passagesOpen, setPassagesOpen] = useState<boolean>(true);

  const [humaniseStyle, setHumaniseStyle] = useState<HumaniseStyle>('natural_magazine');
  const [humanised, setHumanised] = useState<HumaniseResult | null>(null);

  const [proofread, setProofread] = useState<ProofreadResult | null>(null);
  const [editorialKit, setEditorialKit] = useState<EditorialKitResult | null>(null);

  const [customPrompt, setCustomPrompt] = useState('');
  const [customAnswer, setCustomAnswer] = useState<{
    reply: string;
    rewrittenText?: string | null;
  } | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Reset AI results when switching submissions
  useEffect(() => {
    setForensic(null);
    setHumanised(null);
    setProofread(null);
    setEditorialKit(null);
    setCustomAnswer(null);
    setCustomPrompt('');
  }, [referenceId]);

  const hasEnoughText = activeText.trim().length >= 20;

  const invokeWorkbenchTool = useCallback(
    async <T,>(action: string, extra: Record<string, unknown> = {}): Promise<T | null> => {
      setBusyTool(action);
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) {
          throw new Error('Active Studio session required to use SAM.');
        }

        const res = await fetch('/api/sam-agent', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            mode: 'workbench_tool',
            action,
            referenceId,
            category,
            text: activeText,
            ...extra,
          }),
        });

        const payload = (await res.json()) as T & { error?: string };
        if (!res.ok) {
          throw new Error(payload.error || `SAM request failed (${res.status})`);
        }
        return payload;
      } catch (err) {
        onNotify(
          'error',
          err instanceof Error ? err.message : 'SAM tool failed. Please try again.'
        );
        return null;
      } finally {
        setBusyTool(null);
      }
    },
    [activeText, category, onNotify, referenceId]
  );

  const handleCopy = useCallback(
    async (key: string, value: string) => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 1500);
        onNotify('info', 'Copied to clipboard.');
      } catch {
        onNotify('error', 'Clipboard copy failed.');
      }
    },
    [onNotify]
  );

  const runForensicScan = async () => {
    setActiveToolTab('scan');
    const data = await invokeWorkbenchTool<ForensicResult>('forensic_scan');
    if (data) setForensic(data);
  };

  const runHumaniser = async () => {
    setActiveToolTab('humanise');
    const data = await invokeWorkbenchTool<HumaniseResult>('humanise', {
      style: humaniseStyle,
    });
    if (data) setHumanised(data);
  };

  const runProofread = async () => {
    setActiveToolTab('proofread');
    const data = await invokeWorkbenchTool<ProofreadResult>('proofread');
    if (data) setProofread(data);
  };

  const runEditorialKit = async () => {
    setActiveToolTab('kit');
    const data = await invokeWorkbenchTool<EditorialKitResult>('editorial_kit');
    if (data) setEditorialKit(data);
  };

  const runCustomCommand = async () => {
    if (!customPrompt.trim() || busyTool) return;
    const data = await invokeWorkbenchTool<{
      reply: string;
      rewrittenText?: string | null;
    }>('custom_command', { prompt: customPrompt.trim() });
    if (data) setCustomAnswer(data);
  };

  return (
    <div className="p-4 sm:p-5 space-y-4 text-xs text-[#241715]">
      {/* SAM Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6DAC6]">
        <div className="flex items-center gap-2.5">
          <SamLogo size={24} variant="maroon" pulse={busyTool !== null} />
          <div>
            <div className="text-sm font-bold text-[#5C0F1B] leading-tight">
              SAM Editorial Agent
            </div>
            <div className="text-[11px] text-[#7A5E4D]">
              PII-safe analysis • No contributor data sent
            </div>
          </div>
        </div>
        {busyTool && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#DECBB0] text-[10px] font-bold text-[#5C0F1B]">
            <Loader2 className="w-3 h-3 animate-spin" />
            Analyzing...
          </span>
        )}
      </div>

      {/* 1-Click Action Bar */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void runForensicScan()}
          disabled={busyTool !== null || !hasEnoughText}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border font-bold transition ${
            activeToolTab === 'scan'
              ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
              : 'bg-white text-[#5C0F1B] border-[#DECBB0] hover:bg-[#FAF5EB]'
          } disabled:opacity-45`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          AI & Originality Scan
        </button>

        <button
          type="button"
          onClick={() => setActiveToolTab('humanise')}
          disabled={busyTool !== null || !hasEnoughText}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border font-bold transition ${
            activeToolTab === 'humanise'
              ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
              : 'bg-white text-[#5C0F1B] border-[#DECBB0] hover:bg-[#FAF5EB]'
          } disabled:opacity-45`}
        >
          <Wand2 className="w-3.5 h-3.5" />
          Humanise Text
        </button>

        <button
          type="button"
          onClick={() => void runProofread()}
          disabled={busyTool !== null || !hasEnoughText}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border font-bold transition ${
            activeToolTab === 'proofread'
              ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
              : 'bg-white text-[#5C0F1B] border-[#DECBB0] hover:bg-[#FAF5EB]'
          } disabled:opacity-45`}
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          Light Proofread
        </button>

        <button
          type="button"
          onClick={() => void runEditorialKit()}
          disabled={busyTool !== null}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border font-bold transition ${
            activeToolTab === 'kit'
              ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
              : 'bg-white text-[#5C0F1B] border-[#DECBB0] hover:bg-[#FAF5EB]'
          } disabled:opacity-45`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Editorial Kit
        </button>
      </div>

      {!hasEnoughText && (
        <div className="p-2.5 rounded-xl bg-[#FAF5EB] border border-[#DECBB0] text-[11px] text-[#6B5648]">
          Visual/short entry detected. <strong>Editorial Kit</strong> &amp;{' '}
          <strong>Ask SAM</strong> work great for drafting photo critique notes, captions, and
          contributor feedback.
        </div>
      )}

      {/* Tool Output Areas */}
      {activeToolTab === 'scan' && (
        <div className="space-y-3 p-3.5 rounded-xl bg-[#FAF5EB]/70 border border-[#E6DAC6]">
          {internalDuplicateBadge && (
            <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#DECBB0] text-[11px] font-semibold text-[#5C0F1B]">
              Internal Duplicate Check: {internalDuplicateBadge}
            </div>
          )}

          {!forensic ? (
            <div className="text-center py-4 space-y-2">
              <p className="text-[#6B5648]">
                Run <strong>AI &amp; Originality Scan</strong> to inspect linguistic AI patterns,
                tone shifts, and clichés.
              </p>
              {hasEnoughText && (
                <button
                  type="button"
                  onClick={() => void runForensicScan()}
                  disabled={busyTool !== null}
                  className="px-3.5 py-1.5 rounded-xl bg-[#5C0F1B] text-white font-bold"
                >
                  Run Forensic Scan
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Dual Meters */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-white border border-[#E6DAC6]">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] font-bold uppercase text-[#7A5E4D]">
                      AI Pattern Risk
                    </span>
                    <span className="font-bold" style={{ color: getMeterColor(forensic.aiLikelihoodScore) }}>
                      {forensic.aiLikelihoodScore}% ({forensic.aiVerdict})
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F0E6D6] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(0, forensic.aiLikelihoodScore))}%`,
                        backgroundColor: getMeterColor(forensic.aiLikelihoodScore),
                      }}
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white border border-[#E6DAC6]">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] font-bold uppercase text-[#7A5E4D]">
                      Originality Risk
                    </span>
                    <span
                      className="font-bold"
                      style={{ color: getMeterColor(forensic.plagiarismRiskScore) }}
                    >
                      {forensic.plagiarismRiskScore}% ({forensic.plagiarismVerdict})
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F0E6D6] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(0, forensic.plagiarismRiskScore))}%`,
                        backgroundColor: getMeterColor(forensic.plagiarismRiskScore),
                      }}
                    />
                  </div>
                </div>
              </div>

              {forensic.signals?.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C0F1B]">
                    Observed Signals
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11.5px] text-[#3D2B24]">
                    {forensic.signals.map((sig, i) => (
                      <li key={i}>{sig}</li>
                    ))}
                  </ul>
                </div>
              )}

              {forensic.flaggedPassages?.length > 0 && (
                <div className="border-t border-[#E6DAC6] pt-2">
                  <button
                    type="button"
                    onClick={() => setPassagesOpen((o) => !o)}
                    className="w-full flex items-center justify-between text-[11px] font-bold text-[#5C0F1B]"
                  >
                    <span>Flagged Passages ({forensic.flaggedPassages.length})</span>
                    {passagesOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {passagesOpen && (
                    <div className="mt-2 space-y-2">
                      {forensic.flaggedPassages.map((p, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg bg-white border border-[#E6DAC6] space-y-1"
                        >
                          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#9A7428]">
                            <AlertTriangle className="w-3 h-3" />
                            {p.issueType.replace('_', ' ')}
                          </div>
                          <blockquote className="text-[11px] italic text-[#4A372F] border-l-2 border-[#C8A24A] pl-2">
                            &ldquo;{p.excerpt}&rdquo;
                          </blockquote>
                          <div className="text-[11px] text-[#241715]">{p.reason}</div>
                          <div className="text-[11px] text-emerald-800 font-medium">
                            Tip: {p.suggestion}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {forensic.honestNote && (
                <p className="text-[10.5px] text-[#7A5E4D] italic">{forensic.honestNote}</p>
              )}
            </div>
          )}
        </div>
      )}

      {activeToolTab === 'humanise' && (
        <div className="space-y-3 p-3.5 rounded-xl bg-[#FAF5EB]/70 border border-[#E6DAC6]">
          <div className="flex flex-wrap gap-1.5">
            {HUMANISE_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setHumaniseStyle(s.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                  humaniseStyle === s.id
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void runHumaniser()}
            disabled={busyTool !== null || !hasEnoughText}
            className="w-full py-2 rounded-xl bg-[#5C0F1B] text-white font-bold hover:bg-[#470B14] disabled:opacity-45"
          >
            {busyTool === 'humanise' ? 'Humanising...' : 'Run Humaniser'}
          </button>

          {humanised && (
            <div className="space-y-2.5 pt-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C0F1B]">
                Humanised Draft ({humanised.preservedLanguage})
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#E6DAC6] max-h-48 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed">
                {humanised.humanisedText}
              </div>
              {humanised.changesSummary?.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#4A372F]">
                  {humanised.changesSummary.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('humanised', humanised.humanisedText)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white font-semibold text-[#5C0F1B]"
                >
                  {copiedKey === 'humanised' ? (
                    <Check className="w-3 h-3 text-emerald-700" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  Copy
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyTextToEditor(humanised.humanisedText);
                      onNotify('success', 'Applied humanised text to Print-Ready Editor.');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#5C0F1B] text-white font-semibold"
                  >
                    <PenLine className="w-3 h-3" />
                    Apply to Print-Ready Editor
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeToolTab === 'proofread' && (
        <div className="space-y-3 p-3.5 rounded-xl bg-[#FAF5EB]/70 border border-[#E6DAC6]">
          {!proofread ? (
            <div className="text-center py-4 space-y-2">
              <p className="text-[#6B5648]">
                Fix grammar, punctuation, and Hindi/English spelling without changing the
                author&apos;s voice.
              </p>
              {hasEnoughText && (
                <button
                  type="button"
                  onClick={() => void runProofread()}
                  disabled={busyTool !== null}
                  className="px-3.5 py-1.5 rounded-xl bg-[#5C0F1B] text-white font-bold"
                >
                  Run Light Proofread
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-white border border-[#E6DAC6] max-h-48 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed">
                {proofread.polishedText}
              </div>
              {proofread.fixes?.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#4A372F]">
                  {proofread.fixes.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('proofread', proofread.polishedText)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white font-semibold text-[#5C0F1B]"
                >
                  {copiedKey === 'proofread' ? (
                    <Check className="w-3 h-3 text-emerald-700" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  Copy
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyTextToEditor(proofread.polishedText);
                      onNotify('success', 'Applied proofread text to Print-Ready Editor.');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#5C0F1B] text-white font-semibold"
                  >
                    <PenLine className="w-3 h-3" />
                    Apply to Editor
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeToolTab === 'kit' && (
        <div className="space-y-3 p-3.5 rounded-xl bg-[#FAF5EB]/70 border border-[#E6DAC6]">
          {!editorialKit ? (
            <div className="text-center py-4 space-y-2">
              <p className="text-[#6B5648]">
                Generate Theme Fit score, 3 headline ideas, summary, and contributor feedback
                drafts.
              </p>
              <button
                type="button"
                onClick={() => void runEditorialKit()}
                disabled={busyTool !== null}
                className="px-3.5 py-1.5 rounded-xl bg-[#5C0F1B] text-white font-bold"
              >
                Generate Editorial Kit
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-2.5 rounded-xl bg-white border border-[#E6DAC6]">
                <div className="flex justify-between items-center font-bold text-[#5C0F1B]">
                  <span>Theme Fit (&ldquo;The Zero&rdquo;)</span>
                  <span>{editorialKit.themeFitScore}/10</span>
                </div>
                <p className="text-[11px] text-[#4A372F] mt-1">
                  {editorialKit.themeFitRationale}
                </p>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase text-[#5C0F1B]">
                  Headline Suggestions (Click to Copy)
                </div>
                {editorialKit.headlineSuggestions.map((h, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void handleCopy(`hl-${idx}`, h)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white border border-[#DECBB0] hover:border-[#C8A24A] flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[#241715]"
                  >
                    <span>{h}</span>
                    {copiedKey === `hl-${idx}` ? (
                      <Check className="w-3 h-3 text-emerald-700 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#9A7428] shrink-0" />
                    )}
                  </button>
                ))}
                {editorialKit.deckSuggestion && (
                  <div className="text-[11px] italic text-[#6B5648] pt-1">
                    Deck: {editorialKit.deckSuggestion}
                  </div>
                )}
              </div>

              <div className="p-2.5 rounded-xl bg-white border border-[#E6DAC6] text-[11.5px] text-[#3D2B24]">
                <strong className="text-[#5C0F1B]">Summary:</strong> {editorialKit.summary}
              </div>

              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onInsertEditorialNote(editorialKit.draftNoteAccept);
                      onNotify('info', 'Inserted Acceptance draft into Editorial Note.');
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold text-[11px]"
                  >
                    Insert Accept Note
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertEditorialNote(editorialKit.draftNoteRevision);
                      onNotify('info', 'Inserted Revision draft into Editorial Note.');
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#9A7428] text-white font-semibold text-[11px]"
                  >
                    Insert Revision Note
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Inline "Ask SAM about this piece" Mini-Chat */}
      <div className="pt-2 border-t border-[#E6DAC6] space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C0F1B]">
          Ask SAM about this piece
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void runCustomCommand();
              }
            }}
            placeholder='e.g. "Shorten to 800 words" or "Draft photo critique"'
            className="flex-1 px-3 py-2 rounded-xl border border-[#DECBB0] bg-white text-xs focus:outline-none focus:border-[#5C0F1B]"
          />
          <button
            type="button"
            onClick={() => void runCustomCommand()}
            disabled={busyTool !== null || !customPrompt.trim()}
            className="px-3 py-2 rounded-xl bg-[#5C0F1B] text-white disabled:opacity-45"
            aria-label="Run SAM command"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>

        {customAnswer && (
          <div className="p-3 rounded-xl bg-white border border-[#DECBB0] space-y-2">
            <div className="whitespace-pre-wrap text-xs text-[#241715] leading-relaxed">
              {customAnswer.reply}
            </div>
            {customAnswer.rewrittenText && (
              <div className="p-2.5 rounded-lg bg-[#FAF5EB] border border-[#E6DAC6] space-y-2">
                <div className="whitespace-pre-wrap text-[11.5px] max-h-36 overflow-y-auto">
                  {customAnswer.rewrittenText}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy('custom-rewrite', customAnswer.rewrittenText || '')
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DECBB0] bg-white font-semibold text-[#5C0F1B] text-[11px]"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyTextToEditor(customAnswer.rewrittenText || '');
                        onNotify('success', 'Applied SAM rewrite to Print-Ready Editor.');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5C0F1B] text-white font-semibold text-[11px]"
                    >
                      <PenLine className="w-3 h-3" />
                      Insert into Editor
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export default SamWorkbenchPanel;
