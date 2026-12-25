import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquarePlus,
  Send,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Textarea } from '@/src/components/ui/input';
import { StateCard } from '@/src/components/ui/StateCard';
import { useApp } from '@/src/context/AppContext';
import {
  formatConsumerError,
  formatLifecycleStage,
  formatTimelineActorLabel,
} from '@/src/lib/consumerLabels';
import { formatINR, formatINRFromPaise } from '@/src/lib/utils';

export const CaseDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { cases, addCaseReply, markCaseResolved, isDemoMode } = useApp();

  // Never silently fall back to an unrelated case when a specific ID was requested
  const currentCase = id ? cases.find((c) => c.id === id) : cases[0];
  const [replyActor, setReplyActor] = useState<'You' | 'Merchant'>('Merchant');
  const [replyText, setReplyText] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!currentCase) {
    return (
      <div className="space-y-6">
        <Link
          to="/app/cases"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827992] hover:text-[#201C36] dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Cases</span>
        </Link>

        <StateCard
          variant="empty"
          headingAs="h1"
          title="Case not found"
          description="We could not find a case matching this link. Return to My Cases to view your saved grievances or start a new one."
          actionNode={
            <Link to="/app/cases">
              <Button variant="primary" size="sm">
                Return to My Cases
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const stageLabel = formatLifecycleStage(currentCase.lifecycleStage);

  const handleLogResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setActionError(null);
    setSubmitting(true);
    const res = await addCaseReply(currentCase.id, replyActor, replyText);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(formatConsumerError(res.error));
      return;
    }
    setReplyText('');
  };

  const handleMarkResolved = async () => {
    setActionError(null);
    setSubmitting(true);
    const res = await markCaseResolved(currentCase.id);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(formatConsumerError(res.error));
      return;
    }
    navigate('/app/resolved');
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
          <span>Back to My Cases</span>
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
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">Disputed amount</p>
            <p className="text-2xl sm:text-3xl font-bold text-[#171226] dark:text-white tabular-nums">
              {typeof currentCase.disputedAmountPaise === 'number'
                ? formatINRFromPaise(currentCase.disputedAmountPaise)
                : formatINR(currentCase.disputedAmount)}
            </p>
          </div>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
          {actionError}
        </p>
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
          <span>Authority: {currentCase.authority}</span>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <Link to="/app/review">
            <Button variant="secondary" size="sm">
              <FileText className="w-3.5 h-3.5" />
              <span>Prepare Follow-up Draft</span>
            </Button>
          </Link>

          {currentCase.status !== 'Resolved' && (
            <Button
              type="button"
              variant="success"
              size="sm"
              disabled={submitting}
              onClick={handleMarkResolved}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isDemoMode ? 'Mark Resolved (Demo)' : 'Mark as Resolved'}</span>
            </Button>
          )}
        </div>
      </section>

      {/* Timeline + Response Management Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chronological Timeline */}
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-[#171226] dark:text-white">
              Case Timeline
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
          <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
              <h2 className="text-base font-semibold text-[#171226] dark:text-white">
                Response Management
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
                <span>{submitting ? 'Saving...' : 'Add to Case Timeline'}</span>
              </Button>
            </form>
          </section>

          <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-3">
            <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
              Evidence on File ({currentCase.evidence.length})
            </h2>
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
