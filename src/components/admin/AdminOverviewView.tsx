import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { format, startOfMonth, subMonths } from 'date-fns';
import {
  Users,
  Bug,
  ShieldCheck,
  ArrowUpRight,
  FolderSearch,
  ChevronRight,
  Activity,
  TrendingUp,
  Search,
} from 'lucide-react';
import {
  AdminAuditLog,
  AdminSubTab,
  BugReport,
  UserProfile,
} from '../../types';
import { parseFirestoreDate } from '../../utils/date';
import { formatAuditActionLabel } from '../../lib/adminAudit';
import { StatusText } from '../ui/WorkspaceUI';

function fmtDate(val: unknown): string {
  const d = parseFirestoreDate(val);
  return d.getTime() > 0 ? format(d, 'dd MMM yyyy') : '—';
}

function fmtDateTime(val: unknown): string {
  const d = parseFirestoreDate(val);
  return d.getTime() > 0 ? format(d, 'dd MMM · HH:mm') : '—';
}

export function AdminOverviewView({
  users,
  reports,
  auditLogs,
  onNavigateTab,
  onInspectUser,
  onFindUser,
}: {
  users: UserProfile[];
  reports: BugReport[];
  auditLogs: AdminAuditLog[];
  onNavigateTab: (tab: AdminSubTab) => void;
  onInspectUser: (userId: string) => void;
  onFindUser?: () => void;
}) {
  const metrics = useMemo(() => {
    let suspended = 0;
    let admins = 0;
    let totalMerchantProfit = 0;
    let profitReportingCount = 0;
    users.forEach((u) => {
      if (u.isSuspended) suspended += 1;
      if (u.role === 'admin') admins += 1;
      if (typeof u.totalProfit === 'number') {
        totalMerchantProfit += u.totalProfit;
        profitReportingCount += 1;
      }
    });
    const openTickets = reports.filter((r) => r.status === 'open').length;
    const resolvedTickets = reports.filter((r) => r.status === 'resolved').length;
    const highOpenTickets = reports.filter((r) => r.status !== 'resolved' && r.severity === 'high').length;
    const resolutionPct =
      reports.length > 0 ? Math.round((resolvedTickets / reports.length) * 100) : 100;
    return {
      total: users.length,
      active: users.length - suspended,
      suspended,
      admins,
      totalMerchantProfit,
      profitReportingCount,
      openTickets,
      resolvedTickets,
      highOpenTickets,
      resolutionPct,
    };
  }, [users, reports]);

  const growthData = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; label: string; endMs: number; newUsers: number; totalUsers: number }[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const m = startOfMonth(subMonths(now, i));
      const next = startOfMonth(subMonths(now, i - 1));
      buckets.push({
        key: format(m, 'yyyy-MM'),
        label: format(m, 'MMM'),
        endMs: i === 0 ? Date.now() + 86400000 : next.getTime(),
        newUsers: 0,
        totalUsers: 0,
      });
    }
    const dated = users
      .map((u) => parseFirestoreDate(u.createdAt).getTime())
      .filter((ms) => ms > 0);

    buckets.forEach((b, idx) => {
      const prevEnd = idx === 0 ? 0 : buckets[idx - 1].endMs;
      b.newUsers = dated.filter((ms) => ms >= prevEnd && ms < b.endMs).length;
      b.totalUsers = dated.filter((ms) => ms < b.endMs).length;
    });

    if (dated.length === 0 && users.length > 0 && buckets.length > 0) {
      buckets[buckets.length - 1].totalUsers = users.length;
    }

    return buckets;
  }, [users]);

  const recentUsers = useMemo(() => {
    return [...users]
      .sort((a, b) => parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime())
      .slice(0, 5);
  }, [users]);

  const urgentTickets = useMemo(() => {
    const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
    return reports
      .filter((r) => r.status !== 'resolved')
      .sort((a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3))
      .slice(0, 4);
  }, [reports]);

  const recentAudit = useMemo(() => auditLogs.slice(0, 5), [auditLogs]);

  return (
    <div className="space-y-6">
      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('users')}
          className="text-left bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card hover:border-[#93C5FD] transition-colors space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#64748B]">Total Accounts</span>
            <span className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <Users size={15} strokeWidth={1.9} />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <span className="text-[24px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {metrics.total}
            </span>
            <span className="text-[11px] text-[#64748B] tabular-nums">
              {metrics.active} active
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('users')}
          className="text-left bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card hover:border-[#93C5FD] transition-colors space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#64748B]">Merchant Profit</span>
            <span
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                metrics.totalMerchantProfit < 0
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-[#F0FDF4] text-[#16A34A]'
              }`}
            >
              <TrendingUp size={15} strokeWidth={1.9} />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <span
              className={`text-[24px] font-bold tracking-tight tabular-nums ${
                metrics.totalMerchantProfit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
              }`}
            >
              ₹{Math.round(metrics.totalMerchantProfit).toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-[#64748B] tabular-nums">
              {metrics.profitReportingCount} synced
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('reports')}
          className="text-left bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card hover:border-[#93C5FD] transition-colors space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#64748B]">Support Tickets</span>
            <span className="w-8 h-8 rounded-full bg-[#FFFBEB] text-[#D97706] flex items-center justify-center shrink-0">
              <Bug size={15} strokeWidth={1.9} />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <span className="text-[24px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {metrics.openTickets}
            </span>
            <span className="text-[11px] text-[#DC2626] font-medium tabular-nums">
              {metrics.highOpenTickets} high priority
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('audit')}
          className="text-left bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card hover:border-[#93C5FD] transition-colors space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#64748B]">Audit Entries</span>
            <span className="w-8 h-8 rounded-full bg-[#F1F5F9] text-[#0F172A] flex items-center justify-center shrink-0">
              <ShieldCheck size={15} strokeWidth={1.9} />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <span className="text-[24px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {auditLogs.length}
            </span>
            <span className="text-[11px] text-[#64748B]">Immutable log</span>
          </div>
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">Account Growth</h2>
              <p className="text-[12px] text-[#64748B]">
                Cumulative registered accounts over the last 6 months
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
            >
              Full analytics
              <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 480, height: 256 }}>
              <AreaChart data={growthData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminGrowthFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    background: '#0F172A',
                    border: 'none',
                    borderRadius: 12,
                    color: '#FFFFFF',
                    fontSize: 12,
                    padding: '8px 12px',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.18)',
                  }}
                  itemStyle={{ color: '#FFFFFF' }}
                  labelStyle={{ color: '#94A3B8', marginBottom: 2 }}
                />
                <Area
                  type="monotone"
                  dataKey="totalUsers"
                  name="Total Accounts"
                  stroke="#2563EB"
                  strokeWidth={2.25}
                  fillOpacity={1}
                  fill="url(#adminGrowthFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-4 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">Account Health</h2>
              <p className="text-[12px] text-[#64748B]">Platform access &amp; workspace summary</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]">
              Free Forever
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-[#475569]">Active Workspaces</span>
              <span className="font-semibold text-[#16A34A] tabular-nums">{metrics.active}</span>
            </div>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-[#475569]">Suspended Accounts</span>
              <span className="font-semibold text-[#DC2626] tabular-nums">{metrics.suspended}</span>
            </div>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-[#475569]">Profit Synced Accounts</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">{metrics.profitReportingCount}</span>
            </div>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-[#475569]">Admin Accounts</span>
              <span className="font-semibold text-[#2563EB] tabular-nums">{metrics.admins}</span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#EEF2F6] pt-3">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[#64748B]">Support Resolution Rate</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">{metrics.resolutionPct}%</span>
            </div>
            <div className="h-2 bg-[#EEF2F6] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all"
                style={{ width: `${metrics.resolutionPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Operational Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Recent Signups */}
        <div className="xl:col-span-5 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#EEF2F6] flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">Recent Accounts</h2>
            <div className="flex items-center gap-3">
              {onFindUser && (
                <button
                  type="button"
                  onClick={onFindUser}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#475569] hover:text-[#2563EB] whitespace-nowrap"
                >
                  <Search size={12} />
                  <span>Find user</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateTab('users')}
                className="text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
              >
                View all
              </button>
            </div>
          </div>
          {recentUsers.length === 0 ? (
            <div className="px-6 py-10 text-center text-[13px] text-[#64748B]">
              No accounts registered yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF2F6]">
              {recentUsers.map((u) => (
                <li
                  key={u.id}
                  className="px-6 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                      {u.displayName}
                    </p>
                    <p className="text-[12px] text-[#64748B] truncate">
                      {u.email} · {fmtDate(u.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectUser(u.id)}
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-[12px] font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] shrink-0 whitespace-nowrap"
                  >
                    <FolderSearch size={13} />
                    Details
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Urgent Support Queue */}
        <div className="xl:col-span-4 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#EEF2F6] flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">Support Queue</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
            >
              Open desk
            </button>
          </div>
          {urgentTickets.length === 0 ? (
            <div className="px-6 py-10 text-center text-[13px] text-[#64748B]">
              All caught up. No open tickets.
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF2F6]">
              {urgentTickets.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('reports')}
                    className="w-full px-6 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                        {r.subject}
                      </p>
                      <p className="text-[12px] text-[#64748B] truncate">{r.userEmail}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusText status={r.severity} />
                      <ChevronRight size={14} className="text-[#94A3B8]" />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Latest Audit Activity */}
        <div className="xl:col-span-3 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#EEF2F6] flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">Recent Actions</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('audit')}
              className="text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
            >
              Audit log
            </button>
          </div>
          {recentAudit.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13px] text-[#64748B] flex flex-col items-center gap-2">
              <Activity size={18} className="text-[#94A3B8]" />
              <span>Admin actions will appear here.</span>
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF2F6]">
              {recentAudit.map((entry) => (
                <li key={entry.id} className="px-5 py-3 space-y-0.5">
                  <p className="text-[12px] font-semibold text-[#0F172A]">
                    {formatAuditActionLabel(entry.action)}
                  </p>
                  <p className="text-[12px] text-[#64748B] line-clamp-2">{entry.summary}</p>
                  <p className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                    {fmtDateTime(entry.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
