import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  FileSearch,
  Globe,
  Info,
  Languages,
  Lock,
  Mic,
  RefreshCw,
  Sliders,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { AccountMenu } from '@/src/components/AccountMenu';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { getAccountUiTranslations, getTranslations } from '@/src/i18n/translations';
import { LAB_SYNTHETIC_BENCHMARKS } from '@/src/data/syntheticDemoData';
import {
  LANGUAGE_REGISTRY,
  getLanguageBySarvamLocale,
  isValidSarvamLocale,
} from '@/src/i18n/languages';
import {
  sarvamClient,
  type SarvamCapabilityStatus,
  type SarvamProbeItem,
  type SarvamServiceStatus,
  type SarvamUsageMetrics,
} from '@/src/services/sarvam';
import { AURORA_BLOOM_SPEC, type AuroraBloomState } from '@/src/theme/tokens';
import { cn, formatINR } from '@/src/lib/utils';

type SarvamCapabilityKey = SarvamProbeItem['capability'];
type LabTabId = 'overview' | 'diagnostics' | 'benchmarks' | 'aurorabloom';

const LAB_TABS: { id: LabTabId; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: Cpu },
  { id: 'diagnostics', label: 'Diagnostics', icon: Activity },
  { id: 'benchmarks', label: 'Benchmarks', icon: BarChart3 },
  { id: 'aurorabloom', label: 'AuroraBloom', icon: Sparkles },
];

const CAPABILITY_META: Record<
  SarvamCapabilityKey,
  { title: string; icon: React.FC<{ className?: string }>; order: number }
> = {
  stt: { title: 'Speech recognition', icon: Mic, order: 1 },
  tts: { title: 'Voice generation', icon: Volume2, order: 2 },
  llm: { title: 'Language reasoning', icon: Brain, order: 3 },
  translate: { title: 'Translation', icon: Languages, order: 4 },
  document: { title: 'Document intelligence', icon: FileSearch, order: 5 },
};

function formatSingleLocaleLabel(code: string): string {
  if (code.includes('->')) {
    return code
      .split('->')
      .map((part) => formatSingleLocaleLabel(part.trim()))
      .join(' → ');
  }
  return isValidSarvamLocale(code) ? getLanguageBySarvamLocale(code).englishName : code;
}

function formatHumanLanguages(locales: string[]): string {
  const unique = Array.from(new Set(locales.map((code) => formatSingleLocaleLabel(code))));
  return unique.join(', ');
}

function formatProbeStatusLabel(status: SarvamCapabilityStatus): string {
  switch (status) {
    case 'feature_tested':
    case 'model_accessible':
      return 'Test passed';
    case 'api_connected':
    case 'credentials_configured':
      return 'Not tested';
    case 'feature_unavailable':
      return 'Unavailable';
    case 'integration_blocked':
      return 'Test failed';
  }
}

function getProbeStatusTone(status: SarvamCapabilityStatus): string {
  if (status === 'feature_tested' || status === 'model_accessible') {
    return 'text-[#27866A] dark:text-[#5AD0AB]';
  }
  if (status === 'api_connected' || status === 'credentials_configured') {
    return 'text-[#6850C5] dark:text-[#C5B5FF]';
  }
  return 'text-[#C43B4B] dark:text-[#FF8A98]';
}

