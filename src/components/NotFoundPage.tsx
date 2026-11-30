import { useNavigate } from 'react-router-dom';

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <main
      style={{
        width: '100%',
        minHeight: '100dvh',
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: '#FAF9F5',
        color: '#152238',
        fontFamily: "'Plus Jakarta Sans', -apple-system, sans-serif",
        textAlign: 'center',
      }}
    >
      <section
        style={{
          width: '100%',
          maxWidth: '620px',
          padding: 'clamp(36px, 7vw, 64px) clamp(24px, 7vw, 56px)',
          boxSizing: 'border-box',
          borderTop: '1px solid rgba(139, 30, 36, 0.24)',
          borderBottom: '1px solid rgba(139, 30, 36, 0.24)',
        }}
      >
        <div
          style={{
            marginBottom: '18px',
            color: '#8B1E24',
            fontSize: '12px',
            fontWeight: 800,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
          }}
        >
          संRACHNA • GEC Godda
        </div>
        <h1
          style={{
            margin: '0',
            color: '#8B1E24',
            fontFamily: "'Playfair Display', 'Cormorant Garamond', serif",
            fontSize: 'clamp(64px, 15vw, 112px)',
            lineHeight: 0.9,
            letterSpacing: '-0.04em',
          }}
        >
          404
        </h1>
        <h2
          style={{
            margin: '18px 0 12px',
            color: '#152238',
            fontFamily: "'Playfair Display', 'Cormorant Garamond', serif",
            fontSize: 'clamp(26px, 5vw, 38px)',
            lineHeight: 1.15,
          }}
        >
          Page Not Found
        </h2>
        <p
          style={{
            maxWidth: '460px',
            margin: '0 auto 28px',
            color: '#475569',
            fontSize: '16px',
            lineHeight: 1.7,
          }}
        >
          The page you are looking for is not available. Return to the magazine homepage.
        </p>
        <button
          type="button"
          onClick={() => navigate('/', { replace: true })}
          style={{
            minHeight: '44px',
            padding: '12px 24px',
            border: '1px solid #8B1E24',
            borderRadius: '999px',
            background: '#8B1E24',
            color: '#FAF9F5',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: '13px',
            fontWeight: 800,
            letterSpacing: '0.08em',
          }}
        >
          Back to Homepage
        </button>
      </section>
    </main>
  );
}
