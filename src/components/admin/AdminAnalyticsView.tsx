import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { format, startOfMonth, startOfWeek, subMonths, subWeeks } from 'date-fns';
import { Download } from 'lucide-react';
import { BugReport, UserProfile } from '../../types';
import { parseFirestoreDate } from '../../utils/date';
import { exportRowsToCsv } from '../../lib/validation';
import { secondaryBtnClass } from '../ui/WorkspaceUI';

export function AdminAnalyticsView({
  users,
  reports,
}: {
  users: UserProfile[];
  reports: BugReport[];
}) {
  const [granularity, setGranularity] = useState<'monthly' | 'weekly'>('monthly');

  const stats = useMemo(() => {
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

    const ticketCounts = {
      open: reports.filter((r) => r.status === 'open').length,
      in_progress: reports.filter((r) => r.status === 'in_progress').length,
      resolved: reports.filter((r) => r.status === 'resolved').length,
    };
    const resolutionPct =
      reports.length > 0 ? Math.round((ticketCounts.resolved / reports.length) * 100) : 0;

    return {
      suspended,
      active: users.length - suspended,
      admins,
      totalMerchantProfit,
      profitReportingCount,
      ticketCounts,
      resolutionPct,
    };
  }, [users, reports]);

  const timeline = useMemo(() => {
    const now = new Date();
    const dated = users
      .map((u) => parseFirestoreDate(u.createdAt).getTime())
      .filter((ms) => ms > 0);

    const count = granularity === 'monthly' ? 6 : 8;
    const buckets = Array.from({ length: count }, (_, idx) => {
      const offset = count - 1 - idx;
      const start =
        granularity === 'monthly'
          ? startOfMonth(subMonths(now, offset))
          : startOfWeek(subWeeks(now, offset));
      const next =
        granularity === 'monthly'
          ? startOfMonth(subMonths(now, offset - 1))
          : startOfWeek(subWeeks(now, offset - 1));
      return {
        label: granularity === 'monthly' ? format(start, 'MMM yy') : format(start, 'dd MMM'),
        startMs: start.getTime(),
        endMs: offset === 0 ? Date.now() + 86400000 : next.getTime(),
        signups: 0,
        cumulative: 0,
      };
    });

    buckets.forEach((b) => {
      b.signups = dated.filter((ms) => ms >= b.startMs && ms < b.endMs).length;
      b.cumulative = dated.filter((ms) => ms < b.endMs).length;
    });

    if (dated.length === 0 && users.length > 0 && buckets.length > 0) {
      buckets[buckets.length - 1].cumulative = users.length;
    }

    return buckets;
  }, [users, granularity]);

  const handleExportSummary = () => {
    exportRowsToCsv(
      [
        {
          Metric: 'Total Accounts',
          Value: users.length,
        },
        {
          Metric: 'Active Accounts',
          Value: stats.active,
        },
        {
          Metric: 'Suspended Accounts',
          Value: stats.suspended,
        },
        {
          Metric: 'Admin Accounts',
          Value: stats.admins,
        },
        {
          Metric: 'Total Merchant Net Profit (INR)',
          Value: Math.round(stats.totalMerchantProfit * 100) / 100,
        },
        {
          Metric: 'Profit Synced Accounts',
          Value: stats.profitReportingCount,
        },
        {
          Metric: 'Open Tickets',
          Value: stats.ticketCounts.open,
        },
        {
          Metric: 'In Progress Tickets',
          Value: stats.ticketCounts.in_progress,
        },
        {
          Metric: 'Resolved Tickets',
          Value: stats.ticketCounts.resolved,
        },
        {
          Metric: 'Ticket Resolution Rate (%)',
          Value: stats.resolutionPct,
        },
      ],
      'billvuz-admin-analytics.csv'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-bold tracking-tight text-[#0F172A]">Platform &amp; Growth Analytics</h2>
          <p className="text-[13px] text-[#64748B]">
            Computed live from registered user accounts, merchant profit rollups, and support tickets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E2E8F0] rounded-full">
            {(['monthly', 'weekly'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`px-3.5 h-8 rounded-full text-[12px] font-semibold capitalize transition-colors ${
                  granularity === g
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#64748B] hover:text-[#2563EB]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
          <button type="button" onClick={handleExportSummary} className={secondaryBtnClass}>
            <Download size={15} />
            <span>Export Summary</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card space-y-1.5">
          <p className="text-[12px] font-medium text-[#64748B]">Total Accounts</p>
          <p className="text-[24px] font-bold tracking-tight text-[#0F172A] tabular-nums">
            {users.length}
          </p>
          <p className="text-[12px] text-[#16A34A] tabular-nums">
            {stats.active} active · Free Unlimited
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card space-y-1.5">
          <p className="text-[12px] font-medium text-[#64748B]">Merchant Net Profit</p>
          <p
            className={`text-[24px] font-bold tracking-tight tabular-nums ${
              stats.totalMerchantProfit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
            }`}
          >
            ₹{Math.round(stats.totalMerchantProfit).toLocaleString('en-IN')}
          </p>
          <p className="text-[12px] text-[#64748B] tabular-nums">
            {stats.profitReportingCount} accounts synced
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card space-y-1.5">
          <p className="text-[12px] font-medium text-[#64748B]">Suspended Accounts</p>
          <p className="text-[24px] font-bold tracking-tight text-[#0F172A] tabular-nums">
            {stats.suspended}
          </p>
          <p className="text-[12px] text-[#64748B] tabular-nums">
            {stats.admins} administrator account{stats.admins === 1 ? '' : 's'}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card space-y-1.5">
          <p className="text-[12px] font-medium text-[#64748B]">Ticket Resolution Rate</p>
          <p className="text-[24px] font-bold tracking-tight text-[#16A34A] tabular-nums">
            {stats.resolutionPct}%
          </p>
          <p className="text-[12px] text-[#64748B] tabular-nums">
            {stats.ticketCounts.resolved} of {reports.length} resolved
          </p>
        </div>
      </div>

      {/* Growth Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 space-y-4">
          <div>
            <h3 className="text-[15px] font-semibold text-[#0F172A]">Signup Trend</h3>
            <p className="text-[12px] text-[#64748B]">
              Cumulative accounts vs. new signups ({granularity})
            </p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 480, height: 288 }}>
              <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="analyticsCumFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.2} />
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
                  }}
                  itemStyle={{ color: '#FFFFFF' }}
                  labelStyle={{ color: '#94A3B8' }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulative"
                  name="Total Accounts"
                  stroke="#2563EB"
                  strokeWidth={2.2}
                  fill="url(#analyticsCumFill)"
                />
                <Area
                  type="monotone"
                  dataKey="signups"
                  name="New Signups"
                  stroke="#0F172A"
                  strokeWidth={1.8}
                  fill="transparent"
                />
                <Legend />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 space-y-4">
          <div>
            <h3 className="text-[15px] font-semibold text-[#0F172A]">New Signups by Period</h3>
            <p className="text-[12px] text-[#64748B]">Account registrations ({granularity})</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 400, height: 288 }}>
              <BarChart data={timeline} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown) => [Number(value || 0), 'New Signups']}
                  contentStyle={{
                    background: '#0F172A',
                    border: 'none',
                    borderRadius: 999,
                    color: '#FFFFFF',
                    fontSize: 12,
                    padding: '6px 14px',
                  }}
                  itemStyle={{ color: '#FFFFFF' }}
                />
                <Bar dataKey="signups" fill="#2563EB" radius={[10, 10, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Breakdown Row */}
      <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-[#0F172A]">Ticket Funnel &amp; Account Health</h3>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]">
            All Accounts: Free Unlimited
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
          <div className="space-y-4">
            {[
              { label: 'Open tickets', value: stats.ticketCounts.open, total: Math.max(1, reports.length), color: '#D97706' },
              { label: 'In progress', value: stats.ticketCounts.in_progress, total: Math.max(1, reports.length), color: '#2563EB' },
              { label: 'Resolved', value: stats.ticketCounts.resolved, total: Math.max(1, reports.length), color: '#16A34A' },
            ].map((row) => {
              const pct = reports.length === 0 ? 0 : Math.round((row.value / row.total) * 100);
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#475569] font-medium">{row.label}</span>
                    <span className="tabular-nums font-semibold text-[#0F172A]">
                      {row.value} · {pct}%
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#EEF2F6] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-3 p-5 rounded-[20px] bg-[#F8FAFC] border border-[#EEF2F6] text-center">
            <div>
              <p className="text-[22px] font-bold text-[#16A34A] tabular-nums">{stats.active}</p>
              <p className="text-[12px] text-[#64748B]">Active</p>
            </div>
            <div>
              <p className="text-[22px] font-bold text-[#DC2626] tabular-nums">{stats.suspended}</p>
              <p className="text-[12px] text-[#64748B]">Suspended</p>
            </div>
            <div>
              <p className="text-[22px] font-bold text-[#0F172A] tabular-nums">{stats.admins}</p>
              <p className="text-[12px] text-[#64748B]">Admins</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
