import React, { useEffect, useMemo, useRef, useState } from 'react';
import { deleteDoc, deleteField, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { format } from 'date-fns';
import {
  Search,
  Download,
  Trash2,
  Eye,
  FolderSearch,
  RotateCcw,
  Save,
  AlertTriangle,
  Megaphone,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Check,
  Wrench,
} from 'lucide-react';
import { db, getUserFriendlyError } from '../../lib/firebase';
import { formatAuditActionLabel, logAdminAction } from '../../lib/adminAudit';
import { clipStr, exportRowsToCsv, LIMITS } from '../../lib/validation';
import { parseFirestoreDate } from '../../utils/date';
import {
  AdminAuditAction,
  AdminAuditLog,
  AdminAuditTargetType,
  AppConfig,
  AuthUser,
  BugReport,
  BugSeverity,
  BugStatus,
} from '../../types';
import {
  ConfirmDialog,
  Modal,
  StatusText,
  TableSkeleton,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
  textareaClass,
} from '../ui/WorkspaceUI';

function fmtDateTime(val: unknown): string {
  const d = parseFirestoreDate(val);
  return d.getTime() > 0 ? format(d, 'dd MMM yyyy · HH:mm') : '—';
}

const SEVERITY_RANK: Record<BugSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function AdminSupportDeskView({
  actor,
  reports,
  loading,
  onInspectUser,
  onNotify,
}: {
  actor: AuthUser;
  reports: BugReport[];
  loading: boolean;
  onInspectUser: (userId: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BugStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | BugSeverity>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'severity'>('newest');
  const [activeTicket, setActiveTicket] = useState<BugReport | null>(null);
  const [deletingTicket, setDeletingTicket] = useState<BugReport | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (severityFilter !== 'all' && r.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        r.subject.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.userEmail.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      if (sortBy === 'severity') {
        const diff = (SEVERITY_RANK[a.severity] ?? 3) - (SEVERITY_RANK[b.severity] ?? 3);
        if (diff !== 0) return diff;
      }
      return parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime();
    });
    return list;
  }, [reports, search, statusFilter, severityFilter, sortBy]);

  const counts = useMemo(
    () => ({
      open: reports.filter((r) => r.status === 'open').length,
      in_progress: reports.filter((r) => r.status === 'in_progress').length,
      resolved: reports.filter((r) => r.status === 'resolved').length,
      high: reports.filter((r) => r.status !== 'resolved' && r.severity === 'high').length,
    }),
    [reports]
  );

  const hasFilters = Boolean(search || statusFilter !== 'all' || severityFilter !== 'all');

  const handleUpdateTicket = async (
    ticket: BugReport,
    patch: Partial<Pick<BugReport, 'status' | 'severity'>>
  ) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'bugReports', ticket.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      const changes = Object.entries(patch)
        .map(([k, v]) => `${k}: ${String(v).replace('_', ' ')}`)
        .join(', ');
      await logAdminAction({
        actor,
        action: 'ticket_update',
        targetType: 'ticket',
        targetId: ticket.id,
        targetLabel: ticket.subject,
        summary: `Updated ticket "${ticket.subject}" (${changes})`,
        details: `Reporter: ${ticket.userEmail}`,
      });
      setActiveTicket((prev) => (prev && prev.id === ticket.id ? { ...prev, ...patch } : prev));
      onNotify(`Ticket updated (${changes}).`, 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to update ticket.'), 'error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingTicket || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'bugReports', deletingTicket.id));
      await logAdminAction({
        actor,
        action: 'ticket_delete',
        targetType: 'ticket',
        targetId: deletingTicket.id,
        targetLabel: deletingTicket.subject,
        summary: `Deleted ticket "${deletingTicket.subject}" from ${deletingTicket.userEmail}`,
      });
      if (activeTicket?.id === deletingTicket.id) setActiveTicket(null);
      setDeletingTicket(null);
      onNotify('Support ticket deleted.', 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete ticket.'), 'error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleExport = () => {
    if (!filtered.length) return;
    exportRowsToCsv(
      filtered.map((r) => ({
        TicketId: r.id,
        Subject: r.subject,
        Description: r.description,
        ReporterEmail: r.userEmail,
        OwnerId: r.ownerId,
        Severity: r.severity,
        Status: r.status,
        Submitted: fmtDateTime(r.createdAt),
      })),
      'billvuz-support-tickets.csv'
    );
  };

  return (
    <div className="space-y-5">
      {/* Queue Summary Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Open', value: counts.open, tone: 'text-[#D97706]' },
          { label: 'In Progress', value: counts.in_progress, tone: 'text-[#2563EB]' },
          { label: 'Resolved', value: counts.resolved, tone: 'text-[#16A34A]' },
          { label: 'High Priority Active', value: counts.high, tone: 'text-[#DC2626]' },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-white border border-[#E2E8F0]/85 rounded-[20px] p-4 shadow-card flex items-center justify-between gap-2"
          >
            <span className="text-[12px] font-medium text-[#64748B]">{item.label}</span>
            <span className={`text-[22px] font-bold tabular-nums ${item.tone}`}>{item.value}</span>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject, details, or reporter email..."
            className={`${inputClass} pl-10 rounded-full`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | BugStatus)}
            className={`${selectClass} w-auto min-w-[130px] rounded-full`}
          >
            <option value="all">All Status</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | BugSeverity)}
            className={`${selectClass} w-auto min-w-[135px] rounded-full`}
          >
            <option value="all">All Severity</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'severity')}
            className={`${selectClass} w-auto min-w-[140px] rounded-full`}
          >
            <option value="newest">Sort: Newest</option>
            <option value="severity">Sort: Severity</option>
          </select>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setSeverityFilter('all');
              }}
              className={secondaryBtnClass}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={!filtered.length}
            className={secondaryBtnClass}
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="table-header-cell py-3 px-5">Subject</th>
                  <th className="table-header-cell py-3 px-4">Reporter</th>
                  <th className="table-header-cell py-3 px-4">Severity</th>
                  <th className="table-header-cell py-3 px-4">Status</th>
                  <th className="table-header-cell py-3 px-4">Submitted</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-5 max-w-[280px]">
                      <button
                        type="button"
                        onClick={() => setActiveTicket(r)}
                        className="text-left group"
                      >
                        <p className="font-semibold text-[#0F172A] group-hover:text-[#2563EB] truncate">
                          {r.subject}
                        </p>
                        <p className="text-[12px] text-[#64748B] truncate">{r.description}</p>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-[#475569] font-mono text-[12px] whitespace-nowrap">
                      {r.userEmail}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={r.severity}
                        disabled={busy}
                        onChange={(e) =>
                          void handleUpdateTicket(r, { severity: e.target.value as BugSeverity })
                        }
                        aria-label={`Severity for ${r.subject}`}
                        className="h-8 px-2.5 text-[12px] font-semibold border border-[#E2E8F0] rounded-lg bg-white text-[#0F172A] capitalize"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={r.status}
                        disabled={busy}
                        onChange={(e) =>
                          void handleUpdateTicket(r, { status: e.target.value as BugStatus })
                        }
                        aria-label={`Status for ${r.subject}`}
                        className="h-8 px-2.5 text-[12px] font-semibold border border-[#E2E8F0] rounded-lg bg-white text-[#0F172A]"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-[#64748B] tabular-nums whitespace-nowrap text-[12px]">
                      {fmtDateTime(r.createdAt)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveTicket(r)}
                          title="View ticket details"
                          className="p-1.5 text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onInspectUser(r.ownerId)}
                          title="View reporter details"
                          className="p-1.5 text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                        >
                          <FolderSearch size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTicket(r)}
                          title="Delete ticket"
                          className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[13px] text-[#64748B]">
                      {hasFilters
                        ? 'No support tickets match the selected filters.'
                        : 'All caught up — no support tickets submitted yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Ticket Detail Modal */}
      <Modal
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        size="lg"
        title={activeTicket?.subject || 'Ticket Details'}
        description={
          activeTicket
            ? `Submitted by ${activeTicket.userEmail} · ${fmtDateTime(activeTicket.createdAt)}`
            : undefined
        }
      >
        {activeTicket && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusText status={activeTicket.severity} />
              <StatusText status={activeTicket.status} />
              <span className="text-[11px] font-mono text-[#94A3B8] ml-auto">
                ID: {activeTicket.id}
              </span>
            </div>

            <div className="bg-[#F8FAFC] border border-[#EEF2F6] rounded-[16px] p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                Issue Description
              </p>
              <p className="text-[14px] text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                {activeTicket.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Escalate Severity</label>
                <select
                  value={activeTicket.severity}
                  disabled={busy}
                  onChange={(e) =>
                    void handleUpdateTicket(activeTicket, {
                      severity: e.target.value as BugSeverity,
                    })
                  }
                  className={selectClass}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Ticket Status</label>
                <select
                  value={activeTicket.status}
                  disabled={busy}
                  onChange={(e) =>
                    void handleUpdateTicket(activeTicket, {
                      status: e.target.value as BugStatus,
                    })
                  }
                  className={selectClass}
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EEF2F6]">
              <button
                type="button"
                onClick={() => {
                  const ownerId = activeTicket.ownerId;
                  setActiveTicket(null);
                  onInspectUser(ownerId);
                }}
                className={secondaryBtnClass}
              >
                <FolderSearch size={14} />
                <span>View Reporter Details</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingTicket(activeTicket)}
                  className="inline-flex items-center gap-1.5 px-4 h-10 text-[13px] font-semibold text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-full"
                >
                  <Trash2 size={14} />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTicket(null)}
                  className={primaryBtnClass}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingTicket)}
        title="Delete Support Ticket"
        message={`Permanently delete ticket "${deletingTicket?.subject || ''}"? This deletion will be recorded in the admin audit log.`}
        confirmLabel={busy ? 'Deleting...' : 'Delete Ticket'}
        loading={busy}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingTicket(null)}
      />
    </div>
  );
}

