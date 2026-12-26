import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Clock,
  Plus,
  Search,
} from 'lucide-react';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { StateCard } from '@/src/components/ui/StateCard';
import { useApp } from '@/src/context/AppContext';
import type { CaseStatus } from '@/src/data/syntheticDemoData';
import { getAccountUiTranslations, getTranslations } from '@/src/i18n/translations';
import { formatWorkspaceSyncCopy } from '@/src/lib/consumerLabels';
import { computeDashboardCaseMetrics, isCaseArchived } from '@/src/lib/duplicateDetection';
import { cn, formatINR, formatINRFromPaise } from '@/src/lib/utils';

type FilterTab = 'All' | 'Action Needed' | 'In Progress' | 'Resolved';

const STATUS_STYLE: Record<CaseStatus, { text: string; icon: React.FC<{ className?: string }> }> = {
  'Action Needed': { text: 'text-[#B46917] dark:text-[#F4B860]', icon: AlertCircle },
  'In Progress': { text: 'text-[#6850C5] dark:text-[#C5B5FF]', icon: Clock },
  Escalated: { text: 'text-[#C43B4B] dark:text-[#F28B96]', icon: AlertTriangle },
  Resolved: { text: 'text-[#27866A] dark:text-[#5AD0AB]', icon: CheckCircle2 },
  Archived: { text: 'text-[#6C637E] dark:text-[#9D93B3]', icon: Archive },
};