function formatLatency(ms: number | null): string {
  if (ms === null || Number.isNaN(ms)) return 'Not tested';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${ms} ms`;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not yet tested';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatUsageSummary(usage: SarvamUsageMetrics | null): string | null {
  if (!usage) return null;
  const parts: string[] = [];
  if (typeof usage.totalTokens === 'number') parts.push(`${usage.totalTokens} tokens`);
  if (typeof usage.inputCharacters === 'number') parts.push(`${usage.inputCharacters} input chars`);
  if (typeof usage.audioBytes === 'number') {
    parts.push(
      `${Math.max(1, Math.round(usage.audioBytes / 1024))} KB audio (${usage.audioBytes.toLocaleString('en-IN')} bytes)`
    );
  }
  if (typeof usage.pagesProcessed === 'number') {
    parts.push(`${usage.pagesProcessed} ${usage.pagesProcessed === 1 ? 'page' : 'pages'}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

function capitalizeWord(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

interface FormattedDiagnosticField {
  label: string;
  value: string;
}

/**
 * Transforms sanitized probe summary strings into structured human-readable label/value pairs
 * so raw key=value strings never appear directly and audio sizes are never duplicated.
 */
function formatProbeFields(probe: SarvamProbeItem): FormattedDiagnosticField[] {
  const fields: FormattedDiagnosticField[] = [];
  const raw = (probe.sanitizedPreview || '').trim();

  // Case 1: LLM JSON classification preview
  if (raw.includes('category=') && raw.includes('merchant=')) {
    const map: Record<string, string> = {};
    for (const pair of raw.split(',')) {
      const idx = pair.indexOf('=');
      if (idx > -1) {
        map[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
      }
    }
    if (map.category) fields.push({ label: 'Category', value: map.category });
    if (map.merchant) fields.push({ label: 'Merchant', value: map.merchant });
    if (map.amount && map.amount !== 'null' && !Number.isNaN(Number(map.amount))) {
      fields.push({ label: 'Amount (INR)', value: formatINR(Number(map.amount)) });
    }
    if (map.urgency) fields.push({ label: 'Urgency', value: capitalizeWord(map.urgency) });
    return fields;
  }

  // Case 2: Document Intelligence job summary
  if (raw.includes('jobState=')) {
    const map: Record<string, string> = {};
    for (const pair of raw.split(',')) {
      const idx = pair.indexOf('=');
      if (idx > -1) {
        map[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
      }
    }
    if (map.jobState) {
      fields.push({ label: 'Document processing', value: capitalizeWord(map.jobState) });
    }
    if (map.polls) {
      fields.push({ label: 'Status checks', value: map.polls });
    }
    if (map.extractedChars) {
      fields.push({ label: 'Extracted characters', value: map.extractedChars });
    }
    return fields;
  }

  // Case 3: Generated WAV audio preview — skip if usage.audioBytes already displays the exact size
  const wavMatch = raw.match(/Generated\s+(\d+)\s+bytes\s+WAV\s+audio/i);
  if (wavMatch) {
    if (typeof probe.usage?.audioBytes === 'number') {
      fields.push({ label: 'Audio format', value: 'Synthesized WAV audio payload' });
    } else {
      const bytes = Number(wavMatch[1]);
      fields.push({
        label: 'Generated audio',
        value: `${Math.round(bytes / 1024)} KB WAV (${bytes.toLocaleString('en-IN')} bytes)`,
      });
    }
    return fields;
  }

  // Case 4: Transcript or Translation sample output
  const textMatch = raw.match(/^(Transcript|Translated)\s+\((\d+)\s+chars\):\s*"([\s\S]*)"$/i);
  if (textMatch) {
    const kind = textMatch[1];
    fields.push({ label: `${kind} length`, value: `${textMatch[2]} characters` });
    fields.push({ label: 'Synthetic sample output', value: `“${textMatch[3]}”` });
    return fields;
  }

  if (raw) {
    fields.push({ label: 'Result summary', value: raw });
  }
  return fields;
}

export const IntelligenceLabPage: React.FC = () => {
  const { accessibility, authUser, authLoading, isDemoMode, language } = useApp();
  const t = getTranslations(language);
  const at = getAccountUiTranslations(language);
  const isSignedIn = Boolean(authUser && !isDemoMode);
  const [activeTab, setActiveTab] = useState<LabTabId>('overview');
  const [expandedProbeIds, setExpandedProbeIds] = useState<Record<string, boolean>>({});
  const [inspectState, setInspectState] = useState<AuroraBloomState>('listening');
  const [inspectAmplitude, setInspectAmplitude] = useState(0.58);
  const [inspectSurface, setInspectSurface] = useState<'midnight' | 'light'>('midnight');
  const [inspectReducedMotion, setInspectReducedMotion] = useState(accessibility.reducedMotion);
  const [serviceStatus, setServiceStatus] = useState<SarvamServiceStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [runningProbe, setRunningProbe] = useState(false);
  const [probeConfirmed, setProbeConfirmed] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    const status = await sarvamClient.getStatus();
    setServiceStatus(status);
    setLoadingStatus(false);
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleRunLiveConnectivityTest = async () => {
    if (!probeConfirmed) return;
    setRunningProbe(true);
    setProbeError(null);
    const result = await sarvamClient.runLiveConnectivityTest();
    if (result.ok) {
      await loadStatus();
      setProbeConfirmed(false);
    } else {
      setProbeError(result.error);
    }
    setRunningProbe(false);
  };

  const toggleProbeExpanded = (probeId: string) => {
    setExpandedProbeIds((prev) => ({ ...prev, [probeId]: !prev[probeId] }));
  };

  const canRunLiveTest = Boolean(!isDemoMode && authUser && authUser.emailVerified);

  const liveCapabilities = useMemo(() => {
    if (!serviceStatus?.capabilities) return [];
    return Object.values(serviceStatus.capabilities).sort(
      (a, b) =>
        (CAPABILITY_META[a.capability]?.order ?? 99) -
        (CAPABILITY_META[b.capability]?.order ?? 99)
    );
  }, [serviceStatus]);

  const latestProbes = serviceStatus?.lastConnectivityReport?.probes || [];

  const telemetrySummary = useMemo(() => {
    const totalCapabilities = liveCapabilities.length;
    const connectedCapabilities = liveCapabilities.filter(
      (c) =>
        c.status === 'feature_tested' ||
        c.status === 'model_accessible' ||
        c.status === 'api_connected'
    ).length;

    const totalProbes = latestProbes.length;
    const passedProbes = latestProbes.filter(
      (p) => p.status === 'feature_tested' || p.status === 'model_accessible'
    ).length;

    const latencies = liveCapabilities
      .map((c) => c.avgLatencyMs)
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const avgLatencyMs =
      latencies.length > 0
        ? Math.round(latencies.reduce((sum, v) => sum + v, 0) / latencies.length)
        : null;

    const allLocales = Array.from(new Set(liveCapabilities.flatMap((c) => c.supportedLanguages)));

    return {
      totalCapabilities,
      connectedCapabilities,
      totalProbes,
      passedProbes,
      avgLatencyMs,
      languagesLabel:
        allLocales.length > 0
          ? formatHumanLanguages(allLocales)
          : LANGUAGE_REGISTRY.map((entry) => entry.englishName).join(', '),
      lastTestedAt: serviceStatus?.lastConnectivityReport?.testedAt || null,
    };
  }, [liveCapabilities, latestProbes, serviceStatus]);

  return (
    <div className="min-h-dvh bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#F4F5F9]">
      {/* Consistent 72px Sticky Header with Single Cohesive Brand Lockup */}
      <header className="sticky top-0 z-30 bg-white/94 dark:bg-[#201936]/94 backdrop-blur-md border-b border-[#201C36]/8 dark:border-[#C5B5FF]/12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
          <Link to="/" aria-label="Resolve — Life, simplified." className="min-h-[44px] flex items-center shrink-0">
            <BrandLogo variant="compact" size="md" showTagline />
          </Link>

          <div className="flex items-center gap-2.5 shrink-0">
            {authLoading ? (
              <div
                aria-hidden="true"
                className="h-9 w-28 rounded-xl bg-[#ECE7FF]/60 dark:bg-[#292045] animate-pulse"
              />
            ) : isSignedIn ? (
              <>
                <Link
                  to="/app"
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{at.myWorkspace}</span>
                  <span className="sm:hidden">{t.nav.home}</span>
                </Link>
                <AccountMenu
                  variant="header"
                  align="right"
                  placement="bottom"
                  testId="lab-account-menu"
                />
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                >
                  {t.signIn}
                </Link>
                <Link
                  to="/app"
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{at.openWorkspace}</span>
                  <span className="sm:hidden">{t.nav.home}</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-7">
        {/* Page Header + Refresh Action */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
              Technical Demonstration &amp; Connectivity Telemetry
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
              AI Intelligence Lab
            </h1>
            <p className="text-sm sm:text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7] max-w-2xl">
              Inspect measured server-side AI connectivity, review expandable synthetic checks,
              compare planned targets against measured results, and preview AuroraBloom states.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadStatus()}
              disabled={loadingStatus || runningProbe}
            >
              <RefreshCw
                className={cn('w-4 h-4', loadingStatus && 'animate-spin')}
                aria-hidden="true"
              />
              <span>Refresh Status</span>
            </Button>
          </div>
        </section>

        {/* Four-Tab Workspace Navigation */}
        <div
          role="tablist"
          aria-label="AI Intelligence Lab sections"
          className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 overflow-x-auto"
        >
          {LAB_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`lab-tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`lab-panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6850C5] dark:focus-visible:outline-[#C5B5FF]',
                  selected
                    ? 'bg-[#6850C5] text-white shadow-[0_4px_14px_rgba(104,80,197,0.28)]'
                    : 'text-[#5C5470] dark:text-[#B4ABC7] hover:bg-[#F4F5F9] dark:hover:bg-white/6 hover:text-[#171226] dark:hover:text-white'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div
            id="lab-panel-overview"
            role="tabpanel"
            aria-labelledby="lab-tab-overview"
            className="space-y-8"
          >
            {/* Five Actual Measured Overview Cards */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
                  Measured Connectivity Summary
                </h2>
                <span className="text-xs text-[#6C637E] dark:text-[#9D93B3]">
                  Reported directly from server-side synthetic tests
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
                <div className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between">
                  <p className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                    Connected capabilities
                  </p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-[#171226] dark:text-white">
                    {loadingStatus
                      ? '—'
                      : `${telemetrySummary.connectedCapabilities} / ${telemetrySummary.totalCapabilities}`}
                  </p>
                  <p className="mt-1 text-xs text-[#27866A] dark:text-[#5AD0AB]">
                    {serviceStatus?.configured ? 'Server configured' : 'Configuration pending'}
                  </p>
                </div>

                <div className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between">
                  <p className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                    Successful synthetic tests
                  </p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-[#171226] dark:text-white">
                    {loadingStatus
                      ? '—'
                      : telemetrySummary.totalProbes > 0
                        ? `${telemetrySummary.passedProbes} / ${telemetrySummary.totalProbes}`
                        : 'Not tested'}
                  </p>
                  <p className="mt-1 text-xs text-[#6C637E] dark:text-[#9D93B3]">
                    Synthetic payloads only
                  </p>
                </div>

                <div className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between">
                  <p className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                    Average measured latency
                  </p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-[#171226] dark:text-white">
                    {loadingStatus ? '—' : formatLatency(telemetrySummary.avgLatencyMs)}
                  </p>
                  <p className="mt-1 text-xs text-[#6C637E] dark:text-[#9D93B3]">
                    Mean across tested models
                  </p>
                </div>

                <div className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between">
                  <p className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                    Supported languages
                  </p>
                  <p className="mt-2 text-base font-bold text-[#171226] dark:text-white leading-snug">
                    {telemetrySummary.languagesLabel}
                  </p>
                  <p className="mt-1 text-xs text-[#6C637E] dark:text-[#9D93B3]">
                    Multilingual voice &amp; text
                  </p>
                </div>

                <div className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between">
                  <p className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                    Latest test timestamp
                  </p>
                  <p className="mt-2 text-sm font-semibold tabular-nums text-[#171226] dark:text-white leading-snug">
                    {loadingStatus ? 'Checking...' : formatTimestamp(telemetrySummary.lastTestedAt)}
                  </p>
                  <p className="mt-1 text-xs text-[#6C637E] dark:text-[#9D93B3]">
                    Cached server report
                  </p>
                </div>
              </div>
            </section>

            {/* Five Visually Consistent Capability Cards — Full Titles, Zero Truncation */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
                    Connected AI Capabilities
                  </h2>
                  <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7]">
                    Live status and measured latency from synthetic server connectivity checks.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('diagnostics')}
                >
                  Inspect Diagnostics ({latestProbes.length})
                </Button>
              </div>

              {loadingStatus ? (
                <div className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-8 text-sm text-[#6C637E] dark:text-[#B4ABC7]">
                  Checking live capability telemetry...
                </div>
              ) : liveCapabilities.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-8 text-sm text-[#6C637E] dark:text-[#B4ABC7]">
                  {serviceStatus?.notice ||
                    'Server telemetry is currently unavailable. Refresh to check again.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                  {liveCapabilities.map((cap) => {
                    const meta = CAPABILITY_META[cap.capability];
                    const Icon = meta?.icon || Cpu;
                    const usageLine = formatUsageSummary(cap.usage);
                    const statusLabel = formatProbeStatusLabel(cap.status);
                    const statusTone = getProbeStatusTone(cap.status);

                    return (
                      <article
                        key={cap.capability}
                        className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0">
                                <Icon className="w-5 h-5" aria-hidden="true" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-[15px] font-semibold leading-snug text-[#171226] dark:text-white">
                                  {meta?.title || cap.label}
                                </h3>
                                <p className="mt-0.5 text-xs font-mono-tabular text-[#6C637E] dark:text-[#B4ABC7] break-all">
                                  {cap.model}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 font-semibold',
                                statusTone
                              )}
                            >
                              {cap.status === 'feature_tested' || cap.status === 'model_accessible' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              ) : cap.status === 'api_connected' ||
                                cap.status === 'credentials_configured' ? (
                                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              )}
                              <span>{statusLabel}</span>
                            </span>
                            <span className="font-mono-tabular font-semibold text-[#201C36] dark:text-[#EAE4FA]">
                              {formatLatency(cap.avgLatencyMs)}
                            </span>
                          </div>
                        </div>

                        <dl className="pt-3 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-1.5 text-xs">
                          <div className="flex items-baseline justify-between gap-3">
                            <dt className="text-[#6C637E] dark:text-[#9D93B3] shrink-0">Languages</dt>
                            <dd className="font-medium text-[#201C36] dark:text-[#E5DEF5] text-right">
                              {formatHumanLanguages(cap.supportedLanguages)}
                            </dd>
                          </div>
                          {usageLine && (
                            <div className="flex items-baseline justify-between gap-3">
                              <dt className="text-[#6C637E] dark:text-[#9D93B3] shrink-0">Usage</dt>
                              <dd className="font-mono-tabular text-[#5C5470] dark:text-[#B4ABC7] text-right">
                                {usageLine}
                              </dd>
                            </div>
                          )}
                        </dl>

                        {cap.errorMessage && (
                          <p className="text-xs text-[#C43B4B] dark:text-[#FF8A98] leading-snug">
                            {cap.errorMessage}
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: DIAGNOSTICS (9 Expandable Checks, Collapsed by Default) */}
        {activeTab === 'diagnostics' && (
          <div
            id="lab-panel-diagnostics"
            role="tabpanel"
            aria-labelledby="lab-tab-diagnostics"
            className="space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
                  Synthetic Connectivity Checks ({latestProbes.length})
                </h2>
                <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7]">
                  Select any check to expand HTTP status, endpoint, model identifier, usage, and
                  sanitized sample output. No consumer grievance data is included.
                </p>
              </div>
              {latestProbes.length > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const allExpanded = latestProbes.every((p) => expandedProbeIds[p.id]);
                      if (allExpanded) {
                        setExpandedProbeIds({});
                      } else {
                        const next: Record<string, boolean> = {};
                        latestProbes.forEach((p) => {
                          next[p.id] = true;
                        });
                        setExpandedProbeIds(next);
                      }
                    }}
                  >
                    {latestProbes.every((p) => expandedProbeIds[p.id])
                      ? 'Collapse All'
                      : 'Expand All'}
                  </Button>
                </div>
              )}
            </div>

            {latestProbes.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 text-sm text-[#6C637E] dark:text-[#B4ABC7]">
                No synthetic connectivity probes have been recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {latestProbes.map((probe) => {
                  const isExpanded = Boolean(expandedProbeIds[probe.id]);
                  const formattedFields = formatProbeFields(probe);
                  const usageLine = formatUsageSummary(probe.usage);
                  const capTitle = CAPABILITY_META[probe.capability]?.title || probe.label;
                  const humanLang = formatSingleLocaleLabel(probe.locale);

                  return (
                    <div
                      key={probe.id}
                      className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={`probe-detail-${probe.id}`}
                        onClick={() => toggleProbeExpanded(probe.id)}
                        className="w-full min-h-[56px] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#F4F5F9]/70 dark:hover:bg-white/4 transition-colors cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                          <span className="text-sm font-semibold text-[#171226] dark:text-white">
                            {capTitle}
                          </span>
                          <span aria-hidden="true" className="text-[#827992]/50">
                            ·
                          </span>
                          <span className="text-xs font-medium text-[#5C5470] dark:text-[#B4ABC7]">
                            {humanLang}
                          </span>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <span
                            className={cn(
                              'text-xs font-semibold',
                              getProbeStatusTone(probe.status)
                            )}
                          >
                            {formatProbeStatusLabel(probe.status)}
                          </span>
                          <span className="text-xs font-mono-tabular font-medium text-[#201C36] dark:text-[#E5DEF5] min-w-[58px] text-right">
                            {formatLatency(probe.latencyMs)}
                          </span>
                          {isExpanded ? (
                            <ChevronUp
                              className="w-4 h-4 text-[#6C637E] dark:text-[#B4ABC7]"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className="w-4 h-4 text-[#6C637E] dark:text-[#B4ABC7]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div
                          id={`probe-detail-${probe.id}`}
                          className="px-5 pb-5 pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 bg-[#F4F5F9]/55 dark:bg-[#171226]/55 space-y-4"
                        >
                          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            <div>
                              <dt className="text-[#6C637E] dark:text-[#9D93B3]">HTTP status</dt>
                              <dd className="mt-0.5 font-mono-tabular font-semibold text-[#201C36] dark:text-white">
                                {probe.httpStatus ? `HTTP ${probe.httpStatus}` : 'Unavailable'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[#6C637E] dark:text-[#9D93B3]">Endpoint</dt>
                              <dd className="mt-0.5 font-mono-tabular text-[#201C36] dark:text-[#E5DEF5] break-all">
                                {probe.endpoint}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[#6C637E] dark:text-[#9D93B3]">Model identifier</dt>
                              <dd className="mt-0.5 font-mono-tabular text-[#201C36] dark:text-[#E5DEF5] break-all">
                                {probe.model}
                              </dd>
                            </div>
                          </dl>

                          {usageLine && (
                            <div className="text-xs">
                              <span className="text-[#6C637E] dark:text-[#9D93B3]">Usage: </span>
                              <span className="font-mono-tabular font-medium text-[#201C36] dark:text-[#E5DEF5]">
                                {usageLine}
                              </span>
                            </div>
                          )}

                          {formattedFields.length > 0 && (
                            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12">
                              {formattedFields.map((field) => (
                                <div key={`${probe.id}-${field.label}`}>
                                  <dt className="text-[11px] font-medium text-[#6C637E] dark:text-[#9D93B3]">
                                    {field.label}
                                  </dt>
                                  <dd className="mt-0.5 text-xs font-medium text-[#201C36] dark:text-[#EAE4FA] break-words">
                                    {field.value}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          )}

                          {probe.errorMessage && (
                            <p className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
                              {probe.errorMessage}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Restricted Development Action: Run Live Synthetic Connectivity Suite */}
            <div className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#171226] dark:text-white">
                  Development Connectivity Probe Runner
                </p>
                {!canRunLiveTest && (
                  <Link
                    to="/login"
                    className={buttonVariants({ size: 'sm', variant: 'secondary' })}
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Verified Sign-In Required</span>
                  </Link>
                )}
              </div>

              {canRunLiveTest ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <label className="flex items-start gap-2.5 text-xs leading-relaxed text-[#5C5470] dark:text-[#B4ABC7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={probeConfirmed}
                      onChange={(e) => setProbeConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#6850C5] cursor-pointer shrink-0"
                    />
                    <span>
                      I confirm executing a server-side synthetic connectivity test suite (uses
                      synthetic payloads only and may incur provider API usage).
                    </span>
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={!probeConfirmed || runningProbe}
                    onClick={handleRunLiveConnectivityTest}
                    className="shrink-0"
                  >
                    <Activity className="w-4 h-4" aria-hidden="true" />
                    <span>{runningProbe ? 'Running Tests...' : 'Run Synthetic Test'}</span>
                  </Button>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-[#6C637E] dark:text-[#B4ABC7]">
                  Executing new live connectivity probes is restricted to verified signed-in
                  accounts to prevent unintended provider API usage.
                </p>
              )}

              {probeError && (
                <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
                  {probeError}
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: BENCHMARKS (Strict Separation of Measured Latency vs Unmeasured Quality & Planned Targets) */}
        {activeTab === 'benchmarks' && (
          <div
            id="lab-panel-benchmarks"
            role="tabpanel"
            aria-labelledby="lab-tab-benchmarks"
            className="space-y-8"
          >
            {/* Section A: Actual Measured Connectivity Latency */}
            <section className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
                    Measured Connectivity Results
                  </h2>
                  <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7]">
                    Actual server-side latency observed during synthetic connectivity checks.
                    Accuracy and speech quality benchmarks have not yet been evaluated on production
                    datasets.
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#27866A] dark:text-[#5AD0AB]">
                  Measured telemetry
                </span>
              </div>

              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[540px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#201C36]/10 dark:border-[#C5B5FF]/14 text-xs text-[#6C637E] dark:text-[#9D93B3]">
                      <th className="py-3 pr-4 font-semibold whitespace-nowrap">Capability</th>
                      <th className="py-3 px-4 font-semibold whitespace-nowrap">Model</th>
                      <th className="py-3 px-4 font-semibold whitespace-nowrap">Measured Latency</th>
                      <th className="py-3 pl-4 font-semibold whitespace-nowrap">Accuracy / Quality Benchmark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/10 text-sm">
                    {liveCapabilities.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-5 text-xs text-[#6C637E] dark:text-[#9D93B3]"
                        >
                          No measured connectivity telemetry recorded yet.
                        </td>
                      </tr>
                    ) : (
                      liveCapabilities.map((cap) => (
                        <tr key={`measured-${cap.capability}`}>
                          <td className="py-3.5 pr-4 font-medium text-[#171226] dark:text-white">
                            {CAPABILITY_META[cap.capability]?.title || cap.label}
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular text-xs text-[#5C5470] dark:text-[#B4ABC7]">
                            {cap.model}
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular font-semibold text-[#201C36] dark:text-[#EAE4FA]">
                            {formatLatency(cap.avgLatencyMs)}
                          </td>
                          <td className="py-3.5 pl-4 text-xs font-medium text-[#6C637E] dark:text-[#9D93B3]">
                            Not measured
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section B: Planned Performance Targets (Illustrative Only) */}
            <section className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
                    Planned Performance Targets (Illustrative)
                  </h2>
                  <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7] max-w-2xl">
                    Design goals for future evaluation phases—not actual measured latency or
                    accuracy. Word Error Rate (WER) percentages represent lower-is-better target
                    thresholds.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF] shrink-0">
                  <Info className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Planning targets · Not measured</span>
                </span>
              </div>

              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[600px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#201C36]/10 dark:border-[#C5B5FF]/14 text-xs text-[#6C637E] dark:text-[#9D93B3]">
                      <th className="py-3 pr-4 font-semibold whitespace-nowrap">Capability</th>
                      <th className="py-3 px-4 font-semibold whitespace-nowrap">Language Scope</th>
                      <th className="py-3 px-4 font-semibold whitespace-nowrap">Target Metric</th>
                      <th className="py-3 px-4 font-semibold whitespace-nowrap">Planned Target Value</th>
                      <th className="py-3 pl-4 font-semibold whitespace-nowrap">Current Benchmark Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/10 text-sm">
                    {LAB_SYNTHETIC_BENCHMARKS.map((row) => (
                      <tr key={`${row.module}-${row.locale}`}>
                        <td className="py-3.5 pr-4 font-medium text-[#171226] dark:text-white">
                          {row.module}
                        </td>
                        <td className="py-3.5 px-4 text-[#5C5470] dark:text-[#B4ABC7]">
                          {row.locale}
                        </td>
                        <td className="py-3.5 px-4 text-[#5C5470] dark:text-[#B4ABC7]">
                          {row.metricType}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-[#201C36] dark:text-[#EAE4FA]">
                          {row.targetQualityLabel}
                          <span className="block text-xs text-[#6C637E] dark:text-[#9D93B3]">
                            Planned latency goal: {row.targetLatencyMs}
                          </span>
                        </td>
                        <td className="py-3.5 pl-4 text-xs font-medium text-[#6C637E] dark:text-[#9D93B3]">
                          Not measured
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: AURORABLOOM (Dedicated State & Accessibility Inspector) */}
        {activeTab === 'aurorabloom' && (
          <div
            id="lab-panel-aurorabloom"
            role="tabpanel"
            aria-labelledby="lab-tab-aurorabloom"
            className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sliders
                    className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]"
                    aria-hidden="true"
                  />
                  <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
                    AuroraBloom State &amp; Accessibility Inspector
                  </h2>
                </div>
                <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7]">
                  Simulated design controls for previewing all five interaction states, amplitude
                  response, theme polarity, and reduced-motion behavior. Not shown in the consumer
                  voice assistant.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                Simulated preview controls
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div
                className={cn(
                  'lg:col-span-6 rounded-2xl p-8 flex flex-col items-center justify-center border transition-colors min-h-[300px]',
                  inspectSurface === 'midnight'
                    ? 'bg-[#171226] border-[#C5B5FF]/16 text-white'
                    : 'bg-[#F4F5F9] border-[#201C36]/10 text-[#171226]'
                )}
              >
                <AuroraBloom
                  state={inspectState}
                  audioLevel={inspectAmplitude}
                  size={220}
                  surface={inspectSurface}
                  reducedMotion={inspectReducedMotion}
                />
                <p
                  className={cn(
                    'mt-4 text-xs font-medium capitalize',
                    inspectSurface === 'midnight' ? 'text-[#C5B5FF]' : 'text-[#5C5470]'
                  )}
                >
                  Simulated state: {inspectState} · {inspectReducedMotion ? 'Reduced motion' : 'Animated'}
                </p>
              </div>

              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#6C637E] dark:text-[#B4ABC7]">
                    Interaction state (simulated)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {AURORA_BLOOM_SPEC.states.map((st) => (
                      <button
                        key={st}
                        type="button"
                        aria-pressed={inspectState === st}
                        onClick={() => setInspectState(st)}
                        className={cn(
                          'min-h-[40px] px-3.5 rounded-xl text-xs font-semibold capitalize border transition-colors cursor-pointer',
                          inspectState === st
                            ? 'bg-[#6850C5] text-white border-[#6850C5]'
                            : 'bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#E5DEF5] border-[#201C36]/10 dark:border-[#C5B5FF]/14 hover:border-[#6850C5]/40'
                        )}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="audio-amp-slider"
                      className="font-semibold text-[#6C637E] dark:text-[#B4ABC7]"
                    >
                      Simulated audio amplitude
                    </label>
                    <span className="font-mono-tabular text-[#201C36] dark:text-white">
                      {Math.round(inspectAmplitude * 100)}%
                    </span>
                  </div>
                  <input
                    id="audio-amp-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={inspectAmplitude}
                    onChange={(e) => setInspectAmplitude(Number(e.target.value))}
                    className="w-full accent-[#6850C5] cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    aria-pressed={inspectSurface === 'midnight'}
                    onClick={() => setInspectSurface('midnight')}
                    className={cn(
                      'min-h-[42px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer',
                      inspectSurface === 'midnight'
                        ? 'bg-[#171226] text-white border-[#171226] dark:border-[#C5B5FF]'
                        : 'border-[#201C36]/12 dark:border-[#C5B5FF]/15 text-[#5C5470] dark:text-[#B4ABC7]'
                    )}
                  >
                    Midnight Preview
                  </button>
                  <button
                    type="button"
                    aria-pressed={inspectSurface === 'light'}
                    onClick={() => setInspectSurface('light')}
                    className={cn(
                      'min-h-[42px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer',
                      inspectSurface === 'light'
                        ? 'bg-[#ECE7FF] text-[#4B369E] border-[#6850C5]'
                        : 'border-[#201C36]/12 dark:border-[#C5B5FF]/15 text-[#5C5470] dark:text-[#B4ABC7]'
                    )}
                  >
                    Light Preview
                  </button>
                </div>

                <label className="flex items-center gap-2.5 text-xs font-medium text-[#201C36] dark:text-[#E5DEF5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inspectReducedMotion}
                    onChange={(e) => setInspectReducedMotion(e.target.checked)}
                    className="h-4 w-4 accent-[#6850C5] cursor-pointer"
                  />
                  <span>Simulate reduced motion</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Quiet Provider Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6C637E] dark:text-[#9D93B3] pt-3 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12">
          <span className="inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-[#6850C5] dark:text-[#C5B5FF]" aria-hidden="true" />
            <span>
              Provider host:{' '}
              <span className="font-mono-tabular">
                {serviceStatus?.baseUrlHost || 'api.sarvam.ai'}
              </span>
            </span>
          </span>
          <span>Server-side credentials isolated · Synthetic telemetry only</span>
        </div>
      </main>
    </div>
  );
};
