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

  // Live voice + real Web Audio amplitude state
  const [liveState, setLiveState] = useState<LiveState>('paused');
  const [voiceLang, setVoiceLang] = useState<VoiceLang>('hinglish');
  const [muted, setMuted] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [liveError, setLiveError] = useState('');
  const [micBlocked, setMicBlocked] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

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

  // Web Audio refs for live voice reactive waveform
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

  // Track viewport size
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Calm orb opacity gently while scrolling down fast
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

  // Footer clearance via IntersectionObserver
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

  // Explicit user-gesture microphone permission + Web Audio AnalyserNode + SpeechRecognition
  const startListeningWithGesture = useCallback(async () => {
    setLiveError('');
    setMicBlocked(false);

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setLiveError('Microphone requires HTTPS.');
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
          setLiveState('paused');
          return;
        }
      }
    } catch {
      // Safari / older Firefox may not support permissions.query('microphone')
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setLiveError('Microphone capture is not supported in this browser.');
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
          setLiveState('paused');
        } else if (code === 'audio-capture') {
          setLiveError('No microphone input detected. Check your audio device.');
          setLiveState('paused');
        } else if (code === 'network') {
          setLiveError('Voice service network interruption. Tap mic to retry.');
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
      setLiveState('listening');
      rec.start();
    } catch {
      setLiveError('Could not start speech recognition. Please retry.');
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
        setLiveState('paused');
        return;
      }

      stopSpeechOutput();
      const clean = stripForSpeech(text);
      if (!clean) {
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

      utter.onstart = () => setLiveState('speaking');
      utter.onend = () => {
        if (modeRef.current === 'live' && liveStateRef.current === 'speaking') {
          setLiveState('paused');
        }
      };
      utter.onerror = () => setLiveState('paused');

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

  // Clean up mic, AudioContext, speechSynthesis, and screen share on switching off Live or closing
  useEffect(() => {
    if (!open || mode !== 'live') {
      stopRecognition();
      stopSpeechOutput();
      stopMicAnalyser();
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
      void startListeningWithGesture();
      return;
    }
    if (liveState === 'listening') {
      stopRecognition();
      stopMicAnalyser();
      setLive