export const MyCasesPage: React.FC = () => {
  const {
    language,
    cases,
    isDemoMode,
    firestoreStatus,
    firestoreLoading,
    checkFirestoreReadiness,
  } = useApp();
  const t = getTranslations(language);
  const at = getAccountUiTranslations(language);
  const [filter, setFilter] = useState<FilterTab>('All');
  const [query, setQuery] = useState('');

  const syncCopy = formatWorkspaceSyncCopy(firestoreStatus, isDemoMode);
  const metrics = useMemo(() => computeDashboardCaseMetrics(cases), [cases]);

  const activeVisibleCases = useMemo(() => cases.filter((c) => !isCaseArchived(c)), [cases]);

  const filteredCases = useMemo(() => {
    return activeVisibleCases.filter((c) => {
      const matchesFilter =
        filter === 'All'
          ? true
          : filter === 'In Progress'
            ? c.status === 'In Progress' || c.status === 'Escalated'
            : c.status === filter;

      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        c.merchant.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.referenceCode.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q);

      return matchesFilter && matchesQuery;
    });
  }, [activeVisibleCases, filter, query]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#827992] dark:text-[#B4ABC7]">
            {isDemoMode ? t.nav.demoMode : t.cases.subtitle}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
            {t.cases.title}
          </h1>
        </div>

        <Link
          to="/app/intake"
          state={{ freshStart: true }}
          className={cn(
            buttonVariants({ variant: 'primary', size: 'md' }),
            'shrink-0 w-full sm:w-auto'
          )}
        >
          <Plus className="w-4 h-4" />
          <span>{t.cases.newGrievance}</span>
        </Link>
      </div>

      {/* Consumer-Friendly Sync Notice (Never silently falls back to synthetic data) */}
      {!isDemoMode && (firestoreStatus === 'permission_denied' || firestoreStatus === 'offline') && (
        <StateCard
          variant="unavailable"
          title={syncCopy.title}
          description={syncCopy.detail}
          actionLabel="Retry"
          actionDisabled={firestoreLoading}
          onAction={() => void checkFirestoreReadiness()}
        />
      )}

      {/* Equal-Height Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
        <div className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#827992] dark:text-[#B4ABC7]">
            {t.cases.disputedTotalLabel}
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-[#171226] dark:text-white tabular-nums">
            {formatINRFromPaise(metrics.disputedTotalPaise)}
          </p>
          <p className="mt-1 text-xs text-[#827992] dark:text-[#9D93B3] tabular-nums">
            {t.cases.activeCasesLabel}: {metrics.activeCount}
          </p>
        </div>

        <div className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#827992] dark:text-[#B4ABC7]">
            {t.cases.tabs.actionNeeded}
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-[#6850C5] dark:text-[#C5B5FF] tabular-nums">
            {metrics.actionNeededCount}
          </p>
          <p className="mt-1 text-xs text-[#827992] dark:text-[#9D93B3]">
            {t.cases.inProgressLabel}
          </p>
        </div>

        <div className="h-full rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#827992] dark:text-[#B4ABC7]">
            {t.cases.resolvedLabel}
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-[#27866A] dark:text-[#5AD0AB] tabular-nums">
            {formatINRFromPaise(metrics.recoveredTotalPaise)}
          </p>
          <p className="mt-1 text-xs text-[#827992] dark:text-[#9D93B3]">
            {isDemoMode ? t.nav.demoMode : t.cases.tabs.resolved}
          </p>
        </div>
      </section>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter cases by status"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 overflow-x-auto max-w-full"
        >
          {(['All', 'Action Needed', 'In Progress', 'Resolved'] as FilterTab[]).map((tab) => {
            const tabLabelMap: Record<FilterTab, string> = {
              All: t.cases.tabs.all,
              'Action Needed': t.cases.tabs.actionNeeded,
              'In Progress': t.cases.tabs.inProgress,
              Resolved: t.cases.tabs.resolved,
            };
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={filter === tab}
                onClick={() => setFilter(tab)}
                className={cn(
                  'min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  filter === tab
                    ? 'bg-[#ECE7FF] text-[#4B369E] dark:bg-[#6850C5]/30 dark:text-[#C5B5FF]'
                    : 'text-[#827992] dark:text-[#B4ABC7] hover:text-[#201C36] dark:hover:text-white'
                )}
              >
                {tabLabelMap[tab]}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#827992] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="search"
            aria-label={t.cases.searchPlaceholder}
            placeholder={t.cases.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Cases List */}
      {!isDemoMode && firestoreLoading ? (
        <StateCard
          variant="loading"
          title={t.cases.loadingTitle}
          description={t.cases.loadingDescription}
        />
      ) : filteredCases.length === 0 ? (
        <StateCard
          variant="empty"
          title={
            activeVisibleCases.length === 0 ? t.cases.emptyTitle : t.cases.noMatchesTitle
          }
          description={
            activeVisibleCases.length === 0
              ? t.cases.emptyDescription
              : t.cases.noMatchesDescription
          }
          actionNode={
            activeVisibleCases.length > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFilter('All');
                  setQuery('');
                }}
              >
                {t.cases.resetFilters}
              </Button>
            ) : (
              <Link
                to="/app/intake"
                state={{ freshStart: true }}
                className={buttonVariants({ variant: 'primary', size: 'sm' })}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.cases.newGrievance}</span>
              </Link>
            )
          }
        />
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12 overflow-hidden">
          {filteredCases.map((item) => {
            const StatusIcon = STATUS_STYLE[item.status].icon;
            return (
              <Link
                key={item.id}
                to={`/app/cases/${item.id}`}
                className="block p-5 sm:p-6 hover:bg-[#F4F5F9]/60 dark:hover:bg-white/4 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#827992] dark:text-[#B4ABC7]">
                      <span className="font-mono-tabular font-medium text-[#201C36] dark:text-[#E5DEF5]">
                        {item.referenceCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 font-semibold',
                          STATUS_STYLE[item.status].text
                        )}
                      >
                        <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.status}</span>
                      </span>
                    </div>

                    <h2 className="text-base font-semibold text-[#171226] dark:text-white">
                      {item.merchant}
                    </h2>

                    <p className="text-sm text-[#827992] dark:text-[#B4ABC7] line-clamp-2">
                      {item.title}
                    </p>

                    <p className="text-xs text-[#827992] dark:text-[#9D93B3] pt-0.5">
                      {item.nextDeadline} · {item.updatedAt}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <span className="text-lg sm:text-xl font-bold text-[#171226] dark:text-white tabular-nums">
                      {typeof item.disputedAmountPaise === 'number'
                        ? formatINRFromPaise(item.disputedAmountPaise)
                        : formatINR(item.disputedAmount)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF]">
                      <span>{at.openTimeline}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
