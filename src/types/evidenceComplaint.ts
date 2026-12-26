/**
 * Resolve — Phase 3B Shared Domain Types
 * Evidence Processing, Fact Reconciliation, and Structured Complaint Drafting
 *
 * Pure TypeScript (no browser-only globals) so it can be shared safely between
 * frontend React components, reconciliation logic, Firestore repository, and
 * server-side Sarvam API handlers.
 */

import type { AppLanguage } from '../i18n/languages.ts';
import type { GrievanceCategory } from './grievanceIntake.ts';

export type EvidenceDocumentCategory =
  | 'payment_screenshot'
  | 'transaction_receipt'
  | 'invoice'
  | 'refund_confirmation'
  | 'merchant_correspondence'
  | 'other';

export const EVIDENCE_DOCUMENT_CATEGORIES: readonly EvidenceDocumentCategory[] = [
  'payment_screenshot',
  'transaction_receipt',
  'invoice',
  'refund_confirmation',
  'merchant_correspondence',
  'other',
] as const;

export type EvidenceFieldStatus = 'extracted' | 'uncertain' | 'unknown';

export interface ExtractedEvidenceField {
  /** Normalized extracted value, or null when UNKNOWN/absent/unreadable. */
  value: string | null;
  /** Whether the field was clearly grounded in OCR text, uncertain/ambiguous, or UNKNOWN. */
  status: EvidenceFieldStatus;
  /** Optional page/line or document reference (e.g. "Page 1" or "Document OCR"). */
  sourceRef: string | null;
  /** Short verbatim excerpt from OCR supporting this field (redacted for PII). */
  rawSnippet: string | null;
  /** True when the user manually edited or verified this extracted value in the UI. */
  userEdited?: boolean;
}

export type StructuredEvidenceFieldKey =
  | 'merchant'
  | 'amount'
  | 'transactionDate'
  | 'transactionReference'
  | 'paymentMethod'
  | 'invoiceOrOrderNumber'
  | 'refundReference'
  | 'paymentOrRefundStatus';

export interface StructuredEvidenceExtraction {
  merchant: ExtractedEvidenceField;
  amount: ExtractedEvidenceField;
  /** Exact integer paise when amount is numeric INR, else null. */
  amountPaise: number | null;
  /** Detected currency code (typically 'INR'), or null if unknown. */
  currency: string | null;
  transactionDate: ExtractedEvidenceField;
  transactionReference: ExtractedEvidenceField;
  paymentMethod: ExtractedEvidenceField;
  invoiceOrOrderNumber: ExtractedEvidenceField;
  refundReference: ExtractedEvidenceField;
  paymentOrRefundStatus: ExtractedEvidenceField;
  /** Relevant factual statements quoted/summarized directly from the document. */
  supportingStatements: string[];
  /** Original sanitized OCR text preserved separately from structured normalized fields. */
  rawExtractedText: string;
  /** Names of sensitive patterns redacted from OCR text (e.g., card_number, aadhaar, pan). */
  redactedSensitivePatterns: string[];
  /** Language locale used for OCR processing. */
  documentLanguage: string;
  /** Explicit execution provenance — never label mocked/demo results as live Sarvam. */
  provider: 'sarvam_live' | 'demo_synthetic';
  ocrModel: string;
  extractionModel: string;
  jobState: string;
  extractedAt: string;
  /** Optional honesty note if OCR returned sparse text or partial extraction. */
  extractionNotes: string[];
}

export type ReconciliationStatus =
  | 'matching'
  | 'conflicting'
  | 'newly_discovered'
  | 'missing'
  | 'unable_to_verify';

export type ReconcilableFactField =
  | 'merchant'
  | 'amountPaise'
  | 'transactionDate'
  | 'transactionReference'
  | 'paymentMethod'
  | 'invoiceOrOrderNumber'
  | 'refundReference'
  | 'paymentOrRefundStatus';

export interface FieldReconciliationItem {
  field: ReconcilableFactField;
  label: string;
  currentConfirmedValue: string | null;
  extractedValue: string | null;
  /** Exact integer paise when field === 'amountPaise' and extracted value is parseable. */
  extractedAmountPaise?: number | null;
  status: ReconciliationStatus;
  uncertain: boolean;
  sourceEvidenceId: string;
  sourceEvidenceName: string;
  sourceRef: string | null;
  /** Explains why the field was classified as matching/conflicting/newly_discovered/etc. */
  explanation: string;
}

export interface PostExtractionDuplicateAlert {
  detected: boolean;
  classification: 'EXACT_DUPLICATE' | 'POTENTIAL_DUPLICATE' | 'UNIQUE';
  matchedCaseId: string | null;
  matchedReferenceCode: string | null;
  matchedMerchant: string | null;
  extractedReference: string | null;
  explanation: string;
}

