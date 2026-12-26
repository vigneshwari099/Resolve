import React, { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  LogOut,
  Settings,
  User,
} from 'lucide-react';
import { useApp } from '@/src/context/AppContext';
import { getAccountUiTranslations } from '@/src/i18n/translations';
import { extractUserFirstName, getUserInitials } from '@/src/lib/userDisplay';
import { cn } from '@/src/lib/utils';

export interface AccountMenuProps {
  variant?: 'header' | 'sidebar' | 'mobile-header';
  align?: 'left' | 'right';
  placement?: 'bottom' | 'top';
  className?: string;
  testId?: string;
}

export const AccountMenu: React.FC<AccountMenuProps> = ({
  variant = 'header',
  align = 'right',
  placement = 'bottom',
  className,
  testId = 'account-menu',
}) => {
  const navigate = useNavigate();
  const { language, user, isDemoMode, signOutUser, exitDemoMode } = useApp();
  const at = getAccountUiTranslations(language);

  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  // Reset image fallback state when user photo URL changes
  useEffect(() => {
    setImgError(false);
  }, [user.photoURL]);

  // Close menu on outside click or touch
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  // Move focus cleanly into menu items when opened
  useEffect(() => {
    if (open) {
      const target = itemRefs.current[focusedIndex] ?? itemRefs.current[0];
      target?.focus();
    }
  }, [open, focusedIndex]);

  const showPhoto = Boolean(user.photoURL && !imgError);
  const initials = getUserInitials(user.displayName, user.email);
  const shortTriggerName = extractUserFirstName(user.displayName) || user.displayName;
  const workspacePath = !isDemoMode && !user.emailVerified ? '/verify-email' : '/app';

  const handleNavigate = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (isDemoMode) {
        exitDemoMode();
      } else {
        await signOutUser();
      }
      setOpen(false);
      navigate('/', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const menuActions = [
    {
      key: 'workspace',
      label: at.myWorkspace,
      icon: Briefcase,
      destructive: false,
      onSelect: () => handleNavigate(workspacePath),
    },
    {
      key: 'profile',
      label: at.myProfile,
      icon: User,
      destructive: false,
      onSelect: () => handleNavigate('/app/profile#account'),
    },
    {
      key: 'settings',
      label: at.settings,
      icon: Settings,
      destructive: false,
      onSelect: () => handleNavigate('/app/profile#settings'),
    },
    {
      key: 'signout',
      label: signingOut ? at.signingOut : at.signOut,
      icon: LogOut,
      destructive: true,
      onSelect: () => void handleSignOut(),
    },
  ] as const;

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      if (!open && e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIndex(0);
        setOpen(true);
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const count = menuActions.length;
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % count);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + count) % count);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setFocusedIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setFocusedIndex(count - 1);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const renderAvatar = (sizeClass = 'w-8 h-8 text-xs') =>
    showPhoto ? (
      <img
        src={user.photoURL!}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={cn(
          sizeClass,
          'rounded-full object-cover shrink-0 border border-[#6850C5]/20 dark:border-[#C5B5FF]/25'
        )}
      />
    ) : (
      <span
        aria-hidden="true"
        className={cn(
          sizeClass,
          'rounded-full bg-[#ECE7FF] dark:bg-[#6850C5]/30 text-[#4B369E] dark:text-[#C5B5FF] font-semibold flex items-center justify-center shrink-0'
        )}
      >
        {initials}
      </span>
    );

  const statusLine = isDemoMode
    ? at.demoAccount
    : user.emailVerified
      ? at.verifiedAccount
      : at.verificationRequired;

  return (
    <div ref={containerRef} data-testid={testId} className={cn('relative', className)}>
      {variant === 'sidebar' ? (
        <button
          ref={triggerRef}
          type="button"
          data-testid={`${testId}-trigger`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={`${at.accountMenuAria} — ${user.displayName}`}
          onClick={() => {
            setFocusedIndex(0);
            setOpen((prev) => !prev);
          }}
          onKeyDown={handleTriggerKeyDown}
          className="w-full min-h-[52px] px-2.5 py-2 rounded-xl flex items-center gap-3 text-left hover:bg-[#F4F5F9] dark:hover:bg-white/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6850C5] transition-colors cursor-pointer"
        >
          {renderAvatar('w-9 h-9 text-xs')}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#171226] dark:text-white truncate">
              {user.displayName}
            </p>
            <p className="text-[11px] text-[#6C637E] dark:text-[#B4ABC7] flex items-center gap-1 truncate">
              {!isDemoMode && user.emailVerified && (
                <CheckCircle2
                  className="w-3 h-3 text-[#27866A] dark:text-[#5AD0AB] shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{statusLine}</span>
            </p>
          </div>
          <ChevronDown
            className={cn(
              'w-4 h-4 text-[#827992] dark:text-[#B4ABC7] shrink-0 transition-transform duration-150',
              open && 'rotate-180'
            )}
            aria-hidden="true"
          />
        </button>
      ) : variant === 'mobile-header' ? (
        <button
          ref={triggerRef}
          type="button"
          data-testid={`${testId}-trigger`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={`${at.accountMenuAria} — ${user.displayName}`}
          onClick={() => {
            setFocusedIndex(0);
            setOpen((prev) => !prev);
          }}
          onKeyDown={handleTriggerKeyDown}
          className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-[#ECE7FF]/60 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6850C5] transition-colors cursor-pointer"
        >
          {renderAvatar('w-8 h-8 text-xs')}
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          data-testid={`${testId}-trigger`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={`${at.accountMenuAria} — ${user.displayName}`}
          onClick={() => {
            setFocusedIndex(0);
            setOpen((prev) => !prev);
          }}
          onKeyDown={handleTriggerKeyDown}
          className="min-h-[40px] pl-1.5 pr-2.5 py-1 rounded-full bg-white dark:bg-[#201936] border border-[#201C36]/12 dark:border-[#C5B5FF]/18 hover:border-[#6850C5]/45 dark:hover:border-[#C5B5FF]/40 flex items-center gap-2 text-sm font-medium text-[#171226] dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6850C5] transition-colors cursor-pointer"
        >
          {renderAvatar('w-7 h-7 text-[11px]')}
          <span className="max-w-[120px] truncate hidden sm:inline text-xs font-semibold">
            {shortTriggerName}
          </span>
          <ChevronDown
            className={cn(
              'w-3.5 h-3.5 text-[#827992] dark:text-[#B4ABC7] shrink-0 transition-transform duration-150',
              open && 'rotate-180'
            )}
            aria-hidden="true"
          />
        </button>
      )}

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={at.accountMenuAria}
          data-testid={`${testId}-dropdown`}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            'absolute z-50 w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/10 dark:border-[#C5B5FF]/16 shadow-[0_14px_40px_rgba(23,18,38,0.14)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.45)] overflow-hidden',
            placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
            align === 'left' ? 'left-0' : 'right-0'
          )}
        >
          {/* User Identity Header */}
          <div className="px-4 py-3.5 border-b border-[#201C36]/8 dark:border-[#C5B5FF]/12 flex items-center gap-3">
            {renderAvatar('w-10 h-10 text-sm')}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#171226] dark:text-white truncate">
                {user.displayName}
              </p>
              {user.email && (
                <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7] truncate">
                  {user.email}
                </p>
              )}
              <p className="mt-0.5 text-[11px] font-medium text-[#5C5470] dark:text-[#C5B5FF] flex items-center gap-1">
                {!isDemoMode && user.emailVerified && (
                  <CheckCircle2
                    className="w-3 h-3 text-[#27866A] dark:text-[#5AD0AB] shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{statusLine}</span>
              </p>
            </div>
          </div>

          {/* Menu Items */}
          <div className="p-1.5 space-y-0.5">
            {menuActions.map((action, index) => {
              const Icon = action.icon;
              const isSignOut = action.key === 'signout';
              return (
                <React.Fragment key={action.key}>
                  {isSignOut && (
                    <div
                      role="separator"
                      className="my-1.5 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12"
                    />
                  )}
                  <button
                    ref={(el) => {
                      itemRefs.current[index] = el;
                    }}
                    type="button"
                    role="menuitem"
                    disabled={isSignOut && signingOut}
                    data-testid={`${testId}-item-${action.key}`}
                    onClick={action.onSelect}
                    className={cn(
                      'w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-sm font-medium text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6850C5] cursor-pointer',
                      action.destructive
                        ? 'text-[#C43B4B] dark:text-[#FF8A98] hover:bg-[#FCECEF] dark:hover:bg-[#C43B4B]/15'
                        : 'text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#F4F5F9] dark:hover:bg-white/8'
                    )}
                  >
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0',
                        action.destructive
                          ? 'text-[#C43B4B] dark:text-[#FF8A98]'
                          : 'text-[#6850C5] dark:text-[#C5B5FF]'
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">{action.label}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
