import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { getCopy } from '../i18n/translations';

interface State {
  hasError: boolean;
  message: string;
}

export class FirestoreErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let display = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error) {
        display = parsed.path ? `${parsed.error} (${parsed.path})` : parsed.error;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message: display };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('SahayakSHG ErrorBoundary caught:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      const copy = getCopy(
        typeof window !== 'undefined' ? localStorage.getItem('sahayak_lang') ?? undefined : undefined
      );
      return (
        <div className="min-h-screen bg-[#FFF8EF] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#FFFCF7] rounded-3xl border border-[#D9534F]/25 p-6 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-[#D9534F]/12 text-[#991B1B] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#124D52]">
              {copy.common.somethingWrong}
            </h2>
            <p className="text-xs text-[#252525]/75 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#075B62] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#124D52]"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{copy.common.tryAgain}</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
