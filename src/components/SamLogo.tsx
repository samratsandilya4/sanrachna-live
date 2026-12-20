import React from 'react';

export interface SamLogoProps {
  size?: number;
  variant?: 'maroon' | 'gold' | 'ivory';
  pulse?: boolean;
  className?: string;
}

export const SamLogo = React.memo(function SamLogo({
  size = 28,
  variant = 'maroon',
  pulse = false,
  className = '',
}: SamLogoProps) {
  const palette =
    variant === 'gold'
      ? {
          outerRing: '#F4D993',
          discFill: '#C8A24A',
          innerRing: '#5C0F1B',
          glyphStroke: '#5C0F1B',
          nibAccent: '#FFFDF9',
        }
      : variant === 'ivory'
        ? {
            outerRing: '#C8A24A',
            discFill: '#FFFDF9',
            innerRing: '#5C0F1B',
            glyphStroke: '#5C0F1B',
            nibAccent: '#C8A24A',
          }
        : {
            outerRing: '#C8A24A',
            discFill: '#5C0F1B',
            innerRing: '#E3C26D',
            glyphStroke: '#FFFDF9',
            nibAccent: '#C8A24A',
          };

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {pulse && (
        <span
          className="absolute inset-0 rounded-full animate-ping opacity-40"
          style={{ border: `2px solid ${palette.outerRing}` }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Outer precision concentric Zero ring */}
        <circle
          cx="32"
          cy="32"
          r="29.5"
          stroke={palette.outerRing}
          strokeWidth="1.75"
        />
        {/* Inner emblem disc */}
        <circle cx="32" cy="32" r="25" fill={palette.discFill} />
        {/* Hairline inner Zero ring */}
        <circle
          cx="32"
          cy="32"
          r="22.5"
          stroke={palette.innerRing}
          strokeOpacity="0.45"
          strokeWidth="0.9"
        />

        {/* Minimalist fountain-pen nib slit axis */}
        <path
          d="M32 12L36.5 22.5L32 26.5L27.5 22.5L32 12Z"
          fill={palette.nibAccent}
          fillOpacity="0.9"
        />
        <line
          x1="32"
          y1="14.5"
          x2="32"
          y2="24"
          stroke={palette.discFill}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <circle cx="32" cy="21" r="1.25" fill={palette.discFill} />

        {/* Geometric literary S intertwined with the nib */}
        <path
          d="M39.5 24.5C37.8 22.6 35.1 21.8 32 21.8C27.2 21.8 23.8 24.3 23.8 27.6C23.8 31.1 27.4 32.3 32.2 33.4C37.1 34.5 40.4 35.8 40.4 39.5C40.4 43.3 36.8 45.8 31.7 45.8C27.9 45.8 24.9 44.5 23.1 42.1"
          stroke={palette.glyphStroke}
          strokeWidth="3.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle bottom nib tail / editorial punctuation dot */}
        <circle cx="32" cy="50.5" r="1.6" fill={palette.nibAccent} />
      </svg>
    </span>
  );
});

export default SamLogo;
