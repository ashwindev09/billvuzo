import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Truck,
  CheckCircle2,
  XCircle,
  Trash2,
  Minus,
} from 'lucide-react';
import { format } from 'date-fns';
import { useWorkspace } from '../../context/WorkspaceContext';
import { LineItem, Purchase, PurchaseStatus } from '../../types';
import { formatCurrency } from '../../lib/validation';
import { calculateLineTotal, roundCurrency } from '../../lib/billing';
import { parseDraftNumber, roundQty } from '../../lib/auditHelpers';
import { parseFirestoreDate } from '../../utils/date';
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

interface PurchasesViewProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function formatDate(val: unknown): string {
  const d = parseFirestoreDate(val);
  return d.getTime() > 0 ? format(d, 'dd MMM yyyy') : '—';
}

export function PurchasesView({ onNotify }: PurchasesViewProps) {
  const {
    settings,
    purchases,
    suppliers,
    products,
    categories,
    warehouses,
    dataLoading,
    savePurchase,
    receivePurchase,
    cancelPurchase,
    deletePurchase,
  } = useWorkspace();

  const currency = settings?.currency || '₹';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseStatus>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Purchase | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Purchase | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [actingId, setActingId] = useState<string | null>(null);

  // Form state
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [status, setStatus] = useState<PurchaseStatus>('ordered');
  const [notes, setNotes] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchases.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.purchaseNumber.toLowerCase().includes(q) ||
        (p.supplierName || '').toLowerCase().includes(q)
      );
    });
  }, [purchases, search, statusFilter]);

  const stats = useMemo(() => {
    let orderedValue = 0;
    let receivedValue = 0;
    let openCount = 0;
    for (const p of purchases) {
      if (p.status === 'ordered') {
        openCount += 1;
        orderedValue += Number(p.total) || 0;
      } else if (p.status === 'received') {
        receivedValue += Number(p.total) || 0;
      }
    }
    return {
      orderedValue: roundCurrency(orderedValue),
      receivedValue: roundCurrency(receivedValue),
      openCount,
    };
  }, [purchases]);

  const totalAmount = useMemo(
    () => roundCurrency(items.reduce((sum, i) => sum + calculateLineTotal(i.price, i.quantity), 0)),
    [items]
  );

  const openCreateModal = () => {
    setSupplierId(suppliers[0]?.id || '');
    setWarehouseId(warehouses[0]?.id || '');
    setStatus('ordered');
    setNotes('');
    setSelectedProductId(products[0]?.id || '');
    setItems([]);
    setQtyDrafts({});
    setPriceDrafts({});
    setCreateOpen(true);
  };

  const clearLineDrafts = (productId: string) => {
    setQtyDrafts((prev) => {
      if (!(productId in prev)) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setPriceDrafts((prev) => {
      if (!(productId in prev)) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const addProductLine = () => {
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) {
      onNotify('Select a product to add.', 'error');
      return;
    }
    setQtyDrafts((prev) => {
      if (!(prod.id in prev)) return prev;
      const next = { ...prev };
      delete next[prod.id];
      return next;
    });
    const hasCost = prod.costConfigured !== false && Number(prod.purchasePrice) > 0;
    const isAlreadyInList = items.some((i) => i.productId === prod.id);
    if (!isAlreadyInList && !hasCost) {
      setPriceDrafts((prev) => ({ ...prev, [prod.id]: '' }));
    }
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id ? { ...i, quantity: roundQty(i.quantity + 1) } : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          unit: prod.unit || 'pcs',
          price: hasCost ? Number(prod.purchasePrice) : 0,
          quantity: 1,
        },
      ];
    });
  };

  const updateLine = (productId: string, patch: Partial<LineItem>) => {
    setItems((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, ...patch } : i))
    );
  };

  const removeLine = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
    clearLineDrafts(productId);
  };

  const handleQtyDraftChange = (productId: string, raw: string) => {
    setQtyDrafts((prev) => ({ ...prev, [productId]: raw }));
    const parsed = parseDraftNumber(raw, { min: 0.001, decimals: 3 });
    if (parsed !== null) {
      updateLine(productId, { quantity: parsed });
    }
  };

  const handleQtyDraftBlur = (item: LineItem) => {
    const raw = qtyDrafts[item.productId];
    if (raw !== undefined) {
      const parsed = parseDraftNumber(raw, { min: 0.001, decimals: 3 });
      if (parsed !== null) {
        updateLine(item.productId, { quantity: parsed });
      }
    }
    setQtyDrafts((prev) => {
      if (!(item.productId in prev)) return prev;
      const next = { ...prev };
      delete next[item.productId];
      return next;
    });
  };

  const handlePriceDraftChange = (productId: string, raw: string) => {
    setPriceDrafts((prev) => ({ ...prev, [productId]: raw }));
    const parsed = parseDraftNumber(raw, { min: 0, decimals: 2 });
    if (parsed !== null) {
      updateLine(productId, { price: parsed });
    }
  };

  const handlePriceDraftBlur = (item: LineItem) => {
    const raw = priceDrafts[item.productId];
    if (raw !== undefined) {
      const parsed = parseDraftNumber(raw, { min: 0, decimals: 2 });
      if (parsed !== null) {
        updateLine(item.productId, { price: parsed });
      }
    }
    setPriceDrafts((prev) => {
      if (!(item.productId in prev)) return prev;
      const next = { ...prev };
      delete next[item.productId];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (items.length === 0) {
      onNotify('Add at least one item to the purchase order.', 'error');
      return;
    }
    for (const item of items) {
      const qtyRaw = qtyDrafts[item.productId];
      const finalQty =
        qtyRaw !== undefined ? parseDraftNumber(qtyRaw, { min: 0.001, decimals: 3 }) : item.quantity;
      if (finalQty === null || finalQty <= 0) {
        onNotify(`Enter a valid quantity greater than 0 for "${item.name}".`, 'error');
        return;
      }
      const priceRaw = priceDrafts[item.productId];
      const finalPrice =
        priceRaw !== undefined ? parseDraftNumber(priceRaw, { min: 0, decimals: 2 }) : item.price;
      if (finalPrice === null || finalPrice < 0) {
        onNotify(`Enter a valid unit cost (0 or greater) for "${item.name}".`, 'error');
        return;
      }
    }
    const invalidLine = items.find(
      (i) => !Number.isFinite(i.quantity) || i.quantity <= 0 || !Number.isFinite(i.price) || i.price < 0
    );
    if (invalidLine) {
      onNotify(`Invalid quantity or cost for "${invalidLine.name}".`, 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const supplier = suppliers.find((s) => s.id === supplierId);
      await savePurchase({
        supplierId,
        supplierName: supplier?.name || 'Direct Purchase',
        items,
        total: totalAmount,
        status,
        warehouseId,
        notes,
      });
      onNotify(
        status === 'received'
          ? 'Purchase recorded and stock levels updated.'
          : 'Purchase order created.',
        'success'
      );
      setCreateOpen(false);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to create purchase order.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleReceive = async (po: Purchase) => {
    if (savingRef.current || actingId) return;
    savingRef.current = true;
    setActingId(po.id);
    try {
      await receivePurchase(po);
      onNotify(`Received ${po.purchaseNumber} and incremented inventory stock.`, 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Could not mark order received.'), 'error');
    } finally {
      savingRef.current = false;
      setActingId(null);
    }
  };

  const handleCancel = async (po: Purchase): Promise<boolean> => {
    if (savingRef.current || actingId) return false;
    savingRef.current = true;
    setActingId(po.id);
    try {
      await cancelPurchase(po.id);
      onNotify(`Purchase order ${po.purchaseNumber} cancelled.`, 'info');
      return true;
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Could not cancel order.'), 'error');
      return false;
    } finally {
      savingRef.current = false;
      setActingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await deletePurchase(deleteTarget.id);
      onNotify('Purchase order deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete purchase order.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        description="Create supplier purchase orders and automatically increment stock when received."
        actions={
          <button type="button" onClick={openCreateModal} className={primaryBtnClass}>
            <Plus size={16} />
            <span>New Purchase Order</span>
          </button>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <StatTile label="Total Orders" value={String(purchases.length)} meta={`${stats.openCount} awaiting delivery`} />
        <StatTile label="Open PO Value" value={formatCurrency(stats.orderedValue, currency)} tone="warning" />
        <div className="col-span-2 sm:col-span-1">
          <StatTile label="Received Spend" value={formatCurrency(stats.receivedValue, currency)} tone="positive" />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by PO number or supplier..."
            className={`${inputClass} pl-9`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | PurchaseStatus)}
          className={`${selectClass} sm:w-48`}
        >
          <option value="all">All Statuses</option>
          <option value="ordered">Ordered</option>
          <option value="received">Received</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {dataLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={purchases.length === 0 ? 'No purchase orders yet' : 'No matching purchase orders'}
          description={
            purchases.length === 0
              ? 'Track incoming inventory orders from suppliers and receive stock in one click.'
              : 'Try adjusting your search query or status filter.'
          }
          actionLabel={purchases.length === 0 ? 'Create Purchase Order' : undefined}
          onAction={purchases.length === 0 ? openCreateModal : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          {/* Mobile Purchase Order Cards */}
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {filtered.map((po) => (
              <div key={`m-${po.id}`} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-bold text-[#0F172A] tabular-nums">
                        {po.purchaseNumber}
                      </span>
                      <StatusText status={po.status} />
                    </div>
                    <p className="text-[13px] font-medium text-[#334155] truncate mt-0.5">
                      {po.supplierName || 'Direct Purchase'}
                    </p>
                    <p className="text-[11.5px] text-[#64748B] tabular-nums mt-0.5">
                      {formatDate(po.createdAt)} · {po.items?.length || 0} item{(po.items?.length || 0) === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[14px] font-bold text-[#0F172A] tabular-nums">
                      {formatCurrency(po.total, currency)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {po.status === 'ordered' && (
                    <>
                      <button
                        type="button"
                        disabled={actingId === po.id}
                        onClick={() => handleReceive(po)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] active:bg-[#DCFCE7] disabled:opacity-50"
                      >
                        <CheckCircle2 size={14} strokeWidth={1.85} />
                        <span>Receive</span>
                      </button>
                      <button
                        type="button"
                        disabled={actingId === po.id}
                        onClick={() => setCancelTarget(po)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#D97706] bg-[#FFFBEB] border border-[#FDE68A] active:bg-[#FEF3C7] disabled:opacity-50"
                      >
                        <XCircle size={14} strokeWidth={1.85} />
                        <span>Cancel</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(po)}
                    aria-label={`Delete ${po.purchaseNumber}`}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] active:bg-[#FEE2E2] ml-auto"
                  >
                    <Trash2 size={14} strokeWidth={1.85} />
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
                  <th className="table-header-cell py-3 px-5">PO Number</th>
                  <th className="table-header-cell py-3 px-4">Supplier</th>
                  <th className="table-header-cell py-3 px-4">Date</th>
                  <th className="table-header-cell py-3 px-4 text-right">Items</th>
                  <th className="table-header-cell py-3 px-4 text-right">Total</th>
                  <th className="table-header-cell py-3 px-4">Status</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4 text-xs font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {po.purchaseNumber}
                    </td>
                    <td className="py-3.5 px-4 text-[#0F172A] font-medium">
                      {po.supplierName || 'Direct Purchase'}
                    </td>
                    <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">
                      {formatDate(po.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-[#475569]">
                      {po.items?.length || 0}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-medium text-[#0F172A]">
                      {formatCurrency(po.total, currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText status={po.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {po.status === 'ordered' && (
                          <>
                            <button
                              type="button"
                              disabled={actingId === po.id}
                              onClick={() => handleReceive(po)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#16A34A] hover:bg-[#F0FDF4] rounded-[8px] transition-colors whitespace-nowrap"
                              title="Mark as received and increment stock"
                            >
                              <CheckCircle2 size={14} strokeWidth={1.75} />
                              <span>Receive</span>
                            </button>
                            <button
                              type="button"
                              disabled={actingId === po.id}
                              onClick={() => setCancelTarget(po)}
                              className="p-1.5 text-[#94A3B8] hover:text-[#D97706] hover:bg-[#FFFBEB] rounded-[8px] transition-colors"
                              title="Cancel order"
                            >
                              <XCircle size={15} strokeWidth={1.75} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(po)}
                          className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors"
                          title="Delete purchase order"
                        >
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

      {/* Create PO Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          if (!saving) setCreateOpen(false);
        }}
        title="New Purchase Order"
        description="If marked Received, stock quantities increment automatically."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className={selectClass}
              >
                <option value="">Direct Purchase</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Warehouse</label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className={selectClass}
              >
                <option value="">Main Location</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Initial Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PurchaseStatus)}
                className={selectClass}
              >
                <option value="ordered">Ordered (Pending)</option>
                <option value="received">Received (Add Stock)</option>
              </select>
            </div>
          </div>

          {/* Add line items */}
          <div className="space-y-3 pt-2 border-t border-[#E5E7EB]">
            <label className={labelClass}>Add Products</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className={`${selectClass} flex-1`}
              >
                <option value="">Select a product...</option>
                {categories.map((cat) => {
                  const catProducts = products.filter((p) => p.categoryId === cat.id);
                  if (catProducts.length === 0) return null;
                  return (
                    <optgroup key={cat.id} label={cat.name}>
                      {catProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku}) — Stock: {p.stockQuantity}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
                {(() => {
                  const uncatProducts = products.filter(
                    (p) => !p.categoryId || !categories.some((c) => c.id === p.categoryId)
                  );
                  if (uncatProducts.length === 0) return null;
                  return (
                    <optgroup label="Uncategorized">
                      {uncatProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku}) — Stock: {p.stockQuantity}
                        </option>
                      ))}
                    </optgroup>
                  );
                })()}
              </select>
              <button type="button" onClick={addProductLine} className={secondaryBtnClass}>
                <Plus size={15} strokeWidth={1.75} />
                <span>Add Line</span>
              </button>
            </div>

            {items.length > 0 && (
              <div className="border border-[#E5E7EB] rounded-[8px] divide-y divide-[#E5E7EB] overflow-hidden">
                {items.map((item) => (
                  <div
                    key={item.productId}
                    className="p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{item.name}</p>
                      <p className="text-xs text-[#94A3B8] tabular-nums">{item.sku}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                      <div className="flex items-center border border-[#E5E7EB] rounded-[8px]">
                        <button
                          type="button"
                          onClick={() => {
                            const nextQty =
                              item.quantity > 1
                                ? roundQty(item.quantity - 1)
                                : Math.max(0.001, roundQty(item.quantity - 0.1));
                            updateLine(item.productId, { quantity: nextQty });
                            setQtyDrafts((prev) => {
                              if (!(item.productId in prev)) return prev;
                              const next = { ...prev };
                              delete next[item.productId];
                              return next;
                            });
                          }}
                          className="w-9 h-9 sm:w-7 sm:h-8 flex items-center justify-center text-[#475569] hover:text-[#2563EB]"
                          aria-label={`Decrease quantity for ${item.name}`}
                        >
                          <Minus size={14} strokeWidth={1.85} />
                        </button>
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          value={qtyDrafts[item.productId] ?? String(item.quantity)}
                          onChange={(e) => handleQtyDraftChange(item.productId, e.target.value)}
                          onBlur={() => handleQtyDraftBlur(item)}
                          aria-label={`Quantity for ${item.name}`}
                          className="w-14 sm:w-16 h-9 sm:h-8 text-center text-xs tabular-nums outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateLine(item.productId, { quantity: roundQty(item.quantity + 1) });
                            setQtyDrafts((prev) => {
                              if (!(item.productId in prev)) return prev;
                              const next = { ...prev };
                              delete next[item.productId];
                              return next;
                            });
                          }}
                          className="w-9 h-9 sm:w-7 sm:h-8 flex items-center justify-center text-[#475569] hover:text-[#2563EB]"
                          aria-label={`Increase quantity for ${item.name}`}
                        >
                          <Plus size={14} strokeWidth={1.85} />
                        </button>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={priceDrafts[item.productId] ?? String(item.price)}
                        onChange={(e) => handlePriceDraftChange(item.productId, e.target.value)}
                        onBlur={() => handlePriceDraftBlur(item)}
                        aria-label={`Unit cost for ${item.name}`}
                        placeholder="Cost"
                        className="w-24 h-9 sm:h-8 px-2 text-right text-xs tabular-nums border border-[#E5E7EB] rounded-[8px] outline-none focus:border-[#2563EB]"
                        title="Unit cost"
                      />
                      <span className="min-w-[68px] text-right text-xs tabular-nums font-semibold text-[#0F172A]">
                        {formatCurrency(calculateLineTotal(item.price, item.quantity), currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeLine(item.productId)}
                        aria-label={`Remove ${item.name}`}
                        className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center text-[#94A3B8] hover:text-[#DC2626] rounded-[8px] hover:bg-[#FEF2F2] transition-colors"
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="p-3 bg-[#F8FAFC] flex items-center justify-between text-sm">
                  <span className="font-medium text-[#475569]">Total Purchase Value</span>
                  <span className="tabular-nums font-semibold text-[#0F172A]">
                    {formatCurrency(totalAmount, currency)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className={labelClass}>Notes (Optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery instructions or reference invoice..."
              className={textareaClass}
            />
          </div>

          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className={`${secondaryBtnClass} w-full sm:w-auto justify-center`}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>
              {saving ? 'Saving...' : 'Create Purchase Order'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel purchase order permanently?"
        message={`Purchase order ${cancelTarget?.purchaseNumber} will be locked as cancelled and stock counts will not be updated.`}
        confirmLabel="Cancel Order"
        loading={Boolean(cancelTarget && actingId === cancelTarget.id)}
        onCancel={() => setCancelTarget(null)}
        onConfirm={async () => {
          if (!cancelTarget) return;
          const ok = await handleCancel(cancelTarget);
          if (ok) setCancelTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete purchase order?"
        message={`This removes ${deleteTarget?.purchaseNumber} permanently. Stock levels will not be changed.`}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
