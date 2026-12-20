import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Copy, Mic, RotateCcw, Send, X } from 'lucide-react';
import { SamLogo } from './SamLogo';
import { SamLiveModal } from './SamLiveModal';
import { supabase } from '../lib/supabase';
import { getStudioPermissions } from '../studio/permissions';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedActions?: Array<{ label: string; path: string }>;
}

const PUBLIC_CHIPS = [
  'How do I submit my work?',
  'Upload / file size issue',
  'Track my Reference ID',
  'Verify E-Certificate',
];

const STUDIO_CHIPS = [
  'Fix a Studio / upload issue',
  'Draft a polite revision note',
  'Check submission guidelines',
  'Summarize workflow for my role',
];

export const SamCapsule = React.memo(function SamCapsule() {
  const location = useLocation();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [studioAuth, setStudioAuth] = useState<{
    token: string;
    roleLabel: string;
  } | null>(null);

  const [portalStatus, setPortalStatus] = useState<{
    submissionsClosed?: boolean;
    deadline?: string | null;
  }>({});

  const listRef = useRef<HTMLDivElement | null>(null);
  const sendMessageRef = useRef<(text: string) => Promise<void>>(async () => {});
  const isStudioRoute =
    location.pathname.startsWith('/review') || location.pathname.startsWith('/studio');

  // Hide capsule when full-screen ProReviewWorkbench is open
  useEffect(() => {
    const syncWorkbenchFlag = () => {
      setWorkbenchOpen(document.body.dataset.samWorkbenchOpen === '1');
    };
    syncWorkbenchFlag();
    window.addEventListener('sam-workbench-toggle', syncWorkbenchFlag);
    return () => window.removeEventListener('sam-workbench-toggle', syncWorkbenchFlag);
  }, []);

  // Load Studio session & safe public status when drawer or live opens
  useEffect(() => {
    if (!open && !liveOpen) return;
    let active = true;

    const loadContext = async () => {
      if (isStudioRoute) {
        const { data: sessionData } = await supabase.auth.getSession();
        const session = sessionData?.session;
        if (session?.access_token && session.user?.email) {
          const { data: roleRow } = await supabase
            .from('editorial_roles')
            .select('role')
            .ilike('email', session.user.email)
            .maybeSingle();
          if (active && roleRow?.role) {
            const perms = getStudioPermissions(roleRow.role);
            setStudioAuth({
              token: session.access_token,
              roleLabel: perms.displayLabel,
            });
            return;
          }
        }
      }
      if (active) setStudioAuth(null);

      try {
        const { data } = await supabase
          .from('portal_settings')
          .select('submissions_closed, submission_deadline')
          .eq('id', 'sanrachna_2026')
          .maybeSingle();
        if (active && data) {
          setPortalStatus({
            submissionsClosed: Boolean((data as any).submissions_closed),
            deadline: (data as any).submission_deadline || null,
          });
        }
      } catch {
        // Ignore non-fatal status lookup error
      }
    };

    void loadContext();
    return () => {
      active = false;
    };
  }, [open, liveOpen, isStudioRoute]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  const starterChips = useMemo(
    () => (studioAuth ? STUDIO_CHIPS : PUBLIC_CHIPS),
    [studioAuth]
  );

  const sendMessage = useCallback(
    async (textToSend: string) => {
      const trimmed = textToSend.trim();
      if (!trimmed || loading) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      const assistantId = `a-${Date.now() + 1}`;
      const nextHistory = [...messages, userMsg];

      setMessages([...nextHistory, { id: assistantId, role: 'assistant', text: '' }]);
      setInput('');
      setLoading(true);

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        const isStudioMode = Boolean(studioAuth?.token);
        if (isStudioMode && studioAuth) {
          headers.Authorization = `Bearer ${studioAuth.token}`;
        }

        const payload = isStudioMode
          ? {
              mode: 'studio_chat',
              stream: true,
              message: trimmed,
              activeTab: location.pathname,
              history: nextHistory.slice(-8).map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                text: m.text,
              })),
            }
          : {
              mode: 'public_chat',
              stream: true,
              message: trimmed,
              currentPath: location.pathname,
              portalStatus,
              history: nextHistory.slice(-8).map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                text: m.text,
              })),
            };

        const response = await fetch('/api/sam-agent', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });

        if (!response.ok || !response.body) {
          const errJson = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Request failed (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let finalActions: Array<{ label: string; path: string }> = [];

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine.startsWith('data:')) continue;
            const rawJson = trimmedLine.slice(5).trim();
            if (!rawJson) continue;
            try {
              const evt = JSON.parse(rawJson) as {
                token?: string;
                done?: boolean;
                suggestedActions?: Array<{ label: string; path: string }>;
                error?: string;
              };
              if (evt.error) throw new Error(evt.error);
              if (evt.token) {
                accumulated += evt.token;
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, text: accumulated } : m))
                );
              }
              if (evt.suggestedActions && Array.isArray(evt.suggestedActions)) {
                finalActions = evt.suggestedActions;
              }
            } catch (e) {
              if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
                throw e;
              }
            }
          }
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: accumulated || 'I could not generate a response right now.',
                  suggestedActions: finalActions,
                }
              : m
          )
        );
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text:
                    err instanceof Error
                      ? err.message
                      : 'Unable to reach SAM right now. Please try again shortly.',
                }
              : m
          )
        );
      } finally {
        setLoading(false);
      }
    },
    [loading, location.pathname, messages, portalStatus, studioAuth]
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  // Listen for proactive suggestion clicks from anywhere in the app
  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{ prompt?: string; openLive?: boolean }>;
      if (custom.detail?.openLive) {
        setLiveOpen(true);
        return;
      }
      const prompt = custom.detail?.prompt?.trim();
      setOpen(true);
      if (prompt) {
        window.setTimeout(() => {
          void sendMessageRef.current(prompt);
        }, 60);
      }
    };
    window.addEventListener('sam-ask-prompt', handler);
    return () => window.removeEventListener('sam-ask-prompt', handler);
  }, []);

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard error
    }
  }, []);

  if (workbenchOpen) return null;

  return (
    <>
      <div
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[9990] no-print"
        style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 9990 }}
      >
        {!open ? (
          <div className="flex items-center gap-2" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setLiveOpen(true)}
              aria-label="Start SAM Live Voice and Screen Mode"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#1E080D] text-[#F4D993] border border-[#C8A24A]/70 shadow-xl hover:scale-[1.03] transition-all cursor-pointer text-xs font-bold"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 14px',
                borderRadius: '9999px',
                backgroundColor: '#1E080D',
                color: '#F4D993',
                border: '1.5px solid #C8A24A',
                boxShadow: '0 10px 28px rgba(0,0,0,0.32)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Go Live</span>
            </button>

            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Ask SAM AI Assistant"
              className="group inline-flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full bg-[#5C0F1B] text-[#FFFDF9] border-2 border-[#C8A24A] shadow-2xl hover:scale-[1.02] transition-all cursor-pointer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 16px 8px 10px',
                borderRadius: '9999px',
                backgroundColor: '#5C0F1B',
                color: '#FFFDF9',
                border: '2px solid #C8A24A',
                boxShadow: '0 12px 32px rgba(45, 10, 18, 0.42)',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <SamLogo size={24} variant="gold" />
              <span className="text-xs sm:text-sm font-bold tracking-wide">Ask SAM</span>
              <span
                className="w-2 h-2 rounded-full bg-[#E3C26D] shadow-[0_0_8px_rgba(227,194,109,0.9)]"
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '9999px',
                  backgroundColor: '#E3C26D',
                  boxShadow: '0 0 8px rgba(227,194,109,0.9)',
                }}
              />
            </button>
          </div>
        ) : (
          <div
            className="w-[390px] max-w-[calc(100vw-24px)] h-[560px] max-h-[82vh] flex flex-col rounded-2xl bg-[#FFFDF9] text-[#241715] border border-[#DECBB0] shadow-2xl overflow-hidden"
            role="dialog"
            aria-label="SAM AI Concierge"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#5C0F1B] text-[#FFFDF9] border-b border-[#C8A24A]/50">
              <div className="flex items-center gap-2.5 min-w-0">
                <SamLogo size={28} variant="gold" pulse={loading} />
                <div className="min-w-0">
                  <div className="text-sm font-bold tracking-wide leading-tight">SAM</div>
                  <div className="text-[11px] text-[#F4D993] truncate">
                    {studioAuth ? `Studio AI • ${studioAuth.roleLabel}` : 'Sanrachna Assistant'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setLiveOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E080D] border border-[#C8A24A]/60 text-[11px] font-bold text-[#F4D993] hover:bg-[#2F0D15]"
                  title="Open SAM Live Voice + Screen Share"
                >
                  <Mic className="w-3 h-3" />
                  Go Live
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMessages([])}
                    className="p-1.5 rounded-lg text-[#F4D993] hover:bg-white/10"
                    title="Clear chat"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg text-[#FFFDF9] hover:bg-white/10"
                  aria-label="Close SAM"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={listRef}
              data-lenis-prevent
              className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FAF5EB]/60"
            >
              {messages.length === 0 ? (
                <div className="space-y-3 py-2">
                  <div className="p-3.5 rounded-xl bg-white border border-[#E6DAC6] text-xs leading-relaxed text-[#4A372F]">
                    <div className="font-bold text-[#5C0F1B] mb-1">
                      {studioAuth
                        ? `Namaste! SAM is ready for ${studioAuth.roleLabel}.`
                        : 'Namaste! I am SAM, your Sanrachna Guide.'}
                    </div>
                    {studioAuth
                      ? 'Ask me to resolve Studio/upload issues, draft editorial feedback, or tap Go Live to share your screen.'
                      : 'Ask anything about submitting your work, tracking Reference IDs, verifying E-Certificates, or tap Go Live for voice & screen help.'}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A5E4D] px-1">
                      Quick Resolve
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {starterChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => void sendMessage(chip)}
                          className="text-left px-2.5 py-1.5 rounded-xl bg-white border border-[#DECBB0] text-[11.5px] font-semibold text-[#5C0F1B] hover:border-[#C8A24A] hover:bg-[#FAF5EB] transition"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-[#5C0F1B] text-[#FFFDF9] rounded-br-sm'
                          : 'bg-white text-[#241715] border border-[#E6DAC6] rounded-bl-sm shadow-xs'
                      }`}
                    >
                      {msg.text || (loading && msg.role === 'assistant' ? '...' : '')}

                      {msg.role === 'assistant' &&
                        msg.suggestedActions &&
                        msg.suggestedActions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-[#F0E6D6]">
                            {msg.suggestedActions.map((act) => (
                              <button
                                key={`${act.path}-${act.label}`}
                                type="button"
                                onClick={() => {
                                  if (act.path.startsWith('/')) {
                                    navigate(act.path);
                                    setOpen(false);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF5EB] border border-[#C8A24A]/60 text-[11px] font-bold text-[#5C0F1B] hover:bg-[#F2E7D3]"
                              >
                                {act.label}
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            ))}
                          </div>
                        )}
                    </div>

                    {msg.role === 'assistant' && msg.text && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.text)}
                        className="mt-1 ml-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#7A5E4D] hover:text-[#5C0F1B]"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy
                          </>
                        )}
                      </button>
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white border border-[#E6DAC6] w-fit">
                  <SamLogo size={20} variant="maroon" pulse />
                  <span className="text-xs font-semibold text-[#6B5648]">SAM is responding...</span>
                </div>
              )}
            </div>

            {/* Input */}
            <div className="p-3 bg-white border-t border-[#E6DAC6]">
              <div className="flex items-end gap-2">
                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage(input);
                    }
                  }}
                  placeholder="Ask SAM in English, Hindi, or Hinglish..."
                  className="flex-1 resize-none rounded-xl border border-[#DECBB0] bg-[#FAF5EB]/50 px-3 py-2 text-xs sm:text-[13px] text-[#241715] focus:outline-none focus:border-[#5C0F1B] max-h-24"
                />
                <button
                  type="button"
                  onClick={() => void sendMessage(input)}
                  disabled={loading || !input.trim()}
                  className="p-2.5 rounded-xl bg-[#5C0F1B] text-white hover:bg-[#470B14] disabled:opacity-45 shrink-0"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <SamLiveModal
        open={liveOpen}
        onClose={() => setLiveOpen(false)}
        studioToken={studioAuth?.token || null}
        roleLabel={studioAuth?.roleLabel || null}
        currentPath={location.pathname}
      />
    </>
  );
});

export default SamCapsule;
