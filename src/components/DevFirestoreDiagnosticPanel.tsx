import React from 'react';
import type { FirestoreSaveDiagnostic } from '@/src/services/firestoreRepository';

interface DevFirestoreDiagnosticPanelProps {
  diagnostic: FirestoreSaveDiagnostic | null | undefined;
  title?: string;
}

/**
 * Sanitized development-only diagnostic panel for Cloud Firestore errors.
 *
 * Strictly renders ONLY when `import.meta.env.DEV` is true and displays only
 * sanitized operational metadata (zero UIDs, emails, tokens, credentials, or
 * user grievance content).
 */
export const DevFirestoreDiagnosticPanel: React.FC<DevFirestoreDiagnosticPanelProps> = ({
  diagnostic,
  title = 'Dev Diagnostics (Sanitized)',
}) => {
  if (!import.meta.env.DEV || !diagnostic) {
    return null;
  }

  const authSummary = diagnostic.authState
    ? `signedIn=${diagnostic.authState.signedIn ? 'yes' : 'no'} · emailVerified=${
        diagnostic.authState.emailVerified ? 'yes' : 'no'
      } · uidMatchesPath=${diagnostic.authState.uidMatchesPath ? 'yes' : 'no'}`
    : 'unavailable';

  return (
    <div
      data-testid="dev-firestore-diagnostic"
      className="rounded-xl border border-[#171226]/12 dark:border-white/15 bg-[#F6F5FA] dark:bg-[#1A152C] px-4 py-3 text-[11px] font-mono text-[#5B526E] dark:text-[#C5B5FF] space-y-1"
    >
      <div className="font-semibold text-[#171226] dark:text-white">{title}</div>
      <div>
        Operation:{' '}
        <span className="font-semibold">{diagnostic.operation}</span> ({diagnostic.operationType})
        {diagnostic.transactionStage ? (
          <>
            {' '}
            · Stage: <span className="font-semibold">{diagnostic.transactionStage}</span>
          </>
        ) : null}
      </div>
      <div>
        Error code: <span className="font-semibold">{diagnostic.errorCode}</span>
        {diagnostic.causeCategory ? (
          <>
            {' '}
            · Diagnosis: <span className="font-semibold">{diagnostic.causeCategory}</span>
          </>
        ) : null}
      </div>
      <div>
        Path: {diagnostic.collectionTemplate} · Project: {diagnostic.projectId} · DB:{' '}
        {diagnostic.databaseId}
      </div>
      <div>Auth: {authSummary}</div>
      {diagnostic.ruleConditionHint ? (
        <div className="break-words">Rule / Schema check: {diagnostic.ruleConditionHint}</div>
      ) : null}
      {diagnostic.schemaIssues && diagnostic.schemaIssues.length > 0 ? (
        <div className="break-words">Schema issues: {diagnostic.schemaIssues.join(', ')}</div>
      ) : null}
      {diagnostic.preflightChecks && diagnostic.preflightChecks.length > 0 ? (
        <div className="pt-1 border-t border-[#171226]/10 dark:border-white/10 space-y-0.5">
          <div className="font-semibold text-[#171226] dark:text-white">
            Preflight Rule Validation (Sanitized):
          </div>
          {diagnostic.preflightChecks.map((check) => (
            <div key={check.ruleCondition} className="break-words">
              <span
                className={
                  check.status === 'PASS'
                    ? 'font-semibold text-[#27866A] dark:text-[#5AD0AB]'
                    : check.status === 'FAIL'
                      ? 'font-semibold text-[#C43B4B] dark:text-[#FF8A98]'
                      : 'font-semibold text-[#9A6700] dark:text-[#F5C563]'
                }
              >
                [{check.status}]
              </span>{' '}
              <span>{check.ruleCondition}</span>
              {check.detail ? <span className="opacity-80"> — {check.detail}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
      <div className="break-words opacity-85">Detail: {diagnostic.sanitizedMessage}</div>
    </div>
  );
};
