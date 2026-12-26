import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  Compass,
  Home,
  MessageSquarePlus,
  Mic,
  Paperclip,
  User,
  X,
} from 'lucide-react';
import { AccountMenu } from '@/src/components/AccountMenu';
import { BrandLogo } from '@/src/components/BrandLogo';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { useApp } from '@/src/context/AppContext';
import { COPY, getAccountUiTranslations, getTranslations } from '@/src/i18n/translations';
import { cn } from '@/src/lib/utils';

const WORKSPACE_DIRECTORY = [
  { num: '01', label: 'Public Landing', path: '/' },
  { num: '02', label: 'Create Account', path: '/signup' },
  { num: '03', label: 'Sign In', path: '/login' },
  { num: '04', label: 'Language & Onboarding', path: '/onboarding' },
  { num: '05', label: 'Home Dashboard', path: '/app' },
  { num: '05b', label: 'Guided Grievance Intake', path: '/app/intake' },
  { num: '06', label: 'Voice Assistant', path: '/app/voice' },
  { num: '07', label: 'Supporting Evidence', path: '/app/evidence' },
  { num: '08', label: 'Case Preparation', path: '/app/processing' },
  { num: '09', label: 'Investigation Results', path: '/app/investigation' },
  { num: '10', label: 'Complaint Review', path: '/app/review' },
  { num: '11', label: 'My Cases', path: '/app/cases' },
  { num: '12', label: 'Case Timeline', path: '/app/cases/case-101' },
  { num: '13', label: 'Notifications & Updates', path: '/app/updates' },
  { num: '14', label: 'Profile & Settings', path: '/app/profile' },
  { num: '15', label: 'Resolution Summary', path: '/app/resolved' },
  { num: '16', label: 'AI Intelligence Lab', path: '/lab' },
];

