import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  FileText,
  History,
  Package,
  Truck,
  Warehouse,
  Users,
  Building2,
  GitBranch,
  UserCheck,
  Wallet,
  Receipt,
  BarChart3,
  Settings,
  LifeBuoy,
  Shield,
  LogOut,
  X,
  Zap,
  Table2,
  PieChart,
  Bug,
  SlidersHorizontal,
  WifiOff,
  Search,
  Bell,
  LayoutGrid,
  AlertTriangle,
  Clock,
  ChevronRight,
  FolderSearch,
  ShieldCheck,
  Wrench,
  RefreshCw,
} from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { cn } from '../../lib/utils';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatCurrency, isSafeImageUrl } from '../../lib/validation';
import { getNetSaleTotal } from '../../lib/billPermissions';
import { AdminSubTab, AuthUser, PageRoute, SyncStatus, WorkspaceSettings } from '../../types';

interface NavItem {
  id: PageRoute;
  label: string;
  desc?: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  adminSubTab?: AdminSubTab;
  visible?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const TOP_PILL_ROUTES: { id: PageRoute; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'pos', label: 'POS' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'products', label: 'Products' },
  { id: 'reports', label: 'Reports' },
];

export function prefetchRoute(_route: PageRoute) {}

export function AppShell({
  user,
  settings,
  activeRoute,
  adminSubTab,
  announcement,
  maintenanceMode,
  isOnline,
  syncStatus,
  onRetrySync,
  drawerOpen,
  onDrawerOpenChange,
  onNavigate,
  onAdminSubTab,
  onSignOut,
  isMobile = false,
  children,
}: {
  user: AuthUser;
  settings: WorkspaceSettings | null;
  activeRoute: PageRoute;
  adminSubTab: AdminSubTab;
  announcement?: string;
  maintenanceMode?: boolean;
  isOnline: boolean;
  syncStatus?: SyncStatus;
  onRetrySync?: () => void | Promise<unknown>;
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
  onNavigate: (route: PageRoute) => void;
  onAdminSubTab: (tab: AdminSubTab) => void;
  onSignOut: () => void;
  isMobile?: boolean;
  children: React.ReactNode;
}) {
  const effectiveSyncStatus: SyncStatus = syncStatus ?? (isOnline ? 'online' : 'offline');
  const [retryingSync, setRetryingSync] = useState(false);
  const { products, sales } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState('');
  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDrawerOpenChange(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [onDrawerOpenChange]);

  const groups: NavGroup[] = useMemo(
    () =>
      user.isAdmin && !isMobile
        ? [
            {
              label: 'Administration',
              items: [
                { id: 'admin', label: 'Admin Overview', desc: 'KPIs & growth', icon: LayoutDashboard, adminSubTab: 'overview' },
                { id: 'admin', label: 'Platform Analytics', desc: 'Platform insights', icon: PieChart, adminSubTab: 'analytics' },
                { id: 'admin', label: 'Users Directory', desc: 'Accounts & roles', icon: Users, adminSubTab: 'users' },
                { id: 'admin', label: 'Data Grid', desc: 'Inline management', icon: Table2, adminSubTab: 'spreadsheet' },
                { id: 'admin', label: 'Workspace Inspector', desc: 'Tenant records', icon: FolderSearch, adminSubTab: 'inspector' },
                { id: 'admin', label: 'Support Desk', desc: 'Tickets & triage', icon: Bug, adminSubTab: 'reports' },
                { id: 'admin', label: 'Audit Log', desc: 'Action history', icon: ShieldCheck, adminSubTab: 'audit' },
                { id: 'admin', label: 'Platform Config', desc: 'Banners & lock', icon: SlidersHorizontal, adminSubTab: 'config' },
              ],
            },
            {
              label: 'Workspace Modules',
              items: [
                { id: 'dashboard', label: 'Dashboard', desc: 'Live overview', icon: LayoutDashboard },
                { id: 'pos', label: 'Point of Sale', desc: 'Fast checkout', icon: ShoppingCart },
                { id: 'invoices', label: 'Invoices', desc: 'Manage bills', icon: FileText },
                { id: 'sales_history', label: 'Sales History', desc: 'All transactions', icon: History },
                { id: 'products', label: 'Products', desc: 'Stock & SKUs', icon: Package },
                { id: 'clients', label: 'Customers', desc: 'Client ledger', icon: Users },
                { id: 'expenses', label: 'Expenses', desc: 'Track spend', icon: Receipt },
                { id: 'reports', label: 'Reports & GST', desc: 'Tax summaries', icon: BarChart3 },
                { id: 'settings', label: 'Settings', desc: 'Store setup', icon: Settings },
                { id: 'contact', label: 'Support', desc: 'Help center', icon: LifeBuoy },
                { id: 'privacy', label: 'Privacy & Legal', desc: 'Policies & terms', icon: ShieldCheck },
              ],
            },
          ]
        : [
            {
              label: 'Sales & Billing',
              items: [
                { id: 'dashboard', label: 'Dashboard', desc: 'Live overview', icon: LayoutDashboard },
                { id: 'pos', label: 'Point of Sale', desc: 'Fast billing', icon: ShoppingCart },
                { id: 'invoices', label: 'Invoices', desc: 'Active bills', icon: FileText },
                { id: 'sales_history', label: 'Sales History', desc: 'Past orders', icon: History },
              ],
            },
            {
              label: 'Inventory & Supply',
              items: [
                { id: 'products', label: 'Products', desc: 'Stock & barcodes', icon: Package },
                {
                  id: 'purchases',
                  label: 'Purchases',
                  desc: 'Purchase orders',
                  icon: Truck,
                  visible: Boolean(settings?.enableWarehouse || settings?.enableSuppliers),
                },
                {
                  id: 'warehouses',
                  label: 'Warehouses',
                  desc: 'Storage depots',
                  icon: Warehouse,
                  visible: Boolean(settings?.enableWarehouse),
                },
                {
                  id: 'suppliers',
                  label: 'Suppliers',
                  desc: 'Vendor directory',
                  icon: Building2,
                  visible: settings?.enableSuppliers !== false,
                },
              ],
            },
            {
              label: 'People & Operations',
              items: [
                { id: 'clients', label: 'Customers', desc: 'Client ledger', icon: Users },
                { id: 'branches', label: 'Branches', desc: 'Store outlets', icon: GitBranch, visible: Boolean(settings?.enableBranch) },
                { id: 'staff', label: 'Staff & HRM', desc: 'Team records', icon: UserCheck, visible: Boolean(settings?.enableBranch) },
                { id: 'payroll', label: 'Payroll', desc: 'Salary payouts', icon: Wallet, visible: Boolean(settings?.enableBranch) },
              ],
            },
            {
              label: 'Finance & System',
              items: [
                { id: 'expenses', label: 'Expenses', desc: 'Business spend', icon: Receipt },
                { id: 'reports', label: 'Reports & GST', desc: 'Analytics & tax', icon: BarChart3 },
                { id: 'settings', label: 'Settings', desc: 'Preferences', icon: Settings },
                { id: 'contact', label: 'Support', desc: 'Get help', icon: LifeBuoy },
                { id: 'privacy', label: 'Privacy & Legal', desc: 'Policies & terms', icon: ShieldCheck },
              ],
            },
          ],
    [user.isAdmin, isMobile, settings?.enableWarehouse, settings?.enableSuppliers, settings?.enableBranch]
  );

  const filteredGroups = useMemo(() => {
    const q = drawerQuery.trim().toLowerCase();
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.visible !== false &&
            (!q ||
              item.label.toLowerCase().includes(q) ||
              (item.desc || '').toLowerCase().includes(q))
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, drawerQuery]);

  const railPrimaryItems: { id: PageRoute; label: string; icon: NavItem['icon'] }[] = useMemo(() => {
    const items: { id: PageRoute; label: string; icon: NavItem['icon'] }[] = [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'pos', label: 'Point of Sale', icon: ShoppingCart },
      { id: 'invoices', label: 'Invoices', icon: FileText },
      { id: 'products', label: 'Products', icon: Package },
      { id: 'clients', label: 'Customers', icon: Users },
      { id: 'reports', label: 'Reports & GST', icon: BarChart3 },
    ];
    if (user.isAdmin) {
      items.push({ id: 'admin', label: 'Admin Console', icon: Shield });
    }
    return items;
  }, [user.isAdmin]);

  const alerts = useMemo(() => {
    const lowStockMatches = products.filter(
      (p) => p.trackStock !== false && Number(p.stockQuantity) <= Number(p.minStockLevel ?? 5)
    );
    const unpaidMatches = sales.filter(
      (s) => s.paymentStatus === 'pending' || s.paymentStatus === 'partial'
    );
    return {
      lowStock: lowStockMatches.slice(0, 5),
      unpaid: unpaidMatches.slice(0, 5),
      totalCount: lowStockMatches.length + unpaidMatches.length,
    };
  }, [products, sales]);

  const manualOwnerName = settings?.userName?.trim() || '';
  const manualBusinessName = settings?.businessName?.trim() || '';
  const accountLabel = manualOwnerName || manualBusinessName || 'Workspace Account';

  const initials = (manualOwnerName || manualBusinessName || user.email || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSelectNav = (item: NavItem) => {
    if (item.adminSubTab) {
      onAdminSubTab(item.adminSubTab);
      onNavigate('admin');
    } else {
      onNavigate(item.id);
    }
    onDrawerOpenChange(false);
    setDrawerQuery('');
  };

  return (
    <div className="min-h-screen bento-canvas text-[#0F172A] flex flex-col">
      {/* Announcement strip */}
      {announcement && (
        <div className="bg-[#2563EB] text-white text-[12px] font-medium px-4 py-2 text-center no-print">
          {announcement}
        </div>
      )}

      {/* Admin-only Maintenance Notice while browsing Merchant App */}
      {maintenanceMode && user.isAdmin && (
        <div className="bg-[#FFFBEB] border-b border-[#FDE68A] text-[#92400E] text-[12px] px-4 py-2 flex flex-wrap items-center justify-center gap-2 no-print">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Wrench size={13} className="text-[#D97706] shrink-0" />
            Maintenance mode is enabled — regular users cannot access the workspace.
          </span>
          <button
            type="button"
            onClick={() => {
              onAdminSubTab('config');
              onNavigate('admin');
            }}
            className="font-semibold text-[#B45309] hover:text-[#92400E] underline underline-offset-2 whitespace-nowrap"
          >
            Manage
          </button>
        </div>
      )}

      {/* Offline Sync Banner */}
      {effectiveSyncStatus === 'offline' && (
        <div
          role="status"
          aria-live="polite"
          className="border-b text-[12px] px-4 py-2 flex flex-wrap items-center justify-center gap-2.5 no-print bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <WifiOff size={13} className="text-[#DC2626] shrink-0" />
            Offline — unable to reach sync server. Cached data is shown.
          </span>
          {onRetrySync && (
            <button
              type="button"
              disabled={retryingSync}
              onClick={async () => {
                setRetryingSync(true);
                try {
                  await onRetrySync();
                } finally {
                  setRetryingSync(false);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full border border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2] text-[11px] font-semibold bg-white transition-colors whitespace-nowrap"
            >
              <RefreshCw size={11} className={retryingSync ? 'animate-spin' : ''} />
              {retryingSync ? 'Checking...' : 'Retry'}
            </button>
          )}
        </div>
      )}

      {/* Top Header Bar */}
      <header
        className={cn(
          'sticky top-0 z-30 flex items-center justify-between gap-2.5 sm:gap-3 lg:gap-4 px-3.5 sm:px-6 lg:px-7 h-16 lg:h-[76px] no-print',
          'bg-[#F4F6F9]/90 backdrop-blur-md border-b border-[#E2E8F0]/70 lg:bg-transparent lg:backdrop-blur-none lg:border-b-0 lg:pointer-events-none'
        )}
      >
        {/* Brand left (+ Mobile & Tablet All Modules drawer trigger) */}
        <div className="flex items-center gap-2 min-w-0 pointer-events-auto">
          <button
            type="button"
            onClick={() => onDrawerOpenChange(true)}
            aria-label="Open all modules menu"
            className="lg:hidden w-11 h-11 rounded-full bg-white border border-[#E2E8F0]/80 shadow-card flex items-center justify-center text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD] shrink-0"
          >
            <LayoutGrid size={18} strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate(user.isAdmin && !isMobile ? 'admin' : 'dashboard')
            }
            className="flex items-center gap-2 sm:gap-2.5 group rounded-full pr-2 min-h-[44px] hover:bg-white/70"
          >
            <BrandMark className="w-8 h-8 sm:w-9 sm:h-9 rounded-[11px]" alt="Billvuz" />
            <span className="text-[17px] font-bold tracking-[-0.02em] text-[#0F172A] whitespace-nowrap">
              Billvuz
            </span>
          </button>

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
                <WifiOff size={12} strokeWidth={2} />
              )}
              {effectiveSyncStatus === 'reconnecting' ? 'Reconnecting' : 'Offline'}
            </span>
          )}
        </div>

        {/* Centered Floating White Pill Navigation (Desktop 1024px+) */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1 bg-white border border-[#E2E8F0]/80 rounded-full p-1.5 shadow-capsule pointer-events-auto"
        >
          {TOP_PILL_ROUTES.map((item) => {
            const isActive =
              activeRoute === item.id ||
              (item.id === 'invoices' && activeRoute === 'sales_history');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                onMouseEnter={() => prefetchRoute(item.id)}
                className={cn(
                  'px-3 xl:px-4 h-9 rounded-full text-[13px] whitespace-nowrap shrink-0 transition-all inline-flex items-center gap-1.5',
                  isActive
                    ? 'bg-[#F1F5F9] text-[#0F172A] font-semibold'
                    : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] font-medium'
                )}
              >
                {item.label}
              </button>
            );
          })}
          {user.isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              onMouseEnter={() => prefetchRoute('admin')}
              className={cn(
                'px-3 xl:px-4 h-9 rounded-full text-[13px] whitespace-nowrap shrink-0 transition-all',
                activeRoute === 'admin'
                  ? 'bg-[#2563EB] text-white font-semibold'
                  : 'text-[#2563EB] hover:bg-[#EFF6FF] font-semibold'
              )}
            >
              Admin
            </button>
          )}
        </nav>

        {/* Right Floating Circular Utilities */}
        <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
          {!isMobile && user.isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              onMouseEnter={() => prefetchRoute('admin')}
              className={cn(
                'lg:hidden inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0 border shadow-card transition-all',
                activeRoute === 'admin'
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-white text-[#2563EB] border-[#BFDBFE] hover:bg-[#EFF6FF]'
              )}
            >
              <Shield size={13} strokeWidth={2} />
              Admin
            </button>
          )}
          {/* Notification Bell Popover */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setUserMenuOpen(false);
              }}
              aria-label="Notifications"
              aria-expanded={notifOpen}
              className="relative w-11 h-11 lg:w-10 lg:h-10 rounded-full bg-white border border-[#E2E8F0]/80 shadow-card flex items-center justify-center text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD]"
            >
              <Bell size={18} strokeWidth={1.85} />
              {alerts.totalCount > 0 && (
                <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#2563EB] ring-2 ring-white" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2.5 w-80 max-w-[calc(100vw-2rem)] bg-white border border-[#E2E8F0] rounded-[22px] shadow-capsule overflow-hidden z-50">
                <div className="px-4 py-3.5 border-b border-[#EEF2F6] flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-[#0F172A]">Alerts</span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB] tabular-nums">
                    {alerts.totalCount} active
                  </span>
                </div>

                {alerts.totalCount === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-[13px] font-medium text-[#0F172A]">All caught up</p>
                    <p className="text-[12px] text-[#94A3B8] mt-0.5">
                      No low-stock items or pending invoices.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#EEF2F6]">
                    {alerts.lowStock.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onNavigate('products');
                        }}
                        className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-[#F8FAFC]"
                      >
                        <span className="w-8 h-8 rounded-full bg-[#FFFBEB] text-[#D97706] flex items-center justify-center shrink-0 mt-0.5">
                          <AlertTriangle size={14} strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                            {p.name}
                          </p>
                          <p className="text-[12px] text-[#64748B] tabular-nums">
                            {p.stockQuantity <= 0
                              ? 'Out of stock'
                              : `Low stock: ${p.stockQuantity} ${p.unit} left`}
                          </p>
                        </div>
                        <ChevronRight size={14} className="text-[#94A3B8] shrink-0 mt-2" />
                      </button>
                    ))}
                    {alerts.unpaid.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onNavigate('invoices');
                        }}
                        className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-[#F8FAFC]"
                      >
                        <span className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                          <Clock size={14} strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                            {s.invoiceNumber} · {s.clientName || 'Walk-in'}
                          </p>
                          <p className="text-[12px] text-[#64748B] tabular-nums capitalize">
                            {String(s.paymentStatus || '').replace(/_/g, ' ')} · {formatCurrency(getNetSaleTotal(s), currency)}
                          </p>
                        </div>
                        <ChevronRight size={14} className="text-[#94A3B8] shrink-0 mt-2" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Settings Gear Button */}
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Settings"
            className={cn(
              'hidden sm:flex w-11 h-11 lg:w-10 lg:h-10 rounded-full border shadow-card items-center justify-center',
              activeRoute === 'settings'
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-white text-[#475569] border-[#E2E8F0]/80 hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD]'
            )}
          >
            <Settings size={18} strokeWidth={1.85} />
          </button>

          {/* User Avatar Menu */}
          <div ref={userRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setUserMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-label="Account menu"
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              className="w-11 h-11 lg:w-10 lg:h-10 rounded-full bg-[#2563EB] text-white text-[13px] font-bold flex items-center justify-center shadow-[0_6px_16px_rgba(37,99,235,0.28)] ring-2 ring-white hover:bg-[#1D4ED8] shrink-0"
            >
              {isSafeImageUrl(user.photoURL) ? (
                <img
                  src={user.photoURL!}
                  alt={accountLabel}
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                initials
              )}
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2.5 w-60 max-w-[calc(100vw-1.5rem)] bg-white border border-[#E2E8F0] rounded-[20px] shadow-capsule py-2 z-50"
              >
                <div className="px-4 py-2.5 border-b border-[#EEF2F6]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                      {accountLabel}
                    </p>
                    {user.isAdmin && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB] text-[10px] font-semibold shrink-0">
                        <Shield size={10} />
                        Admin
                      </span>
                    )}
                  </div>
                  {manualBusinessName && manualOwnerName && (
                    <p className="text-[12px] font-medium text-[#475569] truncate mt-0.5">
                      {manualBusinessName}
                    </p>
                  )}
                  <p className="text-[11px] text-[#64748B] truncate font-mono mt-0.5">
                    {user.email}
                  </p>
                </div>
                <div className="py-1 px-1.5 space-y-0.5">
                  {user.isAdmin && !isMobile && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onNavigate('admin');
                        setUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 min-h-[44px] py-2 rounded-xl text-[13px] font-semibold text-[#2563EB] bg-[#EFF6FF]/60 hover:bg-[#EFF6FF]"
                    >
                      <Shield size={15} strokeWidth={1.9} />
                      Admin Portal
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate('settings');
                      setUserMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 min-h-[44px] py-2 rounded-xl text-[13px] font-medium text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF]"
                  >
                    <Settings size={15} strokeWidth={1.8} />
                    Settings
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate('contact');
                      setUserMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 min-h-[44px] py-2 rounded-xl text-[13px] font-medium text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF]"
                  >
                    <LifeBuoy size={15} strokeWidth={1.8} />
                    Support
                  </button>
                </div>
                <div className="my-1 mx-3 border-t border-[#EEF2F6]" />
                <div className="px-1.5 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 min-h-[44px] py-2 rounded-xl text-[13px] font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <LogOut size={15} strokeWidth={1.8} />
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Desktop Floating Dual-Capsule Icon Rail */}
      <aside className="hidden lg:flex fixed left-5 top-[92px] bottom-6 w-[60px] flex-col justify-between items-center z-30 no-print">
        {/* Core Navigation Capsule */}
        <div className="bg-white border border-[#E2E8F0]/80 rounded-full p-2 shadow-capsule flex flex-col items-center gap-1.5">
          {railPrimaryItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeRoute === item.id ||
              (item.id === 'invoices' && activeRoute === 'sales_history');
            return (
              <div key={item.id} className="relative group">
                <button
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-label={item.label}
                  className={cn(
                    'relative w-10 h-10 rounded-full flex items-center justify-center transition-all',
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-[0_6px_14px_rgba(37,99,235,0.28)]'
                      : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
                  )}
                >
                  <Icon size={18} strokeWidth={1.85} />
                </button>
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all absolute left-[52px] top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full bg-[#0F172A] text-white text-[11px] font-semibold whitespace-nowrap shadow-capsule z-40">
                  {item.label}
                </span>
              </div>
            );
          })}

          <div className="w-6 h-px bg-[#E2E8F0] my-0.5" />

          {/* More ERP Modules Drawer Trigger */}
          <div className="relative group">
            <button
              type="button"
              onClick={() => onDrawerOpenChange(true)}
              aria-label="All modules"
              className={cn(
                'w-10 h-10 rounded-full flex items-center justify-center transition-all',
                drawerOpen
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
              )}
            >
              <LayoutGrid size={18} strokeWidth={1.85} />
            </button>
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all absolute left-[52px] top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full bg-[#0F172A] text-white text-[11px] font-semibold whitespace-nowrap shadow-capsule z-40">
              All ERP Modules
            </span>
          </div>
        </div>

        {/* Utility Capsule */}
        <div className="bg-white border border-[#E2E8F0]/80 rounded-full p-2 shadow-capsule flex flex-col items-center gap-1.5">
          {[
            { id: 'settings' as PageRoute, label: 'Settings', icon: Settings },
            { id: 'contact' as PageRoute, label: 'Support', icon: LifeBuoy },
          ].map((u) => {
            const Icon = u.icon;
            const isActive = activeRoute === u.id;
            return (
              <div key={u.id} className="relative group">
                <button
                  type="button"
                  onClick={() => onNavigate(u.id)}
                  aria-label={u.label}
                  className={cn(
                    'w-10 h-10 rounded-full flex items-center justify-center transition-all',
                    isActive
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
                  )}
                >
                  <Icon size={18} strokeWidth={1.85} />
                </button>
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all absolute left-[52px] top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full bg-[#0F172A] text-white text-[11px] font-semibold whitespace-nowrap shadow-capsule z-40">
                  {u.label}
                </span>
              </div>
            );
          })}
          <div className="relative group">
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="w-10 h-10 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
            >
              <LogOut size={18} strokeWidth={1.85} />
            </button>
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all absolute left-[52px] top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full bg-[#0F172A] text-white text-[11px] font-semibold whitespace-nowrap shadow-capsule z-40">
              Sign out
            </span>
          </div>
        </div>
      </aside>

      {/* Slide-Over "More" ERP Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 bg-[#0F172A]/25 z-40 no-print"
          onClick={() => onDrawerOpenChange(false)}
        />
      )}
      <aside
        aria-label="All workspace modules"
        className={cn(
          'fixed inset-y-2.5 sm:inset-y-3 left-2.5 sm:left-3 w-[310px] max-w-[calc(100vw-1.25rem)] bg-white border border-[#E2E8F0] rounded-[24px] sm:rounded-[28px] shadow-capsule z-50 flex flex-col overflow-hidden transition-transform duration-200 ease-out no-print',
          drawerOpen ? 'translate-x-0' : '-translate-x-[calc(100%+2rem)]'
        )}
      >
        <div className="px-5 pt-5 pb-4 border-b border-[#EEF2F6] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark className="w-8 h-8 rounded-[10px]" alt="Billvuz" />
            <div>
              <p className="text-[15px] font-bold text-[#0F172A] leading-tight">All Modules</p>
              <p className="text-[11px] text-[#94A3B8] truncate max-w-[175px]">
                {settings?.businessName || 'Billvuz Workspace'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDrawerOpenChange(false)}
            aria-label="Close modules drawer"
            className="w-11 h-11 md:w-9 md:h-9 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] -mr-1.5"
          >
            <X size={18} strokeWidth={1.85} />
          </button>
        </div>

        <div className="px-4 pt-3.5 pb-2">
          <div className="relative">
            <Search
              size={14}
              strokeWidth={1.85}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]"
            />
            <input
              type="text"
              value={drawerQuery}
              onChange={(e) => setDrawerQuery(e.target.value)}
              placeholder="Find module..."
              className="w-full h-11 md:h-9 pl-9 pr-3 text-[13px] bg-[#F4F6F9] border border-transparent rounded-full text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#2563EB] outline-none"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3.5 py-2 space-y-5">
          {filteredGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8] mb-1.5">
                {group.label}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.adminSubTab
                  ? activeRoute === 'admin' && adminSubTab === item.adminSubTab
                  : activeRoute === item.id;
                return (
                  <button
                    key={`${item.id}-${item.adminSubTab || item.label}`}
                    type="button"
                    onClick={() => handleSelectNav(item)}
                    onMouseEnter={() => prefetchRoute(item.id)}
                    className={cn(
                      'w-full flex items-center gap-3 px-2.5 min-h-[44px] py-2 rounded-2xl text-left transition-colors',
                      isActive
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'text-[#475569] hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                    )}
                  >
                    <span
                      className={cn(
                        'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                        isActive ? 'bg-[#2563EB] text-white' : 'bg-[#F1F5F9] text-[#64748B]'
                      )}
                    >
                      <Icon size={15} strokeWidth={1.85} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold truncate">{item.label}</p>
                      {item.desc && (
                        <p className="text-[11px] text-[#94A3B8] truncate">
                          {item.desc}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3.5 border-t border-[#EEF2F6] bg-[#F8FAFC]/70 space-y-2.5">
          <div className="flex items-center justify-center gap-2 text-[11px] text-[#64748B]">
            <button
              type="button"
              onClick={() => {
                onNavigate('privacy');
                onDrawerOpenChange(false);
              }}
              className="hover:text-[#2563EB]"
            >
              Privacy
            </button>
            <span className="text-[#CBD5E1]">·</span>
            <button
              type="button"
              onClick={() => {
                onNavigate('terms');
                onDrawerOpenChange(false);
              }}
              className="hover:text-[#2563EB]"
            >
              Terms
            </button>
            <span className="text-[#CBD5E1]">·</span>
            <button
              type="button"
              onClick={() => {
                onNavigate('legal');
                onDrawerOpenChange(false);
              }}
              className="hover:text-[#2563EB]"
            >
              Legal
            </button>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 min-h-[44px] h-11 md:h-10 rounded-full text-[13px] font-semibold text-[#DC2626] bg-white border border-[#E2E8F0] hover:bg-[#FEF2F2] hover:border-[#FECACA]"
          >
            <LogOut size={15} strokeWidth={1.85} />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 w-full max-w-[1460px] mx-auto px-3.5 sm:px-6 lg:pl-[96px] lg:pr-7 pt-3.5 sm:pt-4 lg:pt-2 pb-24 md:pb-8 lg:pb-10">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] no-print"
      >
        <div className="grid grid-cols-5 items-center gap-0.5 max-w-lg mx-auto px-1.5 py-1">
          {[
            { id: 'dashboard' as PageRoute, label: 'Home', icon: LayoutDashboard },
            { id: 'pos' as PageRoute, label: 'POS', icon: ShoppingCart },
            { id: 'invoices' as PageRoute, label: 'Bills', icon: FileText },
            { id: 'products' as PageRoute, label: 'Stock', icon: Package },
          ].map((item) => {
            const Icon = item.icon;
            const isActive =
              activeRoute === item.id ||
              (item.id === 'invoices' && activeRoute === 'sales_history');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                className={cn(
                  'min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-2xl transition-colors',
                  isActive ? 'text-[#2563EB]' : 'text-[#64748B] hover:text-[#0F172A]'
                )}
              >
                <span
                  className={cn(
                    'relative w-8 h-6 rounded-full flex items-center justify-center transition-colors',
                    isActive ? 'bg-[#2563EB] text-white' : ''
                  )}
                >
                  <Icon size={16} strokeWidth={1.9} />
                </span>
                <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onDrawerOpenChange(true)}
            aria-label="More modules"
            className={cn(
              'min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-2xl transition-colors',
              drawerOpen ? 'text-[#2563EB]' : 'text-[#64748B] hover:text-[#0F172A]'
            )}
          >
            <span
              className={cn(
                'w-8 h-6 rounded-full flex items-center justify-center transition-colors',
                drawerOpen ? 'bg-[#2563EB] text-white' : ''
              )}
            >
              <LayoutGrid size={16} strokeWidth={1.9} />
            </span>
            <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
              More
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
