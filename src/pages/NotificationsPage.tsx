import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Bell, CheckCheck, Clock } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { StateCard } from '@/src/components/ui/StateCard';
import { useApp } from '@/src/context/AppContext';
import { formatWorkspaceSyncCopy } from '@/src/lib/consumerLabels';
import { cn } from '@/src/lib/utils';

type NotifFilter = 'All' | 'Unread' | 'Deadlines';

export const NotificationsPage: React.FC = () => {
  const {
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    unreadCount,
    isDemoMode,
    firestoreStatus,
    firestoreLoading,
    checkFirestoreReadiness,
  } = useApp();
  const [filter, setFilter] = useState<NotifFilter>('All');

  const syncCopy = formatWorkspaceSyncCopy(firestoreStatus, isDemoMode);

  const items = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'Unread') return n.unread;
      if (filter === 'Deadlines') return n.kind === 'Deadline' || n.kind === 'Action';
      return true;
    });
  }, [notifications, filter]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#827992] dark:text-[#B4ABC7]">
            {isDemoMode
              ? `Demo Mode · Sample updates · ${unreadCount} unread`
              : `Your case updates · ${unreadCount} unread`}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
            Notifications &amp; Updates
          </h1>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={unreadCount === 0}
          onClick={() => void markAllNotificationsRead()}
          className="self-start sm:self-auto"
        >
          <CheckCheck className="w-4 h-4" />
          <span>Mark all read</span>
        </Button>
      </div>

      {/* Consumer-Friendly Sync Notice */}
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

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter updates"
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 overflow-x-auto max-w-full"
      >
        {(['All', 'Unread', 'Deadlines'] as NotifFilter[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={filter === tab}
            onClick={() => setFilter(tab)}
            className={cn(
              'min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0',
              filter === tab
                ? 'bg-[#ECE7FF] text-[#4B369E] dark:bg-[#6850C5]/30 dark:text-[#C5B5FF]'
                : 'text-[#827992] dark:text-[#B4ABC7] hover:text-[#201C36] dark:hover:text-white'
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Updates Feed */}
      {!isDemoMode && firestoreLoading ? (
        <StateCard
          variant="loading"
          title="Loading your updates"
          description="Checking for recent case reminders and updates..."
        />
      ) : items.length === 0 ? (
        <StateCard
          variant="empty"
          icon={<Bell className="w-5 h-5" aria-hidden="true" />}
          title="You are all caught up"
          description={
            notifications.length === 0
              ? 'No updates have arrived for your cases yet.'
              : 'No updates match the selected filter.'
          }
          actionLabel={notifications.length > 0 ? 'Show all updates' : undefined}
          onAction={notifications.length > 0 ? () => setFilter('All') : undefined}
        />
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12 overflow-hidden">
          {items.map((item) => {
            const KindIcon =
              item.kind === 'Deadline' ? Clock : item.kind === 'Action' ? AlertCircle : Bell;
            return (
              <div
                key={item.id}
                className={cn(
                  'p-5 sm:p-6 transition-colors',
                  item.unread && 'bg-[#ECE7FF]/28 dark:bg-[#6850C5]/10'
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-[#F4F5F9] dark:bg-[#292045] text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0 mt-0.5">
                      <KindIcon className="w-4 h-4" />
                    </div>

                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#827992] dark:text-[#B4ABC7]">
                        <span className="font-mono-tabular font-semibold text-[#201C36] dark:text-[#E5DEF5]">
                          {item.caseRef}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.kind === 'Deadline' || item.kind === 'Action'
                              ? 'font-semibold text-[#6850C5] dark:text-[#C5B5FF]'
                              : ''
                          }
                        >
                          {item.kind}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.timestamp}</span>
                        {item.unread && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#6850C5] dark:bg-[#C5B5FF]" />
                              <span>Unread</span>
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="text-[15px] font-semibold text-[#171226] dark:text-white">
                        {item.title}
                      </h2>

                      <p className="text-sm leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
                        {item.detail}
                      </p>
                    </div>
                  </div>

                  <Link
                    to={`/app/cases/${item.caseId}`}
                    onClick={() => void markNotificationRead(item.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF] hover:underline shrink-0 min-h-[44px] sm:pl-2"
                  >
                    <span>Open case</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
