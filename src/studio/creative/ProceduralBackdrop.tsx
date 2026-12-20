import React from 'react';
import type { ArtDirection } from './creativeExport';

interface ProceduralBackdropProps {
  artDirection: ArtDirection;
  backgroundDataUrl?: string | null;
  opacity?: number; // 0.15 - 0.65
  width: number;
  height: number;
}

export const ProceduralBackdrop = React.memo(function ProceduralBackdrop({
  artDirection,
  backgroundDataUrl,
  opacity = 0.35,
  width,
  height,
}: ProceduralBackdropProps) {
  const { palette, motifType } = artDirection;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        backgroundColor: palette.baseIvory || '#FBF7EE',
        zIndex: 0,
      }}
    >
      {/* Soft radial paper washes (safe non-repeating gradients) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: Math.min(0.9, opacity + 0.25),
          background: `radial-gradient(circle at 18% 16%, ${palette.washPrimary} 0%, transparent 56%), radial-gradient(circle at 82% 84%, ${palette.washSecondary} 0%, transparent 58%)`,
        }}
      />

      {/* Optional AI-generated text-free background layer */}
      {backgroundDataUrl && (
        <img
          src={backgroundDataUrl}
          alt=""
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity,
            mixBlendMode: 'multiply',
          }}
        />
      )}

      {/* Explicit-dimension inline SVG motif (always crisp, zero html2canvas 0x0 issues) */}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: Math.min(0.5, opacity + 0.08),
        }}
      >
        {motifType === 'zero_rings' && (
          <g stroke={palette.accentLine} strokeOpacity="0.45">
            <circle cx={width * 0.5} cy={height * 0.52} r={width * 0.32} strokeWidth="1.2" />
            <circle cx={width * 0.5} cy={height * 0.52} r={width * 0.26} strokeWidth="0.8" />
            <circle cx={width * 0.5} cy={height * 0.52} r={width * 0.2} strokeWidth="0.6" />
          </g>
        )}

        {motifType === 'botanical_ink' && (
          <g stroke={palette.accentLine} strokeOpacity="0.4" strokeWidth="1.1">
            <path d={`M ${width * 0.08} ${height * 0.88} Q ${width * 0.22} ${height * 0.65} ${width * 0.16} ${height * 0.42}`} />
            <path d={`M ${width * 0.14} ${height * 0.7} Q ${width * 0.25} ${height * 0.66} ${width * 0.26} ${height * 0.58}`} />
            <path d={`M ${width * 0.92} ${height * 0.14} Q ${width * 0.78} ${height * 0.34} ${width * 0.84} ${height * 0.55}`} />
          </g>
        )}

        {motifType === 'celestial_dust' && (
          <g stroke={palette.accentLine} fill={palette.accentLine} fillOpacity="0.22" strokeOpacity="0.35">
            <circle cx={width * 0.5} cy={height * 0.46} r={width * 0.34} fill="none" strokeWidth="0.9" />
            <circle cx={width * 0.22} cy={height * 0.24} r="2.5" />
            <circle cx={width * 0.78} cy={height * 0.28} r="2" />
            <circle cx={width * 0.72} cy={height * 0.76} r="3" />
            <circle cx={width * 0.26} cy={height * 0.78} r="2" />
          </g>
        )}

        {motifType === 'architectural_lines' && (
          <g stroke={palette.accentLine} strokeOpacity="0.32" strokeWidth="0.9">
            <line x1={width * 0.12} y1={height * 0.18} x2={width * 0.88} y2={height * 0.18} />
            <line x1={width * 0.12} y1={height * 0.84} x2={width * 0.88} y2={height * 0.84} />
            <rect x={width * 0.16} y={height * 0.22} width={width * 0.68} height={height * 0.58} />
          </g>
        )}

        {motifType === 'watercolor_horizon' && (
          <g stroke={palette.accentLine} strokeOpacity="0.35" strokeWidth="1">
            <path d={`M 0 ${height * 0.72} Q ${width * 0.32} ${height * 0.66} ${width * 0.65} ${height * 0.74} T ${width} ${height * 0.7}`} />
            <path d={`M 0 ${height * 0.76} Q ${width * 0.4} ${height * 0.7} ${width * 0.75} ${height * 0.78} T ${width} ${height * 0.75}`} />
          </g>
        )}

        {motifType === 'geometric_heritage' && (
          <g stroke={palette.accentLine} strokeOpacity="0.35" strokeWidth="1">
            <polygon
              points={`${width * 0.5},${height * 0.25} ${width * 0.75},${height * 0.5} ${width * 0.5},${height * 0.75} ${width * 0.25},${height * 0.5}`}
              fill="none"
            />
            <circle cx={width * 0.5} cy={height * 0.5} r={width * 0.24} fill="none" />
          </g>
        )}
      </svg>
    </div>
  );
});

export default ProceduralBackdrop;
