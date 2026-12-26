import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6850C5] dark:focus-visible:outline-[#C5B5FF] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.985] cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-[#6850C5] text-white hover:bg-[#5942B3] shadow-[0_6px_20px_rgba(104,80,197,0.26)]',
        midnight:
          'bg-[#171226] text-white hover:bg-[#261F3E] dark:bg-[#C5B5FF] dark:text-[#171226] dark:hover:bg-[#D6CAFF]',
        secondary:
          'bg-white text-[#201C36] border border-[#201C36]/12 hover:bg-[#F4F5F9] dark:bg-[#201936] dark:text-[#F4F5F9] dark:border-[#C5B5FF]/18 dark:hover:bg-[#2A2246]',
        subtle:
          'bg-[#ECE7FF] text-[#4B369E] hover:bg-[#E0D7FF] dark:bg-[#6850C5]/22 dark:text-[#C5B5FF] dark:hover:bg-[#6850C5]/32',
        ghost:
          'text-[#201C36] hover:bg-[#201C36]/5 dark:text-[#F4F5F9] dark:hover:bg-white/8',
        success:
          'bg-[#27866A] text-white hover:bg-[#207259] shadow-[0_6px_18px_rgba(39,134,106,0.24)]',
        outlineDark:
          'bg-white/8 text-white border border-white/18 hover:bg-white/14',
      },
      size: {
        sm: 'min-h-[40px] px-4 py-2 text-xs',
        md: 'min-h-[44px] px-5 py-2.5 text-sm',
        lg: 'min-h-[48px] px-6 sm:px-7 py-3 text-[15px]',
        icon: 'min-h-[44px] min-w-[44px] p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = 'Button';
