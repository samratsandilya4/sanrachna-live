import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Check,
  Copy,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SamLogo } from './SamLogo';
import { supabase } from '../lib/supabase';
import { getStudioPermissions } from '../studio/permissions';

type PanelMode = 'chat' | 'live';
type LiveState = 'listening' | 'thinking' | 'speaking' | 'paused';
type VoiceLang = 'hinglish' | 'hi-IN' | 'en-IN';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedActions?: Array<{ label: string; path: string }>;
  isOfflineNotice?: boolean;
}

interface SamCapsuleProps {
  hidden?: boolean;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function stripForSpeech(text: string): string {
  return text.replace(/[*_`#>-]/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

const PUBLIC_PROMPTS = [
  { label: 'How to submit my work', prompt: 'How do I submit my work to Sanrachna Edition I?' },
  { label: 'Track my Reference ID', prompt: 'How do I track my submission status with my Reference ID?' },
  { label: 'Verify E-Certificate', prompt: 'How can I verify and download my official E-Certificate?' },
  { label: 'Fix file upload issue', prompt: 'My file upload is failing or slow. How can I fix it?' },
];

const STUDIO_PROMPTS = [
  { label: 'Fix a Studio issue', prompt: 'Help me troubleshoot a Studio upload or save issue.' },
  { label: 'Draft revision feedback', prompt: 'Draft a polite, constructive Needs Revision note for a contributor.' },
  { label: 'Role workflow guide', prompt: 'Summarize the editorial workflow and actions available for my role.' },
  { label: 'Submission guidelines', prompt: 'Summarize the word count and formatting guidelines for Edition I.' },
];

const AMBIENT_PARTICLES = [
  { left: '12%', top: '18%', size: 3, delay: '0s', dur: '12s' },
  { left: '84%', top: '14%', size: 2.5, delay: '2s', dur: '15s' },
  { left: '22%', top: '62%', size: 2, delay: '4s', dur: '11s' },
  { left: '76%', top: '54%', size: 3, delay: '1.5s', dur: '16s' },
  { left: '46%', top: '26%', size: 2, delay: '3s', dur: '14s' },
  { left: '64%', top: '78%', size: 2.5, delay: '5s', dur: '13s' },
  { left: '14%', top: '82%', size: 2, delay: '2.5s', dur: '17s' },
  { left: '88%', top: '38%', size: 2, delay: '6s', dur: '12s' },
];

const WAVEFORM_BARS = [0.45, 0.85, 0.6, 1, 0.72, 0.92, 0.55, 0.8, 0.48];

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        const renderInline = (segment: string) =>
          segment.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={pIdx} className="font-semibold text-[#FFFDF9]">
                  {part.slice(2, -2)}
                </strong>
              );
            }
            return <React.Fragment key={pIdx}>{part}</React.Fragment>;
          });

        if (/^[-•*]\s+/.test(trimmed)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-[7px] w-1 h-1 rounded-full bg-[#D4B05E] shrink-0" />
              <span>{renderInline(trimmed.replace(/^[-•*]\s+/, ''))}</span>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="font-semibold text-[#E5C675] shrink-0">{numMatch[1]}</span>
              <span>{renderInline(numMatch[2])}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="m-0">
            {renderInline(line)}
          </p>
        );
      })}
    </div>
  );
}

export const SamCapsule = React.memo(function SamCapsule({ hidden = false }: SamCapsuleProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<PanelMode>('chat');
  const [hoverTip, setHoverTip] = useState(false);

  // Visibility gates
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [introActive, setIntroActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Smart positioning & scroll-calming state
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [scrollingDown, setScrollingDown] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);

  // Shared conversation transcript across Chat & Live
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live voice state
  const [liveState, setLiveState] = useState<LiveState>('paused');
  const [voiceLang, setVoiceLang] = useState<VoiceLang>('hinglish');
  const [muted, setMuted] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [liveError, setLiveError] = useState('');

  // Shared Screen Share / Mobile Snap state
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [snappedFrame, setSnappedFrame] = useState<string | null>(null);
  const [snappedPreviewUrl, setSnappedPreviewUrl] = useState<string | null>(null);

  const [studioAuth, setStudioAuth] = useState<{
    token: string;
    roleKey: string;
    roleLabel: string;
  } | null>(null);

  const [portalStatus, setPortalStatus] = useState<{
    submissionsClosed?: boolean;
    deadline?: string | null;
  }>({});

  const listRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const snapInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const messagesRef = useRef<ChatMessage[]>([]);
  const liveStateRef = useRef<LiveState>('paused');
  const mutedRef = useRef(false);
  const modeRef = useRef<PanelMode>('chat');
  const sendMessageRef = useRef<(text: string, opts?: { forVoice?: boolean }) => Promise<void>>(
    async () => {}
  );

  const isStudioRoute =
    location.pathname.startsWith('/review') || location.pathname.startsWith('/studio');
  const isSubmitRoute = location.pathname.startsWith('/submit');
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const displayMediaSupported = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function'),
    []
  );

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    liveStateRef.current = liveState;
  }, [liveState]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // Listen for intro video, Workbench modal, and fullscreen changes
  useEffect(() => {
    const syncVisibility = () => {
      setIntroActive(document.body.dataset.samIntroActive === '1');
      setWorkbenchOpen(document.body.dataset.samWorkbenchOpen === '1');
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncVisibility();
    window.addEventListener('sam-visibility-sync', syncVisibility);
    window.addEventListener('sam-workbench-toggle', syncVisibility);
    document.addEventListener('fullscreenchange', syncVisibility);
    return () => {
      window.removeEventListener('sam-visibility-sync', syncVisibility);
      window.removeEventListener('sam-workbench-toggle', syncVisibility);
      document.removeEventListener('fullscreenchange', syncVisibility);
    };
  }, []);

  // Track viewport size for smart mobile/desktop positioning
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Calm orb opacity/scale gently when scrolling down fast
  useEffect(() => {
    let lastY = window.scrollY;
    let idleTimer: number | undefined;

    const onScroll = () => {
      const currY = window.scrollY;
      if (currY - lastY > 14) {
        setScrollingDown(true);
      } else if (lastY - currY > 8) {
        setScrollingDown(false);
      }
      lastY = currY;
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => setScrollingDown(false), 450);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
    };
  }, []);

  // Footer clearance via IntersectionObserver
  useEffect(() => {
    const footer = document.querySelector('footer');
    if (!footer || typeof IntersectionObserver === 'undefined') {
      setFooterVisible(false);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        setFooterVisible(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.08 }
    );
    io.observe(footer);
    return () => io.disconnect();
  }, [location.pathname]);

  // Attach MediaStream to live video element
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (screenStream) {
      vid.srcObject = screenStream;
      void vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [screenStream, mode, open]);

  // Load Studio session & safe public status when opened
  useEffect(() => {
    if (!open) return;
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
              roleKey: perms.roleKey,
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
        // Non-fatal
      }
    };

    void loadContext();
    return () => {
      active = false;
    };
  }, [open, isStudioRoute]);

  useEffect(() => {
    if (listRef.current && mode === 'chat') {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open, mode]);

  const stopSpeechOutput = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const stopScreenShare = useCallback(() => {
    setScreenStream((prev) => {
      if (prev) prev.getTracks().forEach((t) => t.stop());
      return null;
    });
  }, []);

  const captureCurrentFrame = useCallback((): { mimeType: 'image/jpeg'; data: string } | null => {
    if (screenStream && videoRef.current && videoRef.current.videoWidth > 0) {
      const vid = videoRef.current;
      const scale = Math.min(1, 1280 / vid.videoWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vid.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(vid.videoHeight * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        return {
          mimeType: 'image/jpeg',
          data: dataUrl.replace(/^data:image\/jpeg;base64,/, ''),
        };
      }
    }
    if (snappedFrame) return { mimeType: 'image/jpeg', data: snappedFrame };
    return null;
  }, [screenStream, snappedFrame]);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setLiveState('paused');
      return;
    }
    stopRecognition();

    try {
      const rec = new Ctor();
      rec.lang = voiceLang === 'hi-IN' ? 'hi-IN' : 'en-IN';
      rec.continuous = false;
      rec.interimResults = true;

      rec.onresult = (event: any) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalText += t;
          else interim += t;
        }
        setInterimText(interim);
        if (finalText.trim()) {
          setInterimText('');
          void sendMessageRef.current(finalText.trim(), { forVoice: true });
        }
      };

      rec.onerror = (event: any) => {
        if (event?.error === 'not-allowed') {
          setLiveError('Microphone access was denied. Enable mic permission or use Chat.');
          setLiveState('paused');
        }
      };

      rec.onend = () => {
        if (modeRef.current === 'live' && liveStateRef.current === 'listening') {
          try {
            rec.start();
          } catch {
            setLiveState('paused');
          }
        }
      };

      recognitionRef.current = rec;
      setLiveError('');
      setLiveState('listening');
      rec.start();
    } catch {
      setLiveState('paused');
    }
  }, [stopRecognition, voiceLang]);

  const speakReply = useCallback(
    (text: string) => {
      if (
        modeRef.current !== 'live' ||
        mutedRef.current ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        if (modeRef.current === 'live' && speechSupported) startListening();
        else setLiveState('paused');
        return;
      }

      stopSpeechOutput();
      const clean = stripForSpeech(text);
      if (!clean) {
        if (speechSupported) startListening();
        else setLiveState('paused');
        return;
      }

      const utter = new SpeechSynthesisUtterance(clean);
      const voices = window.speechSynthesis.getVoices();
      const preferLang = voiceLang === 'hi-IN' ? 'hi-IN' : 'en-IN';
      const picked =
        voices.find((v) => v.lang.toLowerCase() === preferLang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (picked) utter.voice = picked;
      utter.lang = picked?.lang || preferLang;
      utter.rate = 1.05;

      utter.onstart = () => setLiveState('speaking');
      utter.onend = () => {
        if (modeRef.current === 'live' && liveStateRef.current === 'speaking') {
          if (speechSupported) startListening();
          else setLiveState('paused');
        }
      };
      utter.onerror = () => setLiveState('paused');

      setLiveState('speaking');
      window.speechSynthesis.speak(utter);
    },
    [speechSupported, startListening, stopSpeechOutput, voiceLang]
  );

  const sendMessage = useCallback(
    async (textToSend: string, opts?: { forVoice?: boolean }) => {
      const trimmed = textToSend.trim();
      if (!trimmed || loading) return;
      const isVoice = Boolean(opts?.forVoice);

      if (isVoice) {
        stopRecognition();
        stopSpeechOutput();
        setLiveState('thinking');
      }

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      const assistantId = `a-${Date.now() + 1}`;
      const historyPayload = [...messagesRef.current, userMsg].slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        text: m.text,
      }));

      setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', text: '' }]);
      setInput('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      setLoading(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const isStudioMode = Boolean(studioAuth?.token);
        if (isStudioMode && studioAuth) {
          headers.Authorization = `Bearer ${studioAuth.token}`;
        }

        const screenFrame = captureCurrentFrame();
        const payload = isVoice
          ? {
              mode: 'live_turn',
              stream: true,
              forVoice: true,
              message: trimmed,
              activeTab: location.pathname,
              screenFrame,
              history: historyPayload,
            }
          : isStudioMode
            ? {
                mode: 'studio_chat',
                stream: true,
                message: trimmed,
                activeTab: location.pathname,
                screenFrame,
                history: historyPayload,
              }
            : {
                mode: 'public_chat',
                stream: true,
                message: trimmed,
                currentPath: location.pathname,
                portalStatus,
                screenFrame,
                history: historyPayload,
              };

        const response = await fetch('/api/sam-agent', {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify(payload),
        });

        if (response.status === 503) {
          const isWebmaster = studioAuth?.roleKey === 'webmaster';
          const offlineText = isWebmaster
            ? 'SAM is currently offline. Add GEMINI_API_KEY in Vercel → Settings → Environment Variables and redeploy to activate SAM.'
            : 'SAM is temporarily offline for maintenance. Meanwhile, you can use Submit, Track, or Verify directly.';
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: offlineText,
                    isOfflineNotice: true,
                    suggestedActions: isWebmaster
                      ? []
                      : [
                          { label: 'Submit', path: '/submit' },
                          { label: 'Track', path: '/track' },
                          { label: 'Verify', path: '/verify' },
                        ],
                  }
                : m
            )
          );
          if (isVoice) setLiveState('paused');
          return;
        }

        if (!response.ok || !response.body) {
          const errJson = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Unable to reach SAM (${response.status}).`);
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
              if (e instanceof Error && e.message !== 'Unexpected end of JSON input') throw e;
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

        if (isVoice && accumulated.trim()) {
          speakReply(accumulated);
        } else if (isVoice) {
          setLiveState('paused');
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to reach SAM right now. Please try again shortly.';
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, text: msg } : m))
        );
        if (isVoice) {
          setLiveError(msg);
          setLiveState('paused');
        }
      } finally {
        setLoading(false);
        abortControllerRef.current = null;
      }
    },
    [
      captureCurrentFrame,
      loading,
      location.pathname,
      portalStatus,
      speakReply,
      stopRecognition,
      stopSpeechOutput,
      studioAuth,
    ]
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  // Manage Live lifecycle cleanly
  useEffect(() => {
    if (open && mode === 'live') {
      if (speechSupported) {
        startListening();
      } else {
        setLiveState('paused');
        setLiveError('Voice recognition is unavailable in this browser. Switch to Chat to type.');
      }
      return () => {
        abortControllerRef.current?.abort();
        stopRecognition();
        stopSpeechOutput();
      };
    }

    stopRecognition();
    stopSpeechOutput();
    if (!open) {
      abortControllerRef.current?.abort();
      stopScreenShare();
      setSnappedFrame(null);
      setSnappedPreviewUrl(null);
      setLiveState('paused');
    }
  }, [open, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle proactive suggestion clicks
  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{ prompt?: string; openLive?: boolean }>;
      setOpen(true);
      if (custom.detail?.openLive) {
        setMode('live');
        return;
      }
      setMode('chat');
      const prompt = custom.detail?.prompt?.trim();
      if (prompt) {
        window.setTimeout(() => {
          void sendMessageRef.current(prompt);
        }, 80);
      }
    };
    window.addEventListener('sam-ask-prompt', handler);
    return () => window.removeEventListener('sam-ask-prompt', handler);
  }, []);

  const handleToggleScreenShare = async () => {
    if (screenStream) {
      stopScreenShare();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 5 },
        audio: false,
      });
      const [track] = stream.getVideoTracks();
      if (track) track.onended = () => setScreenStream(null);
      setSnappedFrame(null);
      setSnappedPreviewUrl(null);
      setScreenStream(stream);
    } catch {
      setLiveError('Screen share was cancelled or blocked.');
    }
  };

  const handleSnapImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Decode failed'));
        el.src = dataUrl;
      });
      const scale = Math.min(1, 1280 / Math.max(1, img.naturalWidth));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const jpeg = canvas.toDataURL('image/jpeg', 0.72);
        setSnappedPreviewUrl(jpeg);
        setSnappedFrame(jpeg.replace(/^data:image\/jpeg;base64,/, ''));
      }
    } catch {
      setLiveError('Could not process image.');
    }
  };

  const handleLiveOrbPress = () => {
    if (liveState === 'speaking' || liveState === 'thinking') {
      abortControllerRef.current?.abort();
      stopSpeechOutput();
      if (speechSupported) startListening();
      else setLiveState('paused');
      return;
    }
    if (liveState === 'listening') {
      stopRecognition();
      setLiveState('paused');
      return;
    }
    if (speechSupported) startListening();
  };

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  }, []);

  // Compute strict visibility gate
  const shouldHide = hidden || introActive || workbenchOpen || isFullscreen;

  // Smart page- & content-aware positioning
  const bottomOffset = (() => {
    if (open) return isMobile ? '12px' : '20px';
    if (isSubmitRoute && isMobile) return '84px';
    if (isSubmitRoute) return '24px';
    if (isStudioRoute && isMobile) return '64px';
    if (isStudioRoute) return '24px';
    if (footerVisible) return isMobile ? '72px' : '82px';
    return isMobile ? '16px' : '20px';
  })();

  const rightOffset = isSubmitRoute && !isMobile ? '24px' : isMobile ? '16px' : '20px';

  const quickPrompts = studioAuth ? STUDIO_PROMPTS : PUBLIC_PROMPTS;
  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
  const hasVisualAttached = Boolean(screenStream || snappedFrame);
  const orbSize = isMobile ? 50 : 56;
  const logoOrbState =
    liveState === 'paused' ? 'idle' : liveState;

  return (
    <div
      className="no-print sam-motion"
      style={{
        position: 'fixed',
        bottom: bottomOffset,
        right: rightOffset,
        zIndex: 9990,
        opacity: shouldHide ? 0 : !open && scrollingDown ? 0.78 : 1,
        transform: shouldHide
          ? 'scale(0.75)'
          : !open && scrollingDown
            ? 'scale(0.95)'
            : 'scale(1)',
        pointerEvents: shouldHide ? 'none' : 'auto',
        transition: 'opacity 260ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1), bottom 260ms ease, right 260ms ease',
      }}
      aria-hidden={shouldHide}
    >
      {/* Hidden mobile snap input shared between Chat & Live */}
      <input
        ref={snapInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleSnapImageChange}
        className="hidden"
      />

      {!open ? (
        /* REFINED ANIMATED CIRCULAR ORBITAL ORB */
        <div
          style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
          onMouseEnter={() => setHoverTip(true)}
          onMouseLeave={() => setHoverTip(false)}
        >
          {/* Frosted hover mini-tooltip pill on desktop */}
          {!isMobile && (
            <span
              className="sam-motion"
              style={{
                position: 'absolute',
                right: `${orbSize + 10}px`,
                whiteSpace: 'nowrap',
                padding: '6px 12px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(27, 5, 9, 0.86)',
                backdropFilter: 'blur(12px)',
                color: '#FBF5EC',
                border: '1px solid rgba(212, 176, 94, 0.38)',
                boxShadow: '0 8px 24px rgba(25, 4, 8, 0.35)',
                fontSize: '12px',
                fontWeight: 600,
                letterSpacing: '0.02em',
                opacity: hoverTip ? 1 : 0,
                transform: hoverTip ? 'translateX(0)' : 'translateX(8px)',
                pointerEvents: 'none',
                transition: 'opacity 200ms ease, transform 200ms ease',
              }}
            >
              Ask SAM
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              setHoverTip(false);
              setOpen(true);
            }}
            onFocus={() => setHoverTip(true)}
            onBlur={() => setHoverTip(false)}
            aria-label="Ask SAM AI Assistant"
            style={{
              position: 'relative',
              width: `${orbSize}px`,
              height: `${orbSize}px`,
              borderRadius: '9999px',
              backgroundColor: 'rgba(59, 9, 18, 0.92)',
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
              border: '1px solid rgba(212, 176, 94, 0.42)',
              boxShadow: '0 12px 32px rgba(25, 4, 8, 0.42), inset 0 1px 0 rgba(255, 240, 210, 0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {/* Ambient breathing gold-rose halo */}
            <span
              className="sam-motion"
              style={{
                position: 'absolute',
                inset: '-5px',
                borderRadius: '9999px',
                background:
                  'radial-gradient(circle, rgba(212,176,94,0.28) 0%, rgba(168,46,68,0.16) 52%, transparent 74%)',
                animation: 'sam-orb-halo 4.2s ease-in-out infinite',
                pointerEvents: 'none',
              }}
            />

            {/* Delicate rotating partial orbital arc SVG */}
            <svg
              width={orbSize + 8}
              height={orbSize + 8}
              viewBox="0 0 64 64"
              fill="none"
              className="sam-motion"
              style={{
                position: 'absolute',
                inset: '-4px',
                pointerEvents: 'none',
                animation: 'sam-orbit-slow 9s linear infinite',
              }}
            >
              <circle
                cx="32"
                cy="32"
                r="30.5"
                stroke="#D4B05E"
                strokeOpacity="0.65"
                strokeWidth="1.2"
                strokeDasharray="48 144"
                strokeLinecap="round"
              />
            </svg>

            <SamLogo size={isMobile ? 28 : 32} variant="maroon" />

            {/* Live status dot on top-right rim */}
            <span
              style={{
                position: 'absolute',
                top: '2px',
                right: '2px',
                width: '9px',
                height: '9px',
                borderRadius: '9999px',
                backgroundColor: '#D4B05E',
                border: '1.5px solid #2A080E',
                boxShadow: '0 0 8px rgba(212,176,94,0.85)',
              }}
            />
          </button>
        </div>
      ) : (
        /* FUTURISTIC DARK-FROSTED GLASS PANEL WITH /sam-chat-bg.png */
        <div
          className={`relative flex flex-col rounded-3xl overflow-hidden border border-[#D4B05E]/30 shadow-[0_28px_72px_rgba(12,2,4,0.62)] transition-all duration-200 max-w-[calc(100vw-20px)] h-[620px] max-h-[85vh] ${
            expanded ? 'w-[540px]' : 'w-[410px]'
          }`}
          style={{
            background:
              'linear-gradient(160deg, #2A080E 0%, #190408 55%, #120306 100%)',
            color: '#FBF5EC',
          }}
          role="dialog"
          aria-label="SAM AI Assistant"
        >
          {/* Layer 0: Full-bleed Rose & Gold Orbital Wallpaper */}
          <img
            src="/sam-chat-bg.png"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
          />

          {/* Layer 1: Dark Translucent Velvet-Obsidian Glass Scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#1B0509]/55 via-[#180408]/68 to-[#120306]/88 backdrop-blur-[2px]"
          />

          {/* Layer 2: Subtle CSS Floating Luminous Gold Micro-Particles */}
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
            {AMBIENT_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                className="sam-motion absolute rounded-full bg-[#E5C675]"
                style={{
                  left: p.left,
                  top: p.top,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  boxShadow: '0 0 8px rgba(229,198,117,0.75)',
                  animation: `sam-float ${p.dur} ease-in-out ${p.delay} infinite`,
                }}
              />
            ))}
          </div>

          {/* Sleek Frosted Glass Header */}
          <header className="relative z-10 flex items-center justify-between gap-2 px-4 py-3 bg-[#1B0509]/45 backdrop-blur-xl border-b border-[#D4B05E]/20 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <SamLogo
                size={26}
                variant="maroon"
                state={mode === 'live' ? logoOrbState : loading ? 'thinking' : 'idle'}
              />
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="text-[15px] font-bold text-[#FFFDF9] leading-none"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  SAM
                </span>
                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold tracking-wide bg-white/10 text-[#E6C778] border border-[#D4B05E]/25 truncate">
                  {studioAuth ? `${studioAuth.roleLabel} Desk` : 'Sanrachna AI'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {/* Glass Segmented Chat | Live Switcher */}
              <div className="inline-flex p-0.5 rounded-full bg-black/30 border border-[#D4B05E]/25 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setMode('chat')}
                  className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                    mode === 'chat'
                      ? 'bg-[#D4B05E] text-[#1D0509]'
                      : 'text-[#E5D6CE] hover:text-white'
                  }`}
                >
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => setMode('live')}
                  className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                    mode === 'live'
                      ? 'bg-[#D4B05E] text-[#1D0509]'
                      : 'text-[#E5D6CE] hover:text-white'
                  }`}
                >
                  Live
                </button>
              </div>

              {messages.length > 0 && mode === 'chat' && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="p-1.5 rounded-lg text-[#DECFC8] hover:bg-white/10 cursor-pointer"
                  title="Clear conversation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="hidden sm:inline-flex p-1.5 rounded-lg text-[#DECFC8] hover:bg-white/10 cursor-pointer"
                title={expanded ? 'Compact panel' : 'Expand panel'}
              >
                {expanded ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-[#DECFC8] hover:bg-white/10 cursor-pointer"
                aria-label="Close SAM"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {mode === 'chat' ? (
            /* ==================== FROSTED CHAT VIEW ==================== */
            <>
              <div
                ref={listRef}
                data-lenis-prevent
                className="relative z-10 flex-1 overflow-y-auto px-4 py-4 space-y-3.5"
              >
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-1">
                    <div
                      className="p-2 rounded-full"
                      style={{ boxShadow: '0 0 36px rgba(212,176,94,0.28)' }}
                    >
                      <SamLogo size={46} variant="maroon" />
                    </div>
                    <h2
                      className="mt-3.5 text-[20px] font-bold text-[#FFFDF9]"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      {studioAuth
                        ? `Studio AI ready, ${studioAuth.roleLabel}.`
                        : 'How can I help with Sanrachna?'}
                    </h2>
                    <p className="mt-1 text-[12px] text-[#DECFC8]/85 max-w-[280px]">
                      Ask in English, Hindi, or Hinglish — or switch to Live for voice and screen vision.
                    </p>

                    <div className="mt-5 w-full grid grid-cols-2 gap-2 text-left">
                      {quickPrompts.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => void sendMessage(item.prompt)}
                          className="p-3 rounded-2xl bg-white/[0.08] backdrop-blur-md border border-white/[0.14] hover:border-[#D4B05E]/55 hover:bg-white/[0.12] transition text-[12px] font-medium text-[#FBF5EC] leading-snug cursor-pointer"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[88%] px-4 py-2.5 text-[13px] leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-gradient-to-br from-[#7A182B]/90 to-[#520D19]/90 border border-[#D4B05E]/25 text-[#FFF8EF] rounded-2xl rounded-br-sm shadow-lg'
                            : 'bg-white/[0.08] backdrop-blur-md border border-white/[0.12] text-[#F9F2E8] rounded-2xl rounded-bl-sm'
                        }`}
                      >
                        {msg.text ? (
                          msg.role === 'assistant' ? (
                            renderFormattedText(msg.text)
                          ) : (
                            <span className="whitespace-pre-wrap">{msg.text}</span>
                          )
                        ) : (
                          <div className="flex items-center gap-1.5 py-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D4B05E] animate-bounce" />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#D4B05E] animate-bounce"
                              style={{ animationDelay: '120ms' }}
                            />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#D4B05E] animate-bounce"
                              style={{ animationDelay: '240ms' }}
                            />
                          </div>
                        )}

                        {msg.role === 'assistant' &&
                          msg.suggestedActions &&
                          msg.suggestedActions.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-white/10">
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
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D4B05E]/15 border border-[#D4B05E]/40 text-[11px] font-semibold text-[#F6E3B0] hover:bg-[#D4B05E]/25 cursor-pointer"
                                >
                                  {act.label}
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              ))}
                            </div>
                          )}
                      </div>

                      {msg.role === 'assistant' && msg.text && !msg.isOfflineNotice && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.text)}
                          className="mt-1 ml-1 inline-flex items-center gap-1 text-[10px] font-medium text-[#D5C3BA]/75 hover:text-[#F6E3B0] transition cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-300" /> Copied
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
              </div>

              {/* Floating Glass Composer Bar */}
              <div className="relative z-10 p-3 shrink-0 space-y-2">
                {hasVisualAttached && (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#1A060B]/75 backdrop-blur-xl border border-[#D4B05E]/30 text-[11px] text-[#FBF5EC]">
                    <div className="flex items-center gap-2 min-w-0">
                      {snappedPreviewUrl ? (
                        <img
                          src={snappedPreviewUrl}
                          alt="Attached"
                          className="w-7 h-7 rounded object-cover border border-[#D4B05E]/40"
                        />
                      ) : (
                        <Monitor className="w-4 h-4 text-[#D4B05E] shrink-0" />
                      )}
                      <span className="truncate font-medium">
                        {screenStream ? 'Live screen attached' : 'Image attached'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        stopScreenShare();
                        setSnappedFrame(null);
                        setSnappedPreviewUrl(null);
                      }}
                      className="text-[11px] font-semibold text-[#E5C675] hover:text-white cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-1.5 px-2.5 py-2 rounded-2xl bg-[#1A060B]/70 backdrop-blur-xl border border-[#D4B05E]/30 focus-within:border-[#D4B05E]/70 shadow-lg transition">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.min(96, e.target.scrollHeight)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendMessage(input);
                      }
                    }}
                    placeholder="Ask SAM in English, Hindi, or Hinglish..."
                    className="flex-1 resize-none bg-transparent text-[13px] text-[#FFF8EF] placeholder:text-[#D5C3BA]/60 focus:outline-none py-1 px-1 max-h-24"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      if (displayMediaSupported) void handleToggleScreenShare();
                      else snapInputRef.current?.click();
                    }}
                    className={`p-1.5 rounded-full transition cursor-pointer ${
                      hasVisualAttached
                        ? 'bg-[#D4B05E]/25 text-[#F6E3B0]'
                        : 'text-[#D5C3BA] hover:bg-white/10 hover:text-white'
                    }`}
                    title={displayMediaSupported ? 'Share Screen' : 'Attach / Snap Photo'}
                  >
                    {displayMediaSupported ? (
                      <Monitor className="w-4 h-4" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('live')}
                    className="p-1.5 rounded-full text-[#D5C3BA] hover:bg-white/10 hover:text-white transition cursor-pointer"
                    title="Switch to Live Voice"
                  >
                    <Mic className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void sendMessage(input)}
                    disabled={loading || !input.trim()}
                    className="w-8 h-8 rounded-full bg-[#D4B05E] text-[#1E0509] flex items-center justify-center hover:bg-[#E5C675] disabled:opacity-35 shrink-0 cursor-pointer transition"
                    aria-label="Send message"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* ==================== MODERN ANIMATED LIVE STAGE ==================== */
            <div className="relative z-10 flex-1 flex flex-col justify-between p-4 min-h-0">
              {/* Top Translucent Status Pills */}
              <div className="flex items-center justify-between gap-2">
                <select
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as VoiceLang)}
                  className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-[#D4B05E]/35 text-[11px] font-semibold text-[#F6E3B0] focus:outline-none"
                  aria-label="Voice Language"
                >
                  <option value="hinglish" className="text-[#23181A]">
                    Hinglish
                  </option>
                  <option value="hi-IN" className="text-[#23181A]">
                    Hindi
                  </option>
                  <option value="en-IN" className="text-[#23181A]">
                    English
                  </option>
                </select>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-[#D4B05E]/35 text-[10.5px] font-bold tracking-wider text-[#F6E3B0]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4B05E] animate-pulse" />
                  {liveState === 'listening'
                    ? 'Listening'
                    : liveState === 'thinking'
                      ? 'Thinking'
                      : liveState === 'speaking'
                        ? 'Speaking'
                        : 'Ready'}
                </span>
              </div>

              {/* Active Screen Share Mini-Preview Chip */}
              {hasVisualAttached && (
                <div className="mt-3 relative rounded-2xl overflow-hidden border border-[#D4B05E]/45 bg-black/50 backdrop-blur-md">
                  <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600/90 text-white text-[9.5px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    LIVE SCREEN
                  </span>
                  {screenStream ? (
                    <video
                      ref={videoRef}
                      muted
                      playsInline
                      className="w-full h-24 object-cover"
                    />
                  ) : snappedPreviewUrl ? (
                    <img
                      src={snappedPreviewUrl}
                      alt="Snapped frame"
                      className="w-full h-24 object-cover"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      stopScreenShare();
                      setSnappedFrame(null);
                      setSnappedPreviewUrl(null);
                    }}
                    className="absolute top-2 right-2 px-2.5 py-0.5 rounded-full bg-black/75 text-[#F6E3B0] text-[10px] font-semibold border border-[#D4B05E]/40 cursor-pointer"
                  >
                    Stop
                  </button>
                </div>
              )}

              {/* Reactive Orbital Visualizer + Audio Waveform Bars */}
              <div className="flex-1 flex flex-col items-center justify-center py-2 min-h-0">
                <button
                  type="button"
                  onClick={handleLiveOrbPress}
                  className="relative flex items-center justify-center w-44 h-44 rounded-full cursor-pointer focus:outline-none"
                  aria-label="Toggle listening or interrupt SAM"
                >
                  {/* Outer rotating gold arc */}
                  <svg
                    width="176"
                    height="176"
                    viewBox="0 0 176 176"
                    fill="none"
                    className="sam-motion absolute inset-0 pointer-events-none"
                    style={{
                      animation: `sam-orbit-slow ${liveState === 'thinking' ? '4s' : '11s'} linear infinite`,
                    }}
                  >
                    <circle
                      cx="88"
                      cy="88"
                      r="82"
                      stroke="#D4B05E"
                      strokeOpacity="0.52"
                      strokeWidth="1.2"
                      strokeDasharray="110 150 60 190"
                      strokeLinecap="round"
                    />
                  </svg>

                  {/* Counter-rotating rose-gold inner arc */}
                  <svg
                    width="148"
                    height="148"
                    viewBox="0 0 148 148"
                    fill="none"
                    className="sam-motion absolute pointer-events-none"
                    style={{
                      animation: `sam-orbit-rev ${liveState === 'speaking' ? '5s' : '14s'} linear infinite`,
                    }}
                  >
                    <circle
                      cx="74"
                      cy="74"
                      r="68"
                      stroke="#D98B98"
                      strokeOpacity="0.45"
                      strokeWidth="1"
                      strokeDasharray="70 120 40 190"
                      strokeLinecap="round"
                    />
                  </svg>

                  {/* Glowing core */}
                  <span
                    className="absolute w-24 h-24 rounded-full bg-[#360A12]/90 backdrop-blur-md border border-[#D4B05E]/55"
                    style={{
                      boxShadow:
                        liveState === 'speaking' || liveState === 'listening'
                          ? '0 0 52px rgba(212,176,94,0.34)'
                          : '0 0 28px rgba(212,176,94,0.18)',
                    }}
                  />

                  <SamLogo size={60} variant="maroon" state={logoOrbState} />
                </button>

                {/* Animated Audio Waveform Bars */}
                <div className="mt-2 flex items-center justify-center gap-1 h-7" aria-hidden="true">
                  {WAVEFORM_BARS.map((heightRatio, idx) => {
                    const isActive = liveState === 'speaking' || liveState === 'listening';
                    return (
                      <span
                        key={idx}
                        className="sam-motion w-1 rounded-full bg-gradient-to-t from-[#B78B36] to-[#F4D993]"
                        style={{
                          height: `${Math.round(heightRatio * 24)}px`,
                          transformOrigin: 'center',
                          opacity: isActive ? 0.95 : liveState === 'thinking' ? 0.55 : 0.28,
                          transform: isActive ? undefined : 'scaleY(0.28)',
                          animation: isActive
                            ? `sam-wave ${liveState === 'speaking' ? '0.65s' : '1.05s'} ease-in-out ${idx * 0.08}s infinite`
                            : 'none',
                        }}
                      />
                    );
                  })}
                </div>

                {/* Centered Translucent Caption Card */}
                <div className="mt-4 w-full px-3.5 py-2.5 rounded-2xl bg-white/[0.08] backdrop-blur-md border border-white/[0.12] text-center space-y-1">
                  {liveError && (
                    <p className="text-[11px] text-rose-200 leading-snug">{liveError}</p>
                  )}
                  <p className="text-[12px] text-[#F9F2E8] leading-relaxed line-clamp-3 m-0">
                    {interimText
                      ? `“${interimText}”`
                      : liveState === 'speaking' && lastAssistantMsg?.text
                        ? lastAssistantMsg.text
                        : lastUserMsg?.text
                          ? `You: ${lastUserMsg.text}`
                          : 'Tap the orb or speak naturally in Hinglish, Hindi, or English.'}
                  </p>
                </div>
              </div>

              {/* Floating Circular Glass Bottom Dock */}
              <div className="flex items-center justify-center gap-3 pb-1">
                <button
                  type="button"
                  onClick={handleLiveOrbPress}
                  className={`w-12 h-12 rounded-full flex items-center justify-center border backdrop-blur-md transition cursor-pointer ${
                    liveState === 'listening'
                      ? 'bg-[#D4B05E] text-[#1D0509] border-[#F6E4B4] shadow-[0_0_24px_rgba(212,176,94,0.45)]'
                      : 'bg-white/10 text-[#FFFDF9] border-[#D4B05E]/45 hover:bg-white/15'
                  }`}
                  title={liveState === 'listening' ? 'Pause Mic' : 'Speak / Interrupt'}
                >
                  {liveState === 'speaking' || liveState === 'thinking' ? (
                    <MicOff className="w-5 h-5" />
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (displayMediaSupported) void handleToggleScreenShare();
                    else snapInputRef.current?.click();
                  }}
                  className={`w-12 h-12 rounded-full flex items-center justify-center border backdrop-blur-md transition cursor-pointer ${
                    hasVisualAttached
                      ? 'bg-[#D4B05E]/25 text-[#F6E4B4] border-[#D4B05E]'
                      : 'bg-white/10 text-[#FFFDF9] border-white/20 hover:bg-white/15'
                  }`}
                  title={displayMediaSupported ? 'Share Screen' : 'Snap Photo'}
                >
                  {screenStream ? (
                    <MonitorOff className="w-5 h-5" />
                  ) : displayMediaSupported ? (
                    <Monitor className="w-5 h-5" />
                  ) : (
                    <Camera className="w-5 h-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setMuted((m) => {
                      if (!m) stopSpeechOutput();
                      return !m;
                    })
                  }
                  className={`w-12 h-12 rounded-full flex items-center justify-center border backdrop-blur-md transition cursor-pointer ${
                    muted
                      ? 'bg-rose-900/50 text-rose-200 border-rose-400/50'
                      : 'bg-white/10 text-[#FFFDF9] border-white/20 hover:bg-white/15'
                  }`}
                  title={muted ? 'Unmute Voice' : 'Mute Voice'}
                >
                  {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>

                <button
                  type="button"
                  onClick={() => setMode('chat')}
                  className="w-12 h-12 rounded-full flex items-center justify-center bg-white/10 backdrop-blur-md text-[#FFFDF9] border border-white/20 hover:bg-white/15 transition cursor-pointer"
                  title="Switch to Chat"
                >
                  <MessageSquare className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default SamCapsule;
