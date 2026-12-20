import React from 'react';

export type SamLogoState = 'idle' | 'listening' | 'speaking' | 'thinking';

export interface SamLogoProps {
  size?: number;
  variant?: 'maroon' | 'ivory' | 'gold';
  pulse?: boolean;
  state?: SamLogoState;
  className?: string;
}

export const SamLogo = React.memo(function SamLogo({
  size = 28,
  variant = 'maroon',
  pulse = false,
  state = 'idle',
  className = '',
}: SamLogoProps) {
  const effectiveState: SamLogoState = pulse ? 'thinking' : state;
  const active = effectiveState !== 'idle';
  const gradId = `sam-medallion-${variant}`;

  const palette =
    variant === 'ivory'
      ? {
          gradStart: '#FFFFFF',
          gradEnd: '#F2E7D5',
          ring: '#C8A24A',
          glyph: '#4E0D18',
          dot: '#C8A24A',
        }
      : variant === 'gold'
        ? {
            gradStart: '#DFBF72',
            gradEnd: '#B8913A',
            ring: '#F6E4B4',
            glyph: '#3D0912',
            dot: '#FFFDF9',
          }
        : {
            gradStart: '#681322',
            gradEnd: '#440A14',
            ring: '#C8A24A',
            glyph: '#FFFDF9',
            dot: '#D8B45E',
          };

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {active && (
        <span
          className="absolute inset-0 rounded-full animate-ping"
          style={{
            border: `1.5px solid ${palette.ring}`,
            opacity: effectiveState === 'speaking' ? 0.55 : 0.35,
            animationDuration: effectiveState === 'thinking' ? '1.3s' : '1.9s',
          }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={gradId} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor={palette.gradStart} />
            <stop offset="100%" stopColor={palette.gradEnd} />
          </radialGradient>
        </defs>

        {/* Outer medallion fill */}
        <circle cx="32" cy="32" r="29" fill={`url(#${gradId})`} />

        {/* Brushed gold architectural hairline */}
        <circle
          cx="32"
          cy="32"
          r="29"
          stroke={palette.ring}
          strokeOpacity="0.88"
          strokeWidth="1.25"
        />

        {/* Ultra-crisp editorial serif "S" optically centered */}
        <text
          x="31.5"
          y="44.5"
          textAnchor="middle"
          fill={palette.glyph}
          style={{
            fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif",
            fontSize: '36px',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            userSelect: 'none',
          }}
        >
          S
        </text>

        {/* Single refined Shunya dot accent at upper-right */}
        <circle cx="44.5" cy="18.5" r="2.2" fill={palette.dot} />
      </svg>
    </span>
  );
});

export default SamLogo;
