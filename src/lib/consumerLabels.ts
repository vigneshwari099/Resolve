import type { FirestoreReadinessStatus } from '@/src/lib/firebase';

const LIFECYCLE_LABELS: Record<string, string> = {
  draft_prepared: 'Draft ready',
  user_approved: 'Approved by you',
  exported_for_submission: 'Exported for submission',
  submission_reported_by_user: 'Submission recorded',
  response_received_user_reported: 'Response reported by you',
  response_verified: 'Verified response received',
  escalated: 'Escalated',
  user_confirmed_resolution: 'Resolution confirmed by you',
  independently_verified_resolution: 'Verified resolution',
  archived_duplicate: 'Archived duplicate',
  closed: 'Closed',
};

/**
 * Maps internal workflow stage identifiers to clear, consumer-facing labels.
 * Never leaks raw snake_case identifiers into consumer UI.
 */
export function formatLifecycleStage(stage?: string | null): string | null {
  if (!stage) return null;
  const normalized = stage.trim().toLowerCase();
  if (LIFECYCLE_LABELS[normalized]) {
    return LIFECYCLE_LABELS[normalized];
  }
  return null;
}

/**
 * Sanitizes technical or database error strings into calm, actionable consumer messages.
 */
export function formatConsumerError(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') {
    return 'Something went wrong. Please try again.';
  }
  const lower = raw.toLowerCase();

  if (
    lower.includes('permission-denied') ||
    lower.includes('permission denied') ||
    lower.includes('insufficient permissions') ||
    lower.includes('firestore.rules') ||
    lower.includes('deny-all')
  ) {
    return 'You do not currently have access to this information.';
  }

  if (
    lower.includes('network-error') ||
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('offline')
  ) {
    return 'Unable to connect. Please try again.';
  }

  if (
    lower.includes('firebase:') ||
    lower.includes('unknown_error') ||
    lower.includes('stack') ||
    lower.includes('exception') ||
    lower.includes('firestore.indexes') ||
    raw.includes('{') ||
    raw.includes('}')
  ) {
    return 'Unable to complete this action right now. Please try again.';
  }

  return raw;
}

/**
 * Consumer-friendly status copy for cloud workspace connectivity without exposing
 * Firestore rules, deployment checklists, or database internals.
 */
export function formatWorkspaceSyncCopy(
  status: FirestoreReadinessStatus,
  isDemoMode: boolean
): { label: string; title: string; detail: string } {
  if (isDemoMode) {
    return {
      label: 'Demo Mode (Sample Data)',
      title: 'Demo Mode active',
      detail: 'You are viewing sample cases stored locally for exploration.',
    };
  }

  switch (status) {
    case 'ready':
      return {
        label: 'Cloud sync active',
        title: 'Connected',
        detail: 'Your cases and preferences are synced to your private account.',
      };
    case 'checking':
      return {
        label: 'Checking connection...',
        title: 'Checking workspace access',
        detail: 'Confirming access to your saved cases.',
      };
    case 'permission_denied':
      return {
        label: 'Cloud sync unavailable',
        title: 'Saved case sync is temporarily unavailable',
        detail:
          'You do not currently have access to cloud case storage. You can still prepare and copy your complaint draft on this device.',
      };
    case 'offline':
      return {
        label: 'Offline',
        title: 'Unable to connect',
        detail: 'Unable to reach your saved cases right now. Check your connection and try again.',
      };
    case 'unconfigured':
      return {
        label: 'Cloud sync unavailable',
        title: 'Cloud workspace unavailable',
        detail: 'Cloud account sync is not available in this environment.',
      };
    default:
      return {
        label: 'Ready',
        title: 'Workspace ready',
        detail: 'Check connection status at any time.',
      };
  }
}

/**
 * Maps timeline actor metadata to clear consumer labels distinguishing
 * user-reported updates from independently verified events.
 */
export function formatTimelineActorLabel(actor: string, rawActor?: string): {
  label: string;
  distinction: string;
  tone: 'resolve' | 'user' | 'merchant_reported' | 'verified';
} {
  if (rawActor === 'user_reported_merchant') {
    return {
      label: 'Merchant',
      distinction: 'Reported by you',
      tone: 'merchant_reported',
    };
  }
  if (rawActor === 'independently_verified_merchant') {
    return {
      label: 'Merchant',
      distinction: 'Verified response',
      tone: 'verified',
    };
  }
  if (rawActor === 'authority_verified' || actor === 'Authority') {
    return {
      label: 'Authority',
      distinction: 'Verified notice',
      tone: 'verified',
    };
  }
  if (actor === 'You' || rawActor === 'user') {
    return {
      label: 'You',
      distinction: 'Recorded by you',
      tone: 'user',
    };
  }
  if (actor === 'Merchant') {
    return {
      label: 'Merchant',
      distinction: 'Logged update',
      tone: 'merchant_reported',
    };
  }
  return {
    label: 'Resolve',
    distinction: 'Case guidance',
    tone: 'resolve',
  };
}
