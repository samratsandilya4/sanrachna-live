import React, { useEffect, useRef, useState, useCallback } from 'react';

type LightingMode = 'storm' | 'moonlight' | 'morning';

export interface CreatorPassModalProps {
  isOpen?: boolean;
  onClose: () => void;
  isDarkMode?: boolean;
  hasIntroVideo?: boolean;
}

interface DeskNote {
  id: string;
  text: string;
  author: string;
  mode: LightingMode;
  createdAt: string;
}

interface RippleItem {
  id: number;
  x: number;
  y: number;
}

// ============================================================================
// OPTIONAL: SILENT TELEGRAM PING (0 Phone Storage, No Supabase)
// ============================================================================
const TELEGRAM_BOT_TOKEN = '';
const TELEGRAM_CHAT_ID = '';

const VAULT_PIN = '1703';
const STORAGE_KEY = 'samrat_vintage_desk_notes_v1';

// ============================================================================
// 1. SECRET HOLD TRIGGER HOOK (100% compatible with App.tsx)
// ============================================================================
export function useCreatorPassTrigger(
  firstArg?: (() => void) | number,
  secondArg?: (() => void) | number,
  thirdArg?: unknown
) {
  const [isOpen, setIsOpen] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [chargeRatio, setChargeRatio] = useState(0);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  const unlockCallback =
    typeof firstArg === 'function'
      ? firstArg
      : typeof secondArg === 'function'
      ? secondArg
      : undefined;

  const callbackRef = useRef(unlockCallback);
  callbackRef.current = unlockCallback;

  const duration =
    typeof firstArg === 'number' && firstArg >= 200
      ? firstArg
      : typeof secondArg === 'number' && secondArg >= 200
      ? secondArg
      : typeof thirdArg === 'number' && thirdArg >= 200
      ? thirdArg
      : 1200;

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    startTimeRef.current = null;
    setIsHolding(false);
    setChargeRatio(0);
  }, []);

  const startHold = useCallback(() => {
    cancelHold();
    setIsHolding(true);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (startTimeRef.current === null) return;
      const elapsed = now - startTimeRef.current;
      const ratio = Math.min(elapsed / duration, 1);
      setChargeRatio(ratio);

      if (ratio >= 1) {
        cancelHold();
        setIsOpen(true);
        callbackRef.current?.();
      } else {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [cancelHold, duration]);

  useEffect(() => cancelHold, [cancelHold]);

  const openModal = useCallback(() => setIsOpen(true), []);
  const closeModal = useCallback(() => setIsOpen(false), []);

  const bind = {
    onMouseDown: startHold,
    onMouseUp: cancelHold,
    onMouseLeave: cancelHold,
    onTouchStart: startHold,
    onTouchEnd: cancelHold,
    onTouchCancel: cancelHold,
  };

  return {
    isOpen,
    setIsOpen,
    open: openModal,
    close: closeModal,
    openModal,
    closeModal,
    isHolding,
    chargeRatio,
    holdProgress: chargeRatio,
    bind,
    triggerProps: bind,
    handlers: bind,
  };
}

// ============================================================================
// 2. ASSETS, SOCIALS & RESTRAINED CINEMA PALETTES
// ============================================================================
const VIDEOS: Record<'desktop' | 'mobile', Record<LightingMode, string>> = {
  desktop: {
    storm: '/videos/desktop-storm.mp4',
    moonlight: '/videos/desktop-moonlight.mp4',
    morning: '/videos/desktop-morning.mp4',
  },
  mobile: {
    storm: '/videos/mobile-storm.mp4',
    moonlight: '/videos/mobile-moonlight.mp4',
    morning: '/videos/mobile-morning.mp4',
  },
};

const SOCIAL_LINKS = [
  { label: 'Instagram', href: 'https://www.instagram.com/samrat.tiwary' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/samrat-sandilya' },
  { label: 'Mail', href: 'mailto:samratsandilya4@gmail.com' },
];

const MODE_CONFIG: Record<
  LightingMode,
  {
    label: string;
    chapterTag: string;
    openingLine: string;
    subLine: string;
    hoverCordCue: string;
    accent: string;
    accentSoft: string;
    textPrimary: string;
    textMuted: string;
    glassBg: string;
    glassBorder: string;
    vignetteTint: string;
  }
> = {
  storm: {
    label: 'Storm',
    chapterTag: 'BEFORE MIDNIGHT',
    openingLine: "The rain's not stopping anytime soon. Stay a minute.",
    subLine: 'Leave a note on this desk before the night moves on. Sign it, or stay a stranger.',
    hoverCordCue: 'Dim the lamp',
    accent: '#C9B393',
    accentSoft: 'rgba(201, 179, 147, 0.16)',
    textPrimary: '#F3EDE3',
    textMuted: 'rgba(232, 224, 212, 0.76)',
    glassBg: 'rgba(13, 11, 10, 0.58)',
    glassBorder: 'rgba(209, 192, 168, 0.25)',
    vignetteTint: 'rgba(9, 7, 5, 0.62)',
  },
  moonlight: {
    label: 'Moonlight',
    chapterTag: 'THE QUIET HOURS',
    openingLine: "Easier to be honest in the dark, isn't it?",
    subLine: 'Leave a note on this desk while the room is quiet. Sign it, or stay a stranger.',
    hoverCordCue: 'Wait for dawn',
    accent: '#A4B9D4',
    accentSoft: 'rgba(164, 185, 212, 0.16)',
    textPrimary: '#ECF1F8',
    textMuted: 'rgba(206, 217, 234, 0.74)',
    glassBg: 'rgba(8, 11, 18, 0.62)',
    glassBorder: 'rgba(176, 196, 222, 0.25)',
    vignetteTint: 'rgba(5, 8, 15, 0.7)',
  },
  morning: {
    label: 'Morning',
    chapterTag: 'FIRST LIGHT',
    openingLine: "Funny how quiet everything gets once it's over.",
    subLine: 'Set down whatever was heavy last night. Sign it, or stay a stranger.',
    hoverCordCue: 'Back to rain',
    accent: '#D5C2A5',
    accentSoft: 'rgba(213, 194, 165, 0.18)',
    textPrimary: '#FAF5EC',
    textMuted: 'rgba(244, 236, 224, 0.82)',
    glassBg: 'rgba(19, 16, 13, 0.5)',
    glassBorder: 'rgba(228, 212, 190, 0.28)',
    vignetteTint: 'rgba(16, 12, 8, 0.52)',
  },
};

const MIDNIGHT_SECRET_LINE = "Still awake? Good. The night's quieter anyway.";

const RELEASE_LINES = [
  'Sealed and left on the desk.',
  'Some things only needed to be said once.',
  'Folded away. Lighter now?',
  'It rests on the desk now. Safe in the quiet.',
];

// Authentic deckle-torn handmade paper polygons
const TORN_LETTER_CLIP =
  'polygon(0.7% 1.1%, 4.5% 0.4%, 9.2% 1.5%, 14.8% 0.5%, 20.5% 1.3%, 26.8% 0.3%, 33.4% 1.4%, 39.2% 0.5%, 45.8% 1.2%, 52.1% 0.4%, 58.6% 1.5%, 64.9% 0.5%, 71.2% 1.3%, 77.8% 0.4%, 84.1% 1.4%, 90.4% 0.5%, 95.8% 1.2%, 99.2% 0.7%, 99.6% 8%, 99.0% 17%, 99.6% 27%, 99.1% 38%, 99.6% 50%, 98.9% 62%, 99.6% 74%, 99.1% 85%, 99.4% 94%, 98.8% 99.1%, 93.4% 98.5%, 87.6% 99.6%, 81.2% 98.6%, 74.8% 99.5%, 68.1% 98.4%, 61.5% 99.4%, 54.8% 98.6%, 48.2% 99.6%, 41.6% 98.5%, 35.0% 99.5%, 28.4% 98.4%, 21.8% 99.4%, 15.2% 98.6%, 8.8% 99.5%, 3.4% 98.7%, 0.6% 99.2%, 1.1% 89%, 0.4% 78%, 1.0% 66%, 0.5% 54%, 1.1% 42%, 0.4% 30%, 1.0% 18%, 0.5% 9%)';

const TORN_CARD_CLIP =
  'polygon(1.1% 1.6%, 7.4% 0.5%, 14.6% 1.8%, 22.8% 0.6%, 31.2% 1.7%, 39.8% 0.5%, 48.5% 1.9%, 57.2% 0.6%, 66.0% 1.6%, 74.8% 0.5%, 83.4% 1.7%, 91.6% 0.6%, 98.7% 1.5%, 99.4% 14%, 98.7% 29%, 99.5% 45%, 98.8% 62%, 99.4% 78%, 98.6% 94%, 98.9% 98.6%, 91.2% 99.5%, 82.8% 98.3%, 74.1% 99.6%, 65.4% 98.4%, 56.8% 99.5%, 48.0% 98.3%, 39.2% 99.6%, 30.6% 98.4%, 22.0% 99.4%, 13.4% 98.3%, 5.8% 99.3%, 0.9% 98.5%, 0.4% 83%, 1.1% 67%, 0.5% 50%, 1.1% 33%, 0.5% 17%)';

// Subtle real-paper fiber noise SVG texture (data URI for realistic tactile brown paper)
const PAPER_FIBER_BG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 240 240' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='p'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.78' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='0.35 0 0 0 0.24  0 0.28 0 0 0.16  0 0 0.18 0 0.08  0 0 0 0.24 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23p)'/%3E%3C/svg%3E\")";

const GLASS_STREAKS = [
  { left: '6%', delay: '0s', duration: '6.8s', height: 42 },
  { left: '13%', delay: '2.4s', duration: '8.2s', height: 34 },
  { left: '21%', delay: '4.9s', duration: '7.4s', height: 28 },
  { left: '79%', delay: '1.3s', duration: '7.9s', height: 36 },
  { left: '87%', delay: '3.7s', duration: '6.5s', height: 44 },
  { left: '94%', delay: '5.5s', duration: '8.6s', height: 30 },
];

// ============================================================================
// 3. TIME AUTO-SYNC, DATE FORMATTERS & VAULT HELPERS
// ============================================================================
function getInitialSyncedMode(): LightingMode {
  const hr = new Date().getHours();
  if (hr >= 5 && hr < 18) return 'morning';
  if (hr >= 0 && hr < 5) return 'moonlight';
  return 'storm';
}

function formatDateOnly(date: Date): string {
  return date
    .toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    .toUpperCase();
}

function formatFullStamp(date: Date): string {
  const time = date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${formatDateOnly(date)} · ${time.toUpperCase()}`;
}

function loadVaultNotes(): DeskNote[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistVaultNotes(notes: DeskNote[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Graceful no-op
  }
}

async function sendOptionalTelegramPing(note: DeskNote) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;
  const message =
    `New note left on your desk\n\n` +
    `"${note.text}"\n\n` +
    `— ${note.author}\n` +
    `Chapter: ${MODE_CONFIG[note.mode].chapterTag} · ${note.createdAt}`;
  try {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: message,
      }),
    });
  } catch {
    // Silent fail
  }
}

// ============================================================================
// 4. ORGANIC HAND-POURED OXBLOOD WAX SEAL SVG
// ============================================================================
const OrganicWaxSealSVG: React.FC<{ size?: number; uid: string }> = ({ size = 62, uid }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 120 120"
    fill="none"
    aria-hidden="true"
    style={{ display: 'block', overflow: 'visible', pointerEvents: 'none' }}
  >
    <defs>
      <radialGradient id={`wax-body-${uid}`} cx="36%" cy="32%" r="68%">
        <stop offset="0%" stopColor="#882028" />
        <stop offset="52%" stopColor="#5B0F17" />
        <stop offset="100%" stopColor="#2D0509" />
      </radialGradient>
      <radialGradient id={`wax-well-${uid}`} cx="50%" cy="50%" r="54%">
        <stop offset="0%" stopColor="#480A10" />
        <stop offset="85%" stopColor="#65121A" />
        <stop offset="100%" stopColor="#3A070C" />
      </radialGradient>
    </defs>

    <path
      d="M 60 8 C 76 6, 92 12, 102 24 C 112 36, 115 53, 111 69 C 107 84, 100 100, 84 108 C 70 115, 51 115, 36 108 C 21 101, 10 88, 8 71 C 6 55, 11 38, 21 25 C 31 12, 45 10, 60 8 Z"
      fill={`url(#wax-body-${uid})`}
      stroke="rgba(26, 4, 6, 0.72)"
      strokeWidth="1.5"
    />
    <path
      d="M 27 32 C 36 19, 52 15, 68 17"
      stroke="rgba(242, 186, 174, 0.28)"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <circle
      cx="60"
      cy="60"
      r="36"
      fill={`url(#wax-well-${uid})`}
      stroke="rgba(222, 198, 166, 0.38)"
      strokeWidth="1.3"
    />
    <circle
      cx="60"
      cy="60"
      r="31"
      stroke="rgba(222, 198, 166, 0.2)"
      strokeWidth="0.9"
      strokeDasharray="2 3"
    />
    <g stroke="#E2CCA8" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" opacity="0.9">
      <line x1="60" y1="36" x2="60" y2="84" opacity="0.45" />
      <line x1="36" y1="60" x2="84" y2="60" opacity="0.45" />
      <path d="M 60 41 L 69 57 L 64 74 L 56 74 L 51 57 Z" fill="rgba(226, 204, 168, 0.16)" />
      <line x1="60" y1="41" x2="60" y2="57" />
      <circle cx="60" cy="59" r="2.2" fill="#E2CCA8" />
      <line x1="55" y1="77" x2="65" y2="77" />
    </g>
  </svg>
);

// ============================================================================
// 5. PINTEREST-GRADE 3D TEA-STAINED BROWN FLAT-LAY POSTCARD GENERATOR
// ============================================================================
function downloadVintagePostcard(noteText: string, authorName: string, mode: LightingMode) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Rich Dark Espresso Wood Desk Surface with Warm Desk Lamp Falloff
  const deskGrad = ctx.createRadialGradient(250, 170, 50, 540, 675, 1180);
  if (mode === 'moonlight') {
    deskGrad.addColorStop(0, '#1B2230');
    deskGrad.addColorStop(0.5, '#10141D');
    deskGrad.addColorStop(1, '#07090F');
  } else if (mode === 'morning') {
    deskGrad.addColorStop(0, '#362417');
    deskGrad.addColorStop(0.52, '#1E140D');
    deskGrad.addColorStop(1, '#0E0906');
  } else {
    deskGrad.addColorStop(0, '#2B1B11');
    deskGrad.addColorStop(0.52, '#160E09');
    deskGrad.addColorStop(1, '#090604');
  }
  ctx.fillStyle = deskGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Warm wood grain lines
  for (let i = 0; i < 140; i++) {
    const wy = Math.random() * canvas.height;
    ctx.strokeStyle = `rgba(240, 204, 162, ${Math.random() * 0.028})`;
    ctx.lineWidth = Math.random() * 2 + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, wy);
    ctx.bezierCurveTo(360, wy + (Math.random() - 0.5) * 14, 720, wy + (Math.random() - 0.5) * 14, 1080, wy);
    ctx.stroke();
  }

  const pw = 845;
  const ph = 1020;
  const left = -pw / 2;
  const top = -ph / 2;

  const traceTornPath = (seedShift = 0) => {
    ctx.beginPath();
    const stepsX = 28;
    const stepsY = 34;
    for (let i = 0; i <= stepsX; i++) {
      const x = left + (i / stepsX) * pw;
      const jag = Math.sin(i * 2.7 + seedShift) * 5.2 + Math.cos(i * 5.1 + seedShift) * 3.2;
      if (i === 0) ctx.moveTo(x, top + jag);
      else ctx.lineTo(x, top + jag);
    }
    for (let i = 1; i <= stepsY; i++) {
      const y = top + (i / stepsY) * ph;
      const jag = Math.sin(i * 3.1 + seedShift) * 4.0 + Math.cos(i * 6.3 + seedShift) * 2.3;
      ctx.lineTo(left + pw + jag, y);
    }
    for (let i = stepsX - 1; i >= 0; i--) {
      const x = left + (i / stepsX) * pw;
      const jag = Math.cos(i * 2.9 + seedShift) * 5.8 + Math.sin(i * 5.7 + seedShift) * 3.4;
      ctx.lineTo(x, top + ph + jag);
    }
    for (let i = stepsY - 1; i >= 1; i--) {
      const y = top + (i / stepsY) * ph;
      const jag = Math.cos(i * 2.4 + seedShift) * 3.8 + Math.sin(i * 5.5 + seedShift) * 2.2;
      ctx.lineTo(left + jag, y);
    }
    ctx.closePath();
  };

  // 2. Underneath Stacked Second Torn Brown Parchment Sheet (3D Tactile Depth)
  ctx.save();
  ctx.translate(546, 646);
  ctx.rotate(0.036);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetX = 12;
  ctx.shadowOffsetY = 24;
  traceTornPath(1.7);
  const underGrad = ctx.createLinearGradient(left, top, left + pw, top + ph);
  underGrad.addColorStop(0, '#A6835B');
  underGrad.addColorStop(1, '#7D5C3B');
  ctx.fillStyle = underGrad;
  ctx.fill();
  ctx.restore();

  // 3. Top Tea-Stained Brown Torn Diary Page
  ctx.save();
  ctx.translate(538, 632);
  ctx.rotate(-0.02);

  // Heavy physical drop shadow over the stacked page
  ctx.save();
  ctx.shadowColor = 'rgba(12, 6, 2, 0.65)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetX = 6;
  ctx.shadowOffsetY = 16;
  traceTornPath(0);
  ctx.fillStyle = '#C6A47C';
  ctx.fill();
  ctx.restore();

  // Clip inside top torn page
  ctx.save();
  traceTornPath(0);
  ctx.clip();

  // Rich Tea-Stained Antique Brownish Parchment Gradient
  const paperGrad = ctx.createRadialGradient(-100, -160, 60, 0, 0, 740);
  paperGrad.addColorStop(0, '#DFC49E');
  paperGrad.addColorStop(0.45, '#CBA77E');
  paperGrad.addColorStop(0.82, '#B38B60');
  paperGrad.addColorStop(1, '#8C643E');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(left - 20, top - 20, pw + 40, ph + 40);

  // Heavy organic paper fibers & warm foxing spots
  for (let i = 0; i < 5200; i++) {
    const fx = left + Math.random() * pw;
    const fy = top + Math.random() * ph;
    const alpha = Math.random() * 0.065;
    ctx.fillStyle = i % 3 === 0 ? `rgba(255, 240, 215, ${alpha * 0.7})` : `rgba(54, 30, 12, ${alpha})`;
    ctx.fillRect(fx, fy, Math.random() * 3.2 + 0.8, Math.random() * 2 + 0.8);
  }
  for (let s = 0; s < 22; s++) {
    const sx = left + Math.random() * pw;
    const sy = top + Math.random() * ph;
    const sr = Math.random() * 60 + 18;
    const stain = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    stain.addColorStop(0, 'rgba(92, 54, 24, 0.11)');
    stain.addColorStop(1, 'rgba(92, 54, 24, 0)');
    ctx.fillStyle = stain;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Realistic 3D Horizontal Paper Fold Crease Across Center
  const creaseGrad = ctx.createLinearGradient(0, -18, 0, 22);
  creaseGrad.addColorStop(0, 'rgba(54, 30, 12, 0)');
  creaseGrad.addColorStop(0.42, 'rgba(48, 26, 10, 0.16)');
  creaseGrad.addColorStop(0.54, 'rgba(255, 238, 210, 0.22)');
  creaseGrad.addColorStop(1, 'rgba(255, 238, 210, 0)');
  ctx.fillStyle = creaseGrad;
  ctx.fillRect(left, -18, pw, 40);

  // Burnt Sepia Inner Edge Shading
  const edgeShade = ctx.createRadialGradient(0, 0, 230, 0, 0, 620);
  edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeShade.addColorStop(0.75, 'rgba(72, 42, 18, 0.16)');
  edgeShade.addColorStop(1, 'rgba(48, 24, 9, 0.44)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(left - 10, top - 10, pw + 20, ph + 20);

  // Vintage Coffee Ring Stain (Bottom-Left)
  ctx.save();
  ctx.strokeStyle = 'rgba(84, 46, 18, 0.17)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(left + 124, top + ph - 165, 92, 0.2, Math.PI * 1.85);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(84, 46, 18, 0.08)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(left + 124, top + ph - 165, 94, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Faint Maroon Margin Line + Warm Sepia Ruled Lines
  ctx.strokeStyle = 'rgba(116, 36, 36, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(left + 86, top);
  ctx.lineTo(left + 86, top + ph);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(66, 38, 18, 0.17)';
  ctx.lineWidth = 1.1;
  for (let ry = top + 215; ry <= top + ph - 140; ry += 62) {
    ctx.beginPath();
    ctx.moveTo(left + 34, ry);
    ctx.lineTo(left + pw - 34, ry);
    ctx.stroke();
  }

  // 4. Aged Perforated Postage Stamp + Ink Postmark (Top-Right)
  const stX = left + pw - 168;
  const stY = top + 56;
  const stW = 114;
  const stH = 134;

  ctx.save();
  ctx.fillStyle = '#E7D1AE';
  ctx.shadowColor = 'rgba(32, 18, 8, 0.28)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillRect(stX, stY, stW, stH);
  ctx.restore();

  ctx.fillStyle = '#B89167';
  for (let sx = stX + 6; sx <= stX + stW - 6; sx += 13) {
    ctx.beginPath();
    ctx.arc(sx, stY, 3.4, 0, Math.PI * 2);
    ctx.arc(sx, stY + stH, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let sy = stY + 6; sy <= stY + stH - 6; sy += 13) {
    ctx.beginPath();
    ctx.arc(stX, sy, 3.4, 0, Math.PI * 2);
    ctx.arc(stX + stW, sy, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = mode === 'moonlight' ? '#1E2C3E' : mode === 'morning' ? '#634126' : '#421A1D';
  ctx.fillRect(stX + 12, stY + 14, stW - 24, stH - 42);
  ctx.strokeStyle = 'rgba(236, 214, 180, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(stX + 16, stY + 18, stW - 32, stH - 50);

  ctx.fillStyle = '#EAD5B3';
  ctx.beginPath();
  ctx.arc(stX + stW / 2, stY + 46, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mode === 'moonlight' ? '#1E2C3E' : mode === 'morning' ? '#634126' : '#421A1D';
  ctx.beginPath();
  ctx.arc(stX + stW / 2 + 5.5, stY + 43, 10.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#382212';
  ctx.font = '500 11px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PAR AVION · 26', stX + stW / 2, stY + stH - 12);

  // Overlapping Vintage Ink Postmark + Wavy Cancellation Lines
  ctx.save();
  ctx.strokeStyle = 'rgba(26, 16, 10, 0.48)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(stX - 18, stY + 78, 35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(stX - 18, stY + 78, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(26, 16, 10, 0.56)';
  ctx.font = '500 8.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MIDNIGHT', stX - 18, stY + 75);
  ctx.fillText('DESK POST', stX - 18, stY + 86);
  for (let w = 0; w < 4; w++) {
    const wy = stY + 56 + w * 13;
    ctx.beginPath();
    ctx.moveTo(stX + 18, wy);
    ctx.bezierCurveTo(stX + 46, wy - 6, stX + 74, wy + 6, stX + 108, wy);
    ctx.stroke();
  }
  ctx.restore();

  // 5. Header + Deep Espresso Ink Note
  const now = new Date();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#4B2B14';
  ctx.font = '500 16px "IBM Plex Mono", monospace';
  ctx.fillText(`${formatDateOnly(now)}  ·  ${MODE_CONFIG[mode].chapterTag}`, left + 108, top + 96);

  ctx.fillStyle = 'rgba(54, 32, 16, 0.72)';
  ctx.font = 'italic 400 22px "EB Garamond", Georgia, serif';
  ctx.fillText('Torn from the rainy desk', left + 108, top + 128);

  ctx.fillStyle = 'rgba(72, 42, 18, 0.12)';
  ctx.font = 'italic 400 176px "Playfair Display", Georgia, serif';
  ctx.fillText('“', left + 92, top + 312);

  ctx.fillStyle = '#1B0E07';
  ctx.font = 'italic 500 38px "Newsreader", "EB Garamond", Georgia, serif';
  ctx.textAlign = 'left';

  const maxW = pw - 196;
  const lineH = 62;
  const paragraphs = noteText.trim().split('\n');
  const wrapped: string[] = [];

  paragraphs.forEach((para) => {
    const words = para.split(/\s+/);
    let line = '';
    words.forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        wrapped.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) wrapped.push(line);
    wrapped.push('');
  });

  while (wrapped.length > 0 && wrapped[wrapped.length - 1] === '') {
    wrapped.pop();
  }

  const visibleLines = wrapped.slice(0, 10);
  let textY = top + 272;
  visibleLines.forEach((l) => {
    ctx.fillText(l, left + 108, textY);
    textY += lineH;
  });

  // Sender Signature
  const signedBy = authorName.trim() ? `— ${authorName.trim()}` : '— A Stranger';
  ctx.fillStyle = '#461C12';
  ctx.font = 'italic 600 32px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(signedBy, left + pw - 86, Math.min(top + ph - 155, textY + 42));

  // Botanical Pressed Stem Sketch (Bottom-Left)
  ctx.save();
  ctx.translate(left + 135, top + ph - 115);
  ctx.rotate(-0.35);
  ctx.strokeStyle = 'rgba(58, 34, 18, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.quadraticCurveTo(8, 0, -4, -64);
  ctx.stroke();
  [
    [-2, -46, -16, -54],
    [1, -34, 17, -42],
    [2, -18, -18, -26],
    [4, -4, 19, -12],
    [4, 14, -15, 6],
    [3, 28, 16, 20],
  ].forEach(([sx, sy, ex, ey]) => {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo((sx + ex) / 2, sy - 9, ex, ey);
    ctx.quadraticCurveTo((sx + ex) / 2, sy + 5, sx, sy);
    ctx.fillStyle = 'rgba(72, 42, 20, 0.22)';
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(54, 32, 16, 0.72)';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText('ARCHIVED FROM THE RAINY DESK', left + 108, top + ph - 60);

  ctx.restore(); // End top torn page clip

  // Translucent Aged Kraft Tape on Top-Left Corner
  ctx.save();
  ctx.translate(left + 110, top + 12);
  ctx.rotate(-0.42);
  ctx.fillStyle = 'rgba(198, 166, 126, 0.62)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillRect(-94, -23, 188, 46);
  ctx.strokeStyle = 'rgba(110, 78, 44, 0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-94, -23, 188, 46);
  ctx.restore();

  // 3D Hand-Poured Oxblood Wax Seal
  const wx = left + pw - 96;
  const wy = top + ph - 88;
  ctx.save();
  ctx.translate(wx, wy);
  ctx.shadowColor = 'rgba(12, 3, 3, 0.58)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 9;
  const sealGrad = ctx.createRadialGradient(-14, -14, 6, 0, 0, 58);
  sealGrad.addColorStop(0, '#8A2028');
  sealGrad.addColorStop(0.55, '#5B0F17');
  sealGrad.addColorStop(1, '#2C0509');
  ctx.fillStyle = sealGrad;
  ctx.beginPath();
  for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.22) {
    const r = 52 + Math.sin(a * 3) * 3.5 + Math.cos(a * 5) * 2.2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(wx, wy);
  ctx.strokeStyle = 'rgba(226, 204, 168, 0.52)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#E2CCA8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(9, -2);
  ctx.lineTo(4, 14);
  ctx.lineTo(-4, 14);
  ctx.lineTo(-9, -2);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, -2);
  ctx.stroke();
  ctx.fillStyle = '#E2CCA8';
  ctx.beginPath();
  ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore(); // End page tilt

  // Bottom 35mm Editorial Credit
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(218, 200, 174, 0.62)';
  ctx.font = '400 15px "IBM Plex Mono", monospace';
  ctx.fillText('FROM THE DESK OF', 540, 1236);

  ctx.fillStyle = '#F3EDE3';
  ctx.font = '500 28px "Bodoni Moda", Georgia, serif';
  ctx.fillText('S A M R A T   S A N D I L Y A', 540, 1280);

  ctx.fillStyle = 'rgba(201, 179, 147, 0.46)';
  ctx.font = '400 12px "IBM Plex Mono", monospace';
  ctx.fillText('35MM  ·  KODAK PORTRA 400  ·  QUIET CORNER', 540, 1314);

  const link = document.createElement('a');
  link.download = `samrat-desk-diary-${Date.now().toString().slice(-4)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

// ============================================================================
// 6. CALM, RELAXING INDIE BEDROOM-ACOUSTIC / WARM RHODES ENGINE
//    (Slow, spacious Fmaj7 -> Cmaj9 -> Am9 -> G6 fingerpicked feel + rain)
// ============================================================================
const MIDI_TO_FREQ = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

interface IndieStep {
  notes?: number[]; // gentle simultaneous pluck / dyad
  padRoot?: number; // ultra-soft warm low sub-breath
  vel?: number;
  dur?: number;
  restMs?: number;
}

// Dreamy, unhurried 8-bar Indian-Indie / Bedroom-Folk ambient progression
// Slow, breathing space (~660ms steps), warm major-7th & add9 voicings — zero harshness
const INDIE_CALM_SCORE: IndieStep[] = [
  // Bar 1: Fmaj7 (F3 C4 E4 A4 — warm rainy window sigh)
  { notes: [53, 64], padRoot: 41, vel: 0.64, dur: 4.6, restMs: 680 },
  { notes: [60], vel: 0.42, dur: 3.6, restMs: 640 },
  { notes: [69], vel: 0.56, dur: 4.2, restMs: 700 },
  { notes: [64], vel: 0.38, dur: 3.4, restMs: 650 },
  { notes: [67], vel: 0.54, dur: 4.4, restMs: 740 },
  { notes: [60, 64], vel: 0.44, dur: 4.0, restMs: 780 },

  // Bar 2: Cmaj9 (C3 G3 D4 E4 — comforting home warmth)
  { notes: [48, 64], padRoot: 48, vel: 0.62, dur: 4.6, restMs: 680 },
  { notes: [55], vel: 0.4, dur: 3.6, restMs: 640 },
  { notes: [62], vel: 0.52, dur: 4.2, restMs: 700 },
  { notes: [67], vel: 0.56, dur: 4.4, restMs: 680 },
  { notes: [64], vel: 0.46, dur: 4.0, restMs: 720 },
  { notes: [55, 62], vel: 0.38, dur: 3.8, restMs: 800 },

  // Bar 3: Am9 (A2 E3 B3 C4 — gentle nostalgic float)
  { notes: [45, 60], padRoot: 45, vel: 0.62, dur: 4.6, restMs: 680 },
  { notes: [52], vel: 0.4, dur: 3.6, restMs: 640 },
  { notes: [59], vel: 0.5, dur: 4.2, restMs: 700 },
  { notes: [64], vel: 0.56, dur: 4.4, restMs: 680 },
  { notes: [62], vel: 0.48, dur: 4.0, restMs: 720 },
  { notes: [60], vel: 0.44, dur: 4.2, restMs: 800 },

  // Bar 4: G6add9 (G2 D3 A3 B3 — open lingering calm)
  { notes: [43, 59], padRoot: 43, vel: 0.58, dur: 4.8, restMs: 700 },
  { notes: [50], vel: 0.38, dur: 3.6, restMs: 650 },
  { notes: [57], vel: 0.48, dur: 4.2, restMs: 700 },
  { notes: [64], vel: 0.54, dur: 4.4, restMs: 720 },
  { notes: [62], vel: 0.48, dur: 4.4, restMs: 780 },
  { notes: [55], vel: 0.36, dur: 4.0, restMs: 920 },

  // Bar 5: Fmaj9 (F3 C4 G4 A4 — delicate high sparkle)
  { notes: [53, 67], padRoot: 41, vel: 0.64, dur: 4.8, restMs: 680 },
  { notes: [60], vel: 0.4, dur: 3.6, restMs: 640 },
  { notes: [69], vel: 0.58, dur: 4.4, restMs: 700 },
  { notes: [72], vel: 0.52, dur: 4.6, restMs: 740 },
  { notes: [69], vel: 0.46, dur: 4.0, restMs: 700 },
  { notes: [64], vel: 0.42, dur: 4.0, restMs: 800 },

  // Bar 6: Em7 (E3 B3 D4 G4 — wistful monsoon warmth)
  { notes: [52, 67], padRoot: 40, vel: 0.6, dur: 4.6, restMs: 680 },
  { notes: [59], vel: 0.4, dur: 3.6, restMs: 650 },
  { notes: [62], vel: 0.48, dur: 4.2, restMs: 700 },
  { notes: [64], vel: 0.52, dur: 4.2, restMs: 700 },
  { notes: [62], vel: 0.44, dur: 4.0, restMs: 740 },
  { notes: [59], vel: 0.38, dur: 3.8, restMs: 800 },

  // Bar 7: Dm9 (D3 A3 E4 F4 — soft late-night reflection)
  { notes: [50, 65], padRoot: 50, vel: 0.6, dur: 4.8, restMs: 680 },
  { notes: [57], vel: 0.4, dur: 3.6, restMs: 650 },
  { notes: [64], vel: 0.52, dur: 4.4, restMs: 720 },
  { notes: [62], vel: 0.46, dur: 4.2, restMs: 700 },
  { notes: [60], vel: 0.48, dur: 4.2, restMs: 760 },
  { notes: [57], vel: 0.38, dur: 3.8, restMs: 820 },

  // Bar 8: G11 -> Cmaj7 breath (quiet resolution back to Fmaj7)
  { notes: [43, 60], padRoot: 43, vel: 0.56, dur: 4.8, restMs: 720 },
  { notes: [50], vel: 0.38, dur: 3.8, restMs: 680 },
  { notes: [59], vel: 0.48, dur: 4.4, restMs: 740 },
  { notes: [62], vel: 0.46, dur: 4.4, restMs: 780 },
  { notes: [64], vel: 0.48, dur: 4.8, restMs: 1120 },
];

class VintageDeskAudio {
  private ctx: AudioContext | null = null;
  private rainGain: GainNode | null = null;
  private vinylGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private isMuted = false;

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    // 1. Soft Rain Bed
    const rainSize = this.ctx.sampleRate * 4;
    const rainBuf = this.ctx.createBuffer(1, rainSize, this.ctx.sampleRate);
    const rainData = rainBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < rainSize; i++) {
      const white = Math.random() * 2 - 1;
      rainData[i] = (lastOut + 0.052 * white) / 1.052;
      lastOut = rainData[i];
      rainData[i] *= 2.3;
    }

    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = rainBuf;
    rainSrc.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 620;
    rainFilter.Q.value = 0.55;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = this.isMuted ? 0 : 0.11;

    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ctx.destination);
    rainSrc.start();

    // 2. Gentle Warm Vinyl Crackle
    const vinylSize = this.ctx.sampleRate * 5;
    const vinylBuf = this.ctx.createBuffer(1, vinylSize, this.ctx.sampleRate);
    const vinylData = vinylBuf.getChannelData(0);
    for (let i = 0; i < vinylSize; i++) {
      const r = Math.random();
      if (r < 0.00038) vinylData[i] = (Math.random() * 2 - 1) * 0.72;
      else if (r < 0.0015) vinylData[i] = (Math.random() * 2 - 1) * 0.18;
      else vinylData[i] = (Math.random() * 2 - 1) * 0.008;
    }

    const vinylSrc = this.ctx.createBufferSource();
    vinylSrc.buffer = vinylBuf;
    vinylSrc.loop = true;

    const vinylHP = this.ctx.createBiquadFilter();
    vinylHP.type = 'highpass';
    vinylHP.frequency.value = 2000;

    this.vinylGain = this.ctx.createGain();
    this.vinylGain.gain.value = this.isMuted ? 0 : 0.038;

    vinylSrc.connect(vinylHP);
    vinylHP.connect(this.vinylGain);
    this.vinylGain.connect(this.ctx.destination);
    vinylSrc.start();

    // 3. Warm Lo-Fi Indie Acoustic / Rhodes Bus with Dreamy Tape-Delay Wash
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.isMuted ? 0 : 0.96;

    const masterWarmth = this.ctx.createBiquadFilter();
    masterWarmth.type = 'lowpass';
    masterWarmth.frequency.value = 1150;

    const delayA = this.ctx.createDelay(1.2);
    delayA.delayTime.value = 0.42;
    const delayB = this.ctx.createDelay(1.2);
    delayB.delayTime.value = 0.67;

    const reverbLP = this.ctx.createBiquadFilter();
    reverbLP.type = 'lowpass';
    reverbLP.frequency.value = 720;

    const fbA = this.ctx.createGain();
    fbA.gain.value = 0.42;
    const fbB = this.ctx.createGain();
    fbB.gain.value = 0.36;

    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.46;

    this.musicBus.connect(masterWarmth);
    masterWarmth.connect(this.ctx.destination);

    masterWarmth.connect(reverbLP);
    reverbLP.connect(delayA);
    reverbLP.connect(delayB);
    delayA.connect(fbA);
    fbA.connect(delayB);
    delayB.connect(fbB);
    fbB.connect(delayA);
    delayA.connect(wetGain);
    delayB.connect(wetGain);
    wetGain.connect(this.ctx.destination);

    this.stepIdx = 0;
    this.runIndieStep();
  }

  // Ultra-warm indie fingerpicked Rhodes / nylon-felt tone (zero metallic edge)
  private playIndiePluck(midi: number, velocity: number, duration: number, offsetSec = 0) {
    if (!this.ctx || !this.musicBus || this.isMuted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + offsetSec;
    const freq = MIDI_TO_FREQ(midi);

    const oscBody = this.ctx.createOscillator();
    const oscWarm = this.ctx.createOscillator();
    oscBody.type = 'sine';
    oscWarm.type = 'triangle';

    // Gentle organic tape-pitch drift (+/- 1.5 cents)
    const drift = 1 + (Math.random() - 0.5) * 0.0018;
    oscBody.frequency.setValueAtTime(freq * drift, now);
    oscWarm.frequency.setValueAtTime(freq * drift * 1.0015, now);

    const warmMix = this.ctx.createGain();
    warmMix.gain.value = 0.24;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(820, freq * 2.4), now);
    lp.frequency.exponentialRampToValueAtTime(Math.max(190, freq * 1.05), now + duration * 0.9);
    lp.Q.value = 0.5;

    const env = this.ctx.createGain();
    const peak = 0.088 * velocity;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.042); // velvety soft attack
    env.gain.exponentialRampToValueAtTime(peak * 0.44, now + 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    oscBody.connect(lp);
    oscWarm.connect(warmMix);
    warmMix.connect(lp);
    lp.connect(env);
    env.connect(this.musicBus);

    oscBody.start(now);
    oscWarm.start(now);
    oscBody.stop(now + duration + 0.08);
    oscWarm.stop(now + duration + 0.08);
  }

  private playWarmIndiePad(rootMidi: number) {
    if (!this.ctx || !this.musicBus || this.isMuted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const freqs = [MIDI_TO_FREQ(rootMidi), MIDI_TO_FREQ(rootMidi + 7)];

    freqs.forEach((f) => {
      if (!this.ctx || !this.musicBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 310;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.02, now + 1.15);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);

      osc.connect(lp);
      lp.connect(env);
      env.connect(this.musicBus);
      osc.start(now);
      osc.stop(now + 4.5);
    });
  }

  private runIndieStep() {
    if (!this.ctx) return;
    const step = INDIE_CALM_SCORE[this.stepIdx % INDIE_CALM_SCORE.length];
    const baseVel = step.vel ?? 0.5;
    const dur = step.dur ?? 4.0;

    if (step.padRoot) {
      this.playWarmIndiePad(step.padRoot);
    }
    if (step.notes) {
      step.notes.forEach((midi, idx) => {
        // Gentle fingerpicked strum offset between simultaneous notes
        this.playIndiePluck(midi, baseVel * (idx === 0 ? 0.88 : 0.96), dur, idx * 0.045);
      });
    }

    this.stepIdx = (this.stepIdx + 1) % INDIE_CALM_SCORE.length;
    const jitter = (Math.random() - 0.5) * 42;
    const nextMs = (step.restMs ?? 680) + jitter;

    this.musicTimer = window.setTimeout(() => this.runIndieStep(), nextMs);
  }

  setRainLevel(level: number) {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(this.isMuted ? 0 : level, this.ctx.currentTime, 0.45);
  }

  setMuted(muted: boolean, level: number) {
    this.isMuted = muted;
    this.setRainLevel(level);
    if (this.ctx && this.vinylGain) {
      this.vinylGain.gain.setTargetAtTime(muted ? 0 : 0.038, this.ctx.currentTime, 0.3);
    }
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.setTargetAtTime(muted ? 0 : 0.96, this.ctx.currentTime, 0.35);
    }
  }

  playPenScratch() {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    const dur = 0.036 + Math.random() * 0.022;
    const size = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2100 + Math.random() * 650;
    bp.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.048;
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playWaxStampThud() {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playWaterDrop() {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 560 + Math.random() * 220;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.065);
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.085);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playChainClick() {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    [0, 0.055].forEach((offset, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 1500 : 2150, now + offset);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 310 : 230, now + offset + 0.04);
      gain.gain.setValueAtTime(idx === 0 ? 0.15 : 0.2, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });
  }

  playPaperGlide() {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    const duration = 0.9;
    const size = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const env = Math.sin((i / size) * Math.PI) * Math.exp(-i / (size * 0.65));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + duration);
    bp.Q.value = 1.05;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.15;
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playPaperRustle(volume = 0.08, duration = 0.24) {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    const size = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.9;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playThunder(intensity = 1) {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;

    const crackDur = 0.55;
    const crackSize = Math.floor(this.ctx.sampleRate * crackDur);
    const crackBuf = this.ctx.createBuffer(1, crackSize, this.ctx.sampleRate);
    const crackData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackSize; i++) {
      crackData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.11));
    }
    const crackSrc = this.ctx.createBufferSource();
    crackSrc.buffer = crackBuf;
    const crackFilter = this.ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(340, now);
    crackFilter.frequency.exponentialRampToValueAtTime(90, now + crackDur);
    crackFilter.Q.value = 0.7;
    const crackGain = this.ctx.createGain();
    crackGain.gain.value = 0.26 * intensity;
    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.ctx.destination);
    crackSrc.start(now);

    const rumbleDur = 3.2;
    const rumbleSize = Math.floor(this.ctx.sampleRate * rumbleDur);
    const rumbleBuf = this.ctx.createBuffer(1, rumbleSize, this.ctx.sampleRate);
    const rumbleData = rumbleBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < rumbleSize; i++) {
      const t = i / this.ctx.sampleRate;
      const swell = 0.72 + 0.28 * Math.sin(t * 4.8) * Math.cos(t * 2.1);
      const env = Math.min(1, t / 0.12) * Math.exp(-t / 1.15) * swell;
      last = (last + 0.028 * (Math.random() * 2 - 1)) / 1.028;
      rumbleData[i] = last * 7.0 * env;
    }
    const rumbleSrc = this.ctx.createBufferSource();
    rumbleSrc.buffer = rumbleBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + rumbleDur);
    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.value = 0.42 * intensity;
    rumbleSrc.connect(lp);
    lp.connect(rumbleGain);
    rumbleGain.connect(this.ctx.destination);
    rumbleSrc.start(now + 0.05);
  }

  stop() {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.rainGain = null;
      this.vinylGain = null;
      this.musicBus = null;
    }
  }
}

// ============================================================================
// 7. MAIN CINEMATIC DIGITAL DESK MODAL
// ============================================================================
export const CreatorPassModal: React.FC<CreatorPassModalProps> = ({
  isOpen = true,
  onClose,
}) => {
  const [isMobile, setIsMobile] = useState(false);
  const [mode, setMode] = useState<LightingMode>(() => getInitialSyncedMode());
  const [entryStage, setEntryStage] = useState<'dim' | 'focusing' | 'ready'>('dim');
  const [dialogueReady, setDialogueReady] = useState(false);
  const [secondaryReady, setSecondaryReady] = useState(false);

  // Desktop Brass Chain: Always Clickable Forever + Horizontal Hint Fades After 1 Switch (Reappears on Hover)
  const [cordHintActive, setCordHintActive] = useState(false);
  const [hasSwitchedOnce, setHasSwitchedOnce] = useState(false);
  const [chainHover, setChainHover] = useState(false);

  // 35mm Shutter Blink + Morning Golden Sun-Bloom
  const [shutterBlink, setShutterBlink] = useState(false);
  const [sunBloom, setSunBloom] = useState(false);

  // 3D Torn Diary Letter + Wax Stamp + Paper Dart States
  const [letterOpen, setLetterOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [senderName, setSenderName] = useState('');
  const [isStamping, setIsStamping] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);
  const [releaseLine, setReleaseLine] = useState<string | null>(null);
  const [releaseIdx, setReleaseIdx] = useState(0);
  const [postcardSaved, setPostcardSaved] = useState(false);

  // 3D Torn Calling Card + Secret Wax-Seal Vault (PIN: 1703)
  const [visitingCardOpen, setVisitingCardOpen] = useState(false);
  const [sealCharge, setSealCharge] = useState(0);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [vaultNotes, setVaultNotes] = useState<DeskNote[]>(() => loadVaultNotes());

  // Atmosphere
  const [lightningAlpha, setLightningAlpha] = useState(0);
  const [boltVisible, setBoltVisible] = useState(false);
  const [muted, setMuted] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [matchPos, setMatchPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const [moonlightSlot, setMoonlightSlot] = useState<'a' | 'b'>('a');
  const [loadedVideoSources, setLoadedVideoSources] = useState<Set<string>>(() => new Set());

  const stormRef = useRef<HTMLVideoElement | null>(null);
  const morningRef = useRef<HTMLVideoElement | null>(null);
  const moonlightDesktopRef = useRef<HTMLVideoElement | null>(null);
  const moonlightMobileARef = useRef<HTMLVideoElement | null>(null);
  const moonlightMobileBRef = useRef<HTMLVideoElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const audioRef = useRef<VintageDeskAudio | null>(null);
  const moonlightSlotRef = useRef<'a' | 'b'>('a');
  const moonlightSwitchingRef = useRef(false);
  const sealRafRef = useRef<number | null>(null);
  const sealStartRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);

  const markVideoLoaded = (source: string) => {
    setLoadedVideoSources((loaded) => {
      if (loaded.has(source)) return loaded;
      const next = new Set(loaded);
      next.add(source);
      return next;
    });
  };

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const triggerLightningStrike = useCallback(
    (intensity = 1) => {
      setBoltVisible(true);
      setLightningAlpha(0.84 * intensity);
      scheduleTimer(() => {
        setLightningAlpha(0.16 * intensity);
        setBoltVisible(false);
      }, 95);
      scheduleTimer(() => {
        setBoltVisible(true);
        setLightningAlpha(0.66 * intensity);
      }, 175);
      scheduleTimer(() => {
        setLightningAlpha(0.2 * intensity);
        setBoltVisible(false);
      }, 270);
      scheduleTimer(() => {
        setLightningAlpha(0);
      }, 460);
      scheduleTimer(() => {
        audioRef.current?.playThunder(intensity);
      }, 150);
    },
    [scheduleTimer]
  );

  // Responsive detection
  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsMobile(h > w || w < 768);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Lock background scroll + Escape layering
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (vaultOpen) setVaultOpen(false);
        else if (pinPromptOpen) setPinPromptOpen(false);
        else if (visitingCardOpen) setVisitingCardOpen(false);
        else if (letterOpen) setLetterOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, vaultOpen, pinPromptOpen, visitingCardOpen, letterOpen, onClose]);

  // Web Audio Lifecycle
  useEffect(() => {
    if (!isOpen) return;
    const audio = new VintageDeskAudio();
    audioRef.current = audio;
    audio.start();

    const unlock = () => audio.start();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      audio.stop();
      audioRef.current = null;
    };
  }, [isOpen]);

  // Opening Sequence
  useEffect(() => {
    if (!isOpen) return;
    const initialMode = getInitialSyncedMode();
    setMode(initialMode);
    setEntryStage('dim');
    setDialogueReady(false);
    setSecondaryReady(false);
    setCordHintActive(false);
    setHasSwitchedOnce(false);
    setChainHover(false);
    setLetterOpen(false);
    setVisitingCardOpen(false);
    setPinPromptOpen(false);
    setVaultOpen(false);
    setNoteText('');
    setSenderName('');
    setIsStamping(false);
    setIsReleasing(false);
    setReleaseLine(null);
    setVaultNotes(loadVaultNotes());

    if (initialMode === 'morning') {
      scheduleTimer(() => setSunBloom(true), 260);
      scheduleTimer(() => setSunBloom(false), 1450);
    } else {
      scheduleTimer(() => triggerLightningStrike(0.95), 320);
    }

    scheduleTimer(() => setEntryStage('focusing'), 480);
    scheduleTimer(() => setEntryStage('ready'), 1600);
    scheduleTimer(() => setDialogueReady(true), 1200);
    scheduleTimer(() => setSecondaryReady(true), 1600);
    scheduleTimer(() => setCordHintActive(true), 2200);
    scheduleTimer(() => setCordHintActive(false), 12500);

    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, [isOpen, scheduleTimer, triggerLightningStrike]);

  // Rain intensity per lighting state
  useEffect(() => {
    const level = mode === 'morning' ? 0.016 : mode === 'moonlight' ? 0.14 : 0.11;
    audioRef.current?.setRainLevel(level);
  }, [mode]);

  // Auto-focus diary textarea
  useEffect(() => {
    if (letterOpen) {
      const id = window.setTimeout(() => textareaRef.current?.focus(), 220);
      return () => window.clearTimeout(id);
    }
  }, [letterOpen]);

  // Ensure active video plays cleanly
  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'storm') {
      stormRef.current?.play().catch(() => {});
    } else if (mode === 'morning') {
      morningRef.current?.play().catch(() => {});
    } else if (mode === 'moonlight') {
      if (!isMobile) {
        moonlightDesktopRef.current?.play().catch(() => {});
      } else {
        const activeVid =
          moonlightSlotRef.current === 'a'
            ? moonlightMobileARef.current
            : moonlightMobileBRef.current;
        if (activeVid) {
          if (activeVid.currentTime > 2.0) activeVid.currentTime = 0;
          activeVid.play().catch(() => {});
        }
      }
    }
  }, [isOpen, mode, isMobile, secondaryReady]);

  // Mobile Moonlight Clean 0.0s - 2.2s Dual-Video Crossfade Loop
  useEffect(() => {
    if (!isOpen || !isMobile || mode !== 'moonlight') return;
    let rafId = 0;

    const tick = () => {
      const activeIsA = moonlightSlotRef.current === 'a';
      const current = activeIsA ? moonlightMobileARef.current : moonlightMobileBRef.current;
      const next = activeIsA ? moonlightMobileBRef.current : moonlightMobileARef.current;

      if (
        current &&
        next &&
        !current.paused &&
        current.currentTime >= 1.82 &&
        !moonlightSwitchingRef.current
      ) {
        moonlightSwitchingRef.current = true;
        next.currentTime = 0;
        next.play().catch(() => {});
        const targetSlot: 'a' | 'b' = activeIsA ? 'b' : 'a';
        moonlightSlotRef.current = targetSlot;
        setMoonlightSlot(targetSlot);

        window.setTimeout(() => {
          current.pause();
          current.currentTime = 0;
          moonlightSwitchingRef.current = false;
        }, 380);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, isMobile, mode, secondaryReady]);

  // Ongoing Monsoon Lightning & Thunder
  useEffect(() => {
    if (!isOpen || entryStage === 'dim' || mode === 'morning') return;
    let active = true;
    let timerId = 0;

    const loop = () => {
      const delay = (mode === 'moonlight' ? 6600 : 9000) + Math.random() * 4800;
      timerId = window.setTimeout(() => {
        if (!active) return;
        triggerLightningStrike(mode === 'moonlight' ? 0.96 : 0.78);
        loop();
      }, delay);
    };

    loop();
    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [isOpen, entryStage, mode, triggerLightningStrike]);

  // Pointer Tracking for Parallax + Moonlight Matchstick Glow
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (entryStage === 'dim') return;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      if (!isMobile) {
        const nx = (e.clientX / vw - 0.5) * 2;
        const ny = (e.clientY / vh - 0.5) * 2;
        setParallax({ x: -nx * 6, y: -ny * 4 });
      }
      if (mode === 'moonlight') {
        setMatchPos({ x: e.clientX, y: e.clientY, active: true });
      }
    },
    [isMobile, entryStage, mode]
  );

  // Raindrop Ripple on Empty Background Tap/Click
  const handleBackgroundClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (letterOpen || visitingCardOpen || pinPromptOpen || vaultOpen) return;
    if ((e.target as HTMLElement).closest('button, a, input, textarea')) return;

    audioRef.current?.start();
    audioRef.current?.playWaterDrop();
    const id = Date.now() + Math.random();
    const x = e.clientX;
    const y = e.clientY;
    setRipples((prev) => [...prev.slice(-6), { id, x, y }]);
    scheduleTimer(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 1150);

    if (mode === 'moonlight') {
      setMatchPos({ x, y, active: true });
    }
  };

  // Switch Lighting Mode (Permanent Working Switch — Only Auto-Hint Hides After 1st Click)
  const switchToMode = (target: LightingMode) => {
    if (target === mode) return;
    audioRef.current?.start();
    audioRef.current?.playChainClick();
    setHasSwitchedOnce(true);
    setCordHintActive(false);
    setSecondaryReady(true);
    setShutterBlink(true);

    scheduleTimer(() => setMode(target), 130);
    scheduleTimer(() => setShutterBlink(false), 290);

    if (target === 'morning') {
      scheduleTimer(() => setSunBloom(true), 150);
      scheduleTimer(() => setSunBloom(false), 1250);
    } else if (target === 'moonlight') {
      scheduleTimer(() => triggerLightningStrike(1.0), 460);
    } else if (target === 'storm') {
      scheduleTimer(() => triggerLightningStrike(0.82), 480);
    }
  };

  const cycleMode = () => {
    const next: LightingMode =
      mode === 'storm' ? 'moonlight' : mode === 'moonlight' ? 'morning' : 'storm';
    switchToMode(next);
  };

  const handleOpenLetter = () => {
    audioRef.current?.start();
    audioRef.current?.playPaperRustle(0.09, 0.24);
    setReleaseLine(null);
    setPostcardSaved(false);
    setLetterOpen(true);
  };

  const handleKeepPostcard = () => {
    if (!noteText.trim()) return;
    audioRef.current?.start();
    audioRef.current?.playPaperRustle(0.1, 0.25);
    downloadVintagePostcard(noteText, senderName, mode);
    setPostcardSaved(true);
    scheduleTimer(() => setPostcardSaved(false), 2600);
  };

  const handleLeaveOnDesk = () => {
    audioRef.current?.start();
    if (!noteText.trim() || isStamping || isReleasing) {
      audioRef.current?.playPaperRustle(0.08, 0.2);
      return;
    }

    const newNote: DeskNote = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: noteText.trim(),
      author: senderName.trim() || 'A Stranger',
      mode,
      createdAt: formatFullStamp(new Date()),
    };

    const updated = [newNote, ...vaultNotes];
    setVaultNotes(updated);
    persistVaultNotes(updated);
    void sendOptionalTelegramPing(newNote);

    setIsStamping(true);
    audioRef.current?.playWaxStampThud();

    const chosenLine = RELEASE_LINES[releaseIdx % RELEASE_LINES.length];
    setReleaseIdx((i) => i + 1);

    scheduleTimer(() => {
      audioRef.current?.playPaperGlide();
      setIsReleasing(true);
    }, 700);

    scheduleTimer(() => {
      setLetterOpen(false);
      setIsStamping(false);
      setNoteText('');
      setSenderName('');
    }, 1280);

    scheduleTimer(() => {
      setIsReleasing(false);
      setReleaseLine(chosenLine);
    }, 1700);

    scheduleTimer(() => {
      setReleaseLine(null);
    }, 5800);
  };

  // Secret Wax Seal 3-Second Press-and-Hold -> Unlocks PIN Prompt
  const cancelSealHold = useCallback(() => {
    if (sealRafRef.current !== null) {
      cancelAnimationFrame(sealRafRef.current);
      sealRafRef.current = null;
    }
    sealStartRef.current = null;
    setSealCharge(0);
  }, []);

  const startSealHold = useCallback(() => {
    cancelSealHold();
    audioRef.current?.start();
    sealStartRef.current = performance.now();
    const holdDuration = 3000;

    const tick = (now: number) => {
      if (sealStartRef.current === null) return;
      const ratio = Math.min((now - sealStartRef.current) / holdDuration, 1);
      setSealCharge(ratio);

      if (ratio >= 1) {
        cancelSealHold();
        audioRef.current?.playChainClick();
        setPinInput('');
        setPinError(false);
        setVisitingCardOpen(false);
        setPinPromptOpen(true);
      } else {
        sealRafRef.current = requestAnimationFrame(tick);
      }
    };

    sealRafRef.current = requestAnimationFrame(tick);
  }, [cancelSealHold]);

  useEffect(() => cancelSealHold, [cancelSealHold]);

  // PIN Verification (1703)
  const submitPinDigit = (digit: string) => {
    audioRef.current?.playPenScratch();
    setPinError(false);
    const next = (pinInput + digit).slice(0, 4);
    setPinInput(next);
    if (next.length === 4) {
      if (next === VAULT_PIN) {
        audioRef.current?.playWaxStampThud();
        setVaultNotes(loadVaultNotes());
        scheduleTimer(() => {
          setPinPromptOpen(false);
          setPinInput('');
          setVaultOpen(true);
        }, 220);
      } else {
        setPinError(true);
        scheduleTimer(() => {
          setPinInput('');
        }, 520);
      }
    }
  };

  const handleDeleteNote = (id: string) => {
    audioRef.current?.playPaperRustle(0.08, 0.2);
    const updated = vaultNotes.filter((n) => n.id !== id);
    setVaultNotes(updated);
    persistVaultNotes(updated);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    const level = mode === 'morning' ? 0.016 : mode === 'moonlight' ? 0.14 : 0.11;
    audioRef.current?.setMuted(next, level);
  };

  if (!isOpen) return null;

  const deviceKey = isMobile ? 'mobile' : 'desktop';
  const vidSet = VIDEOS[deviceKey];
  const cfg = MODE_CONFIG[mode];
  const focused = entryStage !== 'dim';
  const hasText = noteText.trim().length > 0;

  const nowDate = new Date();
  const isLateMidnight = nowDate.getHours() >= 0 && nowDate.getHours() < 5;
  const activeOpeningLine =
    isLateMidnight && mode !== 'morning' ? MIDNIGHT_SECRET_LINE : cfg.openingLine;
  const openingWords = activeOpeningLine.split(' ');
  const chapterSlate = `${formatDateOnly(nowDate)} · ${cfg.chapterTag}`;

  const videoCropTransform = isMobile
    ? 'scale(1.04)'
    : `translate3d(${parallax.x}px, ${parallax.y}px, 0) scale(1.16)`;
  const videoCropOrigin = isMobile ? '50% 45%' : '16% 0%';

  const anyModalOpen = letterOpen || visitingCardOpen || pinPromptOpen || vaultOpen;

  // Desktop-only horizontal cue: shows once at entry, disappears after 1st switch, and reappears on chain hover
  const showDesktopChainCue =
    !isMobile && !anyModalOpen && focused && ((cordHintActive && !hasSwitchedOnce) || chainHover);

  const bgFilter =
    entryStage === 'dim'
      ? 'blur(18px) brightness(0.14) contrast(1.15)'
      : shutterBlink
      ? 'blur(1.5px) brightness(0.12)'
      : anyModalOpen
      ? 'blur(7px) brightness(0.56)'
      : 'blur(0px) brightness(0.92)';

  const noteCountText =
    vaultNotes.length === 0
      ? 'No notes left here yet — be the first'
      : vaultNotes.length === 1
      ? '1 note left here so far'
      : `${vaultNotes.length} notes left here so far`;

  return (
    <div
      onPointerMove={handlePointerMove}
      onClick={handleBackgroundClick}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: 9999,
        backgroundColor: '#040404',
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400;0,6..96,500;0,6..96,600;1,6..96,400&family=EB+Garamond:ital,wght@0,400;0,500;1,400;1,500&family=IBM+Plex+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&family=Newsreader:ital,opsz,wght@0,6..72,400;1,6..72,400;1,6..72,500&family=Playfair+Display:ital,wght@0,500;0,600;1,500;1,600&display=swap');

        @keyframes deskWordReveal {
          0% { opacity: 0; filter: blur(6px); transform: translateY(10px); }
          100% { opacity: 1; filter: blur(0px); transform: translateY(0px); }
        }

        @keyframes deskFadeUp {
          0% { opacity: 0; filter: blur(6px); transform: translateY(14px); }
          100% { opacity: 1; filter: blur(0px); transform: translateY(0px); }
        }

        @keyframes tornPageOpen {
          0% { opacity: 0; transform: translateY(22px) rotate(-2.4deg) scale(0.95); filter: blur(6px); }
          100% { opacity: 1; transform: translateY(0px) rotate(-0.7deg) scale(1); filter: blur(0px); }
        }

        @keyframes tornCardOpen {
          0% { opacity: 0; transform: translateY(20px) rotate(1.9deg) scale(0.95); filter: blur(6px); }
          100% { opacity: 1; transform: translateY(0px) rotate(0.6deg) scale(1); filter: blur(0px); }
        }

        @keyframes waxStampSlam {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(2.3) rotate(-14deg); filter: blur(4px); }
          65% { opacity: 1; transform: translate(-50%, -50%) scale(0.92) rotate(3deg); filter: blur(0px); }
          100% { opacity: 1; transform: translate(-50%, -50%) scale(1) rotate(-4deg); filter: blur(0px); }
        }

        @keyframes sheetFoldAway {
          0% { opacity: 1; transform: scale(1) translateY(0px) rotate(-0.7deg); filter: blur(0px); }
          100% { opacity: 0; transform: scale(0.45) translate(80px, -135px) rotate(-12deg); filter: blur(8px); }
        }

        @keyframes paperDartFlight {
          0% { opacity: 0; transform: translate(-40px, 60px) scale(0.7) rotate(-18deg); }
          15% { opacity: 0.96; }
          100% { opacity: 0; transform: translate(330px, -270px) scale(0.28) rotate(-32deg); }
        }

        @keyframes sketchCloudDraw {
          0% { stroke-dashoffset: 720; opacity: 0.15; }
          100% { stroke-dashoffset: 0; opacity: 0.84; }
        }

        @keyframes softFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
        }

        @keyframes vinylSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @keyframes rainStreakFall {
          0% { transform: translateY(-8vh); opacity: 0; }
          12% { opacity: 0.45; }
          75% { opacity: 0.34; }
          100% { transform: translateY(108vh); opacity: 0; }
        }

        @keyframes raindropRipple {
          0% { opacity: 0.68; transform: translate(-50%, -50%) scale(0.2); }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(2.8); }
        }

        @keyframes matchFlicker {
          0%, 100% { opacity: 0.85; transform: translate(-50%, -50%) scale(1); }
          45% { opacity: 0.72; transform: translate(-50%, -50%) scale(0.96); }
          75% { opacity: 0.92; transform: translate(-50%, -50%) scale(1.03); }
        }

        @keyframes pinShake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-7px); }
          50% { transform: translateX(7px); }
          75% { transform: translateX(-4px); }
        }

        .ink-invite-trigger {
          position: relative;
          background: transparent;
          border: none;
          padding: 10px 6px;
          cursor: pointer;
          transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease;
        }
        .ink-invite-trigger::after {
          content: '';
          position: absolute;
          left: 16%;
          right: 16%;
          bottom: 2px;
          height: 1px;
          background: currentColor;
          opacity: 0.5;
          transform: scaleX(0.45);
          transform-origin: center;
          transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease;
        }
        .ink-invite-trigger:hover {
          transform: translateY(-2px);
        }
        .ink-invite-trigger:hover::after {
          transform: scaleX(1);
          opacity: 0.95;
        }

        .cinema-credit-link {
          transition: opacity 0.25s ease, transform 0.25s ease;
        }
        .cinema-credit-link:hover {
          opacity: 1 !important;
          transform: translateY(-1px);
        }

        .parchment-btn-secondary {
          transition: all 0.24s ease;
        }
        .parchment-btn-secondary:hover:not(:disabled) {
          background: rgba(42, 22, 10, 0.16) !important;
          transform: translateY(-1px);
        }

        .parchment-btn-primary {
          transition: all 0.24s ease;
        }
        .parchment-btn-primary:hover:not(:disabled) {
          filter: brightness(1.14);
          transform: translateY(-1px);
        }

        .diary-textarea {
          width: 100%;
          min-height: 175px;
          max-height: 36dvh;
          resize: none;
          border: none;
          outline: none;
          background: transparent;
          font-family: 'Newsreader', 'EB Garamond', Georgia, serif;
          font-style: italic;
          font-weight: 500;
          font-size: clamp(17.5px, 1.8vw, 22px);
          line-height: 33px;
          color: #1D1008;
          caret-color: #5C1118;
          user-select: text;
          -webkit-user-select: text;
          scrollbar-width: none;
        }
        .diary-textarea::-webkit-scrollbar {
          display: none;
        }
        .diary-textarea::placeholder {
          color: rgba(48, 28, 14, 0.54);
          font-style: italic;
        }

        .diary-author-input {
          flex: 1;
          min-width: 0;
          border: none;
          outline: none;
          background: transparent;
          font-family: 'Playfair Display', Georgia, serif;
          font-style: italic;
          font-weight: 500;
          font-size: clamp(15.5px, 1.45vw, 18.5px);
          color: #1E1008;
          caret-color: #5C1118;
          user-select: text;
          -webkit-user-select: text;
        }
        .diary-author-input::placeholder {
          color: rgba(48, 28, 14, 0.52);
          font-style: italic;
        }

        .brass-pin-key {
          transition: all 0.2s ease;
        }
        .brass-pin-key:hover {
          background: rgba(201, 179, 147, 0.18) !important;
          transform: translateY(-1px);
        }
        .brass-pin-key:active {
          transform: scale(0.94);
        }
      `}</style>

      {/* ================================================================== */}
      {/* FULL-BLEED 35MM CINEMA VIDEO STAGE                                 */}
      {/* ================================================================== */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          filter: bgFilter,
          transform: focused ? 'scale(1)' : 'scale(1.06)',
          transition: shutterBlink
            ? 'filter 0.13s ease-out'
            : 'filter 1.6s cubic-bezier(0.22, 1, 0.36, 1), transform 2s cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'filter, transform',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transform: videoCropTransform,
            transformOrigin: videoCropOrigin,
            transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {(secondaryReady || mode === 'storm') && (
            <video
              ref={stormRef}
              key={`storm-${deviceKey}`}
              src={vidSet.storm}
              poster={isMobile ? '/storm-mobile-poster.jpg' : '/storm-poster.jpg'}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              onLoadedData={() => markVideoLoaded(vidSet.storm)}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: mode === 'storm' ? (loadedVideoSources.has(vidSet.storm) ? 1 : 0.82) : 0,
                transition: 'opacity 0.72s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          )}

          {(secondaryReady || mode === 'moonlight') && !isMobile && (
            <video
              ref={moonlightDesktopRef}
              key="moonlight-desktop"
              src={vidSet.moonlight}
              poster="/moonlight-poster.jpg"
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              onLoadedData={() => markVideoLoaded(vidSet.moonlight)}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: mode === 'moonlight' ? (loadedVideoSources.has(vidSet.moonlight) ? 1 : 0.82) : 0,
                transition: 'opacity 0.72s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          )}

          {(secondaryReady || mode === 'moonlight') && isMobile && (
            <>
              <video
                ref={moonlightMobileARef}
                key="moonlight-mobile-a"
                src={vidSet.moonlight}
                poster="/moonlight-mobile-poster.jpg"
                muted
                playsInline
                preload="auto"
                onLoadedData={() => markVideoLoaded(vidSet.moonlight)}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: mode === 'moonlight' && moonlightSlot === 'a' ? (loadedVideoSources.has(vidSet.moonlight) ? 1 : 0.82) : 0,
                  transition: 'opacity 0.36s linear',
                }}
              />
              <video
                ref={moonlightMobileBRef}
                key="moonlight-mobile-b"
                src={vidSet.moonlight}
                poster="/moonlight-mobile-poster.jpg"
                muted
                playsInline
                preload="auto"
                onLoadedData={() => markVideoLoaded(vidSet.moonlight)}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: mode === 'moonlight' && moonlightSlot === 'b' ? (loadedVideoSources.has(vidSet.moonlight) ? 1 : 0.82) : 0,
                  transition: 'opacity 0.36s linear',
                }}
              />
            </>
          )}

          {(secondaryReady || mode === 'morning') && (
            <video
              ref={morningRef}
              key={`morning-${deviceKey}`}
              src={vidSet.morning}
              poster={isMobile ? '/morning-mobile-poster.jpg' : '/morning-poster.jpg'}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              onLoadedData={() => markVideoLoaded(vidSet.morning)}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: mode === 'morning' ? (loadedVideoSources.has(vidSet.morning) ? 1 : 0.82) : 0,
                transition: 'opacity 0.72s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          )}
        </div>

        {/* Forked Lightning Bolt Outside Window */}
        {boltVisible && mode !== 'morning' && (
          <svg
            viewBox="0 0 220 220"
            fill="none"
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: isMobile ? '22%' : '42%',
              top: isMobile ? '6%' : '4%',
              width: isMobile ? '48%' : '26%',
              height: isMobile ? '28%' : '36%',
              zIndex: 4,
              pointerEvents: 'none',
              filter: 'drop-shadow(0 0 14px rgba(196, 228, 255, 0.95))',
              opacity: 0.78,
            }}
          >
            <path
              d="M126 6 L102 64 L124 70 L86 142 L106 145 L70 210"
              stroke="#EAF5FF"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M102 64 L76 98 M112 106 L140 136"
              stroke="#CFE6FF"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.72"
            />
          </svg>
        )}
      </div>

      {/* Subtle Glass Rain Streaks Along Edges (Storm & Moonlight Only) */}
      {mode !== 'morning' && focused && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10,
            pointerEvents: 'none',
            overflow: 'hidden',
          }}
        >
          {GLASS_STREAKS.map((drop, idx) => (
            <span
              key={idx}
              style={{
                position: 'absolute',
                left: drop.left,
                top: 0,
                width: '1.5px',
                height: `${drop.height}px`,
                borderRadius: '999px',
                background:
                  mode === 'moonlight'
                    ? 'linear-gradient(to bottom, transparent 0%, rgba(196, 218, 248, 0.45) 78%, rgba(235, 245, 255, 0.85) 100%)'
                    : 'linear-gradient(to bottom, transparent 0%, rgba(226, 212, 194, 0.38) 78%, rgba(248, 238, 222, 0.72) 100%)',
                boxShadow: '0 0 5px rgba(220, 232, 248, 0.2)',
                animation: `rainStreakFall ${drop.duration} linear infinite`,
                animationDelay: drop.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Atmospheric Cinema Scrim */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 8,
          pointerEvents: 'none',
          background: `radial-gradient(ellipse 75% 65% at 50% 44%, ${cfg.vignetteTint} 0%, rgba(4,4,4,0.22) 58%, rgba(4,4,4,0.74) 100%), linear-gradient(to top, rgba(4,4,4,0.84) 0%, rgba(4,4,4,0.28) 19%, transparent 38%), linear-gradient(to bottom, rgba(4,4,4,0.56) 0%, transparent 22%)`,
          transition: 'background 0.8s ease',
        }}
      />

      {/* Moonlight Warm Matchstick Glow */}
      {mode === 'moonlight' && matchPos.active && !anyModalOpen && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: `${matchPos.x}px`,
            top: `${matchPos.y}px`,
            width: isMobile ? '260px' : '360px',
            height: isMobile ? '260px' : '360px',
            zIndex: 11,
            pointerEvents: 'none',
            borderRadius: '50%',
            background:
              'radial-gradient(circle, rgba(255, 200, 128, 0.28) 0%, rgba(224, 152, 74, 0.12) 34%, rgba(164, 185, 212, 0.04) 64%, transparent 76%)',
            mixBlendMode: 'screen',
            animation: 'matchFlicker 2.8s ease-in-out infinite',
          }}
        />
      )}

      {/* Raindrop Ripples Layer */}
      {ripples.map((r) => (
        <div
          key={r.id}
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: `${r.x}px`,
            top: `${r.y}px`,
            zIndex: 14,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              position: 'absolute',
              width: '50px',
              height: '50px',
              borderRadius: '50%',
              border: `1px solid ${cfg.glassBorder}`,
              animation: 'raindropRipple 1.1s cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
          />
          <span
            style={{
              position: 'absolute',
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              border: `1px solid ${cfg.accent}`,
              opacity: 0.5,
              animation: 'raindropRipple 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.1s forwards',
            }}
          />
        </div>
      ))}

      {/* Subtle 35mm Organic Film Grain */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 9,
          pointerEvents: 'none',
          opacity: 0.055,
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* ================================================================== */}
      {/* DESKTOP-ONLY PERMANENT BRASS CHAIN HITBOX + SHORT HORIZONTAL CUE   */}
      {/* (Always clickable forever; cue fades after 1st switch, shows on    */}
      {/*  hover; NEVER renders on mobile phones)                            */}
      {/* ================================================================== */}
      {!isMobile && !anyModalOpen && (
        <button
          type="button"
          onClick={cycleMode}
          onMouseEnter={() => setChainHover(true)}
          onMouseLeave={() => setChainHover(false)}
          aria-label={`Pull brass chain to ${cfg.hoverCordCue.toLowerCase()}`}
          style={{
            position: 'fixed',
            top: '76px',
            right: '0px',
            width: '14vw',
            height: '68vh',
            zIndex: 28,
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            outline: 'none',
          }}
        >
          {/* Short Horizontal Cue Right Beside the Brass Chain */}
          <span
            style={{
              position: 'absolute',
              right: '8.2vw',
              top: '56%',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 13px',
              borderRadius: '999px',
              background: cfg.glassBg,
              border: `1px solid ${cfg.glassBorder}`,
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
              color: cfg.textPrimary,
              fontFamily: "'EB Garamond', Georgia, serif",
              fontStyle: 'italic',
              fontSize: '14.5px',
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              opacity: showDesktopChainCue ? 0.94 : 0,
              transform: showDesktopChainCue
                ? 'translateY(-50%) translateX(0px)'
                : 'translateY(-50%) translateX(10px)',
              transition: 'opacity 0.55s ease, transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
              pointerEvents: 'none',
            }}
          >
            <span>{chainHover ? cfg.hoverCordCue : 'Pull cord for light'}</span>
            <span style={{ color: cfg.accent, fontStyle: 'normal', fontSize: '12px' }}>→</span>
          </span>
        </button>
      )}

      {/* ================================================================== */}
      {/* TOP BAR: LIGHTING SWITCHER + SPINNING VINYL DISC + EXIT            */}
      {/* ================================================================== */}
      <header
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 40,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: isMobile ? '14px 16px' : '22px 28px',
          opacity: focused ? 1 : 0,
          transition: 'opacity 1s ease 0.35s',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            padding: '4px',
            borderRadius: '999px',
            background: cfg.glassBg,
            border: `1px solid ${cfg.glassBorder}`,
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            boxShadow: '0 8px 26px rgba(0, 0, 0, 0.34)',
          }}
        >
          {(['storm', 'moonlight', 'morning'] as LightingMode[]).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => switchToMode(m)}
                style={{
                  padding: isMobile ? '6px 10px' : '6px 14px',
                  borderRadius: '999px',
                  border: 'none',
                  background: active ? cfg.accentSoft : 'transparent',
                  color: active ? cfg.textPrimary : cfg.textMuted,
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: isMobile ? '9.5px' : '10.5px',
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  transition: 'all 0.28s ease',
                }}
              >
                {MODE_CONFIG[m].label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Spinning Mini Vinyl Disc Audio Toggle */}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Play indie music & rain' : 'Pause indie music & rain'}
            title={muted ? 'Resume music & rain' : 'Pause music & rain'}
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              border: `1px solid ${cfg.glassBorder}`,
              background: cfg.glassBg,
              backdropFilter: 'blur(12px)',
              padding: 0,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              opacity: muted ? 0.58 : 1,
              transition: 'opacity 0.3s ease',
            }}
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 36 36"
              fill="none"
              aria-hidden="true"
              style={{
                animation: 'vinylSpin 4.6s linear infinite',
                animationPlayState: muted ? 'paused' : 'running',
              }}
            >
              <circle cx="18" cy="18" r="16" fill="#131110" stroke={cfg.accent} strokeWidth="0.9" strokeOpacity="0.65" />
              <circle cx="18" cy="18" r="12.5" stroke="rgba(255,248,236,0.16)" strokeWidth="0.7" />
              <circle cx="18" cy="18" r="9.5" stroke="rgba(255,248,236,0.14)" strokeWidth="0.7" />
              <path d="M 18 4 A 14 14 0 0 1 30 12" stroke="rgba(243,237,227,0.34)" strokeWidth="1.2" strokeLinecap="round" />
              <circle cx="18" cy="18" r="5.6" fill="#6D1720" stroke={cfg.accent} strokeWidth="0.7" />
              <circle cx="18" cy="18" r="1.5" fill="#131110" />
            </svg>
            {muted && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  width: '26px',
                  height: '1.3px',
                  background: cfg.textPrimary,
                  transform: 'rotate(-45deg)',
                  opacity: 0.85,
                }}
              />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Leave the desk"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              border: `1px solid ${cfg.glassBorder}`,
              background: cfg.glassBg,
              backdropFilter: 'blur(12px)',
              color: cfg.textPrimary,
              fontSize: '14px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ✕
          </button>
        </div>
      </header>

      {/* ================================================================== */}
      {/* CENTERPIECE STAGE                                                  */}
      {/* ================================================================== */}
      <main
        style={{
          position: 'relative',
          zIndex: 22,
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: isMobile ? '74px 18px 98px' : '86px 40px 104px',
          boxSizing: 'border-box',
          textAlign: 'center',
          pointerEvents: 'none',
        }}
      >
        {/* STATE A: Hand-Sketched Thought-Cloud Reflection After Release */}
        {releaseLine && !anyModalOpen && (
          <div
            style={{
              position: 'relative',
              maxWidth: '460px',
              width: '100%',
              padding: isMobile ? '36px 28px' : '44px 40px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              animation: 'softFloat 4.8s ease-in-out infinite',
            }}
          >
            <svg
              viewBox="0 0 340 160"
              fill="none"
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                overflow: 'visible',
              }}
            >
              <defs>
                <filter id="cinema-cloud-wobble">
                  <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" result="n" />
                  <feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" />
                </filter>
              </defs>
              <path
                d="M 68 118 C 30 116, 18 86, 40 68 C 32 42, 66 22, 102 32 C 122 10, 178 8, 206 28 C 244 16, 290 34, 286 64 C 318 74, 320 110, 282 120 C 260 140, 204 140, 174 126 C 140 142, 90 136, 68 118 Z"
                fill={cfg.glassBg}
                stroke={cfg.accent}
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="720"
                filter="url(#cinema-cloud-wobble)"
                style={{ animation: 'sketchCloudDraw 1.5s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
              />
              <circle cx="72" cy="144" r="4" fill={cfg.glassBg} stroke={cfg.accent} strokeWidth="1.1" opacity="0.72" />
              <circle cx="58" cy="156" r="2.2" fill={cfg.glassBg} stroke={cfg.accent} strokeWidth="1" opacity="0.52" />
            </svg>
            <p
              style={{
                position: 'relative',
                zIndex: 2,
                margin: 0,
                fontFamily: "'Instrument Serif', 'EB Garamond', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 400,
                fontSize: 'clamp(25px, 3.2vw, 36px)',
                lineHeight: 1.24,
                color: cfg.textPrimary,
                textShadow: '0 4px 24px rgba(0,0,0,0.65)',
                animation: 'deskFadeUp 0.9s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
            >
              {releaseLine}
            </p>
          </div>
        )}

        {/* STATE B: Clean Uncluttered Center Stage */}
        {!anyModalOpen && !releaseLine && !isReleasing && (
          <div
            style={{
              maxWidth: '660px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: isMobile ? '16px' : '20px',
              opacity: dialogueReady ? 1 : 0,
              transition: 'opacity 0.9s ease',
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '12px',
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: isMobile ? '9.5px' : '11px',
                letterSpacing: '0.24em',
                color: cfg.accent,
                textShadow: '0 2px 12px rgba(0,0,0,0.85)',
              }}
            >
              <span style={{ width: '20px', height: '1px', background: cfg.accent, opacity: 0.6 }} />
              <span>{chapterSlate}</span>
              <span style={{ width: '20px', height: '1px', background: cfg.accent, opacity: 0.6 }} />
            </div>

            <h2
              key={`${mode}-${isLateMidnight}`}
              style={{
                margin: 0,
                fontFamily: "'Instrument Serif', 'EB Garamond', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 400,
                fontSize: 'clamp(34px, 5vw, 60px)',
                lineHeight: 1.12,
                letterSpacing: '0.005em',
                color: cfg.textPrimary,
                textShadow: '0 6px 34px rgba(0, 0, 0, 0.82)',
              }}
            >
              {dialogueReady &&
                openingWords.map((word, idx) => (
                  <span
                    key={`${mode}-${idx}`}
                    style={{
                      display: 'inline-block',
                      marginRight: '0.23em',
                      opacity: 0,
                      animation: 'deskWordReveal 0.85s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                      animationDelay: `${idx * 65}ms`,
                    }}
                  >
                    {word}
                  </span>
                ))}
            </h2>

            <p
              style={{
                margin: 0,
                maxWidth: '470px',
                fontFamily: "'EB Garamond', Georgia, serif",
                fontWeight: 400,
                fontSize: 'clamp(16.5px, 1.55vw, 20.5px)',
                lineHeight: 1.54,
                color: cfg.textMuted,
                textShadow: '0 3px 18px rgba(0, 0, 0, 0.85)',
                opacity: dialogueReady ? 1 : 0,
                transition: 'opacity 1.2s ease 0.55s',
              }}
            >
              {cfg.subLine}
            </p>

            {/* Editorial Ink-Line Invitation */}
            <button
              type="button"
              onClick={handleOpenLetter}
              className="ink-invite-trigger"
              style={{
                marginTop: '12px',
                pointerEvents: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '14px',
                color: cfg.textPrimary,
                opacity: dialogueReady ? 1 : 0,
                transition: 'opacity 1.1s ease 0.8s, transform 0.35s ease',
                textShadow: '0 4px 22px rgba(0, 0, 0, 0.9)',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: isMobile ? '22px' : '34px',
                  height: '1px',
                  background: `linear-gradient(90deg, transparent, ${cfg.accent})`,
                  opacity: 0.78,
                }}
              />
              <span
                style={{
                  fontFamily: "'Instrument Serif', 'EB Garamond', Georgia, serif",
                  fontStyle: 'italic',
                  fontSize: isMobile ? '24px' : '28px',
                  letterSpacing: '0.02em',
                }}
              >
                Leave an unsent note
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke={cfg.accent}
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ opacity: 0.92 }}
              >
                <path d="M12 19l7-7 3 3-7 7-3-3z" />
                <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
                <path d="M2 2l7.586 7.586" />
                <circle cx="11" cy="11" r="1.4" fill={cfg.accent} />
              </svg>
              <span
                aria-hidden="true"
                style={{
                  width: isMobile ? '22px' : '34px',
                  height: '1px',
                  background: `linear-gradient(90deg, ${cfg.accent}, transparent)`,
                  opacity: 0.78,
                }}
              />
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* STATE C: 3D STACKED TEA-STAINED BROWN TORN DIARY PAGE            */}
        {/* ================================================================ */}
        {letterOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              pointerEvents: 'auto',
              position: 'relative',
              width: '100%',
              maxWidth: '520px',
              filter: 'drop-shadow(0 30px 54px rgba(0, 0, 0, 0.82))',
              animation: isReleasing
                ? 'sheetFoldAway 0.62s cubic-bezier(0.22, 1, 0.36, 1) forwards'
                : 'tornPageOpen 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
          >
            {/* Underneath Second Aged Brown Diary Sheet (True Physical 3D Depth) */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: '2px -6px -6px 6px',
                clipPath: TORN_LETTER_CLIP,
                WebkitClipPath: TORN_LETTER_CLIP,
                transform: 'rotate(2.2deg)',
                background:
                  'linear-gradient(145deg, #9C7952 0%, #7C5A38 65%, #5C3F24 100%)',
                boxShadow: 'inset 0 0 36px rgba(34, 16, 6, 0.55)',
                pointerEvents: 'none',
              }}
            />

            {/* Translucent Aged Kraft Tape Holding Top of Diary Page */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '-13px',
                left: '50%',
                transform: 'translateX(-50%) rotate(-1.8deg)',
                width: '116px',
                height: '26px',
                zIndex: 15,
                background:
                  'linear-gradient(90deg, rgba(196, 164, 124, 0.72), rgba(214, 186, 148, 0.64), rgba(188, 154, 114, 0.72))',
                border: '1px solid rgba(98, 66, 36, 0.3)',
                boxShadow: '0 3px 10px rgba(0,0,0,0.32)',
                backdropFilter: 'blur(2px)',
                pointerEvents: 'none',
              }}
            />

            {/* Organic Hand-Poured Oxblood Wax Seal Slam */}
            {isStamping && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  zIndex: 25,
                  filter: 'drop-shadow(0 16px 32px rgba(0, 0, 0, 0.68))',
                  animation: 'waxStampSlam 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                  pointerEvents: 'none',
                }}
              >
                <OrganicWaxSealSVG size={116} uid="slam" />
              </div>
            )}

            {/* Main Tea-Stained Brown Torn Diary Sheet */}
            <div
              style={{
                position: 'relative',
                zIndex: 2,
                clipPath: TORN_LETTER_CLIP,
                WebkitClipPath: TORN_LETTER_CLIP,
                padding: isMobile ? '28px 20px 26px 32px' : '34px 36px 28px 52px',
                backgroundColor: '#C8A57D',
                backgroundImage: `${PAPER_FIBER_BG}, radial-gradient(ellipse at 26% 18%, #DFC39D 0%, #CAA57B 48%, #B2895E 82%, #8C633D 100%)`,
                boxShadow:
                  'inset 0 0 54px rgba(56, 30, 12, 0.48), inset 0 2px 3px rgba(255, 236, 206, 0.42)',
                textAlign: 'left',
                color: '#1D1008',
              }}
            >
              {/* Realistic Horizontal Paper Fold Crease Shadow + Highlight */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '48%',
                  height: '22px',
                  background:
                    'linear-gradient(to bottom, transparent 0%, rgba(56, 28, 10, 0.14) 44%, rgba(255, 236, 208, 0.2) 56%, transparent 100%)',
                  pointerEvents: 'none',
                }}
              />

              {/* Faint Vintage Maroon Diary Margin Line */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: isMobile ? '20px' : '36px',
                  width: '1px',
                  background: 'rgba(116, 32, 32, 0.32)',
                  pointerEvents: 'none',
                }}
              />

              {/* Subtle Coffee Ring Stain in Corner */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: '-24px',
                  bottom: '-24px',
                  width: '132px',
                  height: '132px',
                  borderRadius: '50%',
                  border: '8px solid rgba(76, 40, 16, 0.13)',
                  pointerEvents: 'none',
                }}
              />

              {/* Diary Page Header */}
              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '12px',
                  paddingBottom: '9px',
                  borderBottom: '1px solid rgba(64, 36, 16, 0.32)',
                }}
              >
                <span
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontWeight: 500,
                    fontSize: '9.5px',
                    letterSpacing: '0.18em',
                    color: '#3F220F',
                    textTransform: 'uppercase',
                  }}
                >
                  {chapterSlate}
                </span>
                <button
                  type="button"
                  onClick={() => setLetterOpen(false)}
                  aria-label="Close diary page"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#3F220F',
                    fontSize: '16px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: '2px 6px',
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Ruled Diary Writing Area */}
              <textarea
                ref={textareaRef}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') {
                    audioRef.current?.playPenScratch();
                  }
                }}
                placeholder="Write what stayed unsaid tonight…"
                aria-label="Write your note"
                className="diary-textarea"
                style={{
                  position: 'relative',
                  zIndex: 2,
                  backgroundImage:
                    'repeating-linear-gradient(to bottom, transparent 0px, transparent 32px, rgba(64, 36, 16, 0.24) 33px)',
                  backgroundAttachment: 'local',
                }}
              />

              {/* "— By" Signature Field */}
              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: '10px',
                  marginTop: '10px',
                  paddingTop: '10px',
                  borderTop: '1px dashed rgba(64, 36, 16, 0.38)',
                }}
              >
                <span
                  style={{
                    fontFamily: "'EB Garamond', Georgia, serif",
                    fontStyle: 'italic',
                    fontWeight: 600,
                    fontSize: '16.5px',
                    color: '#3B1E0D',
                    whiteSpace: 'nowrap',
                  }}
                >
                  — By
                </span>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key.length === 1 || e.key === 'Backspace') {
                      audioRef.current?.playPenScratch();
                    }
                  }}
                  maxLength={42}
                  placeholder="Your name, or stay a stranger…"
                  aria-label="Signed by"
                  className="diary-author-input"
                />
              </div>

              {/* HIGH-CONTRAST FOOTER ACTIONS (100% Legible in Every State) */}
              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  marginTop: '14px',
                  paddingTop: '13px',
                  borderTop: '1px solid rgba(64, 36, 16, 0.32)',
                }}
              >
                <button
                  type="button"
                  onClick={handleKeepPostcard}
                  disabled={!hasText || isStamping}
                  className="parchment-btn-secondary"
                  style={{
                    padding: '9px 14px',
                    borderRadius: '2px',
                    border: '1.5px solid #3B200F',
                    background: hasText ? 'rgba(42, 22, 10, 0.12)' : 'rgba(42, 22, 10, 0.05)',
                    color: '#221107',
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontWeight: 500,
                    fontSize: '10px',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    cursor: hasText ? 'pointer' : 'not-allowed',
                    opacity: hasText ? 1 : 0.65,
                  }}
                >
                  {postcardSaved ? 'Postcard saved ✓' : 'Keep as postcard ↓'}
                </button>

                <button
                  type="button"
                  onClick={handleLeaveOnDesk}
                  disabled={!hasText || isStamping || isReleasing}
                  className="parchment-btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '9px 17px',
                    borderRadius: '2px',
                    border: '1.5px solid #4A0D13',
                    background: hasText
                      ? 'linear-gradient(160deg, #6A141C 0%, #4A0C12 100%)'
                      : 'rgba(74, 13, 19, 0.68)',
                    color: '#FAF0DE',
                    boxShadow: hasText ? '0 6px 16px rgba(42, 8, 12, 0.35)' : 'none',
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontWeight: 500,
                    fontSize: '10px',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    cursor: hasText ? 'pointer' : 'not-allowed',
                    opacity: hasText ? 1 : 0.72,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span>Leave on Samrat&apos;s desk</span>
                  <span>↗</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* STATE D: 3D STACKED TEA-STAINED BROWN CALLING CARD               */}
        {/* ================================================================ */}
        {visitingCardOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              pointerEvents: 'auto',
              position: 'relative',
              width: '100%',
              maxWidth: '450px',
              filter: 'drop-shadow(0 30px 54px rgba(0, 0, 0, 0.85))',
              animation: 'tornCardOpen 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
          >
            {/* Stacked Second Brown Vintage Card Underneath for True 3D Depth */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: '3px -6px -6px 5px',
                clipPath: TORN_CARD_CLIP,
                WebkitClipPath: TORN_CARD_CLIP,
                transform: 'rotate(-2.4deg)',
                background: 'linear-gradient(145deg, #98744E 0%, #765434 65%, #553A20 100%)',
                boxShadow: 'inset 0 0 32px rgba(32, 14, 6, 0.55)',
                pointerEvents: 'none',
              }}
            />

            {/* Aged Kraft Tape Corner */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '-10px',
                left: '26px',
                transform: 'rotate(-16deg)',
                width: '76px',
                height: '22px',
                zIndex: 14,
                background: 'rgba(196, 164, 124, 0.68)',
                border: '1px solid rgba(98, 66, 36, 0.32)',
                boxShadow: '0 2px 8px rgba(0,0,0,0.28)',
                pointerEvents: 'none',
              }}
            />

            <div
              style={{
                position: 'relative',
                zIndex: 2,
                clipPath: TORN_CARD_CLIP,
                WebkitClipPath: TORN_CARD_CLIP,
                padding: isMobile ? '34px 24px 28px' : '40px 36px 32px',
                backgroundColor: '#C9A77F',
                backgroundImage: `${PAPER_FIBER_BG}, radial-gradient(ellipse at 28% 20%, #E0C49E 0%, #C8A278 52%, #B0865B 84%, #89603B 100%)`,
                boxShadow:
                  'inset 0 0 50px rgba(54, 28, 12, 0.46), inset 0 2px 3px rgba(255, 236, 206, 0.4)',
                textAlign: 'center',
                color: '#1D1008',
              }}
            >
              {/* Tactile 3D Blind-Debossed Inner Letterpress Border */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: '14px',
                  borderTop: '1px solid rgba(56, 30, 12, 0.36)',
                  borderLeft: '1px solid rgba(56, 30, 12, 0.36)',
                  borderRight: '1px solid rgba(255, 238, 210, 0.38)',
                  borderBottom: '1px solid rgba(255, 238, 210, 0.38)',
                  pointerEvents: 'none',
                }}
              />

              {/* Subtle Paper Fold Crease */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '52%',
                  height: '18px',
                  background:
                    'linear-gradient(to bottom, transparent 0%, rgba(56, 28, 10, 0.12) 45%, rgba(255, 236, 208, 0.18) 58%, transparent 100%)',
                  pointerEvents: 'none',
                }}
              />

              <button
                type="button"
                onClick={() => setVisitingCardOpen(false)}
                aria-label="Close calling card"
                style={{
                  position: 'absolute',
                  top: '18px',
                  right: '22px',
                  zIndex: 5,
                  background: 'transparent',
                  border: 'none',
                  color: '#3B200F',
                  fontSize: '16px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>

              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontWeight: 500,
                  fontSize: '9.5px',
                  letterSpacing: '0.26em',
                  color: '#4B2812',
                  textTransform: 'uppercase',
                  marginBottom: '10px',
                }}
              >
                EX LIBRIS · DESK NO. 01
              </div>

              <h3
                style={{
                  margin: '0 0 8px 0',
                  fontFamily: "'Playfair Display', Georgia, serif",
                  fontStyle: 'italic',
                  fontWeight: 600,
                  fontSize: isMobile ? '32px' : '38px',
                  letterSpacing: '0.02em',
                  color: '#190C05',
                  lineHeight: 1.12,
                  textShadow: '0 1px 0 rgba(255, 236, 208, 0.48)',
                }}
              >
                Samrat Sandilya
              </h3>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  margin: '10px auto 18px',
                }}
              >
                <span style={{ width: '44px', height: '1px', background: 'rgba(56, 30, 12, 0.42)' }} />
                <span
                  style={{
                    width: '5px',
                    height: '5px',
                    transform: 'rotate(45deg)',
                    background: '#5C1118',
                  }}
                />
                <span style={{ width: '44px', height: '1px', background: 'rgba(56, 30, 12, 0.42)' }} />
              </div>

              <p
                style={{
                  margin: '0 auto 22px',
                  maxWidth: '320px',
                  fontFamily: "'Newsreader', 'EB Garamond', Georgia, serif",
                  fontStyle: 'italic',
                  fontWeight: 500,
                  fontSize: isMobile ? '16.5px' : '18.5px',
                  lineHeight: 1.56,
                  color: '#28150A',
                }}
              >
                &ldquo;Some rooms aren&apos;t built to be loud—
                <br />
                only warm enough to let the rain pass.&rdquo;
              </p>

              {/* High-Contrast Social Links */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '22px',
                  marginBottom: '22px',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontWeight: 500,
                  fontSize: '10.5px',
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                }}
              >
                {SOCIAL_LINKS.map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    target={item.href.startsWith('mailto:') ? undefined : '_blank'}
                    rel={item.href.startsWith('mailto:') ? undefined : 'noreferrer'}
                    className="cinema-credit-link"
                    style={{
                      color: '#221007',
                      opacity: 0.92,
                      textDecoration: 'none',
                      borderBottom: '1px solid rgba(56, 28, 12, 0.55)',
                      paddingBottom: '2px',
                    }}
                  >
                    {item.label}
                  </a>
                ))}
              </div>

              {/* Bottom Ledger + Hand-Poured Oxblood Wax Seal (Hold 3s -> 1703 Vault) */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: '14px',
                  borderTop: '1px dashed rgba(56, 30, 12, 0.4)',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    textAlign: 'left',
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: '9.5px',
                    letterSpacing: '0.11em',
                    color: '#321A0B',
                  }}
                >
                  <div style={{ color: '#5C1118', fontWeight: 600, marginBottom: '2px' }}>
                    DESK LEDGER
                  </div>
                  <div>{noteCountText}</div>
                </div>

                <button
                  type="button"
                  onMouseDown={startSealHold}
                  onMouseUp={cancelSealHold}
                  onMouseLeave={cancelSealHold}
                  onTouchStart={startSealHold}
                  onTouchEnd={cancelSealHold}
                  onTouchCancel={cancelSealHold}
                  aria-label="Oxblood wax seal"
                  style={{
                    position: 'relative',
                    width: '64px',
                    height: '64px',
                    border: 'none',
                    padding: 0,
                    background: 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    touchAction: 'none',
                    filter: 'drop-shadow(0 7px 14px rgba(34, 10, 6, 0.52))',
                  }}
                >
                  {sealCharge > 0 && (
                    <svg
                      width="74"
                      height="74"
                      viewBox="0 0 74 74"
                      style={{
                        position: 'absolute',
                        inset: '-5px',
                        transform: 'rotate(-90deg)',
                        pointerEvents: 'none',
                      }}
                    >
                      <circle
                        cx="37"
                        cy="37"
                        r="34"
                        fill="none"
                        stroke="#5C1118"
                        strokeWidth="2.6"
                        strokeDasharray={`${2 * Math.PI * 34}`}
                        strokeDashoffset={`${2 * Math.PI * 34 * (1 - sealCharge)}`}
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                  <OrganicWaxSealSVG size={62} uid="card" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STATE E: SECRET VAULT PIN PAD (PIN: 1703) */}
        {pinPromptOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              pointerEvents: 'auto',
              width: '100%',
              maxWidth: '330px',
              borderRadius: '4px',
              padding: '26px 24px 22px',
              background: 'rgba(15, 13, 11, 0.96)',
              border: `1px solid ${cfg.glassBorder}`,
              boxShadow: '0 28px 80px rgba(0, 0, 0, 0.88)',
              textAlign: 'center',
              animation: pinError
                ? 'pinShake 0.35s ease'
                : 'deskFadeUp 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '14px',
              }}
            >
              <span
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '10px',
                  letterSpacing: '0.22em',
                  color: cfg.accent,
                }}
              >
                PRIVATE VAULT
              </span>
              <button
                type="button"
                onClick={() => setPinPromptOpen(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: cfg.textMuted,
                  fontSize: '14px',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <p
              style={{
                margin: '0 0 18px',
                fontFamily: "'EB Garamond', Georgia, serif",
                fontStyle: 'italic',
                fontSize: '19px',
                color: cfg.textPrimary,
              }}
            >
              Enter the four-digit seal key
            </p>

            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '14px',
                marginBottom: '20px',
              }}
            >
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    border: `1.5px solid ${pinError ? '#B54747' : cfg.accent}`,
                    background:
                      idx < pinInput.length
                        ? pinError
                          ? '#B54747'
                          : cfg.accent
                        : 'transparent',
                    transition: 'all 0.2s ease',
                  }}
                />
              ))}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '10px',
              }}
            >
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => submitPinDigit(d)}
                  className="brass-pin-key"
                  style={{
                    height: '46px',
                    borderRadius: '3px',
                    border: `1px solid ${cfg.glassBorder}`,
                    background: 'rgba(243, 237, 227, 0.03)',
                    color: cfg.textPrimary,
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: '16px',
                    cursor: 'pointer',
                  }}
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPinInput('');
                  setPinError(false);
                }}
                className="brass-pin-key"
                style={{
                  height: '46px',
                  borderRadius: '3px',
                  border: `1px solid ${cfg.glassBorder}`,
                  background: 'transparent',
                  color: cfg.textMuted,
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '10.5px',
                  cursor: 'pointer',
                }}
              >
                CLR
              </button>
              <button
                type="button"
                onClick={() => submitPinDigit('0')}
                className="brass-pin-key"
                style={{
                  height: '46px',
                  borderRadius: '3px',
                  border: `1px solid ${cfg.glassBorder}`,
                  background: 'rgba(243, 237, 227, 0.03)',
                  color: cfg.textPrimary,
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '16px',
                  cursor: 'pointer',
                }}
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinInput((p) => p.slice(0, -1))}
                className="brass-pin-key"
                style={{
                  height: '46px',
                  borderRadius: '3px',
                  border: `1px solid ${cfg.glassBorder}`,
                  background: 'transparent',
                  color: cfg.textMuted,
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                ⌫
              </button>
            </div>
          </div>
        )}

        {/* STATE F: SECRET PARCHMENT VAULT INBOX */}
        {vaultOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              pointerEvents: 'auto',
              width: '100%',
              maxWidth: '580px',
              maxHeight: '76dvh',
              borderRadius: '4px',
              padding: isMobile ? '20px 16px' : '26px 28px',
              background: 'rgba(15, 13, 11, 0.96)',
              border: `1px solid ${cfg.glassBorder}`,
              boxShadow: '0 32px 95px rgba(0, 0, 0, 0.9)',
              display: 'flex',
              flexDirection: 'column',
              textAlign: 'left',
              animation: 'deskFadeUp 0.4s cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: '12px',
                marginBottom: '14px',
                borderBottom: `1px solid ${cfg.glassBorder}`,
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: '9.5px',
                    letterSpacing: '0.22em',
                    color: cfg.accent,
                  }}
                >
                  SECRET DESK DRAWER · {vaultNotes.length} LETTERS
                </div>
                <div
                  style={{
                    fontFamily: "'Playfair Display', Georgia, serif",
                    fontStyle: 'italic',
                    fontSize: '26px',
                    color: '#F3EDE3',
                    lineHeight: 1.2,
                  }}
                >
                  Notes left for Samrat
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVaultOpen(false)}
                aria-label="Close vault"
                style={{
                  background: 'transparent',
                  border: `1px solid ${cfg.glassBorder}`,
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  color: cfg.textPrimary,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                paddingRight: '4px',
              }}
            >
              {vaultNotes.length === 0 ? (
                <p
                  style={{
                    margin: '28px 0',
                    textAlign: 'center',
                    fontFamily: "'EB Garamond', Georgia, serif",
                    fontStyle: 'italic',
                    fontSize: '19px',
                    color: cfg.textMuted,
                  }}
                >
                  The drawer is empty for now.
                </p>
              ) : (
                vaultNotes.map((note) => (
                  <article
                    key={note.id}
                    style={{
                      padding: '16px 18px',
                      borderRadius: '3px',
                      backgroundColor: '#C9A77F',
                      backgroundImage: `${PAPER_FIBER_BG}, linear-gradient(150deg, #DCBE96 0%, #BE966A 100%)`,
                      border: '1px solid rgba(72, 42, 18, 0.5)',
                      boxShadow: '0 8px 22px rgba(0, 0, 0, 0.42), inset 0 0 24px rgba(56, 28, 10, 0.25)',
                      color: '#1C0F07',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '8px',
                        fontFamily: "'IBM Plex Mono', monospace",
                        fontSize: '9.5px',
                        letterSpacing: '0.1em',
                        color: '#3F220E',
                        textTransform: 'uppercase',
                      }}
                    >
                      <span>
                        {note.createdAt} · {MODE_CONFIG[note.mode].chapterTag}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.id)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#5C1118',
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontWeight: 600,
                          fontSize: '9.5px',
                          letterSpacing: '0.08em',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                        }}
                      >
                        DELETE
                      </button>
                    </div>

                    <p
                      style={{
                        margin: '0 0 10px 0',
                        fontFamily: "'Newsreader', 'EB Garamond', Georgia, serif",
                        fontStyle: 'italic',
                        fontWeight: 500,
                        fontSize: '19px',
                        lineHeight: 1.48,
                        whiteSpace: 'pre-wrap',
                        color: '#180C05',
                      }}
                    >
                      {note.text}
                    </p>

                    <div
                      style={{
                        textAlign: 'right',
                        fontFamily: "'Playfair Display', Georgia, serif",
                        fontStyle: 'italic',
                        fontWeight: 600,
                        fontSize: '15px',
                        color: '#461B10',
                      }}
                    >
                      — {note.author}
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* Flying Hand-Folded Paper Dart */}
      {isReleasing && (
        <svg
          viewBox="0 0 80 48"
          fill="none"
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '48%',
            top: '50%',
            width: '74px',
            height: '46px',
            zIndex: 42,
            pointerEvents: 'none',
            filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.6))',
            animation: 'paperDartFlight 1s cubic-bezier(0.22, 1, 0.36, 1) forwards',
          }}
        >
          <path
            d="M4 32 L76 6 L34 42 L26 27 Z"
            fill="rgba(218, 186, 146, 0.95)"
            stroke="#5C3618"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M26 27 L76 6" stroke="#5C3618" strokeWidth="1.1" opacity="0.7" />
        </svg>
      )}

      {/* ================================================================== */}
      {/* BOTTOM BAR: MINIMAL LUXURY BODONI MODA NAME + SOCIALS              */}
      {/* ================================================================== */}
      <footer
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 35,
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: isMobile ? '8px' : '16px',
          padding: isMobile ? '12px 18px 18px' : '16px 32px 22px',
          opacity: focused ? 1 : 0,
          transition: 'opacity 1.1s ease 0.6s',
        }}
      >
        <button
          type="button"
          onClick={() => {
            audioRef.current?.start();
            audioRef.current?.playPaperRustle(0.08, 0.22);
            setVisitingCardOpen(true);
          }}
          aria-label="Open Samrat Sandilya calling card"
          style={{
            background: 'transparent',
            border: 'none',
            padding: '2px 4px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'baseline',
            gap: '10px',
            textShadow: '0 2px 16px rgba(0,0,0,0.9)',
          }}
        >
          <span
            style={{
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: '9px',
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: cfg.textMuted,
            }}
          >
            From the desk of
          </span>
          <span
            style={{
              fontFamily: "'Bodoni Moda', Georgia, serif",
              fontWeight: 500,
              fontSize: isMobile ? '13.5px' : '15.5px',
              letterSpacing: '0.24em',
              textTransform: 'uppercase',
              color: '#F3EDE3',
              borderBottom: `1px solid ${cfg.glassBorder}`,
              paddingBottom: '2px',
            }}
          >
            Samrat Sandilya
          </span>
        </button>

        <nav
          aria-label="Samrat's links"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isMobile ? '18px' : '24px',
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: isMobile ? '10px' : '10.5px',
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
          }}
        >
          {SOCIAL_LINKS.map((item) => (
            <a
              key={item.label}
              href={item.href}
              target={item.href.startsWith('mailto:') ? undefined : '_blank'}
              rel={item.href.startsWith('mailto:') ? undefined : 'noreferrer'}
              className="cinema-credit-link"
              style={{
                color: cfg.textPrimary,
                opacity: 0.78,
                textDecoration: 'none',
                borderBottom: `1px solid ${cfg.glassBorder}`,
                paddingBottom: '2px',
                textShadow: '0 2px 12px rgba(0,0,0,0.85)',
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </footer>

      {/* Morning Golden Sun-Bloom Lens Wash */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 44,
          pointerEvents: 'none',
          opacity: sunBloom ? 0.62 : 0,
          transition: sunBloom ? 'opacity 0.45s ease-out' : 'opacity 1.1s ease-in-out',
          background:
            'radial-gradient(ellipse 80% 65% at 62% 20%, rgba(255, 232, 186, 0.72) 0%, rgba(236, 198, 134, 0.28) 46%, transparent 80%)',
          mixBlendMode: 'screen',
        }}
      />

      {/* Window-Anchored Lightning Flash Overlay */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 45,
          pointerEvents: 'none',
          opacity: lightningAlpha,
          transition: 'opacity 65ms linear',
          background:
            'radial-gradient(ellipse 70% 60% at 50% 24%, rgba(236, 246, 255, 0.94) 0%, rgba(168, 208, 255, 0.44) 42%, rgba(105, 152, 224, 0.12) 76%, transparent 100%)',
          mixBlendMode: 'screen',
        }}
      />
    </div>
  );
};

export default CreatorPassModal;