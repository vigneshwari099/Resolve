/**
 * Shared display-name, first-name extraction, initials, and validation utilities
 * for consistent personalized greetings and account avatar rendering across Resolve.
 */

const GENERIC_DISPLAY_NAMES = new Set([
  '',
  'guest',
  'user',
  'resolve',
  'resolve user',
  'anonymous',
  'unknown',
]);

export function sanitizeDisplayName(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripDemoLabel(name: string): string {
  return sanitizeDisplayName(name.replace(/\s*\(demo\)\s*$/i, ''));
}

/**
 * Extracts the user's first name for personalized workspace greetings
 * (e.g. "Vigneshwari Ravindran" -> "Vigneshwari").
 * Returns null when the display name is missing, generic, or an email address.
 */
export function extractUserFirstName(displayName?: string | null): string | null {
  const cleaned = stripDemoLabel(displayName || '');
  if (!cleaned) return null;
  if (GENERIC_DISPLAY_NAMES.has(cleaned.toLowerCase())) return null;
  if (cleaned.includes('@')) return null;

  const firstToken = cleaned.split(/\s+/)[0]?.replace(/[,.;:]+$/, '') || '';
  if (!firstToken || firstToken.length < 1) return null;
  if (GENERIC_DISPLAY_NAMES.has(firstToken.toLowerCase())) return null;

  return firstToken;
}

/**
 * Computes crisp 1- or 2-character initials for avatar fallback when no photoURL exists.
 */
export function getUserInitials(
  displayName?: string | null,
  email?: string | null
): string {
  const cleaned = stripDemoLabel(displayName || '');
  if (cleaned && !GENERIC_DISPLAY_NAMES.has(cleaned.toLowerCase()) && !cleaned.includes('@')) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = Array.from(parts[0])[0] || '';
      const last = Array.from(parts[parts.length - 1])[0] || '';
      return `${first}${last}`.toUpperCase();
    }
    const single = Array.from(parts[0])[0] || '';
    if (single) return single.toUpperCase();
  }

  const emailTrim = (email || '').trim();
  if (emailTrim) {
    const firstEmailChar = Array.from(emailTrim)[0] || '';
    if (firstEmailChar) return firstEmailChar.toUpperCase();
  }

  return 'R';
}

export type DisplayNameValidationResult =
  | { ok: true; value: string }
  | { ok: false; reason: 'required' | 'length' };

/**
 * Validates profile display name edits against Firestore schema constraints
 * (1..120 chars; UX requires 2..80 trimmed characters).
 */
export function validateDisplayName(raw: string): DisplayNameValidationResult {
  const cleaned = sanitizeDisplayName(raw);
  if (!cleaned) {
    return { ok: false, reason: 'required' };
  }
  if (cleaned.length < 2 || cleaned.length > 80) {
    return { ok: false, reason: 'length' };
  }
  return { ok: true, value: cleaned };
}
