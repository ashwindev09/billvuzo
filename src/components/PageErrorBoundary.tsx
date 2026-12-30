import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { getUserFriendlyError } from '../lib/firebase';

interface Props {
  children: React.ReactNode;
  pageName?: string;
  onGoHome?: () => void;
  onRetry?: () => void;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isChunkError: boolean;
}

export class PageErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    const rawMsg = error?.message || String(error || '');
    const isChunk =
      /dynamically imported module|failed to fetch|chunk/i.test(rawMsg);
    return {
      hasError: true,
      errorMessage: getUserFriendlyError(
        error,
        'This page encountered a temporary display issue.'
      ),
      isChunkError: isChunk,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`PageErrorBoundary caught error in [${this.props.pageName || 'Page'}]:`, error, info);
  }

  handleRetry = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, errorMessage: '', isChunkError: false });
    this.props.onRetry?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full py-12 px-4 flex items-center justify-center">
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0]/90 rounded-[24px] shadow-card p-7 sm:p-8 text-center space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A] flex items-center justify-center mx-auto">
              <AlertTriangle size={22} strokeWidth={1.85} />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-[20px] font-bold tracking-tight text-[#0F172A]">
                Unable to load {this.props.pageName || 'this page'}
              </h2>
              <p className="text-[13px] text-[#64748B] leading-relaxed">
                {this.state.isChunkError
                  ? 'A new app update was deployed. Click Retry to refresh and load the latest version.'
                  : this.state.errorMessage}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center justify-center gap-2 px-5 h-10 text-[13px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-full shadow-sm transition-colors"
              >
                <RefreshCw size={14} strokeWidth={2} />
                Retry Page
              </button>
              {this.props.onGoHome && (
                <button
                  type="button"
                  onClick={this.props.onGoHome}
                  className="inline-flex items-center justify-center gap-2 px-5 h-10 text-[13px] font-semibold text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] rounded-full transition-colors"
                >
                  <Home size={14} strokeWidth={1.85} />
                  Dashboard
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
