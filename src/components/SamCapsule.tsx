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
  RefreshCw,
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
  retryPrompt?: string;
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

function cleanUserFacingError(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return 'SAM could not respond right now. Please try again.';
  if (/^\s*[\[{]/.test(s) || s.length > 220) {
    return 'SAM could not respond right now. Please try again in a moment.';
  }
  return s;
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
  { left: '12%', top: '18%', size: 2.5, delay: '0s', dur: '13s' },
  { left: '84%', top: '14%', size: 2, delay: '2s', dur: '16s' },
  { left: '20%', top: '64%', size: 2, delay: '4s', dur: '12s' },
  { left: '78%', top: '52%', size: 2.5, delay: '1.5s', dur: '17s' },
  { left: '48%', top: '24%', size: 2, delay: '3s', dur: '15s' },
  { left: '66%', top: '79%', size: 2, delay: '5s', dur: '14s' },
];

const WAVEFORM_BASE = [0.38, 0.72, 0.54, 0.96, 0.68, 0.88, 0.48, 0.76, 0.4];
const ROUTE_LINK_REGEX = /^\/(?:[a-zA-Z0-9\-_]+(?:\/[a-zA-Z0-9\-_:]+)*)?$/;

function renderFormattedText(text: string, onNavigate: (path: string) => void) {
  const lines = text.split('\n');

  const renderTextWithLinks = (chunk: string, keyPrefix: string) =>
    chunk.split(/(\[[^\]]+\]\(\/[^)\s]+\)|`[^`]+`)/g).map((tok, tIdx) => {
      if (!tok) return null;

      const mdLink = tok.match(/^\[([^\]]+)\]\((\/[^)\s]+)\)$/);
      if (mdLink) {
        const label = mdLink[1];
        const path = mdLink[2];
        return (
          <button
            key={`${keyPrefix}-md-${tIdx}`}
            type="button"
            onClick={() => onNavigate(path)}
            className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-full bg-[#DFBF72]/15 border border-[#DFBF72]/35 text-[#F6DE9C] text-[11.5px] font-medium hover:bg-[#DFBF72]/25 active:scale-[0.96] transition align-baseline"
          >
            <span>{label}</span>
            <ArrowRight className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
          </button>
        );
      }

      if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
        const inner = tok.slice(1, -1).trim();
        if (ROUTE_LINK_REGEX.test(inner)) {
          return (
            <button
              key={`${keyPrefix}-rt-${tIdx}`}
              type="button"
              onClick={() => onNavigate(inner)}
              className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-full bg-[#DFBF72]/15 border border-[#DFBF72]/35 text-[#F6DE9C] text-[11.5px] font-medium hover:bg-[#DFBF72]/25 active:scale-[0.96] transition align-baseline"
            >
              <span>{inner}</span>
              <ArrowRight className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
            </button>
          );
        }
        return (
          <span
            key={`${keyPrefix}-cd-${tIdx}`}
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-white/[0.1] border border-white/[0.12] text-[#F5E6C8] text-[11.5px] font-mono align-baseline"
          >
            {inner}
          </span>
        );
      }

      return <React.Fragment key={`${keyPrefix}-tx-${tIdx}`}>{tok}</React.Fragment>;
    });

  const renderInline = (segment: string, lineKey: number) =>
    segment.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={pIdx} className="font-semibold text-[#FFFDF9]">
            {renderTextWithLinks(part.slice(2, -2), `l${lineKey}-b${pIdx}`)}
          </strong>
        );
      }
      return (
        <React.Fragment key={pIdx}>
          {renderTextWithLinks(part, `l${lineKey}-t${pIdx}`)}
        </React.Fragment>
      );
    });

  return (
    <div className="space-y-2 text-left break-words">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-0.5" />;

        if (/^[-•*]\s+/.test(trimmed)) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-0.5 text-left">
              <span className="mt-[8.5px] w-1.5 h-1.5 rounded-full bg-[#DFBF72] shrink-0" />
              <span className="flex-1 min-w-0 leading-[1.6]">
                {renderInline(trimmed.replace(/^[-•*]\s+/, ''), idx)}
              </span>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5 text-left">
              <span className="font-semibold text-[#E5C77B] tabular-nums shrink-0 leading-[1.6]">
                {numMatch[1]}
              </span>
              <span className="flex-1 min-w-0 leading-[1.6]">
                {renderInline(numMatch[2], idx)}
              </span>
            </div>
          );
        }

        return (
          <p key={idx} className="m-0 text-left leading-[1.6]">
            {renderInline(line, idx)}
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

  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [introActive, setIntroActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [scrollingDown, setScrollingDown] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [liveState, setLiveState] = useState<LiveState>('paused');
  const [voiceLang, setVoiceLang] = useState<VoiceLang>('hinglish');
  const [muted, setMuted] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [liveError, setLiveError] = useState('');
  const [micBlocked, setMicBlocked] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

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

  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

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

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    let lastY = window.scrollY;
    let idleTimer: number | undefined;
    const onScroll = () => {
      const currY = window.scrollY;
      if (currY - lastY > 14) setScrollingDown(true);
      else if (lastY - currY > 8) setScrollingDown(false);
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

  useEffect(() => {
    const footer = document.querySelector('footer');
    if (!footer || typeof IntersectionObserver === 'undefined') {
      setFooterVisible(false);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => setFooterVisible(entries.some((entry) => entry.isIntersecting)),
      { threshold: 0.08 }
    );
    io.observe(footer);
    return () => io.disconnect();
  }, [location.pathname]);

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

  const stopMicAnalyser = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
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

  const startListeningWithGesture = useCallback(async () => {
    setLiveError('');
    setMicBlocked(false);

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setLiveError('Microphone requires HTTPS.');
      liveStateRef.current = 'paused';
      setLiveState('paused');
      return;
    }

    try {
      if (navigator.permissions?.query) {
        const status = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        if (status.state === 'denied') {
          setMicBlocked(true);
          setLiveError(
            'Mic blocked in browser — tap the tune/lock icon in the address bar, allow Microphone, then press Retry.'
          );
          liveStateRef.current = 'paused';
          setLiveState('paused');
          return;
        }
      }
    } catch {
      // Safari / older Firefox may not support permissions.query('microphone')
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setLiveError('Microphone capture is not supported in this browser.');
      liveStateRef.current = 'paused';
      setLiveState('paused');
      return;
    }

    stopMicAnalyser();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const name = (err as DOMException)?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicBlocked(true);
        setLiveError(
          'Mic blocked in browser — tap the tune/lock icon in the address bar, allow Microphone, then press Retry.'
        );
      } else if (name === 'NotFoundError') {
        setLiveError('No microphone device detected.');
      } else {
        setLiveError('Could not access microphone. Please try again.');
      }
      liveStateRef.current = 'paused';
      setLiveState('paused');
      return;
    }

    micStreamRef.current = stream;

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        audioCtxRef.current = ctx;

        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(dataArr);
          let sum = 0;
          for (let i = 0; i < dataArr.length; i++) sum += dataArr[i];
          const avg = sum / Math.max(1, dataArr.length) / 255;
          setAudioLevel(Math.min(1, avg * 2.4));
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);
      }
    } catch {
      // Visualizer fallback if AudioContext unavailable
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setLiveError('Speech recognition is unavailable in this browser. Switch to Chat to type.');
      liveStateRef.current = 'paused';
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
        const code = String(event?.error || '');
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setMicBlocked(true);
          setLiveError(
            'Mic blocked in browser — tap the tune/lock icon in the address bar, allow Microphone, then press Retry.'
          );
          liveStateRef.current = 'paused';
          setLiveState('paused');
        } else if (code === 'audio-capture') {
          setLiveError('No microphone input detected. Check your audio device.');
          liveStateRef.current = 'paused';
          setLiveState('paused');
        } else if (code === 'network') {
          setLiveError('Voice service network interruption. Tap mic to retry.');
          liveStateRef.current = 'paused';
          setLiveState('paused');
        }
      };

      rec.onend = () => {
        if (modeRef.current === 'live' && liveStateRef.current === 'listening') {
          try {
            rec.start();
          } catch {
            liveStateRef.current = 'paused';
            setLiveState('paused');
          }
        }
      };

      recognitionRef.current = rec;
      liveStateRef.current = 'listening';
      setLiveState('listening');
      rec.start();
    } catch {
      setLiveError('Could not start speech recognition. Please retry.');
      liveStateRef.current = 'paused';
      setLiveState('paused');
    }
  }, [stopMicAnalyser, stopRecognition, voiceLang]);

  const speakReply = useCallback(
    (text: string) => {
      if (
        modeRef.current !== 'live' ||
        mutedRef.current ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        liveStateRef.current = 'paused';
        setLiveState('paused');
        return;
      }

      stopSpeechOutput();
      const clean = stripForSpeech(text);
      if (!clean) {
        liveStateRef.current = 'paused';
        setLiveState('paused');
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
      utter.rate = 1.04;

      utter.onstart = () => {
        liveStateRef.current = 'speaking';
        setLiveState('speaking');
      };
      utter.onend = () => {
        if (modeRef.current === 'live' && liveStateRef.current === 'speaking') {
          liveStateRef.current = 'paused';
          setLiveState('paused');
        }
      };
      utter.onerror = () => {
        liveStateRef.current = 'paused';
        setLiveState('paused');
      };

      liveStateRef.current = 'speaking';
      setLiveState('speaking');
      window.speechSynthesis.speak(utter);
    },
    [stopSpeechOutput, voiceLang]
  );

  const sendMessage = useCallback(
    async (textToSend: string, opts?: { forVoice?: boolean }) => {
      const trimmed = textToSend.trim();
      if (!trimmed || loading) return;
      const isVoice = Boolean(opts?.forVoice);

      if (isVoice) {
        stopRecognition();
        stopSpeechOutput();
        liveStateRef.current = 'thinking';
        setLiveState('thinking');
      }

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      const assistantId = `a-${Date.now() + 1}`;
      const historyPayload = messagesRef.current
        .filter((m) => m.text.trim().length > 0 && !m.retryPrompt && !m.isOfflineNotice)
        .slice(-8)
        .map((m) => ({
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
          if (isVoice) {
            liveStateRef.current = 'paused';
            setLiveState('paused');
          }
          return;
        }

        if (!response.ok || !response.body) {
          const errJson = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(cleanUserFacingError(errJson.error || ''));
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

            let evt: {
              token?: string;
              suggestedActions?: Array<{ label: string; path: string }>;
              error?: string;
            };
            try {
              evt = JSON.parse(rawJson);
            } catch {
              continue;
            }

            if (evt.error) throw new Error(cleanUserFacingError(evt.error));
            if (evt.token) {
              accumulated += evt.token;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, text: accumulated } : m))
              );
            }
            if (evt.suggestedActions && Array.isArray(evt.suggestedActions)) {
              finalActions = evt.suggestedActions;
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
          liveStateRef.current = 'paused';
          setLiveState('paused');
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const friendly = cleanUserFacingError(err instanceof Error ? err.message : '');
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: friendly, retryPrompt: trimmed } : m
          )
        );
        if (isVoice) {
          setLiveError(friendly);
          liveStateRef.current = 'paused';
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

  useEffect(() => {
    if (!open || mode !== 'live') {
      stopRecognition();
      stopSpeechOutput();
      stopMicAnalyser();
      liveStateRef.current = 'paused';
      setLiveState('paused');
      setInterimText('');
    }
    if (!open) {
      abortControllerRef.current?.abort();
      stopScreenShare();
      setSnappedFrame(null);
      setSnappedPreviewUrl(null);
    }
  }, [open, mode, stopMicAnalyser, stopRecognition, stopScreenShare, stopSpeechOutput]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      stopRecognition();
      stopSpeechOutput();
      stopMicAnalyser();
      stopScreenShare();
    };
  }, [stopMicAnalyser, stopRecognition, stopScreenShare, stopSpeechOutput]);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{ prompt?: string; openLive?: boolean }>;
      setOpen(true);
      if (custom.detail?.openLive) {
        modeRef.current = 'live';
        setMode('live');
        return;
      }
      modeRef.current = 'chat';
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
      void startListeningWithGesture();
      return;
    }
    if (liveState === 'listening') {
      stopRecognition();
      stopMicAnalyser();
      liveStateRef.current = 'paused';
      setLiveState('paused');
      return;
    }
    void startListeningWithGesture();
  };

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  }, []);

  const handleInlineNavigate = useCallback(
    (path: string) => {
      if (path.startsWith('/')) {
        navigate(path);
        setOpen(false);
      }
    },
    [navigate]
  );

  const shouldHide = hidden || introActive || workbenchOpen || isFullscreen;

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
  const logoOrbState = liveState === 'paused' ? 'idle' : liveState;
  const langIndex = voiceLang === 'hinglish' ? 0 : voiceLang === 'hi-IN' ? 1 : 2;

  return (
    <div
      className="no-print sam-motion sam-widget-root"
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
        transition:
          'opacity 260ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1), bottom 260ms ease, right 260ms ease',
      }}
      aria-hidden={shouldHide}
    >
      <input
        ref={snapInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleSnapImageChange}
        className="hidden"
      />

      {!open ? (
        <div
          style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
          onMouseEnter={() => setHoverTip(true)}
          onMouseLeave={() => setHoverTip(false)}
        >
          {!isMobile && (
            <span
              className="sam-motion"
              style={{
                position: 'absolute',
                right: `${orbSize + 12}px`,
                whiteSpace: 'nowrap',
                padding: '6px 14px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(24, 5, 9, 0.88)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                color: '#FBF5EC',
                border: '1px solid rgba(255, 248, 236, 0.14)',
                boxShadow:
                  '0 10px 28px rgba(20, 4, 8, 0.38), inset 0 1px 0 rgba(255,255,255,0.12)',
                fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif",
                fontSize: '11.5px',
                fontWeight: 600,
                letterSpacing: '0.16em',
                opacity: hoverTip ? 1 : 0,
                transform: hoverTip ? 'translateX(0)' : 'translateX(8px)',
                pointerEvents: 'none',
                transition: 'opacity 200ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              SAM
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
            aria-label="Open SAM"
            style={{
              position: 'relative',
              width: `${orbSize}px`,
              height: `${orbSize}px`,
              borderRadius: '9999px',
              background:
                'radial-gradient(circle at 32% 28%, rgba(104, 19, 34, 0.94), rgba(44, 7, 13, 0.96))',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(223, 191, 114, 0.48)',
              boxShadow:
                '0 14px 36px rgba(24, 4, 8, 0.46), inset 0 1px 0 rgba(255, 248, 236, 0.22)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <span
              className="sam-motion"
              style={{
                position: 'absolute',
                inset: '-5px',
                borderRadius: '9999px',
                background:
                  'radial-gradient(circle, rgba(223,191,114,0.28) 0%, rgba(140,36,52,0.16) 52%, transparent 74%)',
                animation: 'sam-orb-halo 4.2s ease-in-out infinite',
                pointerEvents: 'none',
              }}
            />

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
                stroke="#DFBF72"
                strokeOpacity="0.65"
                strokeWidth="1.2"
                strokeDasharray="48 144"
                strokeLinecap="round"
              />
            </svg>

            <SamLogo size={isMobile ? 28 : 32} variant="maroon" />

            <span
              style={{
                position: 'absolute',
                top: '2px',
                right: '2px',
                width: '9px',
                height: '9px',
                borderRadius: '9999px',
                backgroundColor: '#DFBF72',
                border: '1.5px solid #2A080E',
                boxShadow: '0 0 8px rgba(223,191,114,0.9)',
              }}
            />
          </button>
        </div>
      ) : (
        <div
          className={`relative flex flex-col rounded-3xl overflow-hidden border border-[#FFF8EC]/[0.14] transition-all duration-200 max-w-[calc(100vw-20px)] h-[620px] max-h-[85vh] ${
            expanded ? 'w-[540px]' : 'w-[410px]'
          }`}
          style={{
            background: 'linear-gradient(160deg, #2A080E 0%, #190408 55%, #120306 100%)',
            boxShadow:
              '0 28px 72px rgba(10, 2, 4, 0.66), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
            color: '#FAF4EC',
          }}
          role="dialog"
          aria-label="SAM"
        >
          <img
            src="/sam-chat-bg.png"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
          />

          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#1A0509]/52 via-[#170408]/68 to-[#110306]/88 backdrop-blur-[2px]"
          />

          <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
            {AMBIENT_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                className="sam-motion absolute rounded-full bg-[#E5C77B]"
                style={{
                  left: p.left,
                  top: p.top,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  boxShadow: '0 0 8px rgba(229,199,123,0.72)',
                  animation: `sam-float ${p.dur} ease-in-out ${p.delay} infinite`,
                }}
              />
            ))}
          </div>

          <header
            className="relative z-10 flex items-center justify-between gap-2 px-4 py-3 bg-[#1A0509]/50 backdrop-blur-2xl border-b border-white/[0.1] shrink-0"
            style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <SamLogo
                size={26}
                variant="maroon"
                state={mode === 'live' ? logoOrbState : loading ? 'thinking' : 'idle'}
              />
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="text-[15px] font-bold tracking-[0.14em] text-[#FBF5EC] leading-none"
                  style={{ fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif" }}
                >
                  SAM
                </span>
                {studioAuth ? (
                  <span className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold tracking-wide bg-white/[0.08] text-[#E5C77B] border border-white/[0.12] truncate">
                    {studioAuth.roleLabel}
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#DFBF72] shrink-0" />
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="relative inline-grid grid-cols-2 items-center p-0.5 rounded-full bg-[#120407]/70 border border-white/[0.14] w-[112px] h-[30px]">
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 bottom-0.5 w-[calc(50%-2px)] rounded-full bg-gradient-to-b from-[#E8CB80] to-[#CCA44D] shadow-[0_2px_10px_rgba(223,191,114,0.35)]"
                  style={{
                    left: '2px',
                    transform: mode === 'live' ? 'translateX(100%)' : 'translateX(0)',
                    transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    modeRef.current = 'chat';
                    setMode('chat');
                  }}
                  className={`relative z-10 flex items-center justify-center h-full text-[11px] bg-transparent rounded-full transition-colors cursor-pointer ${
                    mode === 'chat'
                      ? 'text-[#1D0509] font-semibold'
                      : 'text-[#EAE0D5]/80 font-medium hover:text-white'
                  }`}
                >
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    modeRef.current = 'live';
                    setMode('live');
                  }}
                  className={`relative z-10 flex items-center justify-center h-full text-[11px] bg-transparent rounded-full transition-colors cursor-pointer ${
                    mode === 'live'
                      ? 'text-[#1D0509] font-semibold'
                      : 'text-[#EAE0D5]/80 font-medium hover:text-white'
                  }`}
                >
                  Live
                </button>
              </div>

              {messages.length > 0 && mode === 'chat' && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.12] text-[#F2E5D5] hover:text-white active:scale-90 transition cursor-pointer shrink-0"
                  title="Clear conversation"
                  aria-label="Clear conversation"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="hidden sm:inline-flex w-8 h-8 rounded-full items-center justify-center bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.12] text-[#F2E5D5] hover:text-white active:scale-90 transition cursor-pointer shrink-0"
                title={expanded ? 'Compact panel' : 'Expand panel'}
                aria-label={expanded ? 'Compact panel' : 'Expand panel'}
              >
                {expanded ? (
                  <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                )}
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.12] text-[#F2E5D5] hover:text-white active:scale-90 transition cursor-pointer shrink-0"
                aria-label="Close SAM"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </header>

          {mode === 'chat' ? (
            <>
              <div
                ref={listRef}
                data-lenis-prevent
                className="relative z-10 flex-1 overflow-y-auto px-4 py-4 space-y-3.5 text-left"
              >
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-1">
                    <div
                      className="p-2 rounded-full"
                      style={{ boxShadow: '0 0 40px rgba(223,191,114,0.24)' }}
                    >
                      <SamLogo size={46} variant="maroon" />
                    </div>
                    <h2
                      className="mt-3.5 text-[22px] font-bold tracking-[0.16em] text-[#FBF5EC]"
                      style={{ fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif" }}
                    >
                      SAM
                    </h2>
                    <p className="mt-1.5 text-[12.5px] text-[#D8C7B8] max-w-[270px] leading-[1.55] text-center">
                      {studioAuth
                        ? `Ready for ${studioAuth.roleLabel}. Ask anything or switch to Live for voice and screen help.`
                        : 'Ask in English, Hindi, or Hinglish — or switch to Live for voice and screen help.'}
                    </p>

                    <div className="mt-5 w-full grid grid-cols-2 gap-2 text-left">
                      {quickPrompts.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => void sendMessage(item.prompt)}
                          className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white/[0.08] backdrop-blur-xl border border-white/[0.12] hover:border-[#DFBF72]/50 hover:bg-white/[0.13] active:scale-[0.97] transition text-[12px] font-medium text-[#FAF4EC] leading-snug text-left cursor-pointer"
                          style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)' }}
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
                        className={`max-w-[88%] px-4 py-3 text-[13px] leading-[1.6] tabular-nums text-left ${
                          msg.role === 'user'
                            ? 'bg-gradient-to-br from-[#7A182B]/90 to-[#520D19]/90 border border-[#DFBF72]/28 text-[#FFF8EF] rounded-2xl rounded-br-sm shadow-lg'
                            : 'bg-[#22080D]/74 backdrop-blur-xl border border-white/[0.12] text-[#F8F0E5] rounded-2xl rounded-bl-sm'
                        }`}
                        style={{
                          boxShadow:
                            msg.role === 'assistant'
                              ? 'inset 0 1px 0 rgba(255,255,255,0.08)'
                              : undefined,
                        }}
                      >
                        {msg.text ? (
                          msg.role === 'assistant' ? (
                            renderFormattedText(msg.text, handleInlineNavigate)
                          ) : (
                            <span className="whitespace-pre-wrap break-words text-left">
                              {msg.text}
                            </span>
                          )
                        ) : (
                          <div className="flex items-center gap-1.5 py-1 px-0.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#E5C77B] animate-bounce" />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#E5C77B] animate-bounce"
                              style={{ animationDelay: '140ms' }}
                            />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#E5C77B] animate-bounce"
                              style={{ animationDelay: '280ms' }}
                            />
                          </div>
                        )}

                        {msg.retryPrompt && (
                          <div className="mt-2.5 pt-2 border-t border-white/10">
                            <button
                              type="button"
                              onClick={() => void sendMessage(msg.retryPrompt || '')}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.1] border border-[#DFBF72]/40 text-[11px] font-semibold text-[#F6E3B0] hover:bg-white/[0.16] active:scale-95 transition cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" strokeWidth={1.75} />
                              Retry
                            </button>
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
                                  onClick={() => handleInlineNavigate(act.path)}
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#DFBF72]/15 border border-[#DFBF72]/40 text-[11px] font-semibold text-[#F6E3B0] hover:bg-[#DFBF72]/25 active:scale-95 transition cursor-pointer"
                                >
                                  {act.label}
                                  <ArrowRight className="w-3 h-3" strokeWidth={1.75} />
                                </button>
                              ))}
                            </div>
                          )}
                      </div>

                      {msg.role === 'assistant' &&
                        msg.text &&
                        !msg.isOfflineNotice &&
                        !msg.retryPrompt && (
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.text)}
                            className="mt-1.5 ml-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-transparent text-[10.5px] font-medium text-[#D8C7B8]/70 hover:text-[#F6E3B0] hover:bg-white/[0.08] transition cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-300" strokeWidth={1.75} />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" strokeWidth={1.75} />
                                Copy
                              </>
                            )}
                          </button>
                        )}
                    </div>
                  ))
                )}
              </div>

              <div className="relative z-10 px-3 pb-3 pt-1 shrink-0 space-y-2">
                {hasVisualAttached && (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl bg-[#1A060B]/75 backdrop-blur-2xl border border-white/[0.14] text-[11px] text-[#FAF4EC]">
                    <div className="flex items-center gap-2 min-w-0">
                      {snappedPreviewUrl ? (
                        <img
                          src={snappedPreviewUrl}
                          alt="Attached"
                          className="w-7 h-7 rounded-lg object-cover border border-[#DFBF72]/40"
                        />
                      ) : (
                        <Monitor className="w-4 h-4 text-[#DFBF72] shrink-0" strokeWidth={1.75} />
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
                      className="px-2 py-0.5 rounded-full bg-transparent text-[11px] font-semibold text-[#E5C77B] hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div
                  className="flex items-end gap-1.5 pl-4 pr-2 py-2 rounded-[28px] bg-[#1C060A]/80 backdrop-blur-2xl border border-[#DFBF72]/35 focus-within:border-[#DFBF72]/70 transition"
                  style={{
                    boxShadow:
                      '0 10px 28px rgba(10,2,4,0.42), inset 0 1px 0 rgba(255,255,255,0.12)',
                  }}
                >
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
                    placeholder="Message SAM..."
                    className="flex-1 min-w-0 resize-none bg-transparent border-0 outline-none shadow-none text-[13px] leading-[22px] text-[#F8F0E5] placeholder:text-[#C9B5A5]/65 py-[7px] max-h-24 text-left"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      if (displayMediaSupported) void handleToggleScreenShare();
                      else snapInputRef.current?.click();
                    }}
                    className={`w-9 h-9 rounded-full inline-flex items-center justify-center border active:scale-90 transition cursor-pointer shrink-0 ${
                      hasVisualAttached
                        ? 'bg-[#DFBF72]/25 border-[#DFBF72]/45 text-[#F6E3B0]'
                        : 'bg-white/[0.08] border-white/[0.12] text-[#F2E5D5] hover:bg-white/[0.16] hover:text-white'
                    }`}
                    title={displayMediaSupported ? 'Share Screen' : 'Attach Photo'}
                    aria-label={displayMediaSupported ? 'Share Screen' : 'Attach Photo'}
                  >
                    {displayMediaSupported ? (
                      <Monitor className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Camera className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      modeRef.current = 'live';
                      setMode('live');
                      void startListeningWithGesture();
                    }}
                    className="w-9 h-9 rounded-full inline-flex items-center justify-center bg-white/[0.08] border border-white/[0.12] text-[#F2E5D5] hover:bg-white/[0.16] hover:text-white active:scale-90 transition cursor-pointer shrink-0"
                    title="Start Live Voice"
                    aria-label="Start Live Voice"
                  >
                    <Mic className="w-4 h-4" strokeWidth={1.75} />
                  </button>

                  <button
                    type="button"
                    onClick={() => void sendMessage(input)}
                    disabled={loading || !input.trim()}
                    className="w-9 h-9 rounded-full inline-flex items-center justify-center bg-gradient-to-b from-[#E8CB80] to-[#D4AE58] text-[#1D0509] hover:from-[#F2D998] hover:to-[#DFBC68] active:scale-[0.92] disabled:from-[#6A532C] disabled:to-[#534020] disabled:text-[#E5D6CE]/55 disabled:opacity-75 disabled:cursor-not-allowed shrink-0 cursor-pointer transition"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4 -translate-x-[0.5px]" strokeWidth={2} />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="relative z-10 flex-1 flex flex-col justify-between p-4 min-h-0">
              <div className="flex items-center justify-between gap-2">
                <div className="relative inline-grid grid-cols-3 items-center p-0.5 rounded-full bg-[#120407]/70 border border-white/[0.14] w-[198px] h-[30px]">
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 bottom-0.5 w-[calc(33.333%-2px)] rounded-full bg-gradient-to-b from-[#E8CB80] to-[#CCA44D]"
                    style={{
                      left: '2px',
                      transform: `translateX(${langIndex * 100}%)`,
                      transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                  {(
                    [
                      ['hinglish', 'Hinglish'],
                      ['hi-IN', 'Hindi'],
                      ['en-IN', 'English'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setVoiceLang(val)}
                      className={`relative z-10 flex items-center justify-center h-full text-[10.5px] bg-transparent rounded-full transition-colors cursor-pointer ${
                        voiceLang === val
                          ? 'text-[#1D0509] font-semibold'
                          : 'text-[#EAE0D5]/80 font-medium hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] backdrop-blur-xl border border-white/[0.12] text-[10.5px] font-semibold tracking-wide text-[#F6E3B0]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#DFBF72] animate-pulse" />
                  {liveState === 'listening'
                    ? 'Listening'
                    : liveState === 'thinking'
                      ? 'Thinking'
                      : liveState === 'speaking'
                        ? 'Speaking'
                        : 'Ready'}
                </span>
              </div>

              {hasVisualAttached && (
                <div className="mt-3 relative rounded-2xl overflow-hidden border border-[#DFBF72]/40 bg-black/50 backdrop-blur-md">
                  <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600/90 text-white text-[9.5px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    LIVE SCREEN
                  </span>
                  {screenStream ? (
                    <video ref={videoRef} muted playsInline className="w-full h-24 object-cover" />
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
                    className="absolute top-2 right-2 px-2.5 py-0.5 rounded-full bg-black/75 text-[#F6E3B0] text-[10px] font-semibold border border-[#DFBF72]/40 cursor-pointer"
                  >
                    Stop
                  </button>
                </div>
              )}

              <div className="flex-1 flex flex-col items-center justify-center py-2 min-h-0">
                <button
                  type="button"
                  onClick={handleLiveOrbPress}
                  className="relative flex items-center justify-center w-44 h-44 rounded-full bg-transparent cursor-pointer focus:outline-none"
                  aria-label="Start listening, pause, or interrupt SAM"
                >
                  <svg
                    width="176"
                    height="176"
                    viewBox="0 0 176 176"
                    fill="none"
                    className="sam-motion absolute inset-0 pointer-events-none"
                    style={{
                      animation: `sam-orbit-slow ${liveState === 'thinking' ? '4s' : '11s'} linear infinite`,
                      transform: `scale(${1 + audioLevel * 0.1})`,
                    }}
                  >
                    <circle
                      cx="88"
                      cy="88"
                      r="82"
                      stroke="#DFBF72"
                      strokeOpacity="0.52"
                      strokeWidth="1.2"
                      strokeDasharray="110 150 60 190"
                      strokeLinecap="round"
                    />
                  </svg>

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

                  <span
                    className="absolute w-24 h-24 rounded-full bg-[#360A12]/90 backdrop-blur-md border border-[#DFBF72]/55 transition-transform duration-100"
                    style={{
                      transform: `scale(${1 + audioLevel * 0.18})`,
                      boxShadow:
                        liveState === 'speaking' || liveState === 'listening'
                          ? `0 0 ${32 + Math.round(audioLevel * 36)}px rgba(223,191,114,${0.25 + audioLevel * 0.35})`
                          : '0 0 28px rgba(223,191,114,0.18)',
                    }}
                  />

                  <SamLogo size={60} variant="maroon" state={logoOrbState} />
                </button>

                <div className="mt-2 flex items-center justify-center gap-1.5 h-8" aria-hidden="true">
                  {WAVEFORM_BASE.map((base, idx) => {
                    const liveAmp =
                      liveState === 'listening'
                        ? Math.max(
                            0.24,
                            Math.min(1, base * 0.35 + audioLevel * (0.75 + (idx % 3) * 0.18))
                          )
                        : liveState === 'speaking'
                          ? base
                          : 0.22;
                    return (
                      <span
                        key={idx}
                        className="sam-motion w-1 rounded-full bg-gradient-to-t from-[#B78B36] to-[#F4D993] transition-transform duration-75"
                        style={{
                          height: '24px',
                          transformOrigin: 'center',
                          opacity:
                            liveState === 'speaking' || liveState === 'listening'
                              ? 0.95
                              : liveState === 'thinking'
                                ? 0.55
                                : 0.28,
                          transform:
                            liveState === 'speaking' ? undefined : `scaleY(${liveAmp.toFixed(2)})`,
                          animation:
                            liveState === 'speaking'
                              ? `sam-wave 0.65s ease-in-out ${idx * 0.07}s infinite`
                              : 'none',
                        }}
                      />
                    );
                  })}
                </div>

                <div
                  className="mt-3 w-full px-3.5 py-2.5 rounded-2xl bg-[#22080D]/72 backdrop-blur-xl border border-white/[0.12] text-center space-y-2"
                  style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)' }}
                >
                  {liveError ? (
                    <>
                      <p className="text-[11.5px] text-rose-200 leading-snug m-0 text-center">
                        {liveError}
                      </p>
                      {micBlocked && (
                        <button
                          type="button"
                          onClick={() => void startListeningWithGesture()}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DFBF72] text-[#1D0509] text-[11px] font-bold active:scale-95 transition cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" strokeWidth={2} />
                          Retry Mic
                        </button>
                      )}
                    </>
                  ) : (
                    <p className="text-[12px] text-[#FAF4EC] leading-relaxed line-clamp-3 m-0 text-center">
                      {interimText
                        ? `“${interimText}”`
                        : liveState === 'speaking' && lastAssistantMsg?.text
                          ? lastAssistantMsg.text
                          : lastUserMsg?.text
                            ? `You: ${lastUserMsg.text}`
                            : 'Tap the Mic button or orb to speak naturally.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 pb-1">
                <button
                  type="button"
                  onClick={handleLiveOrbPress}
                  className={`w-12 h-12 rounded-full flex items-center justify-center border backdrop-blur-xl active:scale-[0.92] transition cursor-pointer ${
                    liveState === 'listening'
                      ? 'bg-[#DFBF72] text-[#1D0509] border-[#F6E4B4] shadow-[0_0_24px_rgba(223,191,114,0.45)]'
                      : 'bg-white/[0.1] text-[#FFFDF9] border-[#DFBF72]/45 hover:bg-white/[0.16]'
                  }`}
                  title={liveState === 'listening' ? 'Pause Mic' : 'Start Mic / Interrupt'}
                  aria-label={liveState === 'listening' ? 'Pause Mic' : 'Start Mic / Interrupt'}
                >
                  {liveState === 'speaking' || liveState === 'thinking' ? (
                    <MicOff className="w-5 h-5" strokeWidth={1.75} />
                  ) : (
                    <Mic className="w-5 h-5" strokeWidth={1.75} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (displayMediaSupported) void handleToggleScreenShare();
                    else snapInputRef.current?.click();
                  }}
                  className={`w-12 h-12 rounded-full flex items-center justify-center border backdrop-blur-xl active:scale-[0.92] transition cursor-pointer ${
                    hasVisualAttached
                      ? 'bg-[#DFBF72]/25 text-[#F6E4B4] border-[#DFBF72]'
                      : 'bg-white/[0.1] text-[#FFFDF9] border-white/[0.2] hover:bg-white/[0.16]'
                  }`}
                  title={displayMediaSupported ? 'Share Screen' : 'Snap Photo'}
                  aria-label={displayMediaSupported ? 'Share Screen' : 'Snap Photo'}
                >
                  {screenStream ? (
                    <MonitorOff className="w-5 h-5" strokeWidth={1.75} />
                  ) : displayMediaSupported ? (
                    <Monitor className="w-5 h-5" strokeWidth={1.75} />
                  ) : (
                    <Camera className="w-5 h-5" strokeWidth={1.75} />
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
                  className={`w-12 h-12 rounded-full flex items-center justify-center border backdrop-blur-xl active:scale-[0.92] transition cursor-pointer ${
                    muted
                      ? 'bg-rose-900/50 text-rose-200 border-rose-400/50'
                      : 'bg-white/[0.1] text-[#FFFDF9] border-white/[0.2] hover:bg-white/[0.16]'
                  }`}
                  title={muted ? 'Unmute Voice' : 'Mute Voice'}
                  aria-label={muted ? 'Unmute Voice' : 'Mute Voice'}
                >
                  {muted ? (
                    <VolumeX className="w-5 h-5" strokeWidth={1.75} />
                  ) : (
                    <Volume2 className="w-5 h-5" strokeWidth={1.75} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    modeRef.current = 'chat';
                    setMode('chat');
                  }}
                  className="w-12 h-12 rounded-full flex items-center justify-center bg-white/[0.1] backdrop-blur-xl text-[#FFFDF9] border border-white/[0.2] hover:bg-white/[0.16] active:scale-[0.92] transition cursor-pointer"
                  title="Back to Chat"
                  aria-label="Back to Chat"
                >
                  <MessageSquare className="w-5 h-5" strokeWidth={1.75} />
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