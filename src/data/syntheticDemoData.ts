import type { PersistedIntakeSummary } from '@/src/types/grievanceIntake';

export type CaseStatus = 'Action Needed' | 'In Progress' | 'Escalated' | 'Resolved' | 'Archived';

export interface TimelineEntry {
  id: string;
  date: string;
  title: string;
  actor: 'You' | 'Resolve' | 'Merchant' | 'Authority';
  detail: string;
  rawActor?: string;
  verificationLevel?: string;
}

export interface EvidenceItem {
  id: string;
  name: string;
  type: 'pdf' | 'image' | 'sms';
  sizeLabel: string;
  uploadedAt: string;
  extractedHint: string;
  previewUrl?: string;
  isSyntheticDemo?: boolean;
  processingStatus?: 'pending' | 'analyzed' | 'failed';
  extractionSource?: 'none' | 'sarvam_vision_verified' | 'manual_user_note';
  cloudSynced?: boolean;
  sizeBytes?: number;
  mimeType?: string;
  sha256Hex?: string;
  lockedByApprovalId?: string | null;
  userNote?: string;
}

export interface GrievanceCase {
  id: string;
  referenceCode: string;
  merchant: string;
  category: 'Failed Payment' | 'Delayed Refund' | 'Incorrect Billing' | 'Consumer Dispute';
  title: string;
  disputedAmount: number;
  disputedAmountPaise?: number;
  status: CaseStatus;
  lifecycleStage?: string;
  latestComplaintVersion?: number;
  latestApprovedVersion?: number | null;
  latestApprovalId?: string | null;
  archivedAt?: string | null;
  archiveReason?: 'duplicate_draft' | null;
  duplicateOfCaseId?: string | null;
  createdAt: string;
  updatedAt: string;
  nextDeadline: string;
  summary: string;
  authority: string;
  evidence: EvidenceItem[];
  timeline: TimelineEntry[];
  structuredIntake?: PersistedIntakeSummary | null;
  isSyntheticDemo: boolean;
}

export interface NotificationItem {
  id: string;
  caseId: string;
  caseRef: string;
  title: string;
  detail: string;
  timestamp: string;
  kind: 'Update' | 'Deadline' | 'Action';
  unread: boolean;
}

export interface InvestigationFinding {
  id: string;
  title: string;
  detail: string;
  sourceRef: string;
  confidenceLabel: string;
}

export interface MissingInfoItem {
  id: string;
  label: string;
  whyNeeded: string;
  provided: boolean;
}

