import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';
import { BrandLogo } from '@/src/components/BrandLogo';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-dvh bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#F4F5F9] flex flex-col items-center justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-7 sm:p-8 shadow-[0_12px_40px_rgba(23,18,38,0.06)] text-center space-y-6">
        <div className="flex justify-center">
          <BrandLogo variant="primary" orientation="stacked" size="md" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
            Page unavailable
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#171226] dark:text-white">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm text-[#5C5470] dark:text-[#C5B5FF]/75 leading-relaxed">
            The link may have moved or is no longer available. Return to Resolve to continue
            tracking your disputes.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <Link
            to="/"
            className="flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#6850C5] hover:bg-[#5942B3] text-white text-sm font-semibold transition-colors"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
          <Link
            to="/app"
            className="flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#F4F5F9] dark:bg-[#292045] hover:bg-[#ECE7FF] dark:hover:bg-[#322755] text-[#201C36] dark:text-[#F4F5F9] text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Open Workspace</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
