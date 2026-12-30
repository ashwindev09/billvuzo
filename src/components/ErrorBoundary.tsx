import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { getUserFriendlyError } from '../lib/firebase';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: getUserFriendlyError(error, 'An unexpected error occurred. Please reload the page.'),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bento-canvas flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-capsule p-8 text-center space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto">
              <AlertTriangle size={22} strokeWidth={1.85} />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">Something went wrong</h1>
              <p className="text-[14px] text-[#475569] leading-relaxed">
                {this.state.errorMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[14px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-full shadow-sm whitespace-nowrap"
            >
              <RefreshCw size={15} strokeWidth={1.85} />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