export const AppShell: React.FC = () => {
  const { language, setLanguage, unreadCount, user, exitDemoMode } = useApp();
  const copy = COPY[language];
  const t = getTranslations(language);
  const at = getAccountUiTranslations(language);
  const location = useLocation();
  const [directoryOpen, setDirectoryOpen] = useState(false);

  // Close drawer cleanly on Escape key for keyboard accessibility
  useEffect(() => {
    if (!directoryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDirectoryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [directoryOpen]);

  const primaryTabs = [
    { to: '/app', label: copy.nav.home, icon: Home, end: true },
    { to: '/app/cases', label: copy.nav.cases, icon: Briefcase, end: false },
    {
      to: '/app/updates',
      label: copy.nav.updates,
      icon: Bell,
      end: false,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    { to: '/app/profile', label: copy.nav.profile, icon: User, end: false },
  ];

  const workspaceShortcuts = [
    { to: '/app/intake', label: t.cases.newGrievance, icon: MessageSquarePlus },
    { to: '/app/voice', label: copy.nav.voice, icon: Mic },
    { to: '/app/evidence', label: copy.nav.evidence, icon: Paperclip },
  ];

  return (
    <div className="min-h-screen bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#F4F5F9] flex flex-col lg:flex-row">
      {/* Desktop Sidebar — Mutually Exclusive with Mobile Header (hidden below lg) */}
      <aside
        data-brand-viewport="desktop"
        className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-[#201936] border-r border-[#201C36]/8 dark:border-[#C5B5FF]/12 z-30"
      >
        <div className="flex items-center justify-between h-[72px] px-6 border-b border-[#201C36]/6 dark:border-[#C5B5FF]/10">
          <Link to="/" aria-label="Resolve — Life, simplified." className="min-h-[44px] flex items-center">
            <BrandLogo variant="compact" size="md" showTagline />
          </Link>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-6 overflow-y-auto" aria-label="Primary navigation">
          <div className="space-y-1">
            {primaryTabs.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap',
                      isActive
                        ? 'bg-[#ECE7FF] text-[#4B369E] dark:bg-[#6850C5]/25 dark:text-[#C5B5FF]'
                        : 'text-[#827992] dark:text-[#B4ABC7] hover:bg-[#F4F5F9] dark:hover:bg-white/6 hover:text-[#201C36] dark:hover:text-white'
                    )
                  }
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      aria-label={`${item.badge} unread updates`}
                      className="text-xs font-semibold tabular-nums text-[#6850C5] dark:text-[#C5B5FF]"
                    >
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>

          <div className="pt-5 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-1">
            <p className="px-3.5 pb-1.5 text-xs font-medium text-[#827992] dark:text-[#9D93B3]">
              {at.quickActions}
            </p>
            {workspaceShortcuts.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  state={item.to === '/app/intake' ? { freshStart: true } : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap',
                      isActive
                        ? 'bg-[#ECE7FF] text-[#4B369E] dark:bg-[#6850C5]/25 dark:text-[#C5B5FF]'
                        : 'text-[#827992] dark:text-[#B4ABC7] hover:bg-[#F4F5F9] dark:hover:bg-white/6 hover:text-[#201C36] dark:hover:text-white'
                    )
                  }
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>

        <div className="p-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-medium text-[#827992] dark:text-[#9D93B3]">
              {t.nav.languageLabel}
            </span>
            <LanguageSelector
              value={language}
              onChange={setLanguage}
              variant="compact"
              align="left"
              testId="sidebar-language-selector"
            />
          </div>

          {user.isDemoMode && (
            <button
              type="button"
              onClick={() => setDirectoryOpen(true)}
              className="w-full flex items-center justify-between min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#201C36] dark:text-[#F4F5F9] bg-[#F4F5F9] dark:bg-[#292045] hover:bg-[#ECE7FF] dark:hover:bg-[#352957] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" aria-hidden="true" />
                <span>Demo Walkthrough</span>
              </span>
              <span className="text-[#827992] dark:text-[#B4ABC7]">Jump</span>
            </button>
          )}

          <AccountMenu
            variant="sidebar"
            align="left"
            placement="top"
            testId="sidebar-account-menu"
          />
          {user.isDemoMode && (
            <div className="px-2.5">
              <Link
                to="/login"
                onClick={exitDemoMode}
                className="inline-block text-[11px] font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline"
              >
                {at.exitDemoSignIn}
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Compact Header (56px) — Mutually Exclusive with Desktop Sidebar (hidden at lg+) */}
      <header
        data-brand-viewport="mobile"
        className="lg:hidden sticky top-0 z-30 h-14 px-4 pt-safe bg-white/92 dark:bg-[#201936]/92 backdrop-blur-md border-b border-[#201C36]/8 dark:border-[#C5B5FF]/12 flex items-center justify-between"
      >
        <Link to="/" aria-label="Resolve landing page" className="min-h-[44px] flex items-center">
          <BrandLogo variant="compact" size="sm" />
        </Link>

        <div className="flex items-center gap-1.5">
          <LanguageSelector
            value={language}
            onChange={setLanguage}
            variant="compact"
            align="right"
            testId="mobile-header-language-selector"
          />
          <Link
            to="/app/voice"
            aria-label={t.nav.voiceAssistant}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6850C5] dark:text-[#C5B5FF] hover:bg-[#ECE7FF]/60 dark:hover:bg-white/10 transition-colors"
          >
            <Mic className="w-5 h-5" aria-hidden="true" />
          </Link>
          {user.isDemoMode && (
            <button
              type="button"
              onClick={() => setDirectoryOpen(true)}
              aria-label="Open demo walkthrough navigation"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#827992] dark:text-[#B4ABC7] hover:bg-[#201C36]/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Compass className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          <AccountMenu
            variant="mobile-header"
            align="right"
            placement="bottom"
            testId="mobile-header-account-menu"
          />
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-28 lg:pb-12 min-w-0">
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-9">
          <Outlet />
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (64px + safe-area) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#201936]/95 backdrop-blur-md border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 pb-safe"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto px-1">
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'relative flex flex-col items-center justify-center gap-1 min-h-[48px] text-[11px] font-medium transition-colors px-1',
                    isActive
                      ? 'text-[#6850C5] dark:text-[#C5B5FF]'
                      : 'text-[#827992] dark:text-[#9D93B3]'
                  )
                }
              >
                <span className="relative">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 text-[10px] font-bold tabular-nums text-[#6850C5] dark:text-[#C5B5FF]">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Demo Walkthrough Drawer (Shown only in Demo Mode) */}
      {directoryOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#171226]/55 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDirectoryOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Resolve Walkthrough Navigation"
            className="w-full max-w-sm bg-white dark:bg-[#201936] h-full shadow-2xl flex flex-col border-l border-[#201C36]/10 dark:border-[#C5B5FF]/15"
          >
            <div className="flex items-center justify-between px-6 h-16 border-b border-[#201C36]/8 dark:border-[#C5B5FF]/12">
              <div>
                <h2 className="text-base font-semibold text-[#201C36] dark:text-white">
                  Demo Walkthrough
                </h2>
                <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                  Jump across Resolve experiences
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDirectoryOpen(false)}
                aria-label="Close navigation drawer"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#827992] hover:bg-[#F4F5F9] dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 divide-y divide-[#201C36]/6 dark:divide-[#C5B5FF]/10">
              {WORKSPACE_DIRECTORY.map((screen) => {
                const active = location.pathname === screen.path;
                return (
                  <Link
                    key={screen.path}
                    to={screen.path}
                    onClick={() => setDirectoryOpen(false)}
                    className={cn(
                      'flex items-center justify-between min-h-[46px] px-3 py-2.5 text-sm transition-colors rounded-lg',
                      active
                        ? 'text-[#6850C5] dark:text-[#C5B5FF] font-semibold bg-[#ECE7FF]/60 dark:bg-[#6850C5]/20'
                        : 'text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#F4F5F9] dark:hover:bg-white/6'
                    )}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tabular text-xs text-[#827992] dark:text-[#9D93B3] shrink-0">
                        {screen.num}
                      </span>
                      <span className="truncate">{screen.label}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