export const SYNTHETIC_CASES: GrievanceCase[] = [
  {
    id: 'case-101',
    referenceCode: 'RS-2026-4819',
    merchant: 'AeroLink Domestic Airways',
    category: 'Delayed Refund',
    title: 'Cancelled Bengaluru–Chennai flight refund overdue by 16 days',
    disputedAmount: 14850,
    status: 'Action Needed',
    createdAt: '08 Dec 2026',
    updatedAt: '2 hours ago',
    nextDeadline: '28 Dec 2026 · DGCA 7-day window exceeded',
    summary:
      'Flight AL-412 cancelled by airline on 01 Dec 2026. Refund credit confirmation issued, yet ₹14,850 has not posted to source bank account after 23 days.',
    authority: 'AeroLink Nodal Grievance Officer & AirSewa Portal',
    evidence: [
      {
        id: 'ev-1',
        name: 'AeroLink_Cancellation_PNR_AL8942.pdf',
        type: 'pdf',
        sizeLabel: '412 KB',
        uploadedAt: '08 Dec 2026',
        extractedHint: 'PNR AL8942 · Fare ₹14,850 · Airline-initiated cancellation',
        isSyntheticDemo: true,
      },
      {
        id: 'ev-2',
        name: 'Bank_Statement_Dec2026_Excerpt.png',
        type: 'image',
        sizeLabel: '628 KB',
        uploadedAt: '08 Dec 2026',
        extractedHint: 'Original debit ₹14,850 on 19 Nov 2026 · No credit entry found',
        isSyntheticDemo: true,
      },
    ],
    timeline: [
      {
        id: 'tl-1',
        date: '08 Dec 2026 · 10:14 AM',
        title: 'Voice case intake & evidence structured',
        actor: 'Resolve',
        detail:
          'Extracted PNR AL8942, original card debit date (19 Nov 2026), and cancellation notice timestamp.',
      },
      {
        id: 'tl-2',
        date: '09 Dec 2026 · 11:30 AM',
        title: 'Grievance draft approved by user (Demo)',
        actor: 'You',
        detail:
          'Reviewed refund demand referencing DGCA Civil Aviation Requirements Section 3, Series M, Part II.',
      },
      {
        id: 'tl-3',
        date: '16 Dec 2026 · 04:05 PM',
        title: 'Airline support replied with generic ticket hold',
        actor: 'Merchant',
        detail:
          'Support email #88219 stated "refund is under accounts verification" without an ARN or settlement date.',
      },
      {
        id: 'tl-4',
        date: 'Today · 09:20 AM',
        title: 'Escalation follow-up ready for review',
        actor: 'Resolve',
        detail:
          '15 days elapsed since first formal notice. Prepared Nodal Officer escalation requesting Acquirer Reference Number (ARN).',
      },
    ],
    isSyntheticDemo: true,
  },
  {
    id: 'case-102',
    referenceCode: 'RS-2026-4792',
    merchant: 'MetroMart Express UPI',
    category: 'Failed Payment',
    title: 'UPI debit succeeded but checkout timed out without reversal',
    disputedAmount: 4250,
    status: 'In Progress',
    createdAt: '14 Dec 2026',
    updatedAt: 'Yesterday',
    nextDeadline: '26 Dec 2026 · RBI T+5 auto-reversal SLA',
    summary:
      '₹4,250 debited via UPI (UTR 634819204511) during grocery checkout. Merchant app showed payment failed and bank reversal is overdue past T+5 days.',
    authority: 'Issuing Bank UPI Nodal Desk & NPCI Dispute Cell',
    evidence: [
      {
        id: 'ev-3',
        name: 'UPI_Receipt_UTR_634819204511.png',
        type: 'image',
        sizeLabel: '310 KB',
        uploadedAt: '14 Dec 2026',
        extractedHint: 'UTR 634819204511 · ₹4,250 · Status: Debited',
        isSyntheticDemo: true,
      },
    ],
    timeline: [
      {
        id: 'tl-21',
        date: '14 Dec 2026 · 06:42 PM',
        title: 'UPI failure logged with UTR reference',
        actor: 'You',
        detail: 'Uploaded UPI app transaction receipt and merchant timeout screenshot.',
      },
      {
        id: 'tl-22',
        date: '19 Dec 2026 · 09:00 AM',
        title: 'RBI T+5 penalty eligibility flagged',
        actor: 'Resolve',
        detail:
          'RBI circular DPSS.CO.PD No.629 prescribes ₹100/day compensation beyond T+5 working days for failed UPI settlements.',
      },
    ],
    isSyntheticDemo: true,
  },
  {
    id: 'case-103',
    referenceCode: 'RS-2026-4710',
    merchant: 'SwiftFiber Broadband',
    category: 'Incorrect Billing',
    title: 'Post-cancellation monthly plan billed twice on autopay',
    disputedAmount: 2358,
    status: 'Escalated',
    createdAt: '02 Dec 2026',
    updatedAt: '3 days ago',
    nextDeadline: '30 Dec 2026 · Appellate Authority response due',
    summary:
      'Broadband disconnection confirmed on 25 Nov 2026, yet two consecutive monthly cycles of ₹1,179 were deducted via e-mandate.',
    authority: 'Telecom Appellate Authority & Bank Mandate Revocation Desk',
    evidence: [
      {
        id: 'ev-4',
        name: 'Disconnection_Ticket_SF9921.pdf',
        type: 'pdf',
        sizeLabel: '198 KB',
        uploadedAt: '02 Dec 2026',
        extractedHint: 'Service terminated 25 Nov 2026 · Zero balance acknowledged',
        isSyntheticDemo: true,
      },
    ],
    timeline: [
      {
        id: 'tl-31',
        date: '02 Dec 2026 · 02:15 PM',
        title: 'Duplicate billing evidence organized',
        actor: 'Resolve',
        detail: 'Matched disconnection acknowledgement against two card e-mandate debits.',
      },
      {
        id: 'tl-32',
        date: '15 Dec 2026 · 01:10 PM',
        title: 'Escalated to Telecom Appellate Desk (Demo)',
        actor: 'You',
        detail: 'No credit note issued within 10 business days by customer care.',
      },
    ],
    isSyntheticDemo: true,
  },
  {
    id: 'case-104',
    referenceCode: 'RS-2026-4604',
    merchant: 'Kaveri Home Appliances',
    category: 'Consumer Dispute',
    title: 'Defective induction cooktop refund settled after replacement refusal',
    disputedAmount: 6490,
    status: 'Resolved',
    createdAt: '11 Nov 2026',
    updatedAt: '04 Dec 2026',
    nextDeadline: 'Settled · Credit confirmed',
    summary:
      'Delivered unit failed safety check on arrival. Merchant initially declined refund; settled full ₹6,490 following structured consumer notice.',
    authority: 'Merchant Grievance Officer & National Consumer Helpline',
    evidence: [
      {
        id: 'ev-5',
        name: 'Invoice_KHA_2026_1109.pdf',
        type: 'pdf',
        sizeLabel: '284 KB',
        uploadedAt: '11 Nov 2026',
        extractedHint: 'Invoice #KHA-1109 · ₹6,490 · 7-day replacement guarantee',
        isSyntheticDemo: true,
      },
    ],
    timeline: [
      {
        id: 'tl-41',
        date: '11 Nov 2026 · 05:20 PM',
        title: 'Defect photos and invoice verified',
        actor: 'Resolve',
        detail: 'Documented unopened serial sticker, error code photo, and warranty terms.',
      },
      {
        id: 'tl-42',
        date: '04 Dec 2026 · 12:40 PM',
        title: 'Full refund of ₹6,490 confirmed',
        actor: 'Merchant',
        detail: 'Credit note #CN-44102 settled back to original UPI account.',
      },
    ],
    isSyntheticDemo: true,
  },
];

