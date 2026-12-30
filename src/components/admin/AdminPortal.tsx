import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, deleteField, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  LayoutDashboard,
  PieChart,
  Users,
  Table2,
  FolderSearch,
  Bug,
  ShieldCheck,
  SlidersHorizontal,
  ArrowLeft,
  LogOut,
  Menu,
  X,
  Plus,
  Zap,
  Wrench,
  WifiOff,
  ShieldAlert,
  RefreshCw,
  Search,
} from 'lucide-react';
import { mergeUniqueAdminUsers } from '../../lib/adminUserSearch';
import {
  db,
  getUserFriendlyError,
  isPrimaryAdminEmailAddress,
  isRateLimitError,
} from '../../lib/firebase';
import { buildLegacyUserProfileCleanupPatch } from '../../lib/validation';
import {
  AdminAuditLog,
  AdminSubTab,
  AppConfig,
  AuthUser,
  BugReport,
  SyncStatus,
  UserProfile,
  WorkspaceSettings,
} from '../../types';
import { AdminOverviewView } from './AdminOverviewView';
import { AdminAnalyticsView } from './AdminAnalyticsView';
import { AdminUsersView } from './AdminUsersView';
import { AdminWorkspaceInspector } from './AdminWorkspaceInspector';
import { AdminUserFinderModal } from './AdminUserFinderModal';
import {
  AdminAuditLogView,
  AdminPlatformConfigView,
  AdminSupportDeskView,
} from './AdminSupportAndGovernanceViews';
import { BrandMark } from '../BrandMark';
import { PageErrorBoundary } from '../PageErrorBoundary';
import { primaryBtnClass, secondaryBtnClass } from '../ui/WorkspaceUI';
import { cn } from '../../lib/utils';

interface SidebarItem {
  id: AdminSubTab;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}

const NAV_GROUPS: { label: string; items: SidebarItem[] }[] = [
  {
    label: 'Overview',
    items: [
      { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'analytics', label: 'Analytics', icon: PieChart },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'users', label: 'Users Directory', icon: Users },
      { id: 'spreadsheet', label: 'Data Grid', icon: Table2 },
      { id: 'inspector', label: 'Account Details', icon: FolderSearch },
      { id: 'reports', label: 'Support Desk', icon: Bug },
    ],
  },
  {
    label: 'Governance',
    items: [
      { id: 'audit', label: 'Audit Log', icon: ShieldCheck },
      { id: 'config', label: 'Platform Config', icon: SlidersHorizontal },
    ],
  },
];

const TAB_META: Record<AdminSubTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Admin Overview',
    subtitle: 'Live account growth, merchant profit, support queue, and recent admin activity.',
  },
  analytics: {
    title: 'Platform & Growth Analytics',
    subtitle: 'Account growth velocity, merchant performance, and support resolution metrics.',
  },
  users: {
    title: 'Users Directory',
    subtitle: 'Create, search, filter, edit, suspend, and bulk-manage registered user accounts.',
  },
  spreadsheet: {
    title: 'Account Data Grid',
    subtitle: 'High-density inline management with customizable columns and CSV export.',
  },
  inspector: {
    title: 'Account Details',
    subtitle: 'View and update merchant profile, contact info, address, and profit summary.',
  },
  reports: {
    title: 'Support Ticket Desk',
    subtitle: 'Triage user issues, escalate severity, inspect reporters, and close tickets.',
  },
  audit: {
    title: 'Admin Audit Log',
    subtitle: 'Immutable, append-only record of every administrative action.',
  },
  config: {
    title: 'Platform Config',
    subtitle: 'Manage global announcement banners and maintenance lockouts.',
  },
};