export interface EvidenceReconciliationReport {
  evidenceId: string;
  evidenceName: string;
  items: FieldReconciliationItem[];
  matchingCount: number;
  conflictingCount: number;
  newlyDiscoveredCount: number;
  missingCount: number;
  unableToVerifyCount: number;
  duplicateTransactionAlert: PostExtractionDuplicateAlert;
  /** Explicit reminder that no user-confirmed case field has been overwritten automatically. */
  requiresExplicitUserConfirmation: true;
}

export interface EvidenceExtractionDiagnostic {
  operation: string;
  stage: string;
  httpStatus: number | null;
  providerCode: string;
  correlationId: string | null;
  retryable: boolean;
  timestamp: string;
}

export interface SessionEvidenceRecord {
  id: string;
  caseId: string | null;
  name: string;
  mimeType: string;
  fileType: 'pdf' | 'image';
  sizeBytes: number;
  sizeLabel: string;
  sha256Hex: string;
  documentCategory: EvidenceDocumentCategory;
  uploadedAt: string;
  /** Local browser object URL for preview only (transient, never uploaded to public storage). */
  previewUrl?: string;
  /** Metadata persistence status in Cloud Firestore (/cases/{id}/evidence/{evId}). */
  metadataPersistedToFirestore: boolean;
  /** Explicit honesty flag: false until Firebase Storage is provisioned and rules deployed. */
  binaryCloudSynced: false;
  processingStatus: 'idle' | 'uploading' | 'extracting' | 'analyzed' | 'failed';
  uploadProgressPercent: number;
  errorMessage: string | null;
  retryable: boolean;
  /** Optional Sarvam OCR job ID for safe idempotent resume on retry (never exposed cross-user). */
  ocrJobId?: string | null;
  /** Sanitized dev-only diagnostic metadata on failed extraction (zero secrets/tokens/URLs/doc text). */
  extractionDiagnostic?: EvidenceExtractionDiagnostic | null;
  extraction: StructuredEvidenceExtraction | null;
  reconciliation: EvidenceReconciliationReport | null;
  /** Whether the user has explicitly reviewed/applied facts from this evidence document. */
  userVerified: boolean;
  lockedByApprovalId?: string | null;
  isSyntheticDemo?: boolean;
}

export type ComplaintDraftKind = 'initial' | 'follow_up' | 'escalation';
export type ComplaintDraftStatus = 'draft' | 'approved' | 'exported';

export interface ComplaintFactProvenance {
  consumerReported: string[];
  documentExtracted: string[];
  independentlyVerified: string[];
}

export interface StructuredComplaintSections {
  incidentSummary: string;
  transactionDetails: string;
  chronologicalFacts: string[];
  evidenceReferences: string[];
  requestedResolution: string;
  closing: string;
}

export interface ComplaintDraftVersion {
  id: string; // deterministic 'v1'..'v100'
  caseId: string;
  version: number;
  draftKind: ComplaintDraftKind;
  status: ComplaintDraftStatus;
  language: AppLanguage;
  recipient: string;
  recipientRequiresVerification: boolean;
  subject: string;
  body: string;
  sections?: StructuredComplaintSections;
  factProvenance?: ComplaintFactProvenance;
  missingInformation?: string[];
  attachmentIds: string[];
  generatedBy: 'sarvam_live' | 'demo_synthetic' | 'user_manual';
  model?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string | null;
  approvalStatement?: string | null;
}

export interface ComplaintApprovalRecord {
  id: string; // deterministic 'v1'..'v100'
  caseId: string;
  complaintId: string;
  complaintVersion: number;
  draftKind: ComplaintDraftKind;
  recipient: string;
  subject: string;
  body: string;
  attachmentIds: string[];
  approvalStatement: string;
  proofScope: 'user_client_approval';
  approvedAt: string;
}

export interface GenerateComplaintRequestPayload {
  caseId: string;
  category: GrievanceCategory;
  language: AppLanguage;
  draftKind: ComplaintDraftKind;
  complainantName: string;
  merchant: string;
  disputedAmountPaise: number;
  authority?: string;
  summary: string;
  confirmedFacts: Record<string, string | number | boolean | null>;
  reviewedEvidence: Array<{
    id: string;
    name: string;
    documentCategory?: EvidenceDocumentCategory;
    extractedSummary: Record<string, string | null>;
    supportingStatements: string[];
    userVerified: boolean;
  }>;
  missingInformation?: string[];
}

export interface GenerateComplaintResponsePayload {
  recipient: string;
  recipientRequiresVerification: boolean;
  subject: string;
  body: string;
  sections: StructuredComplaintSections;
  factProvenance: ComplaintFactProvenance;
  missingInformation: string[];
  safeguardNotices: string[];
  language: AppLanguage;
  provider: 'sarvam_live' | 'demo_synthetic';
  model: string;
  latencyMs: number;
  translationApplied: boolean;
  translationDisclosure: string | null;
}

export interface TranslateComplaintResponsePayload {
  subject: string;
  body: string;
  recipient: string;
  sourceLanguage: AppLanguage;
  targetLanguage: AppLanguage;
  preservedTokensCount: number;
  provider: 'sarvam_live';
  model: string;
  latencyMs: number;
  disclosure: string | null;
}
