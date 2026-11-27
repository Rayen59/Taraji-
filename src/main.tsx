import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class TarajiErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-neutral-950 border border-[#FFD700]/40 rounded-lg p-8 text-center">
            <h1 className="font-display text-3xl font-black text-[#FFD700] mb-3">TARAJI</h1>
            <p className="text-sm font-bold text-neutral-300 mb-6">
              Un rechargement rapide est nécessaire pour afficher l&apos;application.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 cursor-pointer"
            >
              Recharger la page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <TarajiErrorBoundary>
    <App />
  </TarajiErrorBoundary>
);
