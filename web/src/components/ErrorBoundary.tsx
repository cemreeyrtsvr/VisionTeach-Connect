import { Component, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

type State = { error: Error | null };
/** Catches render errors of a page (and failed lazy chunks) so the shell and menu stay usable. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    const chunk = /dynamically imported module|Loading chunk/i.test(this.state.error.message);
    return (
      <div className="card alert" role="alert">
        <h1 tabIndex={-1}>Bir sorun oldu</h1>
        <p>{chunk ? 'Uygulamanın yeni sürümü var. Sayfayı yenileyin.' : 'Bu sayfa açılamadı. Tekrar deneyin.'}</p>
        <button type="button" className="btn" onClick={() => (chunk ? location.reload() : this.setState({ error: null }))}>
          <RefreshCw aria-hidden="true" /> {chunk ? 'Yenile' : 'Tekrar dene'}
        </button>
      </div>
    );
  }
}
