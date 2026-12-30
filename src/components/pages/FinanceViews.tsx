import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Receipt,
  Pencil,
  Trash2,
  FileSpreadsheet,
  Unlink2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { format, subDays, startOfDay } from 'date-fns';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Expense } from '../../types';
import {
  exportRowsToCsv,
  formatCurrency,
  isSafeGoogleOAuthUrl,
  isSafeGoogleSheetsUrl,
} from '../../lib/validation';
import { roundCurrency } from '../../lib/billing';
import { getBrandPalette, isCafeThemeActive } from '../../lib/theme';
import {
  getNetSaleTax,
  getNetSaleTotal,
  getRefundedAmount,
  isInactiveSaleStatus,
} from '../../lib/billPermissions';
import {
  calculateInvoiceTaxableValue,
  formatLocalDateKey,
  formatLocalMonthKey,
  isPayrollPeriodInRange,
  parseDraftNumber,
  parseLocalMonthDate,
} from '../../lib/auditHelpers';
import { parseFirestoreDate } from '../../utils/date';
import { getUserFriendlyError } from '../../lib/firebase';
import {
  PageHeader,
  StatTile,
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

const EXPENSE_CATEGORIES = [
  'Operations',
  'Rent & Utilities',
  'Logistics',
  'Marketing',
  'Supplies',
  'Maintenance',
  'Other',
];


export function ExpensesView({ onNotify }: NotifyProps) {
  const { settings, expenses, dataLoading, saveExpense, deleteExpense } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editing, setEditing] = useState<Partial<Expense> | null>(null);
  const [amountDraft, setAmountDraft] = useState('0');
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const openExpenseEditor = (exp: Partial<Expense>) => {
    setEditing(exp);
    setAmountDraft(String(exp.amount ?? 0));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        (exp.notes || '').toLowerCase().includes(q)
      );
    });
  }, [expenses, search, categoryFilter]);

  const monthKey = formatLocalMonthKey();
  const stats = useMemo(() => {
    let total = 0;
    let thisMonth = 0;
    expenses.forEach((e) => {
      const amt = Number(e.amount) || 0;
      total += amt;
      const parsed = e.date ? parseFirestoreDate(e.date) : new Date(0);
      const effectiveDate = parsed.getTime() > 0 ? parsed : parseFirestoreDate(e.createdAt);
      if (effectiveDate.getTime() > 0 && formatLocalMonthKey(effectiveDate) === monthKey) {
        thisMonth += amt;
      }
    });
    return { total: roundCurrency(total), thisMonth: roundCurrency(thisMonth) };
  }, [expenses, monthKey]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!editing?.title?.trim()) {
      onNotify('Expense title is required.', 'error');
      return;
    }
    const parsedAmount = parseDraftNumber(amountDraft, { min: 0, decimals: 2 });
    if (parsedAmount === null) {
      onNotify('Expense amount must be a valid non-negative number.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveExpense({ ...editing, amount: parsedAmount });
      onNotify(editing.id ? 'Expense updated.' : 'Expense recorded.', 'success');
      setEditing(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save expense.'), 'error');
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
      await deleteExpense(deleteTarget.id);
      onNotify('Expense deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete expense.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleExport = () => {
    if (!filtered.length) return;
    exportRowsToCsv(
      filtered.map((e) => ({
        Date: e.date,
        Title: e.title,
        Category: e.category,
        Amount: Number(e.amount) || 0,
        Notes: e.notes || '',
      })),
      'billvuz-expenses.csv'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        description="Log operating costs like rent, utilities, and logistics for accurate profit tracking."
        actions={
          <>
            <button type="button" onClick={handleExport} disabled={!filtered.length} className={secondaryBtnClass}>
              <Download size={15} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                openExpenseEditor({
                  title: '',
                  category: 'Operations',
                  amount: 0,
                  date: formatLocalDateKey(),
                  notes: '',
                })
              }
              className={primaryBtnClass}
            >
              <Plus size={16} />
              <span>Add Expense</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile label="This Month Expenses" value={formatCurrency(stats.thisMonth, currency)} tone="warning" />
        <StatTile label="Total Logged Expenses" value={formatCurrency(stats.total, currency)} meta={`${expenses.length} entries`} />
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expenses..."
            className={`${inputClass} pl-9`}
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className={`${selectClass} sm:w-52`}
        >
          <option value="all">All Categories</option>
          {EXPENSE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>

      {dataLoading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={expenses.length === 0 ? 'No expenses recorded' : 'No matching expenses'}
          description="Record store rent, electricity, freight, or packaging expenses to monitor net profit."
          actionLabel={expenses.length === 0 ? 'Log First Expense' : undefined}
          onAction={
            expenses.length === 0
              ? () => openExpenseEditor({ title: '', category: 'Operations', amount: 0, date: formatLocalDateKey() })
              : undefined
          }
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {filtered.map((exp) => (
              <div key={`m-${exp.id}`} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#0F172A] truncate">{exp.title}</p>
                    <p className="text-[12px] text-[#64748B] tabular-nums mt-0.5">
                      {exp.date} · {exp.category}
                    </p>
                    {exp.notes && (
                      <p className="text-[11.5px] text-[#64748B] line-clamp-2 mt-0.5">{exp.notes}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[14px] font-bold text-[#0F172A] tabular-nums">
                      {formatCurrency(exp.amount, currency)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openExpenseEditor(exp)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] active:bg-[#DBEAFE]"
                  >
                    <Pencil size={13} strokeWidth={1.85} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(exp)}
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
                  <th className="table-header-cell py-3 px-5">Date</th>
                  <th className="table-header-cell py-3 px-4">Title</th>
                  <th className="table-header-cell py-3 px-4">Category</th>
                  <th className="table-header-cell py-3 px-4 text-right">Amount</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums whitespace-nowrap">{exp.date}</td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#0F172A]">{exp.title}</p>
                      {exp.notes && <p className="text-xs text-[#475569] truncate max-w-sm">{exp.notes}</p>}
                    </td>
                    <td className="py-3.5 px-4 text-[#475569]">{exp.category}</td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-medium text-[#0F172A]">
                      {formatCurrency(exp.amount, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openExpenseEditor(exp)} className="p-1.5 text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors">
                          <Pencil size={15} strokeWidth={1.75} />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(exp)} className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors">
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

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit Expense' : 'Add Expense'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Title *</label>
            <input
              type="text"
              required
              value={editing?.title || ''}
              onChange={(e) => setEditing((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Store Rent — December"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Category</label>
              <select
                value={editing?.category || 'Operations'}
                onChange={(e) => setEditing((p) => ({ ...p, category: e.target.value }))}
                className={selectClass}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Amount ({currency})</label>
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
              <label className={labelClass}>Date</label>
              <input
                type="date"
                value={editing?.date || ''}
                onChange={(e) => setEditing((p) => ({ ...p, date: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={editing?.notes || ''}
              onChange={(e) => setEditing((p) => ({ ...p, notes: e.target.value }))}
              className={textareaClass}
            />
          </div>
          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button type="button" onClick={() => setEditing(null)} className={`${secondaryBtnClass} w-full sm:w-auto justify-center`}>Cancel</button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>{saving ? 'Saving...' : 'Save Expense'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete expense?"
        message={`Delete "${deleteTarget?.title}" permanently?`}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

type RangePreset = '7d' | '30d' | '90d' | 'all';

export function ReportsView({ onNotify }: NotifyProps) {
  const { settings, sales, expenses, payroll } = useWorkspace();
  const currency = settings?.currency || '₹';
  const isCafeTheme = isCafeThemeActive(settings?.businessType, settings?.useBlueTheme);
  const palette = getBrandPalette(isCafeTheme);

  const [range, setRange] = useState<RangePreset>('30d');
  const [tab, setTab] = useState<'overview' | 'gst'>('overview');
  const [exportingSheets, setExportingSheets] = useState(false);
  const exportingSheetsRef = useRef(false);
  const [exportedSheetUrl, setExportedSheetUrl] = useState<string | null>(null);
  const [sheetsConnected, setSheetsConnected] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/google/status', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : { isAuthenticated: false }))
      .then((json: { isAuthenticated?: boolean }) => {
        if (active) setSheetsConnected(Boolean(json?.isAuthenticated));
      })
      .catch(() => {
        // non-blocking status check
      });
    return () => {
      active = false;
    };
  }, []);

  const cutoff = useMemo(() => {
    if (range === 'all') return null;
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    return startOfDay(subDays(new Date(), days - 1));
  }, [range]);

  const filteredSales = useMemo(
    () =>
      sales.filter((s) => {
        if (isInactiveSaleStatus(s.paymentStatus)) return false;
        if (!cutoff) return true;
        const d = parseFirestoreDate(s.createdAt);
        return d.getTime() > 0 && d.getTime() >= cutoff.getTime();
      }),
    [sales, cutoff]
  );

  const getExpenseDate = (e: { date?: string; createdAt?: unknown }) => {
    if (e.date) {
      const parsed = parseFirestoreDate(e.date);
      if (parsed.getTime() > 0) return parsed;
    }
    return parseFirestoreDate(e.createdAt);
  };

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((e) => {
        if (!cutoff) return true;
        const d = getExpenseDate(e);
        return d.getTime() > 0 && d.getTime() >= cutoff.getTime();
      }),
    [expenses, cutoff]
  );

  const filteredPayroll = useMemo(
    () =>
      payroll.filter(
        (p) =>
          p.status === 'paid' &&
          isPayrollPeriodInRange(p.month, parseFirestoreDate(p.createdAt).getTime(), cutoff)
      ),
    [payroll, cutoff]
  );

  const totals = useMemo(() => {
    const revenue = roundCurrency(filteredSales.reduce((sum, s) => sum + getNetSaleTotal(s), 0));
    const gst = roundCurrency(filteredSales.reduce((sum, s) => sum + getNetSaleTax(s), 0));
    const taxable = roundCurrency(
      filteredSales.reduce(
        (sum, s) =>
          sum + calculateInvoiceTaxableValue({ total: getNetSaleTotal(s), taxAmount: getNetSaleTax(s) }),
        0
      )
    );
    const exp = roundCurrency(filteredExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0));
    const pay = roundCurrency(filteredPayroll.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
    return { revenue, gst, taxable, exp, pay, netProfit: roundCurrency(revenue - exp - pay) };
  }, [filteredSales, filteredExpenses, filteredPayroll]);

  const paymentBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    filteredSales.forEach((s) => {
      const m = (s.paymentMethod || 'cash').toUpperCase();
      map[m] = roundCurrency((map[m] || 0) + getNetSaleTotal(s));
    });
    return Object.entries(map).map(([method, amount]) => ({ method, amount }));
  }, [filteredSales]);

  const monthlySeries = useMemo(() => {
    const buckets: Record<string, { label: string; sortKey: number; revenue: number; expenses: number }> = {};
    const ensureBucket = (d: Date) => {
      const key = format(d, 'yyyy-MM-dd');
      if (!buckets[key]) {
        buckets[key] = {
          label: format(d, 'MMM dd'),
          sortKey: startOfDay(d).getTime(),
          revenue: 0,
          expenses: 0,
        };
      }
      return buckets[key];
    };
    filteredSales.forEach((s) => {
      const d = parseFirestoreDate(s.createdAt);
      if (d.getTime() <= 0) return;
      const bucket = ensureBucket(d);
      bucket.revenue = roundCurrency(bucket.revenue + getNetSaleTotal(s));
    });
    filteredExpenses.forEach((e) => {
      const d = getExpenseDate(e);
      if (d.getTime() <= 0) return;
      const bucket = ensureBucket(d);
      bucket.expenses = roundCurrency(bucket.expenses + (Number(e.amount) || 0));
    });
    filteredPayroll.forEach((p) => {
      const d = parseLocalMonthDate(p.month) || parseFirestoreDate(p.createdAt);
      if (d.getTime() <= 0) return;
      const bucket = ensureBucket(d);
      bucket.expenses = roundCurrency(bucket.expenses + (Number(p.amount) || 0));
    });
    return Object.values(buckets)
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(-14);
  }, [filteredSales, filteredExpenses, filteredPayroll]);

  const handleExportCsv = () => {
    if (!filteredSales.length) {
      onNotify('No sales data available for this range.', 'info');
      return;
    }
    exportRowsToCsv(
      filteredSales.map((s) => {
        const d = parseFirestoreDate(s.createdAt);
        const netTotal = getNetSaleTotal(s);
        const netTax = getNetSaleTax(s);
        const netTaxable = calculateInvoiceTaxableValue({ total: netTotal, taxAmount: netTax });
        return {
          InvoiceNumber: s.invoiceNumber,
          Date: d.getTime() > 0 ? format(d, 'yyyy-MM-dd') : '',
          Customer: s.clientName || 'Walk-in',
          Subtotal: netTaxable,
          Tax: netTax,
          Discount: Number(s.discount) || 0,
          Total: Number(s.total) || 0,
          Refunded: getRefundedAmount(s),
          NetTotal: netTotal,
          Method: s.paymentMethod,
          Status: s.paymentStatus,
        };
      }),
      `billvuz-report-${range}.csv`
    );
  };

  const connectGoogleSheetsOAuth = async (): Promise<void> => {
    const urlRes = await fetch('/api/auth/google/url', { credentials: 'include' });
    const urlJson = await urlRes.json().catch(() => ({}));
    if (!urlRes.ok || !urlJson.url) {
      throw new Error(urlJson.error || 'Google Sheets OAuth is not configured on this server.');
    }
    if (!isSafeGoogleOAuthUrl(urlJson.url)) {
      throw new Error('Blocked unexpected OAuth authorization URL.');
    }
    const popup = window.open(urlJson.url, 'google_sheets_oauth', 'width=600,height=700');
    if (!popup) {
      throw new Error('Popup blocked. Allow popups for this site and try exporting again.');
    }
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        window.removeEventListener('message', onMessage);
        window.clearInterval(pollTimer);
        window.clearTimeout(timeoutId);
      };
      const finishSuccess = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const finishError = (msg: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(msg));
      };
      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        if (event.data?.type === 'GOOGLE_AUTH_SUCCESS') {
          setSheetsConnected(true);
          finishSuccess();
        } else if (event.data?.type === 'GOOGLE_AUTH_ERROR') {
          finishError(
            typeof event.data.error === 'string' && event.data.error.trim()
              ? event.data.error
              : 'Google sign-in was cancelled.'
          );
        }
      };
      window.addEventListener('message', onMessage);
      const pollTimer = window.setInterval(async () => {
        if (!popup.closed) return;
        window.clearInterval(pollTimer);
        try {
          const checkRes = await fetch('/api/auth/google/status', { credentials: 'include' });
          const checkJson = await checkRes.json().catch(() => ({}));
          if (checkJson.isAuthenticated) {
            setSheetsConnected(true);
            finishSuccess();
          } else {
            finishError('Google sign-in was cancelled before completing authorization.');
          }
        } catch {
          finishError('Unable to verify Google authorization status.');
        }
      }, 400);
      const timeoutId = window.setTimeout(() => {
        finishError('Google sign-in timed out. Please try again.');
      }, 120000);
    });
  };

  const handleDisconnectGoogleSheets = async () => {
    try {
      const res = await fetch('/api/auth/google/disconnect', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Unable to disconnect Google Sheets.');
      setSheetsConnected(false);
      setExportedSheetUrl(null);
      onNotify('Disconnected Google Sheets.', 'info');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Unable to disconnect Google Sheets.'), 'error');
    }
  };

  const handleGoogleSheetsExport = async () => {
    if (exportingSheetsRef.current) return;
    if (!filteredSales.length) {
      onNotify('No sales data available for this range.', 'info');
      return;
    }
    exportingSheetsRef.current = true;
    setExportingSheets(true);
    try {
      const statusRes = await fetch('/api/auth/google/status', { credentials: 'include' });
      if (!statusRes.ok) throw new Error('Google Sheets export service is unavailable.');
      const statusJson = (await statusRes.json().catch(() => ({}))) as { isAuthenticated?: boolean };
      if (!statusJson.isAuthenticated) {
        setSheetsConnected(false);
        await connectGoogleSheetsOAuth();
      } else {
        setSheetsConnected(true);
      }
      const data = filteredSales.map((s) => {
        const d = parseFirestoreDate(s.createdAt);
        const netTotal = getNetSaleTotal(s);
        const netTax = getNetSaleTax(s);
        const netTaxable = calculateInvoiceTaxableValue({ total: netTotal, taxAmount: netTax });
        return {
          Invoice: s.invoiceNumber,
          Date: d.getTime() > 0 ? format(d, 'yyyy-MM-dd') : '',
          Customer: s.clientName || 'Walk-in',
          Subtotal: netTaxable,
          GST: netTax,
          Refunded: getRefundedAmount(s),
          Total: netTotal,
          Method: s.paymentMethod,
          Status: s.paymentStatus,
        };
      });
      const postExport = () =>
        fetch('/api/export/google-sheets', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `Billvuz Report (${range})`,
            data,
          }),
        });

      let res = await postExport();
      if (res.status === 401) {
        setSheetsConnected(false);
        await connectGoogleSheetsOAuth();
        res = await postExport();
      }
      const json = (await res.json().catch(() => null)) as { url?: unknown; error?: unknown } | null;
      if (!res.ok) {
        throw new Error(
          typeof json?.error === 'string' && json.error.trim()
            ? json.error
            : 'Sheet export failed. Please try again.'
        );
      }
      if (!json) {
        throw new Error('Unexpected response from Google Sheets export service.');
      }
      setSheetsConnected(true);
      if (isSafeGoogleSheetsUrl(json.url)) {
        setExportedSheetUrl(String(json.url));
      } else {
        setExportedSheetUrl(null);
      }
      onNotify('Exported report to Google Sheets.', 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Google Sheets export unavailable.'), 'error');
    } finally {
      exportingSheetsRef.current = false;
      setExportingSheets(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & GST"
        description="Analyze sales revenue, operating expenses, net profit, and GST liability."
        actions={
          <>
            {sheetsConnected && (
              <button
                type="button"
                onClick={handleDisconnectGoogleSheets}
                className={secondaryBtnClass}
              >
                <Unlink2 size={14} />
                <span>Disconnect Sheets</span>
              </button>
            )}
            <button type="button" onClick={handleGoogleSheetsExport} disabled={exportingSheets} className={secondaryBtnClass}>
              <FileSpreadsheet size={15} />
              <span>{exportingSheets ? 'Exporting...' : 'Google Sheets'}</span>
            </button>
            <button type="button" onClick={handleExportCsv} className={primaryBtnClass}>
              <Download size={15} />
              <span>Export CSV</span>
            </button>
          </>
        }
      />

      {exportedSheetUrl && isSafeGoogleSheetsUrl(exportedSheetUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 rounded-[18px] bg-[#F0FDF4] border border-[#BBF7D0] text-[13px] text-[#166534]">
          <span>Report exported to Google Sheets.</span>
          <div className="flex items-center gap-3">
            <a
              href={exportedSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#15803D] underline underline-offset-2 hover:text-[#14532D]"
            >
              Open Spreadsheet
            </a>
            <button
              type="button"
              onClick={() => setExportedSheetUrl(null)}
              className="text-[12px] text-[#64748B] hover:text-[#0F172A]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Range & Tab Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center border border-[#E2E8F0]/90 bg-white rounded-full p-1 shadow-card w-fit max-w-full overflow-x-auto no-scrollbar">
          {(['overview', 'gst'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 min-h-[38px] sm:min-h-0 sm:h-8 text-[12px] font-semibold rounded-full transition-colors whitespace-nowrap ${
                tab === t ? 'bg-[#2563EB] text-white' : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
              }`}
            >
              {t === 'overview' ? 'Profit & Loss' : 'GST Breakdown'}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center border border-[#E2E8F0]/90 bg-white rounded-full p-1 shadow-card w-fit max-w-full overflow-x-auto no-scrollbar">
          {([
            ['7d', '7 Days'],
            ['30d', '30 Days'],
            ['90d', '90 Days'],
            ['all', 'All Time'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`px-3.5 min-h-[38px] sm:min-h-0 sm:h-8 text-[12px] font-semibold rounded-full transition-colors whitespace-nowrap ${
                range === key ? 'bg-[#2563EB] text-white' : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatTile label="Gross Revenue" value={formatCurrency(totals.revenue, currency)} meta={`${filteredSales.length} invoices`} />
        <StatTile label="Operating Expenses" value={formatCurrency(totals.exp, currency)} tone="warning" />
        <StatTile label="Paid Payroll" value={formatCurrency(totals.pay, currency)} />
        <StatTile label="GST Collected" value={formatCurrency(totals.gst, currency)} tone="accent" />
        <StatTile
          label="Net Profit"
          value={formatCurrency(totals.netProfit, currency)}
          tone={totals.netProfit >= 0 ? 'positive' : 'danger'}
        />
      </div>

      {tab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-6 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#0F172A]">Revenue vs Expenses</h2>
            {monthlySeries.length === 0 ? (
              <p className="text-[14px] text-[#64748B] py-12 text-center">No transactions recorded in this date range.</p>
            ) : (
              <div className="h-60 sm:h-72">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 480, height: 288 }}>
                  <BarChart data={monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
                    <YAxis
                      width={46}
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(241, 245, 249, 0.55)', radius: 8 }}
                      contentStyle={{
                        background: isCafeTheme ? palette.tooltipBg : '#0F172A',
                        border: 'none',
                        borderRadius: 999,
                        color: '#FFFFFF',
                        fontSize: 12,
                        fontWeight: 600,
                        padding: '8px 14px',
                        boxShadow: '0 8px 24px rgba(15,23,42,0.18)',
                      }}
                      itemStyle={{ color: '#FFFFFF' }}
                      labelStyle={{ color: isCafeTheme ? palette.tooltipMutedText : '#94A3B8', marginRight: 6 }}
                    />
                    <Bar dataKey="revenue" name="Revenue" fill={palette.primary} radius={[10, 10, 4, 4]} />
                    <Bar dataKey="expenses" name="Expenses" fill={palette.reportExpenseBar} radius={[10, 10, 4, 4]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-6 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#0F172A]">Payment Methods</h2>
            {paymentBreakdown.length === 0 ? (
              <p className="text-[14px] text-[#64748B] py-8 text-center">No payments recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {paymentBreakdown.map((item) => {
                  const pct = totals.revenue > 0 ? Math.round((item.amount / totals.revenue) * 100) : 0;
                  return (
                    <div key={item.method} className="py-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-semibold text-[#0F172A]">{item.method}</span>
                        <span className="tabular-nums text-[#64748B] font-medium">
                          {formatCurrency(item.amount, currency)} · {pct}%
                        </span>
                      </div>
                      <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-[#EEF2F6] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">GST Tax Ledger</h2>
              <p className="text-[12px] text-[#64748B]">Taxable subtotal vs collected GST per invoice ({settings?.taxRate ?? 18}% default rate).</p>
            </div>
            <div className="sm:text-right">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">Total Taxable Value</span>
              <span className="tabular-nums text-[18px] font-bold text-[#0F172A]">{formatCurrency(totals.taxable, currency)}</span>
            </div>
          </div>
          {filteredSales.length === 0 ? (
            <p className="text-[14px] text-[#64748B] py-12 text-center">No invoices in the selected period.</p>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#EEF2F6]">
                {filteredSales.map((s) => {
                  const netTotal = getNetSaleTotal(s);
                  const netTax = getNetSaleTax(s);
                  const taxableValue = calculateInvoiceTaxableValue({
                    total: netTotal,
                    taxAmount: netTax,
                  });
                  const refunded = getRefundedAmount(s);
                  const d = parseFirestoreDate(s.createdAt);
                  return (
                    <div key={`m-${s.id}`} className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[13px] font-bold text-[#0F172A] tabular-nums">{s.invoiceNumber}</span>
                          <p className="text-[12px] text-[#334155] truncate">{s.clientName || 'Walk-in'}</p>
                          <p className="text-[11px] text-[#64748B] tabular-nums">
                            {d.getTime() > 0 ? format(d, 'dd MMM yyyy') : '—'}
                          </p>
                          {refunded > 0 && (
                            <p className="text-[11px] font-medium text-[#DC2626] mt-0.5">
                              -{formatCurrency(refunded, currency)} refunded
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[14px] font-bold text-[#0F172A] tabular-nums block">
                            {formatCurrency(netTotal, currency)}
                          </span>
                          <span className="text-[11px] text-[#64748B] tabular-nums block">
                            Taxable: {formatCurrency(taxableValue, currency)}
                          </span>
                          <span className="text-[11px] font-semibold text-[#2563EB] tabular-nums block">
                            GST: {formatCurrency(netTax, currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                      <th className="table-header-cell py-3 px-5">Invoice</th>
                      <th className="table-header-cell py-3 px-4">Date</th>
                      <th className="table-header-cell py-3 px-4">Customer</th>
                      <th className="table-header-cell py-3 px-4 text-right">Taxable</th>
                      <th className="table-header-cell py-3 px-4 text-right">GST</th>
                      <th className="table-header-cell py-3 px-5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6]">
                    {filteredSales.map((s) => {
                      const netTotal = getNetSaleTotal(s);
                      const netTax = getNetSaleTax(s);
                      const taxableValue = calculateInvoiceTaxableValue({
                        total: netTotal,
                        taxAmount: netTax,
                      });
                      const refunded = getRefundedAmount(s);
                      return (
                        <tr key={s.id} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="py-3 px-4 text-xs font-semibold text-[#0F172A] tabular-nums">
                            <span>{s.invoiceNumber}</span>
                            {refunded > 0 && (
                              <span className="block text-[11px] font-normal text-[#DC2626]">
                                -{formatCurrency(refunded, currency)} refunded
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                            {(() => {
                              const d = parseFirestoreDate(s.createdAt);
                              return d.getTime() > 0 ? format(d, 'dd MMM yyyy') : '—';
                            })()}
                          </td>
                          <td className="py-3 px-4 text-[#0F172A]">{s.clientName || 'Walk-in'}</td>
                          <td className="py-3 px-4 text-right tabular-nums text-[#475569]">
                            {formatCurrency(taxableValue, currency)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-[#2563EB]">
                            {formatCurrency(netTax, currency)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-medium text-[#0F172A]">
                            {formatCurrency(netTotal, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
