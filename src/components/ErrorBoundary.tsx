import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Sanrachna UI Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            background: '#FAF9F5',
            color: '#152238',
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            textAlign: 'center',
          }}
        >
          <div
            style={{
              maxWidth: '420px',
              padding: '32px 28px',
              borderRadius: '20px',
              background: '#FFFFFF',
              border: '1px solid rgba(212, 175, 55, 0.45)',
              boxShadow: '0 16px 36px rgba(30, 58, 95, 0.08)',
            }}
          >
            <h1
              style={{
                margin: '0 0 8px 0',
                fontSize: '26px',
                color: '#8B1E24',
                fontFamily: "'Playfair Display', Georgia, serif",
              }}
            >
              Something Went Wrong
            </h1>
            <p style={{ margin: '0 0 20px 0', fontSize: '14px', color: '#4B5563', lineHeight: 1.6 }}>
              A temporary technical issue occurred. Refreshing the page should restore everything to normal.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '10px 22px',
                borderRadius: '999px',
                border: '1px solid #D4AF37',
                background: '#8B1E24',
                color: '#FAF9F5',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}