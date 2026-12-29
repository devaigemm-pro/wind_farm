import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** When this value changes (e.g. the route), the boundary resets itself. */
  resetKey?: string;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render errors in its subtree so a crash in one screen shows a
 * recoverable message instead of a blank page (React docs: "Catching
 * rendering errors with an Error Boundary").
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Single hook point for a future error-reporting service (Sentry, etc.).
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  componentDidUpdate(prev: ErrorBoundaryProps) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ padding: 32, maxWidth: 560, margin: '64px auto', fontFamily: 'inherit' }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Algo salió mal / Something went wrong</h2>
        <p style={{ color: '#666', marginBottom: 16 }}>{this.state.error.message}</p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          style={{ padding: '8px 16px', border: '1px solid #ccc', borderRadius: 6, cursor: 'pointer', marginRight: 8 }}
        >
          Reintentar / Retry
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{ padding: '8px 16px', border: '1px solid #ccc', borderRadius: 6, cursor: 'pointer' }}
        >
          Recargar / Reload
        </button>
      </div>
    );
  }
}
