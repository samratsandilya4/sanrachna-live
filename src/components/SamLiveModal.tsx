import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SamLogo } from './SamLogo';

type LiveState = 'listening' | 'thinking' | 'speaking' | 'paused';
type VoiceLang = 'hinglish' | 'hi-IN' | 'en-IN';

interface TranscriptTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface SamLiveModalProps {
  open: boolean;
  onClose: () => void;
  studioToken?: string | null;
  roleLabel?: string | null;
  currentPath: string;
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
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function stripForSpeech(text: string): string {
  return text
    .replace(/[*_`#>-]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export const SamLiveModal = React.memo(function SamLiveModal({
  open,
  onClose,
  studioToken,
  roleLabel,
  currentPath,
}: SamLiveModalProps) {
  const [liveState, setLiveState] = useState<LiveState>('paused');
  const [voiceLang, setVoiceLang] = useState<VoiceLang>('hinglish');
  const [muted, setMuted] = useState<boolean>(false);
  const [speechRate, setSpeechRate] = useState<number>(1.05);
  const [transcriptOpen, setTranscriptOpen] = useState<boolean>(true);
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [interimText, setInterimText] = useState<string>('');
  const [typedInput, setTypedInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Screen share / mobile snap state
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [snappedFrame, setSnappedFrame] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const snapInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const liveStateRef = useRef<LiveState>('paused');
  const mutedRef = useRef<boolean>(false);
  const speechRateRef = useRef<number>(1.05);
  const turnsRef = useRef<TranscriptTurn[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);

  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const displayMediaSupported = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function'),
    []
  );

  useEffect(() => {
    liveStateRef.current = liveState;
  }, [liveState]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  // Attach MediaStream to preview video
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (screenStream) {
      vid.srcObject = screenStream;
      void vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [screenStream]);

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
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }
  }, []);

  const stopScreenShare = useCallback(() => {
    setScreenStream((prev) => {
      if (prev) {
        prev.getTracks().forEach((t) => t.stop());
      }
      return null;
    });
  }, []);

  // Capture current screen frame or snapped image as base64 JPEG (max 1280px wide, q 0.72)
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
        const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
        return { mimeType: 'image/jpeg', data: base64 };
      }
    }
    if (snappedFrame) {
      return { mimeType: 'image/jpeg', data: snappedFrame };
    }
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
          const transcript = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += transcript;
          } else {
            interim += transcript;
          }
        }
        setInterimText(interim);
        if (finalText.trim()) {
          setInterimText('');
          void sendLiveTurn(finalText.trim());
        }
      };

      rec.onerror = (event: any) => {
        if (event?.error === 'not-allowed') {
          setErrorMsg('Microphone permission denied. You can still type below.');
          setLiveState('paused');
        }
      };

      rec.onend = () => {
        if (liveStateRef.current === 'listening') {
          // Keep hands-free listening alive if user didn't pause or start thinking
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
      setLiveState('paused');
    }
  }, [stopRecognition, voiceLang]); // eslint-disable-line react-hooks/exhaustive-deps

  const speakReply = useCallback(
    (text: string) => {
      if (mutedRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        if (speechSupported) {
          startListening();
        } else {
          setLiveState('paused');
        }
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
      utter.rate = speechRateRef.current;

      utter.onstart = () => setLiveState('speaking');
      utter.onend = () => {
        if (liveStateRef.current === 'speaking') {
          if (speechSupported) startListening();
          else setLiveState('paused');
        }
      };
      utter.onerror = () => {
        setLiveState('paused');
      };

      setLiveState('speaking');
      window.speechSynthesis.speak(utter);
    },
    [speechSupported, startListening, stopSpeechOutput, voiceLang]
  );

  const sendLiveTurn = useCallback(
    async (utterance: string) => {
      const text = utterance.trim();
      if (!text) return;

      stopRecognition();
      stopSpeechOutput();
      setErrorMsg('');
      setLiveState('thinking');

      const userTurn: TranscriptTurn = {
        id: `lu-${Date.now()}`,
        role: 'user',
        text,
      };
      const assistantId = `la-${Date.now() + 1}`;
      const historyPayload = turnsRef.current.slice(-8).map((t) => ({
        role: t.role === 'assistant' ? 'model' : 'user',
        text: t.text,
      }));

      setTurns((prev) => [...prev, userTurn, { id: assistantId, role: 'assistant', text: '' }]);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (studioToken) {
          headers.Authorization = `Bearer ${studioToken}`;
        }

        const screenFrame = captureCurrentFrame();
        const res = await fetch('/api/sam-agent', {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            mode: 'live_turn',
            stream: true,
            forVoice: true,
            message: text,
            activeTab: currentPath,
            screenFrame,
            history: historyPayload,
          }),
        });

        if (!res.ok || !res.body) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Live request failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullReply = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const rawJson = trimmed.slice(5).trim();
            if (!rawJson) continue;
            try {
              const evt = JSON.parse(rawJson) as { token?: string; error?: string };
              if (evt.error) throw new Error(evt.error);
              if (evt.token) {
                fullReply += evt.token;
                setTurns((prev) =>
                  prev.map((t) => (t.id === assistantId ? { ...t, text: fullReply } : t))
                );
              }
            } catch (e) {
              if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
                throw e;
              }
            }
          }
        }

        if (fullReply.trim()) {
          speakReply(fullReply);
        } else {
          setLiveState('paused');
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Live connection interrupted.';
        setErrorMsg(msg);
        setTurns((prev) =>
          prev.map((t) => (t.id === assistantId ? { ...t, text: msg } : t))
        );
        setLiveState('paused');
      } finally {
        abortControllerRef.current = null;
      }
    },
    [captureCurrentFrame, currentPath, speakReply, stopRecognition, stopSpeechOutput, studioToken]
  );

  // Barge-in / Interrupt handler
  const handleOrbOrInterrupt = useCallback(() => {
    if (liveState === 'speaking' || liveState === 'thinking') {
      abortControllerRef.current?.abort();
      stopSpeechOutput();
      if (speechSupported) {
        startListening();
      } else {
        setLiveState('paused');
      }
      return;
    }

    if (liveState === 'listening') {
      stopRecognition();
      setLiveState('paused');
      return;
    }

    if (speechSupported) {
      startListening();
    }
  }, [liveState, speechSupported, startListening, stopRecognition, stopSpeechOutput]);

  // Spacebar barge-in when not typing in input
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (
        e.code === 'Space' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        handleOrbOrInterrupt();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleOrbOrInterrupt, onClose, open]);

  // Start listening cleanly when modal opens, and clean up all media on close/unmount
  useEffect(() => {
    if (open) {
      if (speechSupported) {
        startListening();
      } else {
        setLiveState('paused');
      }
      return () => {
        abortControllerRef.current?.abort();
        stopRecognition();
        stopSpeechOutput();
        stopScreenShare();
      };
    } else {
      abortControllerRef.current?.abort();
      stopRecognition();
      stopSpeechOutput();
      stopScreenShare();
      setSnappedFrame(null);
      setLiveState('paused');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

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
      if (track) {
        track.onended = () => setScreenStream(null);
      }
      setSnappedFrame(null);
      setScreenStream(stream);
    } catch {
      setErrorMsg('Screen share cancelled or blocked by browser.');
    }
  };

  const handleMobileSnapChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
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
        setSnappedFrame(jpeg.replace(/^data:image\/jpeg;base64,/, ''));
      }
    } catch {
      setErrorMsg('Could not process snapped image.');
    }
  };

  const handleCopyTurn = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore
    }
  };

  if (!open) return null;

  const stateLabel =
    liveState === 'listening'
      ? 'Listening...'
      : liveState === 'thinking'
        ? 'Thinking...'
        : liveState === 'speaking'
          ? 'Speaking (Tap orb to interrupt)'
          : speechSupported
            ? 'Paused (Tap orb to speak)'
            : 'Type below (Voice output active)';

  return (
    <div
      className="fixed inset-0 z-[9100] flex flex-col bg-[#1E080D] text-[#FFFDF9] no-print"
      role="dialog"
      aria-modal="true"
      aria-label="SAM Live Mode"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-[#C8A24A]/30 bg-[#2A0B12]">
        <div className="flex items-center gap-2.5">
          <SamLogo size={26} variant="gold" pulse={liveState === 'thinking' || liveState === 'speaking'} />
          <div>
            <div className="text-sm font-bold tracking-wide text-[#FFFDF9]">
              SAM Live
            </div>
            <div className="text-[11px] text-[#E3C26D]">
              {roleLabel ? `Studio Live • ${roleLabel}` : 'Sanrachna Voice & Vision'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Language selector */}
          <select
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value as VoiceLang)}
            className="px-2.5 py-1.5 rounded-xl bg-[#3D121C] border border-[#C8A24A]/40 text-xs font-semibold text-[#FFFDF9] focus:outline-none"
            aria-label="Voice Language"
          >
            <option value="hinglish">Hinglish / Auto (en-IN)</option>
            <option value="hi-IN">Hindi (hi-IN)</option>
            <option value="en-IN">English (en-IN)</option>
          </select>

          {/* Speed toggle */}
          <button
            type="button"
            onClick={() =>
              setSpeechRate((r) => (r === 1.05 ? 1.2 : r === 1.2 ? 0.92 : 1.05))
            }
            className="px-2.5 py-1.5 rounded-xl bg-[#3D121C] border border-[#C8A24A]/40 text-xs font-semibold text-[#F4D993]"
            title="Voice Speed"
          >
            {speechRate}x
          </button>

          {/* Mute toggle */}
          <button
            type="button"
            onClick={() => {
              setMuted((m) => {
                if (!m) stopSpeechOutput();
                return !m;
              });
            }}
            className="p-2 rounded-xl bg-[#3D121C] border border-[#C8A24A]/40 text-[#F4D993]"
            title={muted ? 'Unmute SAM Voice' : 'Mute SAM Voice'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#5C0F1B] border border-[#C8A24A]/60 text-xs font-bold hover:bg-[#731424]"
          >
            <X className="w-4 h-4" />
            End Live
          </button>
        </div>
      </header>

      {/* Center Stage */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 flex flex-col items-center justify-center p-6 relative overflow-y-auto">
          {/* Screen Share / Snap Thumbnail */}
          {(screenStream || snappedFrame) && (
            <div className="mb-5 relative rounded-2xl overflow-hidden border border-[#C8A24A]/60 bg-black shadow-xl max-w-xs w-full">
              <div className="absolute top-2 left-2 z-10 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-600/90 text-white text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {screenStream ? 'LIVE SCREEN' : 'SNAPPED IMAGE'}
              </div>
              {screenStream ? (
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="w-full h-36 object-cover"
                />
              ) : (
                <img
                  src={`data:image/jpeg;base64,${snappedFrame}`}
                  alt="Snapped visual context"
                  className="w-full h-36 object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  stopScreenShare();
                  setSnappedFrame(null);
                }}
                className="w-full py-1.5 bg-[#3D121C] text-[#F4D993] text-[11px] font-bold hover:bg-[#5C0F1B]"
              >
                Stop Visual Sharing
              </button>
            </div>
          )}

          {/* Reactive Orb */}
          <button
            type="button"
            onClick={handleOrbOrInterrupt}
            className="relative flex items-center justify-center w-40 h-40 rounded-full focus:outline-none cursor-pointer group"
            aria-label={stateLabel}
          >
            <span
              className={`absolute inset-0 rounded-full border-2 border-[#C8A24A]/40 transition-transform duration-500 ${
                liveState === 'listening'
                  ? 'scale-110 animate-pulse'
                  : liveState === 'speaking'
                    ? 'scale-125 animate-ping opacity-30'
                    : liveState === 'thinking'
                      ? 'scale-105 animate-spin opacity-60'
                      : 'scale-100 opacity-30'
              }`}
            />
            <span
              className={`absolute inset-3 rounded-full bg-[#5C0F1B] border border-[#C8A24A]/70 shadow-[0_0_50px_rgba(200,162,74,0.28)] transition-transform ${
                liveState === 'speaking' ? 'scale-105' : 'group-hover:scale-105'
              }`}
            />
            <SamLogo
              size={76}
              variant="gold"
              pulse={liveState === 'thinking' || liveState === 'speaking'}
            />
          </button>

          <div className="mt-5 text-center space-y-1">
            <div className="text-sm font-bold text-[#F4D993]">{stateLabel}</div>
            {interimText && (
              <p className="text-xs text-[#E8DCCB] italic max-w-md">&ldquo;{interimText}&rdquo;</p>
            )}
            {errorMsg && (
              <p className="text-xs text-rose-300 max-w-md">{errorMsg}</p>
            )}
          </div>

          {/* Action Controls */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {speechSupported && (
              <button
                type="button"
                onClick={handleOrbOrInterrupt}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold border transition ${
                  liveState === 'listening'
                    ? 'bg-[#C8A24A] text-[#1E080D] border-[#F4D993]'
                    : 'bg-[#3D121C] text-[#FFFDF9] border-[#C8A24A]/50 hover:bg-[#5C0F1B]'
                }`}
              >
                {liveState === 'listening' ? (
                  <>
                    <Mic className="w-4 h-4" /> Listening (Tap to Pause)
                  </>
                ) : liveState === 'speaking' || liveState === 'thinking' ? (
                  <>
                    <MicOff className="w-4 h-4" /> Interrupt
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" /> Start Speaking
                  </>
                )}
              </button>
            )}

