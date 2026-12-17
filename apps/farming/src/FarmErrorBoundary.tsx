import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class FarmErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep the diagnostic in the browser console so CI and device WebViews
    // expose the original render failure instead of silently showing a blank page.
    console.error("[NOVARA_FARM_RENDER_FAILURE]", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      const detail = `${this.state.error.name}: ${this.state.error.message}`.slice(0, 320);
      return (
        <main className="auth-shell">
          <section className="auth-card" role="alert">
            <span className="brand-sun">✿</span>
            <h1>Farm screen could not load</h1>
            <p>The Farming screen stopped while rendering. Your Mining balance and NOVARA wallet were not changed by this display error.</p>
            <p className="auth-error farm-runtime-diagnostic">{detail}</p>
            <button className="action-primary" onClick={() => window.location.reload()}>Reload Farm</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
