import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Convert rupees to exact integer paise to prevent floating-point drift.
 */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees < 0) {
    return 0;
  }
  return Math.round(rupees * 100);
}

/**
 * Format integer paise as Indian Rupees (INR). Shows decimals only when paise % 100 !== 0.
 */
export function formatINRFromPaise(paise: number): string {
  if (!Number.isFinite(paise) || paise < 0) {
    return formatINR(0);
  }
  const rupees = paise / 100;
  const hasFractionalPaise = paise % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFractionalPaise ? 2 : 0,
    maximumFractionDigits: hasFractionalPaise ? 2 : 0,
  }).format(rupees);
}
