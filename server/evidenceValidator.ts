import crypto from 'node:crypto';
import multer from 'multer';

export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_EVIDENCE_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedEvidenceMime = (typeof ALLOWED_EVIDENCE_MIMES)[number];

/**
 * In-memory transient multer upload middleware.
 * Original documents are NEVER persisted to server disk.
 */
export const transientEvidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EVIDENCE_BYTES,
    files: 1,
    fields: 10,
  },
});

/**
 * Inspects binary file header magic bytes to verify genuine file format.
 */
export function detectEvidenceSignature(buffer: Buffer): AllowedEvidenceMime | null {
  if (!buffer || buffer.length < 3) return null;

  // PDF: "%PDF-" (25 50 44 46 2D)
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export interface TransientValidationInput {
  buffer: Buffer;
  declaredMimeType: string;
  originalName: string;
  consentToSarvamTransmission: boolean;
}

export interface TransientValidationSuccess {
  ok: true;
  metadata: {
    sanitizedName: string;
    fileType: 'pdf' | 'image';
    mimeType: AllowedEvidenceMime;
    sizeBytes: number;
    fileSha256: string;
    processingStatus: 'pending';
    extractionSource: 'none';
    cloudSynced: false;
    sarvamTransmitted: false;
    retentionNotice: string;
  };
}

export interface TransientValidationFailure {
  ok: false;
  statusCode: number;
  error: string;
  message: string;
}

export function validateTransientEvidence(
  input: TransientValidationInput
): TransientValidationSuccess | TransientValidationFailure {
  if (!input.consentToSarvamTransmission) {
    return {
      ok: false,
      statusCode: 400,
      error: 'CONSENT_REQUIRED',
      message:
        'Explicit user consent is required before transmitting documents for transient processing.',
    };
  }

  if (!input.buffer || input.buffer.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error: 'EMPTY_FILE',
      message: 'Uploaded evidence file is empty.',
    };
  }

  if (input.buffer.length > MAX_EVIDENCE_BYTES) {
    return {
      ok: false,
      statusCode: 413,
      error: 'FILE_TOO_LARGE',
      message: 'Evidence file exceeds the 5 MB maximum size limit.',
    };
  }

  const normalizedMime = input.declaredMimeType.trim().toLowerCase();
  if (!(ALLOWED_EVIDENCE_MIMES as readonly string[]).includes(normalizedMime)) {
    return {
      ok: false,
      statusCode: 415,
      error: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Only PDF, JPEG, PNG, and WebP files are accepted.',
    };
  }

  const detectedMime = detectEvidenceSignature(input.buffer);
  if (!detectedMime || detectedMime !== normalizedMime) {
    return {
      ok: false,
      statusCode: 415,
      error: 'FILE_SIGNATURE_MISMATCH',
      message: 'File binary signature does not match the declared PDF/image format.',
    };
  }

  const sanitizedName =
    input.originalName.replace(/[^a-zA-Z0-9._\-\s]/g, '_').trim().slice(0, 200) ||
    'evidence_document';

  const fileSha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');

  return {
    ok: true,
    metadata: {
      sanitizedName,
      fileType: detectedMime === 'application/pdf' ? 'pdf' : 'image',
      mimeType: detectedMime,
      sizeBytes: input.buffer.length,
      fileSha256,
      processingStatus: 'pending',
      extractionSource: 'none',
      cloudSynced: false,
      sarvamTransmitted: false,
      retentionNotice:
        'Original document is not persisted on the server or synced to cloud storage. In Phase 2A, Sarvam AI transmission is not yet invoked; when enabled in Phase 2B, server-side deletion cannot guarantee deletion from an external AI provider.',
    },
  };
}