export const SYNTHETIC_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    caseId: 'case-101',
    caseRef: 'RS-2026-4819',
    title: 'Escalation follow-up ready for AeroLink refund',
    detail:
      '23 days have passed since airline cancellation. Review the Nodal Officer follow-up draft requesting an ARN.',
    timestamp: '2 hours ago',
    kind: 'Action',
    unread: true,
  },
  {
    id: 'notif-2',
    caseId: 'case-102',
    caseRef: 'RS-2026-4792',
    title: 'RBI T+5 reversal window crossed for MetroMart UPI',
    detail:
      'Your failed payment of ₹4,250 is now eligible to cite RBI TAT compensation norms in the bank follow-up.',
    timestamp: 'Yesterday',
    kind: 'Deadline',
    unread: true,
  },
  {
    id: 'notif-3',
    caseId: 'case-103',
    caseRef: 'RS-2026-4710',
    title: 'Appellate authority reminder set for SwiftFiber',
    detail:
      'Statutory 15-day response window closes on 30 Dec 2026. Keep e-mandate revocation confirmation handy.',
    timestamp: '3 days ago',
    kind: 'Update',
    unread: false,
  },
  {
    id: 'notif-4',
    caseId: 'case-104',
    caseRef: 'RS-2026-4604',
    title: 'Case RS-2026-4604 marked resolved',
    detail: 'Refund settlement of ₹6,490 from Kaveri Home Appliances archived in your history.',
    timestamp: '04 Dec 2026',
    kind: 'Update',
    unread: false,
  },
];

