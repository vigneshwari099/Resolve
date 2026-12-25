import React from 'react';
import { RefreshCw, Home } from 'lucide-react';
import { BrandLogo } from '@/src/components/BrandLogo';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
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

  componentDidCatch(error: Error): void {
    console.error('Resolve runtime boundary caught an unexpected error:', error.message);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleGoHome = (): void => {
    window.location.assign('/');
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#F4F5F9] flex flex-col items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-7 sm:p-8 shadow-[0_12px_40px_rgba(23,18,38,0.08)] text-center space-y-6">
          <div className="flex justify-center">
            <BrandLogo variant="primary" orientation="stacked" size="md" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold tracking-tight text-[#171226] dark:text-white">
              Something interrupted your session
            </h1>
            <p className="text-sm text-[#5C5470] dark:text-[#C5B5FF]/75 leading-relaxed">
              Your saved cases remain protected. Reload Resolve or return to the home screen to continue.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#6850C5] hover:bg-[#5942B3] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Reload Resolve
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#F4F5F9] dark:bg-[#292045] hover:bg-[#ECE7FF] dark:hover:bg-[#322755] text-[#201C36] dark:text-[#F4F5F9] text-sm font-semibold transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              Go Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