            {displayMediaSupported ? (
              <button
                type="button"
                onClick={() => void handleToggleScreenShare()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold border transition ${
                  screenStream
                    ? 'bg-red-700 text-white border-red-400'
                    : 'bg-[#3D121C] text-[#F4D993] border-[#C8A24A]/50 hover:bg-[#5C0F1B]'
                }`}
              >
                {screenStream ? (
                  <>
                    <MonitorOff className="w-4 h-4" /> Stop Sharing
                  </>
                ) : (
                  <>
                    <Monitor className="w-4 h-4" /> Share Screen
                  </>
                )}
              </button>
            ) : (
              <>
                <input
                  ref={snapInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleMobileSnapChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => snapInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-[#3D121C] text-[#F4D993] border border-[#C8A24A]/50 hover:bg-[#5C0F1B]"
                >
                  <Camera className="w-4 h-4" /> Share Camera / Snap Image
                </button>
              </>
            )}
          </div>

          {/* Text fallback / quick message bar */}
          <div className="mt-5 w-full max-w-md flex items-center gap-2">
            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && typedInput.trim()) {
                  e.preventDefault();
                  const msg = typedInput;
                  setTypedInput('');
                  void sendLiveTurn(msg);
                }
              }}
              placeholder="Or type to SAM Live..."
              className="flex-1 px-3.5 py-2 rounded-full bg-[#2E0C14] border border-[#C8A24A]/40 text-xs text-[#FFFDF9] placeholder:text-[#C5AE9F] focus:outline-none focus:border-[#C8A24A]"
            />
            <button
              type="button"
              onClick={() => {
                if (!typedInput.trim()) return;
                const msg = typedInput;
                setTypedInput('');
                void sendLiveTurn(msg);
              }}
              disabled={!typedInput.trim() || liveState === 'thinking'}
              className="p-2.5 rounded-full bg-[#C8A24A] text-[#1E080D] hover:bg-[#DFB95E] disabled:opacity-45"
              aria-label="Send live text"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Collapsible Live Transcript Drawer */}
        <aside className="lg:w-[360px] w-full border-t lg:border-t-0 lg:border-l border-[#C8A24A]/30 bg-[#260910] flex flex-col max-h-[38vh] lg:max-h-none">
          <button
            type="button"
            onClick={() => setTranscriptOpen((o) => !o)}
            className="flex items-center justify-between px-4 py-3 border-b border-[#C8A24A]/20 text-xs font-bold text-[#F4D993]"
          >
            <span>Live Transcript ({turns.length})</span>
            {transcriptOpen ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </button>

          {transcriptOpen && (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5" data-lenis-prevent>
              {turns.length === 0 ? (
                <p className="text-xs text-[#C5AE9F] italic text-center py-6">
                  Speak in English, Hindi, or Hinglish — SAM will reply live.
                </p>
              ) : (
                turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                      turn.role === 'user'
                        ? 'bg-[#3D121C] text-[#FFFDF9] ml-6'
                        : 'bg-[#170509] border border-[#C8A24A]/30 text-[#F7EBDC] mr-4'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase text-[#C8A24A]">
                        {turn.role === 'user' ? 'You' : 'SAM'}
                      </span>
                      {turn.role === 'assistant' && turn.text && (
                        <button
                          type="button"
                          onClick={() => void handleCopyTurn(turn.id, turn.text)}
                          className="text-[#C8A24A] hover:text-[#FFFDF9]"
                          title="Copy"
                        >
                          {copiedId === turn.id ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>
                    <div className="whitespace-pre-wrap">{turn.text || '...'}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
});

export default SamLiveModal;