export function AdminPortal({
  actor,
  settings,
  subTab,
  appConfig,
  onSubTab,
  onOpenMerchantApp,
  onSignOut,
  onNotify,
  isOnline,
  syncStatus,
  onRetrySync,
}: {
  actor: AuthUser;
  settings?: WorkspaceSettings | null;
  subTab: AdminSubTab;
  appConfig: AppConfig | null;
  onSubTab: (tab: AdminSubTab) => void;
  onOpenMerchantApp: () => void;
  onSignOut: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  isOnline: boolean;
  syncStatus?: SyncStatus;
  onRetrySync?: () => void | Promise<unknown>;
}) {
  const effectiveSyncStatus: SyncStatus = syncStatus ?? (isOnline ? 'online' : 'offline');
  const [retryingSync, setRetryingSync] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [findUserOpen, setFindUserOpen] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');
  const [inspectedUserId, setInspectedUserId] = useState('');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [discoveredUsers, setDiscoveredUsers] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [reports, setReports] = useState<BugReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [listenerError, setListenerError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const config = appConfig ?? { announcement: '', maintenanceMode: false };
  const needsAuditLogs = subTab === 'overview' || subTab === 'audit';
  const allUsers = useMemo(
    () => mergeUniqueAdminUsers(users, discoveredUsers),
    [users, discoveredUsers]
  );

  const handleUsersDiscovered = (found: UserProfile[]) => {
    if (found.length === 0) return;
    setDiscoveredUsers((prev) => mergeUniqueAdminUsers(prev, found));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setFindUserOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!actor.isAdmin || !actor.emailVerified) return;
    setListenerError(null);

    const handleErr = (label: string, err: unknown) => {
      if (isRateLimitError(err)) {
        setListenerError('Too many requests right now. Please wait a few seconds and click Retry.');
      } else {
        setListenerError(getUserFriendlyError(err, `Unable to sync ${label}.`));
      }
      console.warn(`Admin ${label} listener error:`, err);
    };

    const handledCleanupIds = new Set<string>();
    const unsubUsers = onSnapshot(
      query(collection(db, 'userProfiles'), limit(200)),
      (snap) => {
        const nextUsers: UserProfile[] = [];
        snap.docs.forEach((d) => {
          const data = d.data() as Omit<UserProfile, 'id'>;
          if (isPrimaryAdminEmailAddress(data.email)) {
            if (!handledCleanupIds.has(`del:${d.id}`)) {
              handledCleanupIds.add(`del:${d.id}`);
              void deleteDoc(doc(db, 'userProfiles', d.id)).catch(() => {});
            }
            return;
          }
          if (!isPrimaryAdminEmailAddress(data.email) && data.role === 'admin') {
            data.role = 'user';
            if (!handledCleanupIds.has(`demote:${d.id}`)) {
              handledCleanupIds.add(`demote:${d.id}`);
              void updateDoc(doc(db, 'userProfiles', d.id), {
                role: 'user',
                ...buildLegacyUserProfileCleanupPatch(() => deleteField()),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }
          nextUsers.push({ id: d.id, ...data });
        });
        setUsers(nextUsers);
        setUsersLoading(false);
        setListenerError(null);
      },
      (err) => {
        setUsersLoading(false);
        handleErr('users', err);
      }
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'bugReports'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setReports(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BugReport, 'id'>) })));
        setReportsLoading(false);
        setListenerError(null);
      },
      (err) => {
        setReportsLoading(false);
        handleErr('support tickets', err);
      }
    );

    return () => {
      unsubUsers();
      unsubReports();
    };
  }, [actor.isAdmin, actor.emailVerified, retryTick]);

  // Lazy-attach audit logs listener only when viewing Overview or Audit Log tabs
  useEffect(() => {
    if (!actor.isAdmin || !actor.emailVerified || !needsAuditLogs) return;
    setAuditLoading(true);

    const unsubAudit = onSnapshot(
      query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAuditLog, 'id'>) }))
        );
        setAuditLoading(false);
      },
      (err) => {
        setAuditLoading(false);
        if (isRateLimitError(err)) {
          setListenerError('Too many requests right now. Please wait a few seconds and click Retry.');
        }
        console.warn('Admin auditLogs listener error:', err);
      }
    );

    return () => {
      unsubAudit();
    };
  }, [actor.isAdmin, actor.emailVerified, needsAuditLogs, retryTick]);

  const openTicketCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports]
  );

  const isPrimaryAdminOnly = Boolean(actor.isPrimaryAdminEmail);
  const manualAdminName = isPrimaryAdminOnly
    ? 'Administrator'
    : settings?.userName?.trim() || 'Administrator';
  const initials = (isPrimaryAdminOnly ? actor.email : settings?.userName?.trim() || actor.email || 'A')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleInspectUser = (userId: string) => {
    setInspectedUserId(userId);
    onSubTab('inspector');
    setSidebarOpen(false);
  };

  if (!actor.isAdmin || !actor.emailVerified) {
    return (
      <div className="min-h-screen bento-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-[24px] shadow-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto">
            <ShieldAlert size={24} />
          </div>
          <h1 className="text-[20px] font-bold text-[#0F172A]">Administrator Access Required</h1>
          <p className="text-[14px] text-[#64748B]">
            This portal is restricted to verified Billvuz administrators.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button type="button" onClick={onOpenMerchantApp} className={secondaryBtnClass}>
              Back to Workspace
            </button>
          </div>
        </div>
      </div>
    );
  }

  const meta = TAB_META[subTab] || TAB_META.overview;

  const renderSidebarInner = () => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-[#EEF2F6] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark className="w-9 h-9 rounded-[12px]" alt="Billvuz" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold tracking-[-0.02em] text-[#0F172A] leading-tight truncate">
              Billvuz
            </p>
            <p className="text-[11px] font-semibold text-[#2563EB] leading-tight">Admin Portal</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close admin menu"
          className="lg:hidden w-8 h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF]"
        >
          <X size={17} />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8] mb-1.5">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSubTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-2.5 px-3 h-10 rounded-xl text-[13px] transition-colors',
                    isActive
                      ? 'bg-[#2563EB] text-white font-semibold shadow-sm'
                      : 'text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] font-medium'
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon size={16} strokeWidth={1.9} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'reports' && openTicketCount > 0 && (
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0',
                        isActive ? 'bg-white/20 text-white' : 'bg-[#FFFBEB] text-[#D97706]'
                      )}
                    >
                      {openTicketCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer Switcher & Account */}
      <div className="p-3.5 border-t border-[#EEF2F6] bg-[#F8FAFC]/80 space-y-2.5 shrink-0">
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white text-[12px] font-bold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-[#0F172A] truncate">
              {manualAdminName}
            </p>
            <p className="text-[11px] text-[#64748B] truncate font-mono">{actor.email}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {!isPrimaryAdminOnly && (
            <button
              type="button"
              onClick={onOpenMerchantApp}
              className="w-full flex items-center justify-center gap-2 h-9 rounded-full text-[12px] font-semibold text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD]"
            >
              <ArrowLeft size={14} />
              Open Merchant App
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 h-9 rounded-full text-[12px] font-semibold text-[#DC2626] bg-white border border-[#E2E8F0] hover:bg-[#FEF2F2] hover:border-[#FECACA]"
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bento-canvas text-[#0F172A] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white border-r border-[#E2E8F0]/90 sticky top-0 h-screen z-30">
        {renderSidebarInner()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-[#0F172A]/30 z-40"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        aria-label="Admin portal navigation"
        className={cn(
          'lg:hidden fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white border-r border-[#E2E8F0] shadow-capsule z-50 transition-transform duration-200 ease-out',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {renderSidebarInner()}
      </aside>

      {/* Main Portal Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top 64px Breadcrumb Header */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 bg-white/95 border-b border-[#E2E8F0]/90 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden w-9 h-9 rounded-full border border-[#E2E8F0] bg-white flex items-center justify-center text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD]"
            >
              <Menu size={18} />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-[14px]">
              <span className="hidden sm:inline text-[#94A3B8] font-medium">Admin Portal</span>
              <span className="hidden sm:inline text-[#CBD5E1]">/</span>
              <span className="font-semibold text-[#0F172A] truncate">{meta.title}</span>
            </div>
            {effectiveSyncStatus !== 'online' && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap border',
                  effectiveSyncStatus === 'reconnecting'
                    ? 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]'
                    : 'text-[#DC2626] bg-[#FEF2F2] border-[#FECACA]'
                )}
              >
                {effectiveSyncStatus === 'reconnecting' ? (
                  <RefreshCw size={11} className="animate-spin" />
                ) : (
                  <WifiOff size={12} />
                )}
                {effectiveSyncStatus === 'reconnecting' ? 'Reconnecting' : 'Offline'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setFindUserOpen(true)}
              aria-label="Find user"
              className={secondaryBtnClass}
            >
              <Search size={14} />
              <span className="hidden sm:inline">Find User</span>
            </button>
            {(subTab === 'users' || subTab === 'spreadsheet') && (
              <button
                type="button"
                onClick={() => setCreateUserOpen(true)}
                className={primaryBtnClass}
              >
                <Plus size={15} />
                <span className="hidden sm:inline">New Account</span>
              </button>
            )}
            {!isPrimaryAdminOnly && (
              <button
                type="button"
                onClick={onOpenMerchantApp}
                className={`${secondaryBtnClass} hidden sm:inline-flex`}
              >
                <ArrowLeft size={14} />
                <span>Merchant App</span>
              </button>
            )}
          </div>
        </header>

        {/* Offline Sync Notice */}
        {effectiveSyncStatus === 'offline' && (
          <div
            role="status"
            aria-live="polite"
            className="border-b px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5 text-[12px] bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <WifiOff size={13} className="text-[#DC2626] shrink-0" />
              Offline — unable to reach sync server. Cached records are shown.
            </span>
            <button
              type="button"
              disabled={retryingSync}
              onClick={async () => {
                setRetryingSync(true);
                try {
                  setListenerError(null);
                  await onRetrySync?.();
                  setRetryTick((n) => n + 1);
                } finally {
                  setRetryingSync(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 h-7 rounded-full border border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2] text-[11px] font-semibold bg-white transition-colors whitespace-nowrap"
            >
              <RefreshCw size={11} className={retryingSync ? 'animate-spin' : ''} />
              {retryingSync ? 'Checking...' : 'Retry'}
            </button>
          </div>
        )}

        {/* Active Maintenance Mode Notice for Admins */}
        {config?.maintenanceMode && (
          <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#92400E]">
            <span className="flex items-center gap-2 font-medium">
              <Wrench size={14} className="text-[#D97706] shrink-0" />
              Maintenance mode is currently <strong>active</strong> — non-admin users are locked out of their workspaces.
            </span>
            {subTab !== 'config' && (
              <button
                type="button"
                onClick={() => onSubTab('config')}
                className="font-semibold text-[#B45309] hover:text-[#92400E] underline underline-offset-2 whitespace-nowrap"
              >
                Manage in Platform Config
              </button>
            )}
          </div>
        )}

        {/* Content Body */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {listenerError && (
            <div className="rounded-[18px] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#DC2626]">
              <span>{listenerError}</span>
              <button
                type="button"
                onClick={() => {
                  setListenerError(null);
                  void onRetrySync?.();
                  setRetryTick((n) => n + 1);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full bg-white border border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2] text-[12px] font-semibold"
              >
                <RefreshCw size={13} />
                Retry
              </button>
            </div>
          )}

          <div className="space-y-1">
            <h1 className="text-[26px] sm:text-[28px] font-bold tracking-[-0.025em] text-[#0F172A]">
              {meta.title}
            </h1>
            <p className="text-[13px] text-[#64748B]">{meta.subtitle}</p>
          </div>

          <PageErrorBoundary
            key={subTab}
            pageName={`Admin - ${meta.title}`}
            onRetry={() => setRetryTick((n) => n + 1)}
          >
            {subTab === 'overview' && (
              <AdminOverviewView
                users={allUsers}
                reports={reports}
                auditLogs={auditLogs}
                onNavigateTab={onSubTab}
                onInspectUser={handleInspectUser}
                onFindUser={() => setFindUserOpen(true)}
              />
            )}

            {subTab === 'analytics' && <AdminAnalyticsView users={allUsers} reports={reports} />}

            {subTab === 'users' && (
              <AdminUsersView
                key="directory"
                mode="directory"
                actor={actor}
                users={allUsers}
                loading={usersLoading}
                searchQuery={directorySearch}
                onSearchQueryChange={setDirectorySearch}
                onUsersDiscovered={handleUsersDiscovered}
                createOpen={createUserOpen}
                onCreateOpenChange={setCreateUserOpen}
                onInspectUser={handleInspectUser}
                onNotify={onNotify}
              />
            )}

            {subTab === 'spreadsheet' && (
              <AdminUsersView
                key="grid"
                mode="grid"
                actor={actor}
                users={allUsers}
                loading={usersLoading}
                searchQuery={directorySearch}
                onSearchQueryChange={setDirectorySearch}
                onUsersDiscovered={handleUsersDiscovered}
                createOpen={createUserOpen}
                onCreateOpenChange={setCreateUserOpen}
                onInspectUser={handleInspectUser}
                onNotify={onNotify}
              />
            )}

            {subTab === 'inspector' && (
              <AdminWorkspaceInspector
                actor={actor}
                users={allUsers}
                selectedUserId={inspectedUserId}
                onSelectUserId={setInspectedUserId}
                onUsersDiscovered={handleUsersDiscovered}
                onNotify={onNotify}
              />
            )}

            {subTab === 'reports' && (
              <AdminSupportDeskView
                actor={actor}
                reports={reports}
                loading={reportsLoading}
                onInspectUser={handleInspectUser}
                onNotify={onNotify}
              />
            )}

            {subTab === 'audit' && <AdminAuditLogView logs={auditLogs} loading={auditLoading} />}

            {subTab === 'config' && (
              <AdminPlatformConfigView actor={actor} config={config} onNotify={onNotify} />
            )}
          </PageErrorBoundary>
        </main>
      </div>

      <AdminUserFinderModal
        open={findUserOpen}
        onClose={() => setFindUserOpen(false)}
        users={allUsers}
        onInspectUser={handleInspectUser}
        onOpenInDirectory={(nextSearch) => {
          setDirectorySearch(nextSearch);
          onSubTab('users');
        }}
        onUsersDiscovered={handleUsersDiscovered}
        onNotify={onNotify}
      />
    </div>
  );
}
