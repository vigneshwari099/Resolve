import React, { useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSearch,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { DevFirestoreDiagnosticPanel } from '@/src/components/DevFirestoreDiagnosticPanel';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useApp } from '@/src/context/AppContext';
import {
  getEvidenceComplaintTranslations,
  getTranslations,
} from '@/src/i18n/translations';
import { formatConsumerError } from '@/src/lib/consumerLabels';
import { isCaseArchived } from '@/src/lib/duplicateDetection';
import {
  computeFileContentDigest,
  findDuplicateEvidenceByHash,
  parseInrStringToPaise,
  reconcileEvidenceWithCase,
  redactSensitiveDocumentText,
} from '@/src/lib/evidenceReconciliation';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_BYTES,
  type FirestoreSaveDiagnostic,
} from '@/src/services/firestoreRepository';
import {
  LANGUAGE_TO_SARVAM_LOCALE,
  SarvamClientError,
  sarvamClient,
} from '@/src/services/sarvam';
import {
  EVIDENCE_DOCUMENT_CATEGORIES,
  type EvidenceDocumentCategory,
  type ExtractedEvidenceField,
  type ReconcilableFactField,
  type ReconciliationStatus,
  type SessionEvidenceRecord,
  type StructuredEvidenceExtraction,
} from '@/src/types/evidenceComplaint';
import type { GrievanceCase } from '@/src/data/syntheticDemoData';
import { cn } from '@/src/lib/utils';

const STANDALONE_CASE_KEY = '__standalone_draft__';

type EditableExtractionKey =
  | 'merchant'
  | 'amount'
  | 'transactionDate'
  | 'transactionReference'
  | 'paymentMethod'
  | 'invoiceOrOrderNumber'
  | 'refundReference'
  | 'paymentOrRefundStatus';

const EDITABLE_FIELD_ORDER: Array<{ key: EditableExtractionKey; label: string }> = [
  { key: 'merchant', label: 'Merchant / Beneficiary' },
  { key: 'amount', label: 'Amount (INR)' },
  { key: 'transactionDate', label: 'Transaction Date' },
  { key: 'transactionReference', label: 'Transaction Reference / UTR' },
  { key: 'paymentMethod', label: 'Payment Method' },
  { key: 'invoiceOrOrderNumber', label: 'Invoice / Order Number' },
  { key: 'refundReference', label: 'Refund Reference / ARN' },
  { key: 'paymentOrRefundStatus', label: 'Payment / Refund Status' },
];

const CASE_CATEGORIES: GrievanceCase['category'][] = [
  'Failed Payment',
  'Delayed Refund',
  'Incorrect Billing',
  'Consumer Dispute',
];

