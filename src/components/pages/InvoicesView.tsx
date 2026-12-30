import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  Search,
  Download,
  Printer,
  FileDown,
  Trash2,
  Eye,
  CheckCircle2,
  FileText,
  XCircle,
  RotateCcw,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { parseFirestoreDate } from '../../utils/date';
import { exportRowsToCsv, formatCurrency, LIMITS } from '../../lib/validation';
import { calculateOutstandingBalance, roundCurrency } from '../../lib/billing';
import { clampPageNumber } from '../../lib/auditHelpers';
import {
  BILL_CANCEL_REASONS,
  BILL_REFUND_REASONS,
  REFUND_METHOD_OPTIONS,
  calculateSuggestedPartialRefund,
  canCancelSale,
  canRefundSale,
  getBilledQtyByProduct,
  getNetSaleTotal,
  getRefundableAmount,
  getRefundedAmount,
  getRemainingReturnableByProduct,
  isInactiveSaleStatus,
  isSaleFullyReturned,
} from '../../lib/billPermissions';
import { getUserFriendlyError } from '../../lib/firebase';
import { resolveDefaultInvoiceTheme } from '../../lib/theme';
import { BillActionType, PaymentStatus, RefundMethod, Sale } from '../../types';
import { StandardInvoice } from '../StandardInvoice';
import { ThermalInvoice } from '../ThermalInvoice';
import {
  PageHeader,
  StatTile,
  StatusText,
  EmptyState,
  Modal,
  ConfirmDialog,
  Pagination,
  inputClass,
  selectClass,
  textareaClass,
  labelClass,
  secondaryBtnClass,
  primaryBtnClass,
} from '../ui/WorkspaceUI';

