import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  FileText,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { firebaseAuthService } from '@/src/services/firebaseAuth';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_BYTES,
} from '@/src/services/firestoreRepository';
import { cn } from '@/src/lib/utils';

export const EvidenceUploadPage: React.FC = () => {
  const navigate = useNavigate();
  const { draft, setDraft, addEvidenceFile, removeEvidenceFile, isDemoMode, authUser } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [processingConsent, setProcessingConsent] = useState(false);
  const [validating, setValidating] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const ingestFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);

    for (const file of Array.from(files)) {
      if (file.size === 0 || file.size > MAX_EVIDENCE_BYTES) {
        setUploadError(
          `"${file.name}" exceeds the 5 MB file size limit or appears to be empty.`
        );
        continue;
      }

      if (
        !ALLOWED_EVIDENCE_MIME_TYPES.includes(
          file.type as (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number]
        )
      ) {
        setUploadError(
          `"${file.name}" is not a supported file type. Please choose a PDF, JPEG, PNG, or WebP file.`
        );
        continue;
      }

      const isImage = file.type.startsWith('image/');
      let sha256Hex: string | undefined;
      let extractedHint = 'Saved on this device only · Ready for your case checklist.';

      if (!isDemoMode && authUser?.emailVerified) {
        if (!processingConsent) {
          setUploadError(
            'Please check the document privacy consent box below before attaching files.'
          );
          continue;
        }
        try {
          setValidating(true);
          const token = await firebaseAuthService.getIdToken();
          if (!token) {
            setUploadError('Please sign in again before attaching files.');
            setValidating(false);
            continue;
          }

          const formData = new FormData();
          formData.append('file', file);
          formData.append('consentToSarvamTransmission', 'true');

          const response = await fetch('/api/evidence/validate-transient', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
            body: formData,
          });

          const payload = await response.json();
          if (!response.ok || payload.error) {
            setUploadError(
              payload.message || `We could not verify "${file.name}". Please check the file and try again.`
            );
            setValidating(false);
            continue;
          }

          sha256Hex = payload.fileSha256;
          extractedHint =
            'File format verified transiently · Not saved in cloud storage.';
        } catch {
          setUploadError(
            `Unable to verify "${file.name}" right now. Please check your connection and try again.`
          );
          setValidating(false);
          continue;
        } finally {
          setValidating(false);
        }
      }

      addEvidenceFile({
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        type: isImage ? 'image' : 'pdf',
        sizeLabel:
          file.size >= 1024 * 1024
            ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
            : `${Math.max(1, Math.round(file.size / 1024))} KB`,
        sizeBytes: file.size,
        mimeType: file.type,
        sha256Hex,
        processingStatus: 'pending',
        extractionSource: 'none',
        cloudSynced: false,
        uploadedAt: 'Just now',
        extractedHint,
        previewUrl: isImage ? URL.createObjectURL(file) : undefined,
        isSyntheticDemo: isDemoMode,
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="space-y-2">
        <Link
          to="/app"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827992] hover:text-[#201C36] dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
              Supporting Evidence
            </h1>
            <p className="mt-1 text-sm text-[#827992] dark:text-[#B4ABC7]">
              Add payment receipts, bank SMS screenshots, cancellation emails, or order invoices.
            </p>
          </div>
          <span className="text-xs font-medium text-[#827992] dark:text-[#B4ABC7]">
            {draft.category} · {draft.evidenceFiles.length} file
            {draft.evidenceFiles.length === 1 ? '' : 's'} attached
          </span>
        </div>
      </div>

      {/* Case Context Summary */}
      <div className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 space-y-2">
        <label
          htmlFor="issue-summary-edit"
          className="block text-xs font-medium text-[#827992] dark:text-[#B4ABC7]"
        >
          Your issue description
        </label>
        <textarea
          id="issue-summary-edit"
          rows={3}
          value={draft.issueText}
          onChange={(e) => setDraft((prev) => ({ ...prev, issueText: e.target.value }))}
          placeholder="Describe the failed payment, delayed refund, or billing dispute..."
          className="w-full bg-transparent text-base sm:text-[15px] leading-relaxed text-[#201C36] dark:text-[#F4F5F9] placeholder:text-[#827992]/75 focus:outline-none resize-none"
        />
      </div>

      {/* Dropzone & Upload Controls */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void ingestFiles(e.dataTransfer.files);
        }}
        className={cn(
          'rounded-3xl border-2 border-dashed p-6 sm:p-10 text-center transition-colors',
          dragging
            ? 'border-[#6850C5] bg-[#ECE7FF]/50 dark:bg-[#6850C5]/20'
            : 'border-[#201C36]/14 dark:border-[#C5B5FF]/20 bg-white dark:bg-[#201936]'
        )}
      >
        <div className="w-12 h-12 rounded-2xl bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center mx-auto">
          <Upload className="w-5 h-5" />
        </div>

        <h2 className="mt-4 text-base font-semibold text-[#171226] dark:text-white">
          Drop receipts, PDFs, or screenshots here
        </h2>
        <p className="mt-1 text-sm text-[#5C5470] dark:text-[#B4ABC7] max-w-md mx-auto">
          Supports PDF, JPEG, PNG, and WebP up to 5 MB per file. Original files are not stored in
          cloud storage; temporary validation or AI processing occurs only with your consent.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              void ingestFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={validating}
            onClick={() => fileInputRef.current?.click()}
            className="w-full sm:w-auto"
          >
            <Upload className="w-4 h-4" />
            <span>{validating ? 'Checking file...' : 'Choose Files'}</span>
          </Button>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              void ingestFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={validating}
            onClick={() => cameraInputRef.current?.click()}
            className="w-full sm:w-auto"
          >
            <Camera className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
            <span>Take Photo</span>
          </Button>
        </div>

        {uploadError && (
          <p role="alert" className="mt-4 text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
            {uploadError}
          </p>
        )}
      </div>

      {/* Explicit Consent for Temporary Document Processing */}
      <label className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={processingConsent}
          onChange={(e) => {
            setProcessingConsent(e.target.checked);
            setUploadError(null);
          }}
          className="mt-1 h-4 w-4 accent-[#6850C5] cursor-pointer shrink-0"
        />
        <span className="text-xs sm:text-sm leading-relaxed text-[#201C36] dark:text-[#E5DEF5]">
          <span className="font-semibold">Document processing consent:</span> I consent to temporary
          transmission for file verification and external AI document reading (Sarvam AI) so Resolve
          can organize my case details. Original files are not stored permanently in cloud storage,
          and deleting Resolve records cannot guarantee removal from an external AI processor.
        </span>
      </label>

      {/* Attached Evidence List with Previews */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">
            Attached Files ({draft.evidenceFiles.length})
          </h2>
          <span className="text-xs text-[#827992] dark:text-[#B4ABC7]">
            {isDemoMode ? 'Demo Mode · Sample files' : 'Saved on this device only'}
          </span>
        </div>

        {draft.evidenceFiles.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-8 text-center">
            <p className="text-sm text-[#827992] dark:text-[#B4ABC7]">
              No evidence attached yet. Add a PDF or image receipt (up to 5 MB) to strengthen your
              case.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {draft.evidenceFiles.map((file) => (
              <div
                key={file.id}
                className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-4 flex items-start gap-4"
              >
                {file.previewUrl ? (
                  <img
                    src={file.previewUrl}
                    alt={file.name}
                    className="w-16 h-16 rounded-xl object-cover border border-[#201C36]/10 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-[#F4F5F9] dark:bg-[#292045] flex flex-col items-center justify-center text-[#6850C5] dark:text-[#C5B5FF] shrink-0">
                    {file.type === 'image' ? (
                      <ImageIcon className="w-6 h-6" />
                    ) : (
                      <FileText className="w-6 h-6" />
                    )}
                    <span className="text-[10px] font-semibold uppercase mt-0.5">{file.type}</span>
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#201C36] dark:text-white truncate pt-1">
                      {file.name}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeEvidenceFile(file.id)}
                      aria-label={`Remove ${file.name}`}
                      className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 rounded-xl flex items-center justify-center text-[#827992] hover:text-[#C43B4B] hover:bg-[#FCECEF] dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[#827992] dark:text-[#B4ABC7] tabular-nums">
                    {file.sizeLabel} · {file.uploadedAt}
                    {file.isSyntheticDemo ? ' · Sample file' : ' · On this device'}
                  </p>
                  <p className="text-xs text-[#201C36]/80 dark:text-[#D5CCE8] leading-snug pt-0.5">
                    {file.extractedHint}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Privacy Guidance */}
      <section className="rounded-2xl bg-[#ECE7FF]/45 dark:bg-[#201936] border border-[#6850C5]/18 dark:border-[#C5B5FF]/16 p-5 flex flex-col sm:flex-row items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#292045] text-[#27866A] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1 flex-1">
          <h3 className="text-sm font-semibold text-[#171226] dark:text-white">
            No permanent cloud file storage
          </h3>
          <p className="text-xs sm:text-sm leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
            Resolve stores only structured case notes and file summaries—never permanent copies of
            your receipts. When you consent to verification or AI processing, files are transmitted
            temporarily for processing only. Keep your original files handy to attach externally.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#27866A] shrink-0">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Consent-gated processing</span>
        </span>
      </section>

      {/* Bottom Action Bar */}
      <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-2">
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() => navigate('/app/voice')}
          className="w-full sm:w-auto"
        >
          Back to Voice Assistant
        </Button>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => navigate('/app/processing')}
          className="w-full sm:w-auto"
        >
          <span>{isDemoMode ? 'Prepare Case Summary (Demo)' : 'Continue to Case Summary'}</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};
