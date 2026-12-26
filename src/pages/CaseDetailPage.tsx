import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileSearch,
  FileText,
  Lock,
  MessageSquarePlus,
  Send,
} from 'lucide-react';
import { DevFirestoreDiagnosticPanel } from '@/src/components/DevFirestoreDiagnosticPanel';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { Textarea } from '@/src/components/ui/input';
import { StateCard } from '@/src/components/ui/StateCard';
import { useApp } from '@/src/context/AppContext';
import type { FirestoreSaveDiagnostic } from '@/src/services/firestoreRepository';
import {
  getEvidenceComplaintTranslations,
  getTranslations,
} from '@/src/i18n/translations';
import {
  formatConsumerError,
  formatLifecycleStage,
  formatTimelineActorLabel,
} from '@/src/lib/consumerLabels';
import { isCaseArchived } from '@/src/lib/duplicateDetection';
import { formatINR, formatINRFromPaise } from '@/src/lib/utils';
import type {
  ComplaintApprovalRecord,
  ComplaintDraftVersion,
} from '@/src/types/evidenceComplaint';
import {
  CATEGORY_FIELD_DEFINITIONS,
  formatFactValueForDisplay,
  getFieldLabel,
  hasFactValue,
} from '@/src/types/grievanceIntake';

export const CaseDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    language,
    cases,
    setDraft,
    addCaseReply,
    markCaseResolved,
    loadCaseComplaintVersions,
  } = useApp();
  const t = getTranslations(language);
  const ec = getEvidenceComplaintTranslations(language);

  // Never silently fall back to an unrelated case when a specific ID was requested
  const currentCase = id ? cases.find((c) => c.id === id) : cases[0];
  const [replyActor, setReplyActor] = useState<'You' | 'Merchant'>('Merchant');
  const [replyText, setReplyText] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionDiagnostic, setActionDiagnostic] = useState<FirestoreSaveDiagnostic | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedComplaints, setSavedComplaints] = useState<ComplaintDraftVersion[]>([]);
  const [savedApprovals, setSavedApprovals] = useState<ComplaintApprovalRecord[]>([]);
  const [loadingComplaints, setLoadingComplaints] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!currentCase) {
      setSavedComplaints([]);
      setSavedApprovals([]);
      return;
    }
    setLoadingComplaints(true);
    void loadCaseComplaintVersions(currentCase.id).then((res) => {
      if (cancelled) return;
      setLoadingComplaints(false);
      if (res.ok) {
        setSavedComplaints([...res.complaints].sort((a, b) => b.version - a.version));
        setSavedApprovals(res.approvals);
      } else {
        setSavedComplaints([]);
        setSavedApprovals([]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentCase?.id, loadCaseComplaintVersions]);

  if (!currentCase) {
    return (
      <div className="space-y-6">
        <Link
          to="/app/cases"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827992] hover:text-[#201C36] dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.nav.backToCases}</span>
        </Link>

        <StateCard
          variant="empty"
          headingAs="h1"
          title={t.cases.detailNotFoundTitle}
          description={t.cases.detailNotFoundDesc}
          actionNode={
            <Link to="/app/cases" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
              {t.nav.backToCases}
            </Link>
          }
        />
      </div>
    );
  }

  const stageLabel = formatLifecycleStage(currentCase.lifecycleStage);
  const archived = isCaseArchived(currentCase);
  const retainedCase = currentCase.duplicateOfCaseId
    ? cases.find((c) => c.id === currentCase.duplicateOfCaseId) || null
    : null;

  const handleLogResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setActionError(null);
    setActionDiagnostic(null);
    setSubmitting(true);
    const res = await addCaseReply(currentCase.id, replyActor, replyText);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(formatConsumerError(res.error));
      setActionDiagnostic(res.diagnostic ?? null);
      return;
    }
    setReplyText('');
  };

  const handleMarkResolved = async () => {
    setActionError(null);
    setActionDiagnostic(null);
    setSubmitting(true);
    const res = await markCaseResolved(currentCase.id);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(formatConsumerError(res.error));
      setActionDiagnostic(res.diagnostic ?? null);
      return;
    }
    navigate('/app/resolved');
  };

  const handlePrepareFollowUp = () => {
    const amountRupees =
      typeof currentCase.disputedAmountPaise === 'number'
        ? Math.round(currentCase.disputedAmountPaise / 100)
        : currentCase.disputedAmount;

    setDraft((prev) => ({
      ...prev,
      category: currentCase.category,
      issueText: currentCase.summary,
      complaintRecipient: currentCase.authority || currentCase.merchant,
      disputedAmount: amountRupees,
      complaintSubject: `Follow-up: ${currentCase.title} (${currentCase.referenceCode})`,
      complaintBody: [
        `Dear ${currentCase.authority || currentCase.merchant},`,
        '',
        `This is a follow-up regarding my ${currentCase.category.toLowerCase()} case with ${currentCase.merchant} (Reference: ${currentCase.referenceCode}).`,
        '',
        `Summary: ${currentCase.summary}`,
        amountRupees > 0 ? `Disputed amount: ${formatINR(amountRupees)}` : '',
        '',
        'Please share an update on the current status and expected resolution timeline.',
        '',
        'Regards,',
      ]
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n'),
    }));
    navigate(
      `/app/review?caseId=${encodeURIComponent(currentCase.id)}&draftKind=follow_up`,
      {
        state: {
          caseId: currentCase.id,
          draftKind: 'follow_up',
        },
      }
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="space-y-3">
        <Link
          to="/app/cases"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827992] hover:text-[#201C36] dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.nav.backToCases}</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#827992] dark:text-[#B4ABC7]">
              <span className="font-mono-tabular font-semibold text-[#201C36] dark:text-[#E5DEF5]">
                {currentCase.referenceCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentCase.category}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  currentCase.status === 'Resolved'
                    ? 'font-semibold text-[#27866A] dark:text-[#5AD0AB]'
                    : 'font-semibold text-[#6850C5] dark:text-[#C5B5FF]'
                }
              >
                {currentCase.status}
              </span>
              {stageLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#827992] dark:text-[#B4ABC7]">{stageLabel}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
              {currentCase.merchant}
            </h1>
            <p className="text-sm text-[#827992] dark:text-[#B4ABC7]">{currentCase.title}</p>
          </div>

          <div className="sm:text-right shrink-0">
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">{t.cases.disputedAmount}</p>
            <p className="text-2xl sm:text-3xl font-bold text-[#171226] dark:text-white tabular-nums">
              {typeof currentCase.disputedAmountPaise === 'number'
                ? formatINRFromPaise(currentCase.disputedAmountPaise)
                : formatINR(currentCase.disputedAmount)}
            </p>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="space-y-2">
          <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
            {actionError}
          </p>
          <DevFirestoreDiagnosticPanel
            diagnostic={actionDiagnostic}
            title="Dev Diagnostics — Case Update (Sanitized)"
          />
        </div>
      )}

      {/* Archived Duplicate Notice */}
      {archived && (
        <section
          data-testid="archived-case-detail-notice"
          className="rounded-3xl bg-[#F4F5F9] dark:bg-[#201936] border border-[#201C36]/12 dark:border-[#C5B5FF]/18 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0">
              <Archive className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
                {t.cases.archivedDetailHeading}
                {currentCase.archivedAt ? ` · ${currentCase.archivedAt}` : ''}
              </h2>
              <p className="text-xs leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
                {t.cases.archivedDetailBody}
              </p>
            </div>
          </div>

          {currentCase.duplicateOfCaseId && (
            <Link
              to={`/app/cases/${currentCase.duplicateOfCaseId}`}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              <span>
                {t.cases.openRetainedCase}
                {retainedCase ? ` (${retainedCase.referenceCode})` : ''}
              </span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          )}
        </section>
      )}

      {/* Case Summary & Actions */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
        <p className="text-[15px] leading-relaxed text-[#201C36] dark:text-[#E5DEF5]">
          {currentCase.summary}
        </p>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#827992] dark:text-[#B4ABC7] pt-2 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#6850C5] dark:text-[#C5B5FF]" />
            <span>{currentCase.nextDeadline}</span>
          </span>
          <span>
            {t.cases.authority}: {currentCase.authority}
          </span>
        </div>

        {!archived && (
          <div className="pt-2 flex flex-wrap items-center gap-3">
            {currentCase.status !== 'Resolved' && (
              <>
                <Link
                  to={`/app/evidence?caseId=${currentCase.id}`}
                  className={buttonVariants({ variant: 'primary', size: 'sm' })}
                >
                  <FileSearch className="w-3.5 h-3.5" />
                  <span>{ec.caseDetail.addAnalyzeEvidence}</span>
                </Link>

                <Link
                  to={`/app/review?caseId=${currentCase.id}`}
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{ec.caseDetail.draftReviewComplaint}</span>
                </Link>
              </>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handlePrepareFollowUp}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{t.cases.prepareFollowUp}</span>
            </Button>

            {currentCase.status !== 'Resolved' && (
              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={submitting}
                onClick={handleMarkResolved}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t.cases.markResolved}</span>
              </Button>
            )}
          </div>
        )}
      </section>

      {/* Confirmed Structured Grievance Summary */}
      {currentCase.structuredIntake && (
        <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#171226] dark:text-white">
                Confirmed Grievance Summary
              </h2>
              <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7]">
                Verified by you during guided intake
              </p>
            </div>
            {currentCase.structuredIntake.subcategory && (
              <span className="text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF]">
                {currentCase.structuredIntake.subcategory}
              </span>
            )}
          </div>

          {currentCase.structuredIntake.originalDescription && (
            <div className="rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] p-4 space-y-2">
              <p className="text-[11px] font-semibold text-[#6C637E] dark:text-[#B4ABC7]">
                {t.intake.originalStatementLabel}
              </p>
              <p className="text-sm text-[#171226] dark:text-[#F4F5F9] leading-relaxed">
                {currentCase.structuredIntake.originalDescription}
              </p>
              {currentCase.structuredIntake.translatedDescription &&
                currentCase.structuredIntake.translatedDescription !==
                  currentCase.structuredIntake.originalDescription && (
                  <div className="pt-2 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12">
                    <p className="text-[11px] font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                      English reference translation
                    </p>
                    <p className="mt-0.5 text-sm text-[#5C5470] dark:text-[#C5B5FF]">
                      {currentCase.structuredIntake.translatedDescription}
                    </p>
                  </div>
                )}
            </div>
          )}

          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CATEGORY_FIELD_DEFINITIONS[currentCase.structuredIntake.category].map((def) => {
              const val = currentCase.structuredIntake?.confirmedFacts[def.key];
              return (
                <div
                  key={def.key}
                  className="rounded-xl border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-3.5 space-y-1"
                >
                  <dt className="text-[11px] font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                    {def.label}
                  </dt>
                  <dd
                    className={
                      hasFactValue(val)
                        ? 'text-sm font-semibold text-[#171226] dark:text-white'
                        : 'text-sm text-[#827992] dark:text-[#9D93B3] italic'
                    }
                  >
                    {formatFactValueForDisplay(def.key, val)}
                  </dd>
                </div>
              );
            })}
            {currentCase.structuredIntake.desiredOutcome && (
              <div className="rounded-xl border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-3.5 space-y-1">
                <dt className="text-[11px] font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                  {getFieldLabel(currentCase.structuredIntake.category, 'desiredOutcome')}
                </dt>
                <dd className="text-sm font-semibold text-[#171226] dark:text-white">
                  {currentCase.structuredIntake.desiredOutcome}
                </dd>
              </div>
            )}
          </dl>

          {currentCase.structuredIntake.missingInformation.length > 0 && (
            <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7]">
              Not yet provided:{' '}
              {currentCase.structuredIntake.missingInformation
                .map((k) => getFieldLabel(currentCase.structuredIntake!.category, k))
                .join(' · ')}
            </p>
          )}
        </section>
      )}

      {/* Timeline + Response Management Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chronological Timeline */}
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-[#171226] dark:text-white">
              {t.cases.timelineTitle}
            </h2>
            <span className="text-xs text-[#827992] dark:text-[#B4ABC7] tabular-nums">
              {currentCase.timeline.length}{' '}
              {currentCase.timeline.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          <ol className="space-y-6">
            {currentCase.timeline.map((entry, idx) => {
              const isLast = idx === currentCase.timeline.length - 1;
              const actorInfo = formatTimelineActorLabel(entry.actor, entry.rawActor);
              return (
                <li key={entry.id} className="relative pl-7">
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[6.5px] top-5 bottom-[-24px] w-px bg-[#201C36]/12 dark:bg-[#C5B5FF]/18"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1.5 w-[14px] h-[14px] rounded-full border-2 ${
                      entry.actor === 'Resolve'
                        ? 'bg-[#6850C5] border-[#C5B5FF]'
                        : entry.actor === 'Merchant'
                          ? 'bg-white dark:bg-[#201936] border-[#B46917]'
                          : 'bg-[#27866A] border-[#A8E6CF]'
                    }`}
                  />

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#827992] dark:text-[#B4ABC7]">
                      <span className="font-semibold text-[#201C36] dark:text-[#E5DEF5]">
                        {actorInfo.label} · {actorInfo.distinction}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{entry.date}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#171226] dark:text-white">
                      {entry.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
                      {entry.detail}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Response Management & Evidence */}
        <div className="lg:col-span-5 space-y-6">
          {archived ? (
            <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-2">
              <div className="flex items-center gap-2">
                <Archive className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
                <h2 className="text-base font-semibold text-[#171226] dark:text-white">
                  Read-Only Archived Record
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
                Follow-up actions and new responses are disabled for archived duplicates. Continue
                tracking updates on your retained case instead.
              </p>
            </section>
          ) : (
            <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
                <h2 className="text-base font-semibold text-[#171226] dark:text-white">
                  {t.cases.logUpdateTitle}
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
                Log a merchant reply (saved as reported by you, distinct from independently verified
                responses) or add your own follow-up note.
              </p>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F5F9] dark:bg-[#171226]">
                {(['Merchant', 'You'] as const).map((actor) => (
                  <button
                    key={actor}
                    type="button"
                    aria-pressed={replyActor === actor}
                    onClick={() => setReplyActor(actor)}
                    className={`flex-1 min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      replyActor === actor
                        ? 'bg-white dark:bg-[#292045] text-[#6850C5] dark:text-[#C5B5FF] shadow-xs'
                        : 'text-[#827992] dark:text-[#B4ABC7]'
                    }`}
                  >
                    {actor === 'Merchant' ? 'Log Merchant Reply' : 'Add My Follow-up'}
                  </button>
                ))}
              </div>

              <form onSubmit={handleLogResponse} className="space-y-3">
                <Textarea
                  rows={4}
                  aria-label="Response details"
                  placeholder={
                    replyActor === 'Merchant'
                      ? 'Paste the email reply, ticket number, or reference shared by support...'
                      : 'Note a call summary or follow-up reminder...'
                  }
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={!replyText.trim() || submitting}
                  className="w-full"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? '...' : t.cases.saveUpdate}</span>
                </Button>
              </form>
            </section>
          )}

          {/* Saved Complaint Drafts & Immutable Approvals */}
          <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
                {ec.caseDetail.savedDraftsTitle} ({savedComplaints.length})
              </h2>
              {!archived && currentCase.status !== 'Resolved' && (
                <Link
                  to={`/app/review?caseId=${currentCase.id}`}
                  className="text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline"
                >
                  {ec.caseDetail.openInDraftStudio}
                </Link>
              )}
            </div>

            {loadingComplaints ? (
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                Loading complaint versions…
              </p>
            ) : savedComplaints.length === 0 ? (
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                {ec.caseDetail.noDraftsYet}
              </p>
            ) : (
              <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
                {savedComplaints.map((comp) => {
                  const approval = savedApprovals.find(
                    (a) => a.complaintVersion === comp.version
                  );
                  return (
                    <div key={comp.id} className="py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#171226] dark:text-white">
                          {ec.complaint.versionPrefix} {comp.version} ·{' '}
                          {ec.complaint.draftKinds[comp.draftKind]}
                        </span>
                        <span
                          className={
                            comp.status === 'draft'
                              ? 'font-medium text-[#827992] dark:text-[#B4ABC7]'
                              : 'inline-flex items-center gap-1 font-semibold text-[#27866A] dark:text-[#5AD0AB]'
                          }
                        >
                          {comp.status !== 'draft' && <Lock className="w-3 h-3" />}
                          <span>
                            {comp.status === 'draft'
                              ? ec.complaint.statusDraft
                              : ec.complaint.statusApproved}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#5C5470] dark:text-[#D5CCE8] truncate">
                        {comp.subject}
                      </p>
                      {approval && (
                        <p className="text-[11px] text-[#827992] dark:text-[#B4ABC7]">
                          {ec.caseDetail.approvedOnLabel}: {approval.approvedAt}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
                {t.cases.evidenceTitle} ({currentCase.evidence.length})
              </h2>
              {!archived && currentCase.status !== 'Resolved' && (
                <Link
                  to={`/app/evidence?caseId=${currentCase.id}`}
                  className="text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline"
                >
                  {ec.caseDetail.addAnalyzeEvidence}
                </Link>
              )}
            </div>
            {currentCase.evidence.length === 0 ? (
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                No evidence summaries have been added to this case yet.
              </p>
            ) : (
              <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
                {currentCase.evidence.map((ev) => (
                  <div key={ev.id} className="py-2.5 space-y-0.5">
                    <p className="text-xs font-semibold text-[#201C36] dark:text-[#E5DEF5] truncate">
                      {ev.name}
                    </p>
                    <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                      {ev.sizeLabel} · {ev.extractedHint}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
