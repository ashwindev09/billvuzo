import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  UserCheck,
  Wallet,
  Pencil,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { EntityStatus, Payroll, PayrollStatus, Staff } from '../../types';
import { formatCurrency } from '../../lib/validation';
import { roundCurrency } from '../../lib/billing';
import { formatLocalDateKey, formatLocalMonthKey, isValidMonthKey, parseDraftNumber } from '../../lib/auditHelpers';
import { getUserFriendlyError } from '../../lib/firebase';
import {
  PageHeader,
  StatTile,
  StatusText,
  EmptyState,
  Modal,
  ConfirmDialog,
  TableSkeleton,
  inputClass,
  selectClass,
  textareaClass,
  primaryBtnClass,
  secondaryBtnClass,
  labelClass,
} from '../ui/WorkspaceUI';

interface NotifyProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function StaffView({ onNotify }: NotifyProps) {
  const { settings, staff, branches, dataLoading, saveStaff, deleteStaff } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<Staff> | null>(null);
  const [salaryDraft, setSalaryDraft] = useState('0');
  const [deleteTarget, setDeleteTarget] = useState<Staff | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const openStaffEditor = (member: Partial<Staff>) => {
    setEditing(member);
    setSalaryDraft(String(member.salary ?? 0));
  };

  const branchMap = useMemo(() => {
    const m: Record<string, string> = {};
    branches.forEach((b) => { m[b.id] = b.name; });
    return m;
  }, [branches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
    );
  }, [staff, search]);

  const activePayrollTotal = useMemo(
    () =>
      roundCurrency(
        staff
          .filter((s) => s.status === 'active')
          .reduce((sum, s) => sum + (Number(s.salary) || 0), 0)
      ),
    [staff]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!editing?.name?.trim()) {
      onNotify('Employee name is required.', 'error');
      return;
    }
    if (!editing?.role?.trim()) {
      onNotify('Employee role is required.', 'error');
      return;
    }
    const parsedSalary = parseDraftNumber(salaryDraft || '0', { min: 0, decimals: 2 });
    if (parsedSalary === null) {
      onNotify('Monthly salary must be 0 or greater.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveStaff({ ...editing, salary: parsedSalary });
      onNotify(editing.id ? 'Staff record updated.' : 'Staff member added.', 'success');
      setEditing(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save staff member.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await deleteStaff(deleteTarget.id);
      onNotify('Staff member removed.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete staff member.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & HRM"
        description="Manage employees, branch assignments, roles, and monthly base salaries."
        actions={
          <button
            type="button"
            onClick={() =>
              openStaffEditor({
                name: '',
                role: 'Cashier',
                email: '',
                phone: '',
                salary: 0,
                branchId: branches[0]?.id || '',
                joinedDate: formatLocalDateKey(),
                status: 'active',
              })
            }
            className={primaryBtnClass}
          >
            <Plus size={16} />
            <span>Add Staff</span>
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile label="Active Staff" value={String(staff.filter((s) => s.status === 'active').length)} meta={`${staff.length} total records`} />
        <StatTile label="Monthly Salary Run-Rate" value={formatCurrency(activePayrollTotal, currency)} />
      </div>

      <div className="relative max-w-md">
        <Search size={16} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search employee name, role, or email..."
          className={`${inputClass} pl-9`}
        />
      </div>

      {dataLoading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title={staff.length === 0 ? 'No team members added' : 'No matching employees'}
          description="Add employees to track roles across branches and generate monthly payroll."
          actionLabel={staff.length === 0 ? 'Add First Employee' : undefined}
          onAction={staff.length === 0 ? () => openStaffEditor({ name: '', role: 'Cashier', salary: 0, branchId: branches[0]?.id || '', joinedDate: formatLocalDateKey(), status: 'active' }) : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {filtered.map((s) => (
              <div key={`m-${s.id}`} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-semibold text-[#0F172A] truncate">{s.name}</span>
                      <StatusText status={s.status} />
                    </div>
                    <p className="text-[12px] text-[#334155] font-medium mt-0.5">
                      {s.role} · {s.branchId ? branchMap[s.branchId] || 'All' : 'All Branches'}
                    </p>
                    <p className="text-[11.5px] text-[#64748B] truncate mt-0.5">
                      {s.phone || s.email || 'No contact info'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8] block">
                      Salary
                    </span>
                    <span className="text-[14px] font-bold text-[#0F172A] tabular-nums">
                      {formatCurrency(s.salary, currency)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openStaffEditor(s)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] active:bg-[#DBEAFE]"
                  >
                    <Pencil size={13} strokeWidth={1.85} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(s)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] active:bg-[#FEE2E2] ml-auto"
                  >
                    <Trash2 size={13} strokeWidth={1.85} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="table-header-cell py-3 px-5">Employee</th>
                  <th className="table-header-cell py-3 px-4">Role</th>
                  <th className="table-header-cell py-3 px-4">Branch</th>
                  <th className="table-header-cell py-3 px-4 text-right">Monthly Salary</th>
                  <th className="table-header-cell py-3 px-4">Status</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#0F172A]">{s.name}</p>
                      <p className="text-xs text-[#475569]">{s.phone || s.email || '—'}</p>
                    </td>
                    <td className="py-3.5 px-4 text-[#0F172A]">{s.role}</td>
                    <td className="py-3.5 px-4 text-[#475569]">{s.branchId ? branchMap[s.branchId] || '—' : 'All'}</td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-medium text-[#0F172A]">
                      {formatCurrency(s.salary, currency)}
                    </td>
                    <td className="py-3.5 px-4"><StatusText status={s.status} /></td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openStaffEditor(s)} className="p-1.5 text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors">
                          <Pencil size={15} strokeWidth={1.75} />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(s)} className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors">
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit Staff Member' : 'Add Staff Member'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Full Name *</label>
              <input type="text" required value={editing?.name || ''} onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Role *</label>
              <input type="text" required value={editing?.role || ''} onChange={(e) => setEditing((p) => ({ ...p, role: e.target.value }))} className={inputClass} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Phone</label>
              <input type="text" value={editing?.phone || ''} onChange={(e) => setEditing((p) => ({ ...p, phone: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Email</label>
              <input type="email" value={editing?.email || ''} onChange={(e) => setEditing((p) => ({ ...p, email: e.target.value }))} className={inputClass} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Salary ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={salaryDraft}
                onChange={(e) => setSalaryDraft(e.target.value)}
                onBlur={() => {
                  if (salaryDraft.trim() === '') setSalaryDraft('0');
                }}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Joined Date</label>
              <input type="date" value={editing?.joinedDate || ''} onChange={(e) => setEditing((p) => ({ ...p, joinedDate: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={editing?.status || 'active'} onChange={(e) => setEditing((p) => ({ ...p, status: e.target.value as EntityStatus }))} className={selectClass}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          {branches.length > 0 && (
            <div>
              <label className={labelClass}>Assigned Branch</label>
              <select value={editing?.branchId || ''} onChange={(e) => setEditing((p) => ({ ...p, branchId: e.target.value }))} className={selectClass}>
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button type="button" onClick={() => setEditing(null)} className={`${secondaryBtnClass} w-full sm:w-auto justify-center`}>Cancel</button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>{saving ? 'Saving...' : 'Save Staff'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete staff member?"
        message={`Remove "${deleteTarget?.name}" from your staff directory?`}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export function PayrollView({ onNotify }: NotifyProps) {
  const { settings, staff, payroll, dataLoading, savePayroll, deletePayroll } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [editing, setEditing] = useState<Partial<Payroll> | null>(null);
  const [amountDraft, setAmountDraft] = useState('0');
  const [deleteTarget, setDeleteTarget] = useState<Payroll | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [payingId, setPayingId] = useState<string | null>(null);

  const openPayrollEditor = (entry: Partial<Payroll>) => {
    setEditing(entry);
    setAmountDraft(String(entry.amount ?? 0));
  };

  const stats = useMemo(() => {
    let paid = 0;
    let pending = 0;
    payroll.forEach((p) => {
      if (p.status === 'paid') paid += Number(p.amount) || 0;
      else pending += Number(p.amount) || 0;
    });
    return { paid: roundCurrency(paid), pending: roundCurrency(pending) };
  }, [payroll]);

  const handleOpenNew = () => {
    const first = staff[0];
    openPayrollEditor({
      staffId: first?.id || '',
      staffName: first?.name || '',
      amount: first?.salary || 0,
      month: formatLocalMonthKey(),
      status: 'pending',
      notes: '',
    });
  };

  const handleStaffSelect = (staffId: string) => {
    const member = staff.find((s) => s.id === staffId);
    const nextAmount = member?.salary ?? editing?.amount ?? 0;
    setEditing((prev) => ({
      ...prev,
      staffId,
      staffName: member?.name || '',
      amount: nextAmount,
    }));
    setAmountDraft(String(nextAmount));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!editing?.staffName?.trim()) {
      onNotify('Select an employee or enter a name.', 'error');
      return;
    }
    if (!isValidMonthKey(editing?.month)) {
      onNotify('Select a valid payroll month (YYYY-MM).', 'error');
      return;
    }
    const parsedAmount = parseDraftNumber(amountDraft, { min: 0, decimals: 2 });
    if (parsedAmount === null) {
      onNotify('Payroll amount must be a valid non-negative number.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await savePayroll({ ...editing, amount: parsedAmount });
      onNotify(editing.id ? 'Payroll updated.' : 'Payroll entry recorded.', 'success');
      setEditing(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save payroll.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleMarkPaid = async (entry: Payroll) => {
    if (payingId || savingRef.current) return;
    savingRef.current = true;
    setPayingId(entry.id);
    try {
      await savePayroll({ ...entry, status: 'paid' });
      onNotify(`Marked ${entry.staffName} (${entry.month}) as paid.`, 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to update payroll.'), 'error');
    } finally {
      savingRef.current = false;
      setPayingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await deletePayroll(deleteTarget.id);
      onNotify('Payroll record deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete payroll.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll"
        description="Log monthly salary disbursements and track pending staff payouts."
        actions={
          <button type="button" onClick={handleOpenNew} className={primaryBtnClass}>
            <Plus size={16} />
            <span>Record Payout</span>
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile label="Paid Disbursements" value={formatCurrency(stats.paid, currency)} tone="positive" />
        <StatTile label="Pending Payouts" value={formatCurrency(stats.pending, currency)} tone="warning" />
      </div>

      {dataLoading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : payroll.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No payroll entries yet"
          description="Record salary payouts to automatically include labor costs in your profit reports."
          actionLabel="Record First Payout"
          onAction={handleOpenNew}
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {payroll.map((p) => (
              <div key={`m-${p.id}`} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-semibold text-[#0F172A] truncate">{p.staffName}</span>
                      <StatusText status={p.status} />
                    </div>
                    <p className="text-[12px] text-[#64748B] tabular-nums mt-0.5">{p.month}</p>
                    {p.notes && <p className="text-[11.5px] text-[#64748B] line-clamp-2 mt-0.5">{p.notes}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[14px] font-bold text-[#0F172A] tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {p.status === 'pending' && (
                    <button
                      type="button"
                      disabled={payingId === p.id}
                      onClick={() => handleMarkPaid(p)}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] active:bg-[#DCFCE7] disabled:opacity-50"
                    >
                      <CheckCircle2 size={14} strokeWidth={1.85} />
                      <span>Mark Paid</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openPayrollEditor(p)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] active:bg-[#DBEAFE]"
                  >
                    <Pencil size={13} strokeWidth={1.85} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] active:bg-[#FEE2E2] ml-auto"
                  >
                    <Trash2 size={13} strokeWidth={1.85} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="table-header-cell py-3 px-5">Employee</th>
                  <th className="table-header-cell py-3 px-4">Month</th>
                  <th className="table-header-cell py-3 px-4 text-right">Amount</th>
                  <th className="table-header-cell py-3 px-4">Status</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {payroll.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#0F172A]">{p.staffName}</p>
                      {p.notes && <p className="text-xs text-[#475569] truncate max-w-xs">{p.notes}</p>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums">{p.month}</td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-medium text-[#0F172A]">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="py-3.5 px-4"><StatusText status={p.status} /></td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {p.status === 'pending' && (
                          <button
                            type="button"
                            disabled={payingId === p.id}
                            onClick={() => handleMarkPaid(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#16A34A] hover:bg-[#F0FDF4] rounded-[8px] transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 size={14} strokeWidth={1.75} />
                            <span>Mark Paid</span>
                          </button>
                        )}
                        <button type="button" onClick={() => openPayrollEditor(p)} className="p-1.5 text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors">
                          <Pencil size={15} strokeWidth={1.75} />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(p)} className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors">
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit Payroll' : 'Record Payroll Payout'}>
        <form onSubmit={handleSave} className="space-y-4">
          {staff.length > 0 && (
            <div>
              <label className={labelClass}>Select Staff Member</label>
              <select
                value={editing?.staffId === 'custom' ? '' : (editing?.staffId || '')}
                onChange={(e) => handleStaffSelect(e.target.value)}
                className={selectClass}
              >
                <option value="">Custom entry</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.role} ({formatCurrency(s.salary, currency)})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className={labelClass}>Employee Name *</label>
            <input
              type="text"
              required
              value={editing?.staffName || ''}
              onChange={(e) => {
                const nextName = e.target.value;
                setEditing((p) => {
                  const matched = p?.staffId && p.staffId !== 'custom'
                    ? staff.find((s) => s.id === p.staffId)
                    : undefined;
                  const keepStaffId =
                    matched && matched.name.trim().toLowerCase() === nextName.trim().toLowerCase()
                      ? p?.staffId
                      : 'custom';
                  return { ...p, staffName: nextName, staffId: keepStaffId };
                });
              }}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Month *</label>
              <input
                type="month"
                required
                value={editing?.month || ''}
                onChange={(e) => setEditing((p) => ({ ...p, month: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Amount ({currency}) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={amountDraft}
                onChange={(e) => setAmountDraft(e.target.value)}
                onBlur={() => {
                  if (amountDraft.trim() === '') setAmountDraft('0');
                }}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select
                value={editing?.status || 'pending'}
                onChange={(e) => setEditing((p) => ({ ...p, status: e.target.value as PayrollStatus }))}
                className={selectClass}
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={editing?.notes || ''}
              onChange={(e) => setEditing((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Bonus, deduction, or payment ref..."
              className={textareaClass}
            />
          </div>
          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button type="button" onClick={() => setEditing(null)} className={`${secondaryBtnClass} w-full sm:w-auto justify-center`}>Cancel</button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>{saving ? 'Saving...' : 'Save Payout'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete payroll entry?"
        message={`Delete the ${deleteTarget?.month} payout record for "${deleteTarget?.staffName}"?`}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