export function AdminAuditLogView({
  logs,
  loading,
}: {
  logs: AdminAuditLog[];
  loading: boolean;
}) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | AdminAuditAction>('all');
  const [targetFilter, setTargetFilter] = useState<'all' | AdminAuditTargetType>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
      if (targetFilter !== 'all' && entry.targetType !== targetFilter) return false;
      if (!q) return true;
      return (
        entry.summary.toLowerCase().includes(q) ||
        entry.actorEmail.toLowerCase().includes(q) ||
        (entry.targetLabel || '').toLowerCase().includes(q) ||
        (entry.details || '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, actionFilter, targetFilter]);

  const hasFilters = Boolean(search || actionFilter !== 'all' || targetFilter !== 'all');

  const handleExport = () => {
    if (!filtered.length) return;
    exportRowsToCsv(
      filtered.map((entry) => ({
        LogId: entry.id,
        Timestamp: fmtDateTime(entry.createdAt),
        ActorEmail: entry.actorEmail,
        Action: formatAuditActionLabel(entry.action),
        TargetType: entry.targetType,
        TargetId: entry.targetId,
        TargetLabel: entry.targetLabel || '',
        Summary: entry.summary,
        Details: entry.details || '',
      })),
      'billvuz-admin-audit-log.csv'
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-[20px] px-5 py-3.5 flex items-center gap-3 text-[13px] text-[#1E40AF]">
        <ShieldCheck size={18} className="shrink-0 text-[#2563EB]" />
        <span>
          Audit entries are append-only in Firestore and cannot be edited or deleted once recorded.
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, summary, target..."
            className={`${inputClass} pl-10 rounded-full`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'all' | AdminAuditAction)}
            className={`${selectClass} w-auto min-w-[160px] rounded-full`}
          >
            <option value="all">All Actions</option>
            <option value="user_create">Account Created</option>
            <option value="user_update">Account Updated</option>
            <option value="user_bulk_update">Bulk User Update</option>
            <option value="user_delete">Account Deleted</option>
            <option value="ticket_update">Ticket Updated</option>
            <option value="ticket_delete">Ticket Deleted</option>
            <option value="workspace_update">Workspace Updated</option>
            <option value="workspace_delete">Workspace Deleted</option>
            <option value="config_update">Config Updated</option>
          </select>
          <select
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value as 'all' | AdminAuditTargetType)}
            className={`${selectClass} w-auto min-w-[130px] rounded-full`}
          >
            <option value="all">All Targets</option>
            <option value="user">User</option>
            <option value="ticket">Ticket</option>
            <option value="workspace">Workspace</option>
            <option value="config">Config</option>
          </select>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setActionFilter('all');
                setTargetFilter('all');
              }}
              className={secondaryBtnClass}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={!filtered.length}
            className={secondaryBtnClass}
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="table-header-cell py-3 px-5">Timestamp</th>
                  <th className="table-header-cell py-3 px-4">Action</th>
                  <th className="table-header-cell py-3 px-4">Summary</th>
                  <th className="table-header-cell py-3 px-4">Actor</th>
                  <th className="table-header-cell py-3 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((entry) => {
                  const isOpen = expandedId === entry.id;
                  return (
                    <React.Fragment key={entry.id}>
                      <tr className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-5 font-mono text-[12px] text-[#64748B] tabular-nums whitespace-nowrap">
                          {fmtDateTime(entry.createdAt)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F1F5F9] text-[#0F172A] border border-[#E2E8F0]">
                            {formatAuditActionLabel(entry.action)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#0F172A] max-w-[360px]">
                          <p className="truncate font-medium">{entry.summary}</p>
                        </td>
                        <td className="py-3 px-4 text-[#64748B] font-mono text-[12px] whitespace-nowrap">
                          {entry.actorEmail}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : entry.id)}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                          >
                            {isOpen ? 'Hide' : 'Inspect'}
                            {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-[#F8FAFC]">
                          <td colSpan={5} className="px-6 py-4 text-[12px] text-[#475569]">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div>
                                <p className="font-semibold text-[#64748B] uppercase text-[10px]">
                                  Target Type &amp; ID
                                </p>
                                <p className="font-mono text-[#0F172A] mt-0.5 break-all">
                                  {entry.targetType} / {entry.targetId}
                                </p>
                              </div>
                              <div>
                                <p className="font-semibold text-[#64748B] uppercase text-[10px]">
                                  Target Label
                                </p>
                                <p className="text-[#0F172A] mt-0.5 break-all">
                                  {entry.targetLabel || '—'}
                                </p>
                              </div>
                              <div>
                                <p className="font-semibold text-[#64748B] uppercase text-[10px]">
                                  Log Entry ID
                                </p>
                                <p className="font-mono text-[#0F172A] mt-0.5 break-all">{entry.id}</p>
                              </div>
                            </div>
                            {entry.details && (
                              <div className="mt-3 pt-3 border-t border-[#E2E8F0]">
                                <p className="font-semibold text-[#64748B] uppercase text-[10px]">
                                  Additional Context
                                </p>
                                <p className="text-[#0F172A] mt-0.5 whitespace-pre-wrap">
                                  {entry.details}
                                </p>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-[13px] text-[#64748B]">
                      {hasFilters
                        ? 'No audit entries match the current filters.'
                        : 'No administrative actions recorded yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminPlatformConfigView({
  actor,
  config,
  onNotify,
}: {
  actor: AuthUser;
  config: AppConfig | null;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [announcement, setAnnouncement] = useState(config?.announcement || '');
  const [maintenanceMode, setMaintenanceMode] = useState(Boolean(config?.maintenanceMode));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setAnnouncement(config?.announcement || '');
    setMaintenanceMode(Boolean(config?.maintenanceMode));
  }, [config?.announcement, config?.maintenanceMode]);

  const trimmedAnnouncement = clipStr(announcement, LIMITS.announcement);

  const dirty =
    trimmedAnnouncement !== (config?.announcement || '') ||
    maintenanceMode !== Boolean(config?.maintenanceMode);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'appConfig', 'global'),
        {
          announcement: trimmedAnnouncement,
          maintenanceMode,
          aiMonthlyLimit: deleteField(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logAdminAction({
        actor,
        action: 'config_update',
        targetType: 'config',
        targetId: 'global',
        targetLabel: 'appConfig/global',
        summary: `Updated platform config (maintenance: ${maintenanceMode ? 'ON' : 'OFF'}, banner: ${trimmedAnnouncement ? 'set' : 'cleared'})`,
        details: trimmedAnnouncement
          ? `Banner: "${trimmedAnnouncement}"`
          : 'Announcement banner cleared',
      });
      onNotify('Platform configuration saved and pushed live.', 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save platform configuration.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <form
        onSubmit={handleSave}
        className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 space-y-6"
      >
        {/* Global Announcement */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Megaphone size={17} className="text-[#2563EB]" />
                Global Announcement Banner
              </h2>
              <p className="text-[13px] text-[#64748B] mt-0.5">
                Displayed in real time at the top of every signed-in merchant workspace. Leave empty to hide.
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#94A3B8] tabular-nums shrink-0">
              {announcement.length}/{LIMITS.announcement}
            </span>
          </div>

          <textarea
            rows={3}
            maxLength={LIMITS.announcement}
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="e.g., Scheduled maintenance tonight at 11:30 PM IST for 15 minutes."
            className={textareaClass}
          />

          {/* Live Preview */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">
              Live Banner Preview
            </p>
            {trimmedAnnouncement ? (
              <div className="rounded-[12px] overflow-hidden border border-[#2563EB]/20">
                <div className="bg-[#2563EB] text-white text-[12px] font-medium px-4 py-2 text-center">
                  {trimmedAnnouncement}
                </div>
              </div>
            ) : (
              <div className="rounded-[12px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 text-[12px] text-[#94A3B8] text-center">
                No active banner — merchants will see a clean header.
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[#EEF2F6]" />

        {/* Maintenance Mode */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Wrench size={17} className="text-[#D97706]" />
                Maintenance Mode
              </h2>
              <p className="text-[13px] text-[#64748B]">
                When enabled, all non-admin users see a full-screen maintenance page and cannot access store data until you turn it off. Verified admins always bypass this lock.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={maintenanceMode}
              onClick={() => setMaintenanceMode((v) => !v)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                maintenanceMode ? 'bg-[#D97706]' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  maintenanceMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {maintenanceMode && (
            <div className="rounded-[16px] bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5 text-[13px] text-[#92400E]">
              <AlertTriangle size={16} className="text-[#D97706] shrink-0 mt-0.5" />
              <span>
                <strong>Maintenance mode is armed.</strong> Saving this setting will immediately lock out all non-admin workspaces across active sessions.
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#EEF2F6]">
          <p className="text-[12px] text-[#64748B]">
            Last updated: <span className="font-mono">{fmtDateTime(config?.updatedAt)}</span>
          </p>
          <button type="submit" disabled={saving || !dirty} className={primaryBtnClass}>
            {saving ? (
              <span>Saving...</span>
            ) : !dirty ? (
              <>
                <Check size={14} />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save size={14} />
                <span>Save &amp; Push Live</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
