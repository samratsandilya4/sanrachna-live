import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, RefreshCw } from 'lucide-react';
import type { MaintenanceSettings } from '../lib/maintenance';

interface MaintenanceScreenProps {
  settings: MaintenanceSettings;
  onRetry?: () => void | Promise<void>;
}

export default function MaintenanceScreen({ settings, onRetry }: MaintenanceScreenProps) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);
  const logoTapCountRef = useRef(0);
  const logoTapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (logoTapTimerRef.current !== null) {
        window.clearTimeout(logoTapTimerRef.current);
      }
    };
  }, []);

  const handleSecretLogoTap = () => {
    logoTapCountRef.current += 1;
    if (logoTapTimerRef.current !== null) {
      window.clearTimeout(logoTapTimerRef.current);
    }

    if (logoTapCountRef.current >= 5) {
      logoTapCountRef.current = 0;
      navigate('/review');
      return;
    }

    logoTapTimerRef.current = window.setTimeout(() => {
      logoTapCountRef.current = 0;
    }, 2500);
  };

  const handleRetry = async () => {
    if (checking) return;
    setChecking(true);
    try {
      if (onRetry) await onRetry();
    } finally {
      window.setTimeout(() => setChecking(false), 400);
    }
  };

  return (
    <main
      role="status"
      aria-live="polite"
      style={{
        minHeight: '100dvh',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'clamp(24px, 5vw, 48px) 18px',
        boxSizing: 'border-box',
        background:
          'radial-gradient(circle at 14% 12%, rgba(212, 175, 55, 0.14), transparent 44%), radial-gradient(circle at 86% 88%, rgba(139, 30, 36, 0.10), transparent 48%), #FAF9F5',
        color: '#1E1916',
        fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Subtle decorative double border */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 'clamp(10px, 2vw, 22px)',
          border: '1px solid rgba(139, 30, 36, 0.12)',
          borderRadius: '18px',
          pointerEvents: 'none',
        }}
      />

      <section
        style={{
          width: '100%',
          maxWidth: '580px',
          background: 'rgba(255, 253, 248, 0.92)',
          border: '1px solid rgba(139, 30, 36, 0.18)',
          borderRadius: '24px',
          padding: 'clamp(30px, 5vw, 48px) clamp(22px, 5vw, 44px)',
          boxShadow: '0 24px 60px rgba(42, 16, 20, 0.08)',
          textAlign: 'center',
          position: 'relative',
          backdropFilter: 'blur(12px)',
        }}
      >
        {/* Top gold hairline accent */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: '50%',
            transform: 'translateX(-50%)',
            width: '110px',
            height: '3px',
            borderRadius: '0 0 999px 999px',
            background: 'linear-gradient(90deg, transparent, #8B1E24, #D4AF37, #8B1E24, transparent)',
          }}
        />

        {/* GEC Godda & Sanrachna Dual Emblem Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            marginBottom: '22px',
          }}
        >
          <img
            src="/gec-logo.png"
            alt="Government Engineering College, Godda"
            style={{
              width: '50px',
              height: '50px',
              objectFit: 'contain',
              borderRadius: '50%',
              background: '#FFFFFF',
              padding: '4px',
              border: '1px solid rgba(139, 30, 36, 0.16)',
            }}
          />
          <span
            aria-hidden="true"
            style={{
              width: '1px',
              height: '32px',
              background: 'rgba(139, 30, 36, 0.22)',
            }}
          />
          <button
            type="button"
            onClick={handleSecretLogoTap}
            aria-label="Sanrachna official emblem"
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              cursor: 'default',
              display: 'inline-flex',
              borderRadius: '50%',
            }}
          >
            <img
              src="/sanrachna-official-logo.png"
              alt="संRACHNA"
              style={{
                width: '54px',
                height: '54px',
                objectFit: 'contain',
                borderRadius: '50%',
                background: '#FFFFFF',
                padding: '3px',
                border: '1.5px solid #D4AF37',
                boxShadow: '0 6px 18px rgba(139, 30, 36, 0.12)',
              }}
            />
          </button>
        </div>

        <p
          style={{
            margin: '0 0 8px',
            fontSize: '10.5px',
            fontWeight: 800,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: '#8B1E24',
          }}
        >
          संRACHNA • GEC GODDA
        </p>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            padding: '5px 12px',
            borderRadius: '999px',
            background: 'rgba(212, 175, 55, 0.12)',
            border: '1px solid rgba(182, 134, 33, 0.38)',
            color: '#7A540E',
            fontSize: '10.5px',
            fontWeight: 800,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            marginBottom: '18px',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: '#B68621',
            }}
          />
          Scheduled Maintenance
        </div>

        <h1
          style={{
            fontFamily: "'Playfair Display', Georgia, serif",
            fontSize: 'clamp(28px, 5vw, 40px)',
            fontWeight: 700,
            lineHeight: 1.15,
            margin: '0 0 14px',
            color: '#1E1916',
          }}
        >
          {settings.maintenance_title}
        </h1>

        <p
          style={{
            margin: '0 auto 22px',
            maxWidth: '460px',
            fontSize: 'clamp(14px, 2.2vw, 15.5px)',
            lineHeight: 1.7,
            color: '#5C5248',
          }}
        >
          {settings.maintenance_message}
        </p>

        {settings.maintenance_eta && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '9px 16px',
              borderRadius: '12px',
              background: 'rgba(139, 30, 36, 0.06)',
              border: '1px solid rgba(139, 30, 36, 0.18)',
              color: '#7A1628',
              fontSize: '13px',
              fontWeight: 700,
              marginBottom: '24px',
            }}
          >
            <Clock size={15} aria-hidden="true" />
            <span>{settings.maintenance_eta}</span>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => void handleRetry()}
            disabled={checking}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 22px',
              borderRadius: '999px',
              border: '1px solid #7A1628',
              background: 'linear-gradient(135deg, #8B1E24 0%, #6D141B 100%)',
              color: '#FFFDF8',
              fontSize: '12.5px',
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              cursor: checking ? 'wait' : 'pointer',
              boxShadow: '0 8px 20px rgba(139, 30, 36, 0.18)',
            }}
          >
            <RefreshCw
              size={14}
              style={{
                transition: 'transform 0.5s ease',
                transform: checking ? 'rotate(360deg)' : 'rotate(0deg)',
              }}
            />
            <span>{checking ? 'Checking...' : 'Check Status'}</span>
          </button>
        </div>

        <div
          style={{
            marginTop: '28px',
            paddingTop: '18px',
            borderTop: '1px solid rgba(139, 30, 36, 0.12)',
            fontSize: '11.5px',
            lineHeight: 1.6,
            color: '#6E6359',
          }}
        >
          <div>Annual Literary &amp; Visual Magazine • Government Engineering College, Godda</div>
          <div style={{ marginTop: '4px', fontSize: '11px', opacity: 0.85 }}>
            Need urgent assistance?{' '}
            <a
              href="mailto:sanrachna.gecgodda@gmail.com"
              style={{ color: '#8B1E24', fontWeight: 600, textDecoration: 'none' }}
            >
              sanrachna.gecgodda@gmail.com
            </a>
          </div>
          <div style={{ marginTop: '4px', fontSize: '10.5px', opacity: 0.72 }}>
            Issued E-Certificates remain verifiable 24/7 at /verify/REFERENCE-ID.
          </div>
        </div>
      </section>
    </main>
  );
}
