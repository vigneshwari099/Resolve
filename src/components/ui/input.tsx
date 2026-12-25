import * as React from 'react';
import { cn } from '@/src/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full min-h-[48px] rounded-xl bg-white dark:bg-[#201936] px-4 py-2.5 text-base sm:text-[15px] text-[#201C36] dark:text-[#F4F5F9] placeholder:text-[#827992] dark:placeholder:text-[#968CAE] border border-[#201C36]/12 dark:border-[#C5B5FF]/16 transition-colors focus:border-[#6850C5] dark:focus:border-[#C5B5FF] focus:ring-2 focus:ring-[#6850C5]/15 dark:focus:ring-[#C5B5FF]/20 focus:outline-none disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'w-full rounded-xl bg-white dark:bg-[#201936] px-4 py-3 text-base sm:text-[15px] leading-relaxed text-[#201C36] dark:text-[#F4F5F9] placeholder:text-[#827992] dark:placeholder:text-[#968CAE] border border-[#201C36]/12 dark:border-[#C5B5FF]/16 transition-colors focus:border-[#6850C5] dark:focus:border-[#C5B5FF] focus:ring-2 focus:ring-[#6850C5]/15 dark:focus:ring-[#C5B5FF]/20 focus:outline-none disabled:opacity-50 resize-y',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';
