import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Info,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import { useApp } from '@/src/context/AppContext';
import { SYNTHETIC_INVESTIGATION } from '@/src/data/syntheticDemoData';
import { formatConsumerError, formatWorkspaceSyncCopy } from '@/src/lib/consumerLabels';
import { formatINR } from '@/src/lib/utils';

const APPROVAL_STEPS = [
  { num: '1', label: 'Draft prepared' },
  { num: '2', label: 'Approved by you' },
  { num: '3', label: 'Copied or downloaded' },
  { num: '4', label: 'Sent externally by you' },
];

export const ComplaintReviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { draft, setDraft, addCaseFromApproval, isDemoMode, firestoreStatus } = useApp();

  const [approved, setApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [tone, setTone] = useState<'Firm & Formal' | 'Concise Escalation'>('Firm & Formal');

  const syncCopy = formatWorkspaceSyncCopy(firestoreStatus, isDemoMode);

  const handleToneChange = (nextTone: 'Firm & Formal' | 'Concise Escalation') => {
    setTone(nextTone);
    if (!isDemoMode) return;
    if (nextTone === 'Concise Escalation') {
      setDraft((prev) => ({
        ...prev,
        complaintBody: `To: Nodal Grievance Officer, AeroLink Domestic Airways\n\nSubject: Overdue Refund Escalation — PNR AL8942 (₹14,850)\n\nMy flight AL-412 was cancelled by AeroLink on 01 Dec 2026. Twenty-three days have passed with no credit of ₹14,850, breaching the DGCA 7-working-day card refund rule.\n\nPlease remit ₹14,850 within 5 business days and reply with the Acquirer Reference Number (ARN), failing which I will escalate via AirSewa and my card issuer.\n\nRegards,\nAnanya Krishnan`,
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        complaintBody: SYNTHETIC_INVESTIGATION.defaultDraftBody,
      }));
    }
  };

  const handleResetDraft = () => {
    setTone('Firm & Formal');
    if (isDemoMode) {
      setDraft((prev) => ({
        ...prev,
        complaintRecipient: SYNTHETIC_INVESTIGATION.authority,
        complaintSubject: SYNTHETIC_INVESTIGATION.defaultDraftSubject,
        complaintBody: SYNTHETIC_INVESTIGATION.defaultDraftBody,
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        complaintRecipient: '',
        complaintSubject: '',
        complaintBody: '',
      }));
    }
  };

  const buildPlainTextDraft = () =>
    `To: ${draft.complaintRecipient}\nSubject: ${draft.complaintSubject}\n\n${draft.complaintBody}`;

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextDraft());
      setExportNotice('Draft copied to your clipboard. You can paste and send it from your email or portal.');
      window.setTimeout(() => setExportNotice(null), 4000);
    } catch {
      setExportNotice('Unable to access clipboard. Please select and copy the draft text above.');
    }
  };

  const handleDownloadDraft = () => {
    const content = buildPlainTextDraft();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'resolve-complaint-draft.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportNotice('Draft downloaded as a text file so you can attach and send it externally.');
    window.setTimeout(() => setExportNotice(null), 4000);
  };

  const handleApproveAndCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approved) return;
    setSubmitError(null);

    if (
      !draft.complaintRecipient.trim() ||
      !draft.complaintSubject.trim() ||
      !draft.complaintBody.trim()
    ) {
      setSubmitError('Please fill in the recipient, subject line, and complaint body before approving.');
      return;
    }

    setSubmitting(true);
    const result = await addCaseFromApproval({
      merchant: isDemoMode
        ? SYNTHETIC_INVESTIGATION.merchant
        : draft.complaintRecipient.split(',')[0].trim() || 'Merchant',
      category: draft.category,
      title: draft.complaintSubject,
      disputedAmount: draft.disputedAmount,
      authority: draft.complaintRecipient,
      summary: draft.issueText || draft.complaintSubject,
    });
    setSubmitting(false);

    if (!result.ok || !result.caseItem) {
      setSubmitError(formatConsumerError(result.error));
      return;
    }

    navigate(`/app/cases/${result.caseItem.id}`);
  };

  return (
    <form onSubmit={handleApproveAndCreate} className="space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <Link
          to="/app/investigation"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827992] hover:text-[#201C36] dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Case Summary</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
              Review &amp; Approve Complaint
            </h1>
            <p className="mt-1 text-sm text-[#827992] dark:text-[#B4ABC7]">
              Edit any detail below. Approving saves your finalized draft and records your explicit
              sign-off.
            </p>
          </div>

          {isDemoMode && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 self-start sm:self-auto">
              {(['Firm & Formal', 'Concise Escalation'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tone === t}
                  onClick={() => handleToneChange(t)}
                  className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    tone === t
                      ? 'bg-[#ECE7FF] text-[#4B369E] dark:bg-[#6850C5]/30 dark:text-[#C5B5FF]'
                      : 'text-[#827992] hover:text-[#201C36] dark:hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Clear 4-Step Control Flow */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {APPROVAL_STEPS.map((step, idx) => (
          <div
            key={step.num}
            className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 px-3.5 py-3 flex items-center gap-2.5"
          >
            <span
              className={`w-6 h-6 rounded-lg text-xs font-semibold flex items-center justify-center shrink-0 ${
                idx === 0
                  ? 'bg-[#ECE7FF] text-[#6850C5] dark:bg-[#6850C5]/30 dark:text-[#C5B5FF]'
                  : 'bg-[#F4F5F9] text-[#827992] dark:bg-[#171226] dark:text-[#B4ABC7]'
              }`}
            >
              {step.num}
            </span>
            <span className="text-xs font-medium text-[#201C36] dark:text-[#E5DEF5] leading-snug">
              {step.label}
            </span>
          </div>
        ))}
      </div>

      {/* Editable Grievance Document */}
      <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 sm:p-8 space-y-5 shadow-[0_4px_24px_rgba(23,18,38,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#201C36]/8 dark:border-[#C5B5FF]/12">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#171226] dark:text-white">
            <FileText className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF] shrink-0" />
            <span>Editable Grievance Notice (Draft 1)</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <span className="text-xs font-medium text-[#827992] dark:text-[#B4ABC7] tabular-nums">
              Claimed: {draft.disputedAmount > 0 ? formatINR(draft.disputedAmount) : 'Not set'}
            </span>
            <button
              type="button"
              onClick={handleCopyDraft}
              className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadDraft}
              className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={handleResetDraft}
              className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {exportNotice && (
          <p role="status" className="text-xs font-medium text-[#27866A]">
            {exportNotice}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label
              htmlFor="complaint-recipient"
              className="block text-xs font-medium text-[#827992] dark:text-[#B4ABC7]"
            >
              Recipient / Escalation Desk
            </label>
            <Input
              id="complaint-recipient"
              placeholder="e.g. Nodal Grievance Officer, Bank or Merchant"
              value={draft.complaintRecipient}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, complaintRecipient: e.target.value }))
              }
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="complaint-amount"
              className="block text-xs font-medium text-[#827992] dark:text-[#B4ABC7]"
            >
              Claimed amount (INR)
            </label>
            <Input
              id="complaint-amount"
              type="number"
              min={0}
              step={1}
              placeholder="0"
              value={draft.disputedAmount === 0 ? '' : draft.disputedAmount}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  disputedAmount: Math.max(0, Number(e.target.value) || 0),
                }))
              }
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="complaint-subject"
            className="block text-xs font-medium text-[#827992] dark:text-[#B4ABC7]"
          >
            Subject line
          </label>
          <Input
            id="complaint-subject"
            placeholder="Formal Grievance: Overdue refund or failed UPI transaction"
            value={draft.complaintSubject}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, complaintSubject: e.target.value }))
            }
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="complaint-body"
            className="block text-xs font-medium text-[#827992] dark:text-[#B4ABC7]"
          >
            Complaint body
          </label>
          <Textarea
            id="complaint-body"
            rows={12}
            placeholder="Write or refine your formal grievance notice..."
            value={draft.complaintBody}
            onChange={(e) => setDraft((prev) => ({ ...prev, complaintBody: e.target.value }))}
          />
        </div>

        <div className="pt-2 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 flex flex-wrap items-center justify-between gap-2 text-xs text-[#827992] dark:text-[#B4ABC7]">
          <span className="min-w-0">
            Attachments referenced ({draft.evidenceFiles.length}):{' '}
            {draft.evidenceFiles.map((f) => f.name).join(', ') || 'None'}
          </span>
          <Link
            to="/app/evidence"
            className="font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline shrink-0"
          >
            Manage files
          </Link>
        </div>
      </div>

      {/* Explicit User Approval Gate */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#6850C5]/25 dark:border-[#C5B5FF]/25 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#6850C5] dark:text-[#C5B5FF] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#171226] dark:text-white">
              Your Explicit Approval
            </h2>
            <p className="text-xs sm:text-sm text-[#827992] dark:text-[#B4ABC7]">
              Resolve never sends external emails or files complaints automatically. Approving saves
              your finalized draft in your workspace—you copy or download it to submit externally.
            </p>
          </div>
        </div>

        <label className="flex items-start gap-3 p-4 rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] cursor-pointer">
          <input
            type="checkbox"
            checked={approved}
            onChange={(e) => setApproved(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#6850C5] cursor-pointer shrink-0"
          />
          <span className="text-sm leading-relaxed text-[#201C36] dark:text-[#E5DEF5]">
            I confirm that the disputed amount (
            {draft.disputedAmount > 0 ? formatINR(draft.disputedAmount) : 'as written'}), facts,
            and listed attachments above are accurate, and I approve saving this complaint draft.
          </span>
        </label>

        <div className="flex items-start gap-2 text-xs text-[#827992] dark:text-[#B4ABC7]">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#6850C5] dark:text-[#C5B5FF]" />
          <span>{syncCopy.detail}</span>
        </div>

        {submitError && (
          <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
            {submitError}
          </p>
        )}

        <div className="pt-2 flex flex-col-reverse sm:flex-row items-center justify-end gap-3">
          {isDemoMode && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => navigate('/app/resolved')}
              className="w-full sm:w-auto"
            >
              View Demo Resolution Screen
            </Button>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={!approved || submitting}
            className="w-full sm:w-auto"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {submitting
                ? 'Saving Approval...'
                : isDemoMode
                  ? 'Approve & Save Case (Demo)'
                  : 'Approve & Save Case'}
            </span>
          </Button>
        </div>
      </section>
    </form>
  );
};