export function InvoicesView({
  mode = 'invoices',
  onNewSale,
  showToast,
}: {
  mode?: 'invoices' | 'history';
  onNewSale: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { settings, sales, clients, updateSale, cancelOrRefundSale, deleteSale } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewing = useMemo(
    () => (viewingId ? sales.find((s) => s.id === viewingId) ?? null : null),
    [sales, viewingId]
  );
  const [printMode, setPrintMode] = useState<'standard' | 'thermal'>(
    resolveDefaultInvoiceTheme(settings?.businessType, settings?.invoiceTheme)
  );
  const [actionTarget, setActionTarget] = useState<{ sale: Sale; mode: 'cancel' | 'refund' } | null>(null);
  const [refundType, setRefundType] = useState<'refund' | 'partial_refund'>('refund');
  const [refundAmountDraft, setRefundAmountDraft] = useState('');
  const [refundMethod, setRefundMethod] = useState<RefundMethod>('cash');
  const [actionReason, setActionReason] = useState('');
  const [actionNotes, setActionNotes] = useState('');
  const [restockItems, setRestockItems] = useState(true);
  const [returnQtyDrafts, setReturnQtyDrafts] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const actionBusyRef = useRef(false);
  const [deleteTarget, setDeleteTarget] = useState<Sale | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteBusyRef = useRef(false);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  const openBillAction = (sale: Sale, mode: 'cancel' | 'refund') => {
    const remaining = getRefundableAmount(sale);
    setActionTarget({ sale, mode });
    setRefundType('refund');
    setRefundAmountDraft(remaining > 0 ? String(remaining) : '');
    setRefundMethod('cash');
    setActionReason('');
    setActionNotes('');
    setRestockItems(!isSaleFullyReturned(sale));
    setReturnQtyDrafts({});
    setActionError(null);
  };

  const closeBillAction = () => {
    if (actionBusy) return;
    setActionTarget(null);
    setActionError(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.invoiceNumber.toLowerCase().includes(q) ||
        (s.clientName || 'walk-in').toLowerCase().includes(q) ||
        s.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [sales, search, statusFilter]);

  const totals = useMemo(() => {
    const active = sales.filter((s) => !isInactiveSaleStatus(s.paymentStatus));
    return {
      gross: roundCurrency(active.reduce((sum, s) => sum + getNetSaleTotal(s), 0)),
      paid: roundCurrency(
        active
          .filter((s) => s.paymentStatus === 'paid' || s.paymentStatus === 'partial_refund')
          .reduce((sum, s) => sum + getNetSaleTotal(s), 0)
      ),
      pending: calculateOutstandingBalance(active),
      reversedCount: sales.filter((s) => isInactiveSaleStatus(s.paymentStatus)).length,
      count: active.length,
    };
  }, [sales]);

  const handleStatusChange = async (sale: Sale, status: PaymentStatus) => {
    if (statusBusyId) return;
    setStatusBusyId(sale.id);
    try {
      await updateSale(sale.id, { paymentStatus: status });
      showToast(`Invoice ${sale.invoiceNumber} marked as ${status}.`, 'success');
    } catch (err) {
      showToast(getUserFriendlyError(err, 'Failed to update invoice.'), 'error');
    } finally {
      setStatusBusyId(null);
    }
  };

  const handleSubmitBillAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget || actionBusyRef.current) return;
    const { sale, mode } = actionTarget;
    const actionType: BillActionType = mode === 'cancel' ? 'cancel' : refundType;
    const remaining = getRefundableAmount(sale);

    let parsedAmount: number | undefined;
    if (actionType === 'partial_refund') {
      const n = Number(refundAmountDraft.trim());
      if (!Number.isFinite(n) || n <= 0) {
        setActionError('Enter a refund amount greater than zero.');
        return;
      }
      if (n > remaining + 0.001) {
        setActionError(`Refund amount cannot exceed ${formatCurrency(remaining, currency)}.`);
        return;
      }
      parsedAmount = roundCurrency(Math.min(remaining, n));
    } else if (actionType === 'refund') {
      parsedAmount = remaining;
    }

    const fullyReturned = isSaleFullyReturned(sale);
    const shouldRestockNow = !fullyReturned && restockItems;
    const remainingByProduct = getRemainingReturnableByProduct(sale);
    const pickedRestockLines =
      actionType === 'partial_refund'
        ? shouldRestockNow
          ? Object.entries(returnQtyDrafts)
              .map(([productId, raw]) => {
                const n = Number(raw.trim());
                const maxLeft = remainingByProduct.get(productId) ?? 0;
                const q = Number.isFinite(n) && n > 0 ? Math.min(maxLeft, Math.round(n * 1000) / 1000) : 0;
                return { productId, quantity: q };
              })
              .filter((l) => l.quantity > 0)
          : []
        : undefined;

    actionBusyRef.current = true;
    setActionBusy(true);
    setActionError(null);
    try {
      const res = await cancelOrRefundSale({
        saleId: sale.id,
        actionType,
        amount: parsedAmount,
        refundMethod: mode === 'refund' ? refundMethod : undefined,
        reason: actionReason.trim(),
        notes: actionNotes.trim(),
        restockItems: shouldRestockNow,
        restockLines: pickedRestockLines,
      });
      const restockNote = res.restocked ? ' Stock restored.' : '';
      if (mode === 'cancel') {
        showToast(`Invoice ${sale.invoiceNumber} cancelled.${restockNote}`, 'success');
      } else if (res.nextStatus === 'refunded') {
        showToast(
          `Invoice ${sale.invoiceNumber} fully refunded (${formatCurrency(parsedAmount ?? remaining, currency)}).${restockNote}`,
          'success'
        );
      } else {
        showToast(
          `Partial refund of ${formatCurrency(parsedAmount ?? 0, currency)} recorded for ${sale.invoiceNumber}.${restockNote}`,
          'success'
        );
      }
      setActionTarget(null);
    } catch (err) {
      setActionError(getUserFriendlyError(err, 'Failed to process bill action.'));
    } finally {
      actionBusyRef.current = false;
      setActionBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleteBusyRef.current) return;
    deleteBusyRef.current = true;
    setDeleteBusy(true);
    try {
      await deleteSale(deleteTarget.id);
      showToast(`Invoice ${deleteTarget.invoiceNumber} deleted.`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(getUserFriendlyError(err, 'Failed to delete invoice.'), 'error');
    } finally {
      deleteBusyRef.current = false;
      setDeleteBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = clampPageNumber(page, filtered.length, pageSize);

  useEffect(() => {
    setPage((prev) => clampPageNumber(prev, filtered.length, pageSize));
  }, [filtered.length, pageSize]);

  const handleDownloadPdf = async () => {
    if (!printRef.current || !viewing || pdfLoading) return;
    setPdfLoading(true);
    try {
      const [html2canvasMod, jspdfMod] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);
      const html2canvas = html2canvasMod.default;
      const JsPdfCtor = jspdfMod.jsPDF || jspdfMod.default;

      const normalizeCssColorsForCanvas = (clonedDoc: Document, rootEl: HTMLElement) => {
        const helper = clonedDoc.createElement('canvas');
        helper.width = 1;
        helper.height = 1;
        const ctx = helper.getContext('2d');
        const toSafeColor = (value: string, fallback = 'transparent'): string => {
          if (!value || value === 'none' || value === 'transparent') return value || fallback;
          if (!/(oklch|oklab|color-mix|color\()/i.test(value)) return value;
          if (!ctx) return fallback;
          try {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = 'rgba(0, 0, 0, 0)';
            ctx.fillStyle = value;
            const resolved = ctx.fillStyle;
            if (resolved && !/(oklch|oklab|color-mix|color\()/i.test(resolved)) {
              return resolved;
            }
          } catch {
            // fallback below
          }
          return fallback;
        };

        // Neutralize unsupported color functions inside inline <style> blocks
        clonedDoc.querySelectorAll('style').forEach((styleTag) => {
          const css = styleTag.textContent || '';
          if (/(oklch|oklab|color-mix|color\()/i.test(css)) {
            styleTag.textContent = css
              .replace(/oklch\([^)]*\)/gi, '#0f172a')
              .replace(/oklab\([^)]*\)/gi, '#0f172a')
              .replace(/color-mix\([^;{}]*\)/gi, '#e2e8f0')
              .replace(/\bcolor\([^)]*\)/gi, '#0f172a');
          }
        });

        const win = clonedDoc.defaultView;
        if (clonedDoc.documentElement) {
          clonedDoc.documentElement.style.backgroundColor = '#ffffff';
          clonedDoc.documentElement.style.backgroundImage = 'none';
        }
        if (clonedDoc.body) {
          clonedDoc.body.style.backgroundColor = '#ffffff';
          clonedDoc.body.style.backgroundImage = 'none';
          clonedDoc.body.style.color = '#0f172a';
        }

        const targets: HTMLElement[] = [rootEl, ...Array.from(rootEl.querySelectorAll<HTMLElement>('*'))];
        targets.forEach((el) => {
          el.style.boxShadow = 'none';
          el.style.textShadow = 'none';
          const cs = win?.getComputedStyle(el);
          if (!cs) return;
          const colorProps = [
            'color',
            'backgroundColor',
            'borderTopColor',
            'borderRightColor',
            'borderBottomColor',
            'borderLeftColor',
            'outlineColor',
            'textDecorationColor',
          ] as const;
          colorProps.forEach((prop) => {
            const val = cs[prop];
            if (val && /(oklch|oklab|color-mix|color\()/i.test(val)) {
              const fallback = prop === 'color' ? '#0f172a' : prop === 'backgroundColor' ? 'transparent' : '#e2e8f0';
              el.style[prop] = toSafeColor(val, fallback);
            }
          });
          if (cs.backgroundImage && /(oklch|oklab|color-mix|color\()/i.test(cs.backgroundImage)) {
            el.style.backgroundImage = 'none';
          }
        });
      };

      const canvas = await html2canvas(printRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        onclone: (clonedDoc, clonedEl) => {
          normalizeCssColorsForCanvas(clonedDoc, clonedEl);
        },
      });
      const imgData = canvas.toDataURL('image/png');
      if (printMode === 'thermal') {
        const receiptWidth = 80;
        const receiptHeight = Math.max(120, Math.ceil((canvas.height * receiptWidth) / canvas.width));
        const pdf = new JsPdfCtor({
          orientation: 'portrait',
          unit: 'mm',
          format: [receiptWidth, receiptHeight],
        });
        pdf.addImage(imgData, 'PNG', 0, 0, receiptWidth, receiptHeight);
        pdf.save(`${viewing.invoiceNumber}.pdf`);
      } else {
        const pdf = new JsPdfCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const imgHeight = (canvas.height * pageWidth) / canvas.width;
        let heightLeft = imgHeight;
        let position = 0;

        pdf.addImage(imgData, 'PNG', 0, position, pageWidth, imgHeight);
        heightLeft -= pageHeight;

        while (heightLeft > 0) {
          position -= pageHeight;
          pdf.addPage();
          pdf.addImage(imgData, 'PNG', 0, position, pageWidth, imgHeight);
          heightLeft -= pageHeight;
        }
        pdf.save(`${viewing.invoiceNumber}.pdf`);
      }
      showToast('PDF downloaded.', 'success');
    } catch (err) {
      console.error('PDF generation failed:', err);
      showToast('Failed to generate PDF.', 'error');
    } finally {
      setPdfLoading(false);
    }
  };

  const handleExportCsv = () => {
    const rows = filtered.map((s) => ({
      Invoice: s.invoiceNumber,
      Customer: s.clientName || 'Walk-in Customer',
      Date: (() => {
        const d = parseFirestoreDate(s.createdAt);
        return d.getTime() > 0 ? format(d, 'yyyy-MM-dd HH:mm') : '';
      })(),
      Subtotal: s.subtotal,
      Tax: s.taxAmount,
      Discount: s.discount,
      Total: s.total,
      Refunded: getRefundedAmount(s),
      NetTotal: getNetSaleTotal(s),
      Method: s.paymentMethod,
      Status: s.paymentStatus,
    }));
    exportRowsToCsv(rows, `billvuz-invoices-${format(new Date(), 'yyyy-MM-dd')}.csv`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={mode === 'history' ? 'Sales History' : 'Invoices'}
        description="Search, review, print, export, and update invoice statuses live."
        actions={
          <>
            <button type="button" onClick={handleExportCsv} disabled={!filtered.length} className={secondaryBtnClass}>
              <Download size={15} />
              Export CSV
            </button>
            <button type="button" onClick={onNewSale} className={primaryBtnClass}>
              Create Sale
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Active Revenue" value={formatCurrency(totals.gross, currency)} meta={`${totals.count} invoices`} />
        <StatTile label="Collected" value={formatCurrency(totals.paid, currency)} tone="positive" />
        <StatTile label="Outstanding" value={formatCurrency(totals.pending, currency)} tone={totals.pending > 0 ? 'warning' : 'default'} />
        <StatTile label="Cancelled / Refunded" value={String(totals.reversedCount)} />
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative w-full md:max-w-sm">
          <Search size={15} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search invoice #, customer, method..."
            className={`${inputClass} pl-10`}
          />
        </div>
        <div className="flex items-center gap-1 p-1.5 bg-white border border-[#E2E8F0]/90 rounded-full shadow-card overflow-x-auto no-scrollbar max-w-full">
          {(['all', 'paid', 'pending', 'partial', 'partial_refund', 'refunded', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-3.5 min-h-[38px] md:min-h-0 md:h-8 text-[12px] font-semibold rounded-full capitalize whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {sales.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No invoices yet"
          description="Complete your first sale in the POS terminal to generate a live invoice."
          actionLabel="Create First Sale"
          onAction={onNewSale}
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] sm:rounded-[24px] shadow-card overflow-hidden">
          {/* Mobile Card Feed */}
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {filtered.length === 0 ? (
              <div className="px-4 py-12 text-center text-[14px] text-[#475569]">
                No invoices match the current filter.
              </div>
            ) : (
              filtered.slice((safePage - 1) * pageSize, safePage * pageSize).map((s) => {
                const refunded = getRefundedAmount(s);
                const formattedDate = (() => {
                  const d = parseFirestoreDate(s.createdAt);
                  return d.getTime() > 0 ? format(d, 'MMM dd, yyyy HH:mm') : '—';
                })();
                return (
                  <div key={s.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="font-mono text-[13.5px] font-semibold text-[#0F172A] truncate">
                          {s.invoiceNumber}
                        </p>
                        <p className="text-[13px] font-medium text-[#334155] truncate mt-0.5">
                          {s.clientName || 'Walk-in Customer'}
                        </p>
                      </div>
                      <StatusText status={s.paymentStatus} />
                    </div>

                    <div className="flex items-center justify-between gap-3 text-[12px] text-[#64748B]">
                      <span className="truncate">
                        {formattedDate} · {s.items?.length || 0} item{(s.items?.length || 0) === 1 ? '' : 's'} · <span className="uppercase">{s.paymentMethod}</span>
                      </span>
                      <div className="text-right shrink-0">
                        <p className="text-[15px] font-bold tabular-nums text-[#0F172A]">
                          {formatCurrency(s.total, currency)}
                        </p>
                        {refunded > 0 && (
                          <p className="text-[11px] font-medium tabular-nums text-[#D97706]">
                            Refunded {formatCurrency(refunded, currency)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPrintMode(
                            resolveDefaultInvoiceTheme(settings?.businessType, settings?.invoiceTheme)
                          );
                          setViewingId(s.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[#EFF6FF] text-[#2563EB] text-[12px] font-semibold hover:bg-[#DBEAFE]"
                      >
                        <Eye size={14} strokeWidth={1.9} />
                        View &amp; Print
                      </button>
                      {(s.paymentStatus === 'pending' || s.paymentStatus === 'partial') && (
                        <button
                          type="button"
                          disabled={statusBusyId === s.id}
                          onClick={() => handleStatusChange(s, 'paid')}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[#F0FDF4] text-[#16A34A] text-[12px] font-semibold hover:bg-[#DCFCE7] disabled:opacity-50"
                        >
                          <CheckCircle2 size={14} strokeWidth={1.9} />
                          Mark Paid
                        </button>
                      )}
                      {canRefundSale(s) && (
                        <button
                          type="button"
                          disabled={statusBusyId === s.id}
                          onClick={() => openBillAction(s, 'refund')}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-[12px] font-semibold hover:text-[#2563EB] hover:border-[#93C5FD] disabled:opacity-50"
                        >
                          <RotateCcw size={14} strokeWidth={1.9} />
                          Refund
                        </button>
                      )}
                      {canCancelSale(s) && (
                        <button
                          type="button"
                          disabled={statusBusyId === s.id}
                          onClick={() => openBillAction(s, 'cancel')}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[#FFFBEB] text-[#D97706] text-[12px] font-semibold hover:bg-[#FEF3C7] disabled:opacity-50"
                        >
                          <XCircle size={14} strokeWidth={1.9} />
                          Cancel
                        </button>
                      )}
                      {s.paymentStatus === 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={`Delete invoice ${s.invoiceNumber}`}
                          className="ml-auto w-10 h-10 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 size={16} strokeWidth={1.85} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Invoices Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px] text-left">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]">
                <tr>
                  <th className="px-4 py-3 table-header-cell">Invoice</th>
                  <th className="px-4 py-3 table-header-cell">Customer</th>
                  <th className="px-4 py-3 table-header-cell">Date</th>
                  <th className="px-4 py-3 table-header-cell text-right">Items</th>
                  <th className="px-4 py-3 table-header-cell">Method</th>
                  <th className="px-4 py-3 table-header-cell">Status</th>
                  <th className="px-4 py-3 table-header-cell text-right">Total</th>
                  <th className="px-4 py-3 table-header-cell text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filtered.slice((safePage - 1) * pageSize, safePage * pageSize).map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3.5 font-mono text-[13px] font-medium text-[#0F172A] whitespace-nowrap">
                      {s.invoiceNumber}
                    </td>
                    <td className="px-4 py-3.5 text-[#475569] truncate max-w-[180px]">
                      {s.clientName || 'Walk-in Customer'}
                    </td>
                    <td className="px-4 py-3.5 text-[12px] text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {(() => {
                        const d = parseFirestoreDate(s.createdAt);
                        return d.getTime() > 0 ? format(d, 'MMM dd, yyyy HH:mm') : '—';
                      })()}
                    </td>
                    <td className="px-4 py-3.5 text-right text-[13px] text-[#475569] tabular-nums">
                      {s.items?.length || 0}
                    </td>
                    <td className="px-4 py-3.5 text-[12px] uppercase text-[#475569] whitespace-nowrap">
                      {s.paymentMethod}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusText status={s.paymentStatus} />
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                      <div>{formatCurrency(s.total, currency)}</div>
                      {getRefundedAmount(s) > 0 && (
                        <div className="text-[11px] font-medium text-[#D97706]">
                          Refunded {formatCurrency(getRefundedAmount(s), currency)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPrintMode(
                              resolveDefaultInvoiceTheme(settings?.businessType, settings?.invoiceTheme)
                            );
                            setViewingId(s.id);
                          }}
                          title="View & Print"
                          aria-label="View and print invoice"
                          className="p-1.5 text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px]"
                        >
                          <Eye size={15} strokeWidth={1.75} />
                        </button>
                        {(s.paymentStatus === 'pending' || s.paymentStatus === 'partial') && (
                          <button
                            type="button"
                            disabled={statusBusyId === s.id}
                            onClick={() => handleStatusChange(s, 'paid')}
                            title="Mark Paid"
                            aria-label="Mark invoice as paid"
                            className="p-1.5 text-[#475569] hover:text-[#16A34A] hover:bg-[#F0FDF4] rounded-[8px] disabled:opacity-50"
                          >
                            <CheckCircle2 size={15} strokeWidth={1.75} />
                          </button>
                        )}
                        {canRefundSale(s) && (
                          <button
                            type="button"
                            disabled={statusBusyId === s.id}
                            onClick={() => openBillAction(s, 'refund')}
                            title="Refund Bill"
                            aria-label="Refund bill"
                            className="p-1.5 text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] disabled:opacity-50"
                          >
                            <RotateCcw size={15} strokeWidth={1.75} />
                          </button>
                        )}
                        {canCancelSale(s) && (
                          <button
                            type="button"
                            disabled={statusBusyId === s.id}
                            onClick={() => openBillAction(s, 'cancel')}
                            title="Cancel Invoice"
                            aria-label="Cancel invoice"
                            className="p-1.5 text-[#475569] hover:text-[#D97706] hover:bg-[#FFFBEB] rounded-[8px] disabled:opacity-50"
                          >
                            <XCircle size={15} strokeWidth={1.75} />
                          </button>
                        )}
                        {s.paymentStatus === 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            title="Delete Invoice"
                            aria-label="Delete invoice"
                            className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px]"
                          >
                            <Trash2 size={15} strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-[14px] text-[#475569]">
                      No invoices match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Invoice Viewer Modal */}
      <Modal
        open={Boolean(viewing)}
        title={`Invoice ${viewing?.invoiceNumber || ''}`}
        description={viewing ? `Customer: ${viewing.clientName || 'Walk-in Customer'}` : undefined}
        onClose={() => setViewingId(null)}
        size="xl"
      >
        {viewing && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-full w-fit max-w-full">
                <button
                  type="button"
                  onClick={() => setPrintMode('standard')}
                  className={`px-3.5 min-h-[38px] sm:min-h-0 sm:py-1.5 text-[12px] font-semibold rounded-full ${
                    printMode === 'standard'
                      ? 'bg-white text-[#0F172A] shadow-card'
                      : 'text-[#64748B] hover:text-[#2563EB]'
                  }`}
                >
                  Standard A4
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('thermal')}
                  className={`px-3.5 min-h-[38px] sm:min-h-0 sm:py-1.5 text-[12px] font-semibold rounded-full ${
                    printMode === 'thermal'
                      ? 'bg-white text-[#0F172A] shadow-card'
                      : 'text-[#64748B] hover:text-[#2563EB]'
                  }`}
                >
                  Thermal 80mm
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={pdfLoading}
                  className={`${secondaryBtnClass} flex-1 sm:flex-none`}
                >
                  <FileDown size={15} strokeWidth={1.85} className={pdfLoading ? 'animate-bounce' : ''} />
                  <span>{pdfLoading ? 'Preparing PDF...' : 'Download PDF'}</span>
                </button>
                <button type="button" onClick={() => window.print()} className={`${primaryBtnClass} flex-1 sm:flex-none`}>
                  <Printer size={15} strokeWidth={1.85} />
                  Print
                </button>
              </div>
            </div>
            {(viewing.paymentStatus === 'cancelled' ||
              viewing.paymentStatus === 'refunded' ||
              viewing.paymentStatus === 'partial_refund' ||
              getRefundedAmount(viewing) > 0) && (
              <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#475569] px-4 py-2.5 rounded-[14px] bg-[#F8FAFC] border border-[#E2E8F0]">
                <StatusText status={viewing.paymentStatus} />
                {getRefundedAmount(viewing) > 0 && (
                  <span className="tabular-nums">
                    Refunded <strong className="text-[#0F172A]">{formatCurrency(getRefundedAmount(viewing), currency)}</strong>
                    {viewing.refundMethod ? ` via ${viewing.refundMethod.replace('_', ' ')}` : ''}
                  </span>
                )}
                {(viewing.cancelReason || viewing.refundReason) && (
                  <span>Reason: {viewing.cancelReason || viewing.refundReason}</span>
                )}
                {viewing.restocked && <span>Stock restored</span>}
              </div>
            )}
            <div ref={printRef} className="print-invoice-sheet bg-[#F4F6F9] border border-[#E2E8F0] rounded-[18px] p-2 sm:p-6 overflow-x-auto flex justify-center">
              {printMode === 'thermal' ? (
                <ThermalInvoice sale={viewing} settings={settings} clients={clients} />
              ) : (
                <StandardInvoice sale={viewing} settings={settings} clients={clients} />
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Streamlined Cancel / Refund Modal (no permission or PIN required) */}
      <Modal
        open={Boolean(actionTarget)}
        title={
          actionTarget?.mode === 'cancel'
            ? `Cancel ${actionTarget.sale.invoiceNumber}`
            : `Refund ${actionTarget?.sale.invoiceNumber || ''}`
        }
        description={
          actionTarget
            ? `Customer: ${actionTarget.sale.clientName || 'Walk-in Customer'}`
            : undefined
        }
        onClose={closeBillAction}
        size="md"
      >
        {actionTarget && (() => {
          const { sale, mode } = actionTarget;
          const total = roundCurrency(Number(sale.total) || 0);
          const refunded = getRefundedAmount(sale);
          const remaining = getRefundableAmount(sale);
          const fullyReturned = isSaleFullyReturned(sale);
          const billedByProduct = getBilledQtyByProduct(sale.items);
          const remainingByProduct = getRemainingReturnableByProduct(sale);
          const returnableProducts = Array.from(billedByProduct.entries()).map(([productId, billed]) => {
            const sample = (sale.items ?? []).find((it) => it.productId === productId);
            const already = Math.max(0, Number(sale.returnedQty?.[productId] ?? 0) || 0);
            const left = remainingByProduct.get(productId) ?? 0;
            return {
              productId,
              name: sample?.name || 'Item',
              unit: sample?.unit || 'pcs',
              billed,
              already,
              left,
            };
          });
          const reasons = mode === 'cancel' ? BILL_CANCEL_REASONS : BILL_REFUND_REASONS;
          const submitLabel =
            mode === 'cancel'
              ? 'Cancel Bill'
              : refundType === 'refund'
                ? `Refund ${formatCurrency(remaining, currency)}`
                : 'Issue Partial Refund';

          return (
            <form onSubmit={handleSubmitBillAction} className="space-y-4">
              <div className="grid grid-cols-3 gap-2 sm:gap-3 py-3 border-y border-[#EEF2F6] text-left">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64748B] truncate">Bill Total</p>
                  <p className="text-[13.5px] sm:text-[15px] font-semibold tabular-nums text-[#0F172A] truncate">
                    {formatCurrency(total, currency)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64748B] truncate">Refunded</p>
                  <p className="text-[13.5px] sm:text-[15px] font-semibold tabular-nums text-[#475569] truncate">
                    {formatCurrency(refunded, currency)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64748B] truncate">Remaining</p>
                  <p className="text-[13.5px] sm:text-[15px] font-semibold tabular-nums text-[#0F172A] truncate">
                    {formatCurrency(remaining, currency)}
                  </p>
                </div>
              </div>

              {mode === 'refund' && (
                <>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setRefundType('refund');
                        setRefundAmountDraft(String(remaining));
                        setActionError(null);
                      }}
                      className={`min-h-[40px] sm:h-9 text-[13px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        refundType === 'refund'
                          ? 'bg-white text-[#0F172A] shadow-sm'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      Full Refund
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRefundType('partial_refund');
                        setRefundAmountDraft('');
                        setReturnQtyDrafts({});
                        setActionError(null);
                      }}
                      className={`min-h-[40px] sm:h-9 text-[13px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        refundType === 'partial_refund'
                          ? 'bg-white text-[#0F172A] shadow-sm'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      Partial Refund
                    </button>
                  </div>

                  {refundType === 'partial_refund' && returnableProducts.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12px] font-semibold text-[#0F172A]">Items being returned (optional)</p>
                        <span className="text-[11px] text-[#64748B]">Only selected units restock</span>
                      </div>
                      <div className="divide-y divide-[#E2E8F0]">
                        {returnableProducts.map((row) => (
                          <div key={row.productId} className="py-2 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[12.5px] font-medium text-[#0F172A] truncate">{row.name}</p>
                              <p className="text-[11px] text-[#64748B] tabular-nums">
                                Billed {row.billed} {row.unit}
                                {row.already > 0 ? ` · Returned ${row.already}` : ''}
                                {` · Left ${row.left}`}
                              </p>
                            </div>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max={row.left}
                              step="any"
                              disabled={row.left <= 0}
                              aria-label={`Return quantity for ${row.name}`}
                              value={returnQtyDrafts[row.productId] ?? ''}
                              placeholder="0"
                              onChange={(e) => {
                                const val = e.target.value;
                                const nextDrafts = { ...returnQtyDrafts, [row.productId]: val };
                                setReturnQtyDrafts(nextDrafts);
                                const lines = Object.entries(nextDrafts)
                                  .map(([pid, raw]) => {
                                    const n = Number(raw.trim());
                                    const maxLeft = remainingByProduct.get(pid) ?? 0;
                                    const q = Number.isFinite(n) && n > 0 ? Math.min(maxLeft, n) : 0;
                                    return { productId: pid, quantity: q };
                                  })
                                  .filter((l) => l.quantity > 0);
                                const suggested = calculateSuggestedPartialRefund(sale, lines);
                                if (suggested > 0) {
                                  setRefundAmountDraft(String(suggested));
                                } else if (lines.length === 0) {
                                  setRefundAmountDraft('');
                                }
                                setActionError(null);
                              }}
                              className="w-20 h-9 px-2.5 text-right text-[12.5px] tabular-nums bg-white border border-[#CBD5E1] rounded-lg outline-none focus:border-[#2563EB] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {refundType === 'partial_refund' && (
                      <div>
                        <label className={labelClass} htmlFor="bill-refund-amount">
                          Refund Amount ({currency})
                        </label>
                        <input
                          id="bill-refund-amount"
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0.01"
                          max={remaining}
                          required
                          autoFocus
                          value={refundAmountDraft}
                          onChange={(e) => {
                            setRefundAmountDraft(e.target.value);
                            setActionError(null);
                          }}
                          placeholder={`Max ${remaining}`}
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                    )}
                    <div className={refundType === 'refund' ? 'sm:col-span-2' : ''}>
                      <label className={labelClass} htmlFor="bill-refund-method">
                        Refund Method
                      </label>
                      <select
                        id="bill-refund-method"
                        value={refundMethod}
                        onChange={(e) => setRefundMethod(e.target.value as RefundMethod)}
                        className={selectClass}
                      >
                        {REFUND_METHOD_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className={labelClass} htmlFor="bill-action-reason">
                  Reason (optional)
                </label>
                <select
                  id="bill-action-reason"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  className={selectClass}
                >
                  <option value="">No reason specified</option>
                  {reasons.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass} htmlFor="bill-action-notes">
                  Notes (optional)
                </label>
                <textarea
                  id="bill-action-notes"
                  rows={2}
                  maxLength={LIMITS.notes}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder="Optional reference or customer note..."
                  className={textareaClass}
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-3 border-t border-[#EEF2F6]">
                <div className="space-y-0.5">
                  <p className="text-[13px] font-medium text-[#0F172A]">Restore product stock</p>
                  <p className="text-[12px] text-[#64748B]">
                    {fullyReturned
                      ? 'All billed units have already been restored to inventory.'
                      : refundType === 'partial_refund' && mode === 'refund'
                        ? 'Restock only the returned quantities selected above.'
                        : 'Add remaining billed quantities back into tracked inventory automatically.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Restore product stock"
                  aria-checked={fullyReturned ? false : restockItems}
                  disabled={fullyReturned}
                  onClick={() => setRestockItems((v) => !v)}
                  className={`relative w-10 h-6 rounded-full transition-colors shrink-0 disabled:opacity-40 ${
                    !fullyReturned && restockItems ? 'bg-[#2563EB]' : 'bg-[#E5E7EB]'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${
                      !fullyReturned && restockItems ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {actionError && (
                <p role="alert" className="text-[12px] font-medium text-[#DC2626]">
                  {actionError}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={closeBillAction}
                  className={`${secondaryBtnClass} w-full sm:w-auto`}
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className={
                    mode === 'cancel'
                      ? 'w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] h-11 md:h-10 px-5 rounded-full text-[13px] font-semibold bg-[#DC2626] text-white hover:bg-[#B91C1C] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0'
                      : `${primaryBtnClass} w-full sm:w-auto`
                  }
                >
                  {actionBusy ? 'Processing...' : submitLabel}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete cancelled invoice?"
        message={`This permanently removes cancelled invoice ${deleteTarget?.invoiceNumber}.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleteBusy}
      />
    </div>
  );
}