export const SYNTHETIC_INVESTIGATION = {
  caseTitle: 'Delayed Airline Cancellation Refund — AeroLink Airways',
  disputedAmount: 14850,
  category: 'Delayed Refund' as const,
  merchant: 'AeroLink Domestic Airways',
  authority: 'Nodal Grievance Officer, AeroLink Airways (cc: AirSewa Consumer Portal)',
  summary:
    'Evidence confirms an airline-initiated flight cancellation (PNR AL8942) on 01 Dec 2026 for ₹14,850. Under DGCA Civil Aviation Requirements, credit/debit card refunds for airline-cancelled flights must be initiated within 7 working days. Twenty-three calendar days have elapsed without credit.',
  findings: [
    {
      id: 'f-1',
      title: 'Airline-initiated cancellation verified',
      detail:
        'Cancellation email explicitly cites operational rescheduling by AeroLink, establishing entitlement to a 100% refund without cancellation penalty.',
      sourceRef: 'AeroLink_Cancellation_PNR_AL8942.pdf · Page 1',
      confidenceLabel: 'High match (Sample)',
    },
    {
      id: 'f-2',
      title: 'Original debit settled; zero reversal credit posted',
      detail:
        'Bank statement excerpt shows debit of ₹14,850 on 19 Nov 2026 (Ref #TXN993842) with no corresponding credit through 23 Dec 2026.',
      sourceRef: 'Bank_Statement_Dec2026_Excerpt.png · Line 4',
      confidenceLabel: 'Matched in sample receipt',
    },
    {
      id: 'f-3',
      title: 'Statutory refund timeline exceeded',
      detail:
        'DGCA CAR Section 3, Series M, Part II mandates refund processing within 7 days for card transactions when cancelled by the carrier.',
      sourceRef: 'Regulatory Knowledge Base · DGCA Refund Norms',
      confidenceLabel: 'Policy reference (Sample)',
    },
  ] as InvestigationFinding[],
  missingInfo: [
    {
      id: 'm-1',
      label: 'Acquirer Reference Number (ARN) from airline support',
      whyNeeded: 'Allows your card-issuing bank to trace whether a refund was actually transmitted.',
      provided: false,
    },
    {
      id: 'm-2',
      label: 'Last 4 digits of payment card (redact full card number before sharing)',
      whyNeeded: 'Helps the merchant accounts team locate the exact settlement batch.',
      provided: true,
    },
    {
      id: 'm-3',
      label: 'Preferred bank account for direct NEFT fallback',
      whyNeeded: 'Useful only if original card has expired or been replaced.',
      provided: false,
    },
  ] as MissingInfoItem[],
  recommendedActions: [
    {
      step: '01',
      title: 'Send formal Nodal Grievance Notice requesting ARN',
      detail: 'Set a clear 5-business-day resolution deadline citing PNR AL8942 and DGCA timelines.',
    },
    {
      step: '02',
      title: 'Log parallel AirSewa grievance reference',
      detail: 'Creates a timestamped public regulatory record if the airline does not respond in 5 days.',
    },
    {
      step: '03',
      title: 'File card chargeback dispute if unpaid by Day 30',
      detail: 'Use the cancellation email and bank excerpt to trigger issuer chargeback protection.',
    },
  ],
  defaultDraftSubject:
    'Formal Grievance: Overdue Refund of ₹14,850 for Cancelled Flight AL-412 (PNR: AL8942)',
  defaultDraftBody: `Dear Nodal Grievance Officer, AeroLink Domestic Airways,

I am writing to formally request the immediate settlement of my overdue refund of ₹14,850 for booking PNR AL8942 (Flight AL-412, Bengaluru to Chennai), which was cancelled by AeroLink on 01 December 2026.

Summary of Facts:
1. Original payment of ₹14,850 was debited on 19 November 2026 (Ref #TXN993842).
2. Airline cancellation confirmation was issued on 01 December 2026 with full refund eligibility.
3. As of 24 December 2026 (23 days elapsed), no refund has been credited to my payment source, exceeding the 7-working-day timeline under DGCA Civil Aviation Requirements.

Requested Resolution:
Please process the full refund of ₹14,850 within 5 business days and provide the Acquirer Reference Number (ARN) or UTR confirmation so I can verify settlement with my bank.

Attached Evidence:
- AeroLink_Cancellation_PNR_AL8942.pdf
- Bank_Statement_Dec2026_Excerpt.png

Sincerely,
Ananya Krishnan`,
};

export interface PlannedPerformanceTarget {
  module: string;
  locale: string;
  metricType: string;
  targetLatencyMs: string;
  targetQualityLabel: string;
  status: string;
}

export const LAB_SYNTHETIC_BENCHMARKS: PlannedPerformanceTarget[] = [
  {
    module: 'Speech recognition (Saaras v3)',
    locale: 'English (India)',
    metricType: 'Word Error Rate (WER)',
    targetLatencyMs: '320 ms (planned)',
    targetQualityLabel: '≤ 4.1% Word Error Rate (WER)',
    status: 'Planned Illustrative Target',
  },
  {
    module: 'Speech recognition (Saaras v3)',
    locale: 'Tamil',
    metricType: 'Word Error Rate (WER)',
    targetLatencyMs: '355 ms (planned)',
    targetQualityLabel: '≤ 5.4% Word Error Rate (WER)',
    status: 'Planned Illustrative Target',
  },
  {
    module: 'Speech recognition (Saaras v3)',
    locale: 'Hindi',
    metricType: 'Word Error Rate (WER)',
    targetLatencyMs: '340 ms (planned)',
    targetQualityLabel: '≤ 4.8% Word Error Rate (WER)',
    status: 'Planned Illustrative Target',
  },
  {
    module: 'Voice generation (Bulbul v3)',
    locale: 'English + 10 Indian languages (11 locales)',
    metricType: 'Listening Quality (MOS)',
    targetLatencyMs: '410 ms (planned)',
    targetQualityLabel: 'Target MOS 4.4 / 5.0',
    status: 'Planned Illustrative Target',
  },
  {
    module: 'Document intelligence (Sarvam Vision)',
    locale: 'Receipts, UPI & PDF Bills',
    metricType: 'Structured Field Extraction',
    targetLatencyMs: '1,180 ms (planned)',
    targetQualityLabel: 'Illustrative target (not yet benchmarked)',
    status: 'Planned Illustrative Target',
  },
  {
    module: 'Language reasoning (Sarvam-105B)',
    locale: 'Consumer dispute structuring',
    metricType: 'Schema & Citation Grounding',
    targetLatencyMs: '1,640 ms (planned)',
    targetQualityLabel: 'Illustrative target (not yet benchmarked)',
    status: 'Planned Illustrative Target',
  },
];