function formatBytesLabel(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function buildDemoSyntheticExtraction(
  fileName: string,
  category: EvidenceDocumentCategory,
  targetCase: GrievanceCase | null,
  languageCode: string
): StructuredEvidenceExtraction {
  const merchantVal = targetCase?.merchant || 'Demo Online Store';
  const amountRupees =
    targetCase &&
    typeof targetCase.disputedAmountPaise === 'number' &&
    targetCase.disputedAmountPaise > 0
      ? Math.round(targetCase.disputedAmountPaise / 100)
      : targetCase?.disputedAmount || 2499;
  const amountPaise = amountRupees * 100;
  const refVal =
    targetCase?.structuredIntake?.transactionReference || 'UTR429018472915';
  const dateVal =
    targetCase?.structuredIntake?.relevantDates?.transactionDate || '14 Dec 2026';

  const makeField = (value: string | null, snippet: string): ExtractedEvidenceField => ({
    value,
    status: value ? 'extracted' : 'unknown',
    sourceRef: value ? 'Demo Preview' : null,
    rawSnippet: value ? snippet : null,
  });

  const sampleOcr = redactSensitiveDocumentText(
    `[DEMO SYNTHETIC OCR PREVIEW — NOT LIVE SARVAM OUTPUT]\nDocument: ${fileName}\nMerchant: ${merchantVal}\nAmount Debited: INR ${amountRupees}.00\nDate: ${dateVal}\nUTR Reference: ${refVal}\nPayment Mode: UPI\nStatus: Debited / Refund Pending\nCard: 4111-1111-1111-9042`
  );

  return {
    merchant: makeField(merchantVal, `Merchant: ${merchantVal}`),
    amount: makeField(
      `₹${amountRupees.toLocaleString('en-IN')}`,
      `Amount Debited: INR ${amountRupees}.00`
    ),
    amountPaise,
    currency: 'INR',
    transactionDate: makeField(dateVal, `Date: ${dateVal}`),
    transactionReference: makeField(refVal, `UTR Reference: ${refVal}`),
    paymentMethod: makeField('UPI', 'Payment Mode: UPI'),
    invoiceOrOrderNumber: makeField(
      category === 'invoice' || category === 'transaction_receipt' ? 'ORD-DEMO-8841' : null,
      'Order #ORD-DEMO-8841'
    ),
    refundReference: makeField(
      category === 'refund_confirmation' ? 'ARN908127364512' : null,
      'ARN908127364512'
    ),
    paymentOrRefundStatus: makeField(
      'Debited · Refund Pending',
      'Status: Debited / Refund Pending'
    ),
    supportingStatements: [
      `Demo receipt references ${merchantVal} for ₹${amountRupees.toLocaleString('en-IN')} on ${dateVal}.`,
    ],
    rawExtractedText: sampleOcr.redactedText,
    redactedSensitivePatterns: sampleOcr.redactedPatterns,
    documentLanguage: languageCode,
    provider: 'demo_synthetic',
    ocrModel: 'demo-synthetic-preview',
    extractionModel: 'demo-synthetic-preview',
    jobState: 'DemoPreview',
    extractedAt: new Date().toISOString(),
    extractionNotes: [
      'Demo Mode synthetic preview generated locally without calling Sarvam Document AI.',
      'Sign in with a verified account to run live Sarvam Vision OCR + Sarvam 105B extraction.',
    ],
  };
}

function reconciliationStatusTone(status: ReconciliationStatus): string {
  switch (status) {
    case 'matching':
      return 'text-[#27866A] dark:text-[#5AD0AB]';
    case 'conflicting':
      return 'text-[#C43B4B] dark:text-[#FF8A98]';
    case 'newly_discovered':
      return 'text-[#6850C5] dark:text-[#C5B5FF]';
    case 'unable_to_verify':
      return 'text-[#B46917] dark:text-[#F4B860]';
    case 'missing':
    default:
      return 'text-[#827992] dark:text-[#B4ABC7]';
  }
}

export const EvidenceUploadPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    language,
    cases,
    draft,
    setDraft,
    addEvidenceFile,
    removeEvidenceFile,
    isDemoMode,
    authUser,
    sessionEvidenceByCase,
    upsertSessionEvidence,
    removeSessionEvidence,
    persistCaseEvidenceMetadata,
    deleteCaseEvidenceMetadata,
    applyEvidenceReconciliationToCase,
  } = useApp();

  const t = getTranslations(language);
  const ec = getEvidenceComplaintTranslations(language);

  const activeCases = useMemo(
    () => cases.filter((c) => !isCaseArchived(c) && c.status !== 'Resolved'),
    [cases]
  );

  const initialCaseId =
    searchParams.get('caseId') ||
    ((location.state as { caseId?: string } | null)?.caseId ?? '') ||
    (activeCases.length === 1 ? activeCases[0].id : '');

  const [selectedCaseId, setSelectedCaseId] = useState<string>(initialCaseId);
  const selectedCase = useMemo(
    () => activeCases.find((c) => c.id === selectedCaseId) || null,
    [activeCases, selectedCaseId]
  );
  const caseKey = selectedCase?.id ?? STANDALONE_CASE_KEY;

  const [documentCategory, setDocumentCategory] =
    useState<EvidenceDocumentCategory>('payment_screenshot');
  const [processingConsent, setProcessingConsent] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [diagnostic, setDiagnostic] = useState<FirestoreSaveDiagnostic | null>(null);

  // Store raw File objects in memory only for retry capability (never persisted to storage)
  const fileBlobCacheRef = useRef<Map<string, File>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [selectedFieldsByEvidence, setSelectedFieldsByEvidence] = useState<
    Record<string, Record<ReconcilableFactField, boolean>>
  >({});
  const [expandedOcrByEvidence, setExpandedOcrByEvidence] = useState<Record<string, boolean>>({});
  const [applyingEvidenceId, setApplyingEvidenceId] = useState<string | null>(null);
  const [retryingEvidenceIds, setRetryingEvidenceIds] = useState<Record<string, boolean>>({});
  const activeAnalysisRef = useRef<Set<string>>(new Set());

  const sessionRecords = sessionEvidenceByCase[caseKey] ?? [];

  const handleSelectCase = (nextId: string) => {
    setSelectedCaseId(nextId);
    setUploadError(null);
    setStatusNotice(null);
    if (nextId) {
      setSearchParams({ caseId: nextId }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const runAnalysisForRecord = async (record: SessionEvidenceRecord, file: File) => {
    // Prevent duplicate concurrent extraction requests for the same evidence item
    if (activeAnalysisRef.current.has(record.id)) {
      return;
    }
    activeAnalysisRef.current.add(record.id);
    setRetryingEvidenceIds((prev) => ({ ...prev, [record.id]: true }));

    const startRecord: SessionEvidenceRecord = {
      ...record,
      processingStatus: 'extracting',
      uploadProgressPercent: 45,
      errorMessage: null,
      extractionDiagnostic: null,
      isSyntheticDemo: isDemoMode,
    };
    upsertSessionEvidence(caseKey, startRecord);

    try {
      let extraction: StructuredEvidenceExtraction;
      let sha256Hex = record.sha256Hex;
      let completedOcrJobId = record.ocrJobId ?? null;

      if (!isDemoMode) {
        if (!authUser?.emailVerified) {
          throw new SarvamClientError({
            message: 'Please sign in with a verified email address to run live document analysis.',
            code: 'EMAIL_NOT_VERIFIED',
            providerCode: 'EMAIL_NOT_VERIFIED',
            stage: 'auth_verify',
            operation: 'evidence_extract',
            status: 403,
            retryable: false,
          });
        }
        const sarvamLocale = LANGUAGE_TO_SARVAM_LOCALE[language];
        const idempotencyKey = record.sha256Hex
          ? `${record.sha256Hex.slice(0, 32)}_${sarvamLocale.replace(/[^a-zA-Z0-9]/g, '')}`
          : undefined;
        const res = await sarvamClient.extractEvidenceDocumentLive({
          file,
          caseId: selectedCase?.id ?? null,
          languageCode: sarvamLocale,
          consentToSarvamTransmission: true,
          idempotencyKey,
          existingOcrJobId: record.ocrJobId ?? null,
        });
        extraction = res.structuredExtraction;
        sha256Hex = res.fileMetadata.sha256Hex || res.fileMetadata.fileSha256 || sha256Hex;
        completedOcrJobId = res.ocrMeta?.jobId || completedOcrJobId;
      } else {
        extraction = buildDemoSyntheticExtraction(
          record.name,
          record.documentCategory,
          selectedCase,
          LANGUAGE_TO_SARVAM_LOCALE[language]
        );
      }

      const reconciliation = reconcileEvidenceWithCase({
        evidenceId: record.id,
        evidenceName: record.name,
        extraction,
        targetCase: selectedCase,
        allUserCases: cases,
      });

      let metadataPersistedToFirestore = record.metadataPersistedToFirestore;
      let persistedEvidenceId = record.id;

      if (selectedCase && !metadataPersistedToFirestore) {
        const metaRes = await persistCaseEvidenceMetadata({
          caseId: selectedCase.id,
          name: record.name,
          mimeType: record.mimeType,
          sizeBytes: record.sizeBytes,
          fileSha256: sha256Hex || undefined,
          userNote: `${ec.evidence.documentTypes[record.documentCategory]} · ${
            extraction.provider === 'sarvam_live' ? 'Extracted via Sarvam' : 'Demo preview'
          }`,
        });
        if (metaRes.ok) {
          metadataPersistedToFirestore = !isDemoMode;
          if (metaRes.evidenceId) {
            persistedEvidenceId = metaRes.evidenceId;
          }
        } else if (metaRes.diagnostic) {
          setDiagnostic(metaRes.diagnostic);
        }
      }

      const completedRecord: SessionEvidenceRecord = {
        ...startRecord,
        id: persistedEvidenceId,
        sha256Hex,
        ocrJobId: completedOcrJobId,
        extractionDiagnostic: null,
        processingStatus: 'analyzed',
        uploadProgressPercent: 100,
        extraction,
        reconciliation: {
          ...reconciliation,
          evidenceId: persistedEvidenceId,
        },
        metadataPersistedToFirestore,
        binaryCloudSynced: false,
        errorMessage: null,
        retryable: false,
        isSyntheticDemo: isDemoMode && extraction.provider === 'demo_synthetic',
      };

      if (persistedEvidenceId !== record.id) {
        removeSessionEvidence(caseKey, record.id);
        fileBlobCacheRef.current.set(persistedEvidenceId, file);
      }
      upsertSessionEvidence(caseKey, completedRecord);

      if (!selectedCase) {
        addEvidenceFile({
          id: persistedEvidenceId,
          name: completedRecord.name,
          type: completedRecord.fileType,
          sizeLabel: completedRecord.sizeLabel,
          sizeBytes: completedRecord.sizeBytes,
          mimeType: completedRecord.mimeType,
          sha256Hex: sha256Hex || undefined,
          processingStatus: 'analyzed',
          extractionSource:
            extraction.provider === 'sarvam_live' ? 'sarvam_vision_verified' : 'none',
          cloudSynced: false,
          uploadedAt: completedRecord.uploadedAt,
          extractedHint: extraction.merchant.value
            ? `${extraction.merchant.value}${extraction.amount.value ? ` · ${extraction.amount.value}` : ''}`
            : ec.evidence.storageDeviceOnly,
          previewUrl: completedRecord.previewUrl,
          isSyntheticDemo: isDemoMode,
        });
      }
    } catch (err) {
      const isSarvamErr = err instanceof SarvamClientError;
      const message = isSarvamErr
        ? err.message
        : formatConsumerError(err instanceof Error ? err.message : undefined);
      const retryable = isSarvamErr ? err.retryable : true;
      upsertSessionEvidence(caseKey, {
        ...startRecord,
        processingStatus: 'failed',
        uploadProgressPercent: 0,
        errorMessage: message,
        retryable,
        ocrJobId: (isSarvamErr && err.ocrJobId) || record.ocrJobId || null,
        isSyntheticDemo: isDemoMode,
        extractionDiagnostic: {
          operation: isSarvamErr ? err.operation : 'evidence_extract',
          stage: isSarvamErr ? err.stage : 'client_error',
          httpStatus: isSarvamErr ? err.status : null,
          providerCode: isSarvamErr ? err.providerCode : 'UNEXPECTED_ERROR',
          correlationId: isSarvamErr ? err.correlationId : null,
          retryable,
          timestamp: new Date().toISOString(),
        },
      });
    } finally {
      activeAnalysisRef.current.delete(record.id);
      setRetryingEvidenceIds((prev) => {
        const next = { ...prev };
        delete next[record.id];
        return next;
      });
    }
  };

  const ingestFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setStatusNotice(null);
    setDiagnostic(null);

    if (!isDemoMode && authUser?.emailVerified && !processingConsent) {
      setUploadError(
        'Please check the document privacy consent box before uploading files for extraction.'
      );
      return;
    }

    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (file.size === 0 || file.size > MAX_EVIDENCE_BYTES) {
          setUploadError(`${file.name}: ${t.home.fileTooLargeError}`);
          continue;
        }

        if (file.type === 'image/webp') {
          setUploadError(
            `${file.name}: WebP images cannot be read by Sarvam Document AI. Please upload a PNG, JPEG, or PDF file instead.`
          );
          continue;
        }

        if (
          !ALLOWED_EVIDENCE_MIME_TYPES.includes(
            file.type as (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number]
          )
        ) {
          setUploadError(`${file.name}: ${t.home.fileUnsupportedError}`);
          continue;
        }

        const sha256Hex = await computeFileContentDigest(file);
        if (sha256Hex) {
          const existingPool = [
            ...(selectedCase?.evidence ?? []),
            ...sessionRecords,
            ...draft.evidenceFiles,
          ];
          const dup = findDuplicateEvidenceByHash(sha256Hex, existingPool);
          if (dup) {
            setUploadError(`${ec.evidence.duplicateFileWarning} (${dup.name})`);
            continue;
          }
        }

        const isImage = file.type.startsWith('image/');
        const tempId = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        fileBlobCacheRef.current.set(tempId, file);

        const newRecord: SessionEvidenceRecord = {
          id: tempId,
          caseId: selectedCase?.id ?? null,
          name: file.name,
          mimeType: file.type,
          fileType: isImage ? 'image' : 'pdf',
          sizeBytes: file.size,
          sizeLabel: formatBytesLabel(file.size),
          sha256Hex,
          documentCategory,
          uploadedAt: 'Just now',
          previewUrl: isImage ? URL.createObjectURL(file) : undefined,
          metadataPersistedToFirestore: false,
          binaryCloudSynced: false,
          processingStatus: 'uploading',
          uploadProgressPercent: 15,
          errorMessage: null,
          retryable: false,
          extraction: null,
          reconciliation: null,
          userVerified: false,
          isSyntheticDemo: isDemoMode,
        };

        await runAnalysisForRecord(newRecord, file);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleEditExtractedField = (
    record: SessionEvidenceRecord,
    fieldKey: EditableExtractionKey,
    nextValue: string
  ) => {
    if (!record.extraction) return;
    const trimmed = nextValue.trim();
    const updatedField: ExtractedEvidenceField = {
      ...record.extraction[fieldKey],
      value: trimmed || null,
      status: trimmed ? 'extracted' : 'unknown',
      userEdited: true,
    };

    const nextExtraction: StructuredEvidenceExtraction = {
      ...record.extraction,
      [fieldKey]: updatedField,
      ...(fieldKey === 'amount'
        ? { amountPaise: parseInrStringToPaise(trimmed) }
        : {}),
    };

    const nextReconciliation = reconcileEvidenceWithCase({
      evidenceId: record.id,
      evidenceName: record.name,
      extraction: nextExtraction,
      targetCase: selectedCase,
      allUserCases: cases,
    });

    upsertSessionEvidence(caseKey, {
      ...record,
      extraction: nextExtraction,
      reconciliation: nextReconciliation,
      userVerified: true,
    });
  };

  const toggleFieldApproval = (evidenceId: string, field: ReconcilableFactField) => {
    setSelectedFieldsByEvidence((prev) => ({
      ...prev,
      [evidenceId]: {
        ...(prev[evidenceId] ?? ({} as Record<ReconcilableFactField, boolean>)),
        [field]: !prev[evidenceId]?.[field],
      },
    }));
  };

  const handleApplyConfirmedUpdates = async (record: SessionEvidenceRecord) => {
    if (!selectedCase || !record.reconciliation) return;
    const selectedMap = selectedFieldsByEvidence[record.id] ?? {};
    const selectedItems = record.reconciliation.items.filter(
      (item) =>
        selectedMap[item.field] &&
        (item.status === 'newly_discovered' || item.status === 'conflicting') &&
        item.extractedValue
    );

    if (selectedItems.length === 0) return;

    const updates: {
      merchant?: string;
      disputedAmountPaise?: number;
      transactionReference?: string;
      transactionDate?: string;
      paymentMethod?: string;
      invoiceOrOrderNumber?: string;
      refundReference?: string;
      paymentOrRefundStatus?: string;
    } = {};

    for (const item of selectedItems) {
      if (item.field === 'merchant' && item.extractedValue) {
        updates.merchant = item.extractedValue;
      } else if (item.field === 'amountPaise' && item.extractedAmountPaise) {
        updates.disputedAmountPaise = item.extractedAmountPaise;
      } else if (item.field === 'transactionReference' && item.extractedValue) {
        updates.transactionReference = item.extractedValue;
      } else if (item.field === 'transactionDate' && item.extractedValue) {
        updates.transactionDate = item.extractedValue;
      } else if (item.field === 'paymentMethod' && item.extractedValue) {
        updates.paymentMethod = item.extractedValue;
      } else if (item.field === 'invoiceOrOrderNumber' && item.extractedValue) {
        updates.invoiceOrOrderNumber = item.extractedValue;
      } else if (item.field === 'refundReference' && item.extractedValue) {
        updates.refundReference = item.extractedValue;
      } else if (item.field === 'paymentOrRefundStatus' && item.extractedValue) {
        updates.paymentOrRefundStatus = item.extractedValue;
      }
    }

    setApplyingEvidenceId(record.id);
    setUploadError(null);
    setDiagnostic(null);
    setStatusNotice(null);

    const res = await applyEvidenceReconciliationToCase({
      caseId: selectedCase.id,
      userConfirmed: true,
      sourceEvidenceName: record.name,
      updates,
    });

    setApplyingEvidenceId(null);

    if (!res.ok) {
      setUploadError(formatConsumerError(res.error));
      setDiagnostic(res.diagnostic ?? null);
      return;
    }

    setSelectedFieldsByEvidence((prev) => ({
      ...prev,
      [record.id]: {} as Record<ReconcilableFactField, boolean>,
    }));

    if (record.extraction) {
      const refreshedCase: GrievanceCase = {
        ...selectedCase,
        merchant: updates.merchant ?? selectedCase.merchant,
        disputedAmountPaise: updates.disputedAmountPaise ?? selectedCase.disputedAmountPaise,
        disputedAmount: updates.disputedAmountPaise
          ? Math.round(updates.disputedAmountPaise / 100)
          : selectedCase.disputedAmount,
        structuredIntake: selectedCase.structuredIntake
          ? {
              ...selectedCase.structuredIntake,
              merchant: updates.merchant ?? selectedCase.structuredIntake.merchant,
              amountPaise: updates.disputedAmountPaise ?? selectedCase.structuredIntake.amountPaise,
              transactionReference:
                updates.transactionReference ?? selectedCase.structuredIntake.transactionReference,
              relevantDates: {
                ...selectedCase.structuredIntake.relevantDates,
                transactionDate:
                  updates.transactionDate ??
                  selectedCase.structuredIntake.relevantDates.transactionDate,
              },
              confirmedFacts: {
                ...selectedCase.structuredIntake.confirmedFacts,
                ...(updates.merchant ? { merchant: updates.merchant } : {}),
                ...(updates.disputedAmountPaise ? { amountPaise: updates.disputedAmountPaise } : {}),
                ...(updates.transactionReference
                  ? { transactionReference: updates.transactionReference }
                  : {}),
                ...(updates.transactionDate ? { transactionDate: updates.transactionDate } : {}),
                ...(updates.paymentMethod ? { paymentMethod: updates.paymentMethod } : {}),
                ...(updates.paymentOrRefundStatus
                  ? { currentRefundStatus: updates.paymentOrRefundStatus }
                  : {}),
              },
            }
          : undefined,
      };
      const nextReconciliation = reconcileEvidenceWithCase({
        evidenceId: record.id,
        evidenceName: record.name,
        extraction: record.extraction,
        targetCase: refreshedCase,
        allUserCases: cases,
      });
      upsertSessionEvidence(caseKey, {
        ...record,
        reconciliation: nextReconciliation,
        userVerified: true,
      });
    }

    setStatusNotice(ec.evidence.updatesAppliedNotice);
  };

  const handleRemoveEvidence = async (record: SessionEvidenceRecord) => {
    removeSessionEvidence(caseKey, record.id);
    fileBlobCacheRef.current.delete(record.id);
    if (!selectedCase) {
      removeEvidenceFile(record.id);
    } else if (record.metadataPersistedToFirestore) {
      const res = await deleteCaseEvidenceMetadata(selectedCase.id, record.id);
      if (!res.ok && res.error) {
        setUploadError(formatConsumerError(res.error));
      }
    }
  };

  const reviewTargetUrl = selectedCase ? `/app/review?caseId=${selectedCase.id}` : '/app/review';

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="space-y-2">
        <Link
          to={selectedCase ? `/app/cases/${selectedCase.id}` : '/app'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827992] hover:text-[#201C36] dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{selectedCase ? ec.evidence.backToCase : t.nav.backToHome}</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
              {ec.evidence.pageTitle}
            </h1>
            <p className="mt-1 text-sm text-[#5C5470] dark:text-[#B4ABC7] max-w-2xl">
              {ec.evidence.pageSubtitle}
            </p>
          </div>
          <p className="text-xs font-medium text-[#827992] dark:text-[#B4ABC7] shrink-0">
            {isDemoMode ? ec.evidence.demoSyntheticLabel : ec.evidence.liveSarvamLabel} ·{' '}
            {sessionRecords.length} {sessionRecords.length === 1 ? 'document' : 'documents'}
          </p>
        </div>
      </div>

      {/* Case Binding & Document Category Controls */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="evidence-target-case"
              className="block text-xs font-semibold text-[#5C5470] dark:text-[#B4ABC7]"
            >
              {ec.evidence.targetCaseLabel}
            </label>
            <select
              id="evidence-target-case"
              value={selectedCaseId}
              onChange={(e) => handleSelectCase(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#201C36]/12 dark:border-[#C5B5FF]/18 px-3.5 text-sm text-[#171226] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6850C5]/40"
            >
              <option value="">{ec.evidence.standaloneOption}</option>
              {activeCases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.referenceCode} — {c.merchant} ({c.category})
                </option>
              ))}
            </select>
            {!selectedCase && (
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                {ec.evidence.noCaseSelectedHint}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="evidence-doc-category"
              className="block text-xs font-semibold text-[#5C5470] dark:text-[#B4ABC7]"
            >
              {ec.evidence.documentTypeLabel}
            </label>
            <select
              id="evidence-doc-category"
              value={documentCategory}
              onChange={(e) => setDocumentCategory(e.target.value as EvidenceDocumentCategory)}
              className="w-full min-h-[44px] rounded-xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#201C36]/12 dark:border-[#C5B5FF]/18 px-3.5 text-sm text-[#171226] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6850C5]/40"
            >
              {EVIDENCE_DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {ec.evidence.documentTypes[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!selectedCase && (
          <div className="pt-3 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#827992] dark:text-[#B4ABC7]">
                {t.evidence.categoryLabel}
              </span>
              <div
                role="radiogroup"
                aria-label={t.evidence.categoryLabel}
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              >
                {CASE_CATEGORIES.map((category) => {
                  const selected = draft.category === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setDraft((prev) => ({ ...prev, category }))}
                      className={cn(
                        'min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer text-center',
                        selected
                          ? 'bg-[#ECE7FF] dark:bg-[#6850C5]/30 border-[#6850C5] dark:border-[#C5B5FF] text-[#4B369E] dark:text-[#C5B5FF]'
                          : 'bg-[#F4F5F9]/70 dark:bg-[#171226]/70 border-[#201C36]/10 dark:border-[#C5B5FF]/14 text-[#5C5470] dark:text-[#B4ABC7] hover:border-[#6850C5]/40'
                      )}
                    >
                      {t.intake.categoryLabels[category]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="issue-summary-edit"
                className="block text-xs font-medium text-[#827992] dark:text-[#B4ABC7]"
              >
                {t.evidence.descriptionLabel}
              </label>
              <textarea
                id="issue-summary-edit"
                rows={2}
                value={draft.issueText}
                onChange={(e) => setDraft((prev) => ({ ...prev, issueText: e.target.value }))}
                placeholder={t.evidence.descriptionPlaceholder}
                className="w-full bg-transparent text-sm leading-relaxed text-[#201C36] dark:text-[#F4F5F9] placeholder:text-[#827992]/75 focus:outline-none resize-none"
              />
            </div>
          </div>
        )}
      </section>

      {/* Explicit Consent Gate */}
      <label className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/10 dark:border-[#C5B5FF]/16 p-5 flex items-start gap-3 cursor-pointer">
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
          <span className="font-semibold">{ec.evidence.consentTitle}:</span>{' '}
          {ec.evidence.consentBody}
        </span>
      </label>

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
          {uploading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <FileSearch className="w-5 h-5" />
          )}
        </div>

        <h2 className="mt-4 text-base font-semibold text-[#171226] dark:text-white">
          {t.evidence.dropTitle}
        </h2>
        <p className="mt-1 text-sm text-[#5C5470] dark:text-[#B4ABC7] max-w-md mx-auto">
          {t.evidence.dropSubtitle}
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf,image/jpeg,image/png"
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
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full sm:w-auto"
          >
            <Upload className="w-4 h-4" />
            <span>{uploading ? ec.evidence.analyzingLabel : ec.evidence.analyzeButton}</span>
          </Button>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png"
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
            disabled={uploading}
            onClick={() => cameraInputRef.current?.click()}
            className="w-full sm:w-auto"
          >
            <Camera className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
            <span>{t.evidence.takePhoto}</span>
          </Button>
        </div>

        {uploadError && (
          <p role="alert" className="mt-4 text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
            {uploadError}
          </p>
        )}

        {statusNotice && (
          <p role="status" className="mt-4 text-xs font-medium text-[#27866A] dark:text-[#5AD0AB]">
            {statusNotice}
          </p>
        )}
      </div>

      <DevFirestoreDiagnosticPanel
        diagnostic={diagnostic}
        title="Dev Diagnostics — Evidence Persistence (Sanitized)"
      />

      {/* Previously Saved Case Evidence Metadata */}
      {selectedCase && selectedCase.evidence.length > 0 && (
        <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
              Saved Evidence Metadata ({selectedCase.evidence.length})
            </h2>
            <span className="text-xs text-[#827992] dark:text-[#B4ABC7]">
              {ec.evidence.storageMetadataCloud}
            </span>
          </div>
          <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
            {selectedCase.evidence.map((ev) => (
              <div
                key={ev.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#201C36] dark:text-[#E5DEF5] truncate">
                    {ev.name}
                  </p>
                  <p className="text-[#827992] dark:text-[#B4ABC7]">
                    {ev.sizeLabel} · {ev.uploadedAt} · {ev.extractedHint}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Analyzed Evidence & Side-by-Side Reconciliation Cards */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">
            {t.evidence.attachedTitle} ({sessionRecords.length})
          </h2>
          <span className="text-xs text-[#827992] dark:text-[#B4ABC7]">
            {ec.evidence.storageDeviceOnly}
          </span>
        </div>

        {sessionRecords.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-8 text-center">
            <p className="text-sm text-[#827992] dark:text-[#B4ABC7]">{t.evidence.emptyText}</p>
          </div>
        ) : (
          sessionRecords.map((record) => {
            const selectedMap = selectedFieldsByEvidence[record.id] ?? {};
            const selectedUpdateCount = record.reconciliation
              ? record.reconciliation.items.filter(
                  (item) =>
                    selectedMap[item.field] &&
                    (item.status === 'newly_discovered' || item.status === 'conflicting') &&
                    item.extractedValue
                ).length
              : 0;
            const rawOcrOpen = Boolean(expandedOcrByEvidence[record.id]);
            const cachedFile = fileBlobCacheRef.current.get(record.id);

            return (
              <article
                key={record.id}
                className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/10 dark:border-[#C5B5FF]/16 p-5 sm:p-6 space-y-6 shadow-[0_4px_20px_rgba(23,18,38,0.03)]"
              >
                {/* Evidence Header */}
                <div className="flex items-start gap-4">
                  {record.previewUrl ? (
                    <img
                      src={record.previewUrl}
                      alt={record.name}
                      className="w-16 h-16 rounded-2xl object-cover border border-[#201C36]/10 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-[#F4F5F9] dark:bg-[#292045] flex flex-col items-center justify-center text-[#6850C5] dark:text-[#C5B5FF] shrink-0">
                      {record.fileType === 'image' ? (
                        <ImageIcon className="w-6 h-6" />
                      ) : (
                        <FileText className="w-6 h-6" />
                      )}
                      <span className="text-[10px] font-semibold uppercase mt-0.5">
                        {record.fileType}
                      </span>
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#171226] dark:text-white truncate">
                        {record.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => void handleRemoveEvidence(record)}
                        aria-label={`${ec.evidence.removeEvidence}: ${record.name}`}
                        className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 rounded-xl flex items-center justify-center text-[#827992] hover:text-[#C43B4B] hover:bg-[#FCECEF] dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs text-[#827992] dark:text-[#B4ABC7] tabular-nums">
                      {ec.evidence.documentTypes[record.documentCategory]} · {record.sizeLabel} ·{' '}
                      {isDemoMode || record.extraction?.provider === 'demo_synthetic'
                        ? ec.evidence.demoSyntheticLabel
                        : record.extraction?.provider === 'sarvam_live'
                          ? ec.evidence.liveSarvamLabel
                          : record.processingStatus === 'failed'
                            ? 'Live Sarvam AI · Extraction failed'
                            : 'Live Sarvam AI · Analyzing'}
                    </p>
                    <p className="text-xs text-[#5C5470] dark:text-[#C5B5FF]">
                      File storage:{' '}
                      {record.metadataPersistedToFirestore
                        ? ec.evidence.storageMetadataCloud
                        : ec.evidence.storageDeviceOnly}
                    </p>
                  </div>
                </div>

                {/* Extracting State */}
                {(record.processingStatus === 'extracting' ||
                  record.processingStatus === 'uploading') && (
                  <div className="flex items-center gap-2.5 text-sm text-[#6850C5] dark:text-[#C5B5FF] py-3">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{ec.evidence.analyzingLabel}</span>
                  </div>
                )}

                {/* Failed State with Safe Retry + Sanitized Dev-Only Diagnostics */}
                {record.processingStatus === 'failed' && (
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-[#FCECEF]/70 dark:bg-[#3A1B25]/60 border border-[#C43B4B]/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs sm:text-sm text-[#9B2233] dark:text-[#FF9AA6]">
                        {record.errorMessage || 'Document analysis failed. Please try again.'}
                      </p>
                      {cachedFile && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={Boolean(retryingEvidenceIds[record.id])}
                          onClick={() => void runAnalysisForRecord(record, cachedFile)}
                        >
                          <RefreshCw
                            className={cn(
                              'w-3.5 h-3.5',
                              retryingEvidenceIds[record.id] && 'animate-spin'
                            )}
                          />
                          <span>{ec.evidence.retryAnalysis}</span>
                        </Button>
                      )}
                    </div>

                    {import.meta.env.DEV && record.extractionDiagnostic && (
                      <div
                        data-testid="dev-evidence-extraction-diagnostic"
                        className="rounded-2xl bg-[#F4F5F9] dark:bg-[#19132B] border border-[#201C36]/12 dark:border-[#C5B5FF]/18 p-3.5 text-[11px] font-mono text-[#2F2A44] dark:text-[#D5CEE8] space-y-1"
                      >
                        <p className="font-sans font-semibold text-xs text-[#6850C5] dark:text-[#C5B5FF]">
                          Dev Diagnostics — Evidence Extraction (Sanitized)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
                          <span>operation: {record.extractionDiagnostic.operation}</span>
                          <span>stage: {record.extractionDiagnostic.stage}</span>
                          <span>
                            httpStatus: {record.extractionDiagnostic.httpStatus ?? 'none'}
                          </span>
                          <span>providerCode: {record.extractionDiagnostic.providerCode}</span>
                          <span>
                            correlationId: {record.extractionDiagnostic.correlationId ?? 'none'}
                          </span>
                          <span>
                            retryable: {record.extractionDiagnostic.retryable ? 'yes' : 'no'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Extracted Fields & Reconciliation */}
                {record.extraction && (
                  <div className="space-y-6">
                    {record.extraction.redactedSensitivePatterns.length > 0 && (
                      <div className="flex items-start gap-2.5 text-xs text-[#27866A] dark:text-[#5AD0AB]">
                        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{ec.evidence.piiRedactionNotice}</span>
                      </div>
                    )}

                    {/* Post-Extraction Duplicate Transaction Alert */}
                    {record.reconciliation?.duplicateTransactionAlert.detected && (
                      <div
                        role="alert"
                        className="rounded-2xl bg-[#FFF6E9] dark:bg-[#312413] border border-[#B46917]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <AlertTriangle className="w-5 h-5 text-[#B46917] dark:text-[#F4B860] shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-[#6E3E09] dark:text-[#FAD496]">
                              {ec.evidence.duplicateAlertTitle}
                            </p>
                            <p className="text-xs leading-relaxed text-[#7A4910] dark:text-[#EED2A3]">
                              {record.reconciliation.duplicateTransactionAlert.explanation}
                            </p>
                          </div>
                        </div>
                        {record.reconciliation.duplicateTransactionAlert.matchedCaseId && (
                          <Link
                            to={`/app/cases/${record.reconciliation.duplicateTransactionAlert.matchedCaseId}`}
                            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                          >
                            <span>{ec.evidence.openMatchedCase}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    )}

                    {/* Editable Extracted Fields */}
                    <div className="space-y-3">
                      <div>
                        <h4 className="text-sm font-semibold text-[#171226] dark:text-white">
                          {ec.evidence.extractedFieldsTitle}
                        </h4>
                        <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                          {ec.evidence.extractedFieldsHint}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {EDITABLE_FIELD_ORDER.map(({ key, label }) => {
                          const fieldObj = record.extraction![key];
                          return (
                            <div key={key} className="space-y-1">
                              <label
                                htmlFor={`ev-${record.id}-${key}`}
                                className="block text-[11px] font-medium text-[#6C637E] dark:text-[#B4ABC7]"
                              >
                                {label}
                                {fieldObj.status === 'uncertain' ? ' (verify)' : ''}
                              </label>
                              <Input
                                id={`ev-${record.id}-${key}`}
                                value={fieldObj.value ?? ''}
                                placeholder="Not found in document"
                                onChange={(e) =>
                                  handleEditExtractedField(record, key, e.target.value)
                                }
                                className="text-xs h-10"
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Collapsible Raw Sanitized OCR Text */}
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOcrByEvidence((prev) => ({
                              ...prev,
                              [record.id]: !prev[record.id],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline cursor-pointer"
                        >
                          {rawOcrOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {rawOcrOpen
                              ? ec.evidence.rawOcrToggleHide
                              : ec.evidence.rawOcrToggleShow}
                          </span>
                        </button>

                        {rawOcrOpen && (
                          <pre className="mt-2 rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] p-4 text-xs text-[#201C36] dark:text-[#D5CCE8] whitespace-pre-wrap font-mono overflow-x-auto max-h-56 overflow-y-auto">
                            {record.extraction.rawExtractedText || 'No readable text extracted.'}
                          </pre>
                        )}
                      </div>
                    </div>

                    {/* Side-by-Side Fact Reconciliation Table */}
                    {record.reconciliation && (
                      <div className="pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-semibold text-[#171226] dark:text-white">
                              {ec.evidence.reconciliationTitle}
                            </h4>
                            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                              {ec.evidence.reconciliationSubtitle}
                            </p>
                          </div>
                          <p className="text-xs text-[#827992] dark:text-[#B4ABC7] tabular-nums">
                            {record.reconciliation.matchingCount} matching ·{' '}
                            {record.reconciliation.newlyDiscoveredCount} new ·{' '}
                            {record.reconciliation.conflictingCount} conflicting
                          </p>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-[#201C36]/10 dark:border-[#C5B5FF]/14 text-[#827992] dark:text-[#B4ABC7]">
                                <th className="py-2 pr-3 font-medium">Field</th>
                                <th className="py-2 px-3 font-medium">
                                  {ec.evidence.confirmedValueCol}
                                </th>
                                <th className="py-2 px-3 font-medium">
                                  {ec.evidence.extractedValueCol}
                                </th>
                                <th className="py-2 px-3 font-medium">{ec.evidence.statusCol}</th>
                                {selectedCase && (
                                  <th className="py-2 pl-3 font-medium text-right">
                                    {ec.evidence.selectUpdateLabel}
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#201C36]/6 dark:divide-[#C5B5FF]/10">
                              {record.reconciliation.items.map((item) => {
                                const canApply =
                                  Boolean(selectedCase) &&
                                  Boolean(item.extractedValue) &&
                                  (item.status === 'newly_discovered' ||
                                    item.status === 'conflicting');

                                return (
                                  <tr key={item.field} className="align-top">
                                    <td className="py-3 pr-3 font-medium text-[#171226] dark:text-white whitespace-nowrap">
                                      {item.label}
                                    </td>
                                    <td className="py-3 px-3 text-[#5C5470] dark:text-[#B4ABC7]">
                                      {item.currentConfirmedValue || '—'}
                                    </td>
                                    <td className="py-3 px-3 font-medium text-[#171226] dark:text-[#E5DEF5]">
                                      {item.extractedValue || '—'}
                                    </td>
                                    <td className="py-3 px-3">
                                      <span
                                        className={cn(
                                          'font-semibold whitespace-nowrap',
                                          reconciliationStatusTone(item.status)
                                        )}
                                      >
                                        {ec.evidence.statuses[item.status]}
                                      </span>
                                      <p className="mt-0.5 text-[11px] text-[#827992] dark:text-[#B4ABC7] leading-snug max-w-xs">
                                        {item.explanation}
                                      </p>
                                    </td>
                                    {selectedCase && (
                                      <td className="py-3 pl-3 text-right">
                                        {canApply ? (
                                          <label className="inline-flex items-center justify-end gap-2 cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={Boolean(selectedMap[item.field])}
                                              onChange={() =>
                                                toggleFieldApproval(record.id, item.field)
                                              }
                                              className="h-4 w-4 accent-[#6850C5] cursor-pointer"
                                            />
                                            <span className="sr-only">
                                              Approve update for {item.label}
                                            </span>
                                          </label>
                                        ) : (
                                          <span className="text-[#827992]/60">—</span>
                                        )}
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {selectedCase && (
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                              Resolve never overwrites confirmed case facts unless you check the
                              boxes above and click apply.
                            </p>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={
                                selectedUpdateCount === 0 || applyingEvidenceId === record.id
                              }
                              onClick={() => void handleApplyConfirmedUpdates(record)}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>
                                {applyingEvidenceId === record.id
                                  ? ec.evidence.applyingUpdates
                                  : `${ec.evidence.applyUpdatesBtn} (${selectedUpdateCount})`}
                              </span>
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Privacy Guidance */}
      <section className="rounded-2xl bg-[#ECE7FF]/45 dark:bg-[#201936] border border-[#6850C5]/18 dark:border-[#C5B5FF]/16 p-5 flex flex-col sm:flex-row items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#292045] text-[#27866A] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1 flex-1">
          <h3 className="text-sm font-semibold text-[#171226] dark:text-white">
            {t.evidence.privacyTitle}
          </h3>
          <p className="text-xs sm:text-sm leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
            {t.evidence.privacyBody}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#27866A] shrink-0">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.evidence.consentTitle}</span>
        </span>
      </section>

      {/* Bottom Action Bar */}
      <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-2">
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() =>
            navigate(selectedCase ? `/app/cases/${selectedCase.id}` : '/app/voice')
          }
          className="w-full sm:w-auto"
        >
          {selectedCase ? ec.evidence.backToCase : t.evidence.backToVoice}
        </Button>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => navigate(reviewTargetUrl)}
          className="w-full sm:w-auto"
        >
          <span>{ec.evidence.continueToDraft}</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};
