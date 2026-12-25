import React from 'react';
import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { cn } from '@/src/lib/utils';

interface StateCardProps {
  variant: 'loading' | 'empty' | 'unavailable' | 'error';
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  actionNode?: React.ReactNode;
  icon?: React.ReactNode;
  headingAs?: 'h1' | 'h2';
  className?: string;
}

/**
 * Normalized consumer state card for loading, empty, unavailable, and error states.
 * Uses consistent 24px radius, hairline borders, and Light/Midnight contrast.
 */
export const StateCard: React.FC<StateCardProps> = ({
  variant,
  title,
  description,
  actionLabel,
  onAction,
  actionDisabled = false,
  actionNode,
  icon,
  headingAs = 'h2',
  className,
}) => {
  const HeadingTag = headingAs;
  const isInlineBanner = variant === 'unavailable' || variant === 'error';

  if (isInlineBanner) {
    const isError = variant === 'error';
    return (
      <section
        role={isError ? 'alert' : 'status'}
        className={cn(
          'rounded-3xl bg-white dark:bg-[#201936] border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
          isError
            ? 'border-[#C43B4B]/30 dark:border-[#F28B96]/30'
            : 'border-[#6850C5]/22 dark:border-[#C5B5FF]/20',
          className
        )}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={cn(
              'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
              isError
                ? 'bg-[#FCECEF] dark:bg-[#C43B4B]/20 text-[#C43B4B] dark:text-[#F28B96]'
                : 'bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF]'
            )}
          >
            {icon || <AlertCircle className="w-4 h-4" aria-hidden="true" />}
          </div>
          <div className="space-y-1 min-w-0">
            <HeadingTag className="text-sm font-semibold text-[#171226] dark:text-white">
              {title}
            </HeadingTag>
            {description && (
              <p className="text-xs sm:text-sm leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
                {description}
              </p>
            )}
          </div>
        </div>

        {actionNode ? (
          <div className="shrink-0 self-start sm:self-center">{actionNode}</div>
        ) : (
          actionLabel &&
          onAction && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={actionDisabled}
              onClick={onAction}
              className="shrink-0 self-start sm:self-center"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', actionDisabled && 'animate-spin')} />
              <span>{actionLabel}</span>
            </Button>
          )
        )}
      </section>
    );
  }

  return (
    <section
      role="status"
      className={cn(
        'rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-8 sm:p-10 text-center space-y-3',
        className
      )}
    >
      <div className="w-11 h-11 rounded-2xl bg-[#F4F5F9] dark:bg-[#292045] text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center mx-auto">
        {icon ||
          (variant === 'loading' ? (
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
          ) : (
            <Inbox className="w-5 h-5" aria-hidden="true" />
          ))}
      </div>
      <HeadingTag className="text-base font-semibold text-[#171226] dark:text-white">
        {title}
      </HeadingTag>
      {description && (
        <p className="text-sm text-[#827992] dark:text-[#B4ABC7] max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {actionNode ? (
        <div className="pt-2 flex justify-center">{actionNode}</div>
      ) : (
        actionLabel &&
        onAction && (
          <div className="pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={actionDisabled}
              onClick={onAction}
            >
              {actionLabel}
            </Button>
          </div>
        )
      )}
    </section>
  );
};
