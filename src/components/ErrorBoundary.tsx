import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  detail: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', detail: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'An unexpected application error occurred.';
    let detail = '';
    try {
      const parsed = JSON.parse(message);
      if (parsed && typeof parsed === 'object' && parsed.error) {
        message = parsed.error;
        detail = parsed.path ? `${parsed.operationType || 'operation'} on ${parsed.path}` : '';
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message, detail };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050b1d] text-[#edf4ff] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-[#2b5791] bg-[#0b1836]/95 p-7 shadow-2xl">
            <div className="flex items-center gap-3 text-[#ff7092] mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold text-white">Workspace Interrupted</h1>
            </div>
            <p className="text-sm text-[#c2d4f2] leading-relaxed mb-2">{this.state.message}</p>
            {this.state.detail && (
              <p className="text-xs font-mono text-[#7f9bc9] bg-[#071128] border border-[#1d3969] rounded-lg px-3 py-2 mb-5">
                {this.state.detail}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '', detail: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0ba7ff] to-[#7347f5] px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
            >
              <RefreshCw className="w-4 h-4" /> Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
