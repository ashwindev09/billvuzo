import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, Plus, Minus, Trash2, Printer, CheckCircle2, Package, ScanLine, Camera, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatCurrency } from '../../lib/validation';
import { calculateBillTotals, DiscountType } from '../../lib/billing';
import {
  applyAddToCart,
  applyCartQtyDelta,
  applyPosCartQtyInput,
  commitPosCartQtyBlur,
  resolveValidCategoryFilter,
  sumCartQuantity,
} from '../../lib/auditHelpers';
import { normalizeScannedCode } from '../../lib/barcode';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { getUserFriendlyError } from '../../lib/firebase';
import { resolveDefaultInvoiceTheme } from '../../lib/theme';
import { LineItem, PaymentMethod, PaymentStatus, Product, Sale } from '../../types';
import { ProductImage } from '../ProductImage';
import { StandardInvoice } from '../StandardInvoice';
import { ThermalInvoice } from '../ThermalInvoice';
import { CameraBarcodeScannerModal } from '../CameraBarcodeScannerModal';
import {
  Modal,
  EmptyState,
  inputClass,
  selectClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../ui/WorkspaceUI';

export function PosView({
  initialClientId = '',
  onConsumeInitialClient,
  onGoToProducts,
  showToast,
}: {
  initialClientId?: string;
  onConsumeInitialClient?: () => void;
  onGoToProducts: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { settings, products, categories, clients, branches, completeSale } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [cart, setCart] = useState<LineItem[]>([]);
  const cartRef = useRef<LineItem[]>([]);
  cartRef.current = cart;
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [clientId, setClientId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [discount, setDiscount] = useState('0');
  const [discountType, setDiscountType] = useState<DiscountType>('flat');
  const [applyTax, setApplyTax] = useState(settings?.enableGst ?? true);
  const [taxInclusive, setTaxInclusive] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const cartSectionRef = useRef<HTMLElement | null>(null);
  const gstHydratedRef = useRef(Boolean(settings));
  const themeHydratedRef = useRef(Boolean(settings));

  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [receiptMode, setReceiptMode] = useState<'thermal' | 'standard'>(
    resolveDefaultInvoiceTheme(settings?.businessType, settings?.invoiceTheme)
  );

  const commitCart = useCallback((nextCart: LineItem[]) => {
    cartRef.current = nextCart;
    setCart(nextCart);
  }, []);

  useEffect(() => {
    if (initialClientId) {
      setClientId(initialClientId);
      onConsumeInitialClient?.();
    }
  }, [initialClientId, onConsumeInitialClient]);

  useEffect(() => {
    if (!settings) return;
    if (!gstHydratedRef.current) {
      gstHydratedRef.current = true;
      setApplyTax(Boolean(settings.enableGst));
    } else if (settings.enableGst === false) {
      setApplyTax(false);
    }
    if (!themeHydratedRef.current) {
      themeHydratedRef.current = true;
      setReceiptMode(resolveDefaultInvoiceTheme(settings.businessType, settings.invoiceTheme));
    }
  }, [settings]);

  useEffect(() => {
    const validIds = new Set(categories.map((c) => c.id));
    setSelectedCategory((prev) => resolveValidCategoryFilter(prev, validIds));
  }, [categories]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catOk =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'uncategorized'
          ? !p.categoryId
          : p.categoryId === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, search, selectedCategory]);

  const clearDraftFor = useCallback((productId: string) => {
    setQtyDrafts((prev) => {
      if (!(productId in prev)) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }, []);

  const addToCart = useCallback(
    (product: Product, announce = false) => {
      const outcome = applyAddToCart(cartRef.current, product, announce);
      if (outcome.changed) {
        commitCart(outcome.nextCart);
        clearDraftFor(product.id);
      }
      if (outcome.toast) {
        showToast(outcome.toast.message, outcome.toast.type);
      }
    },
    [commitCart, clearDraftFor, showToast]
  );

  const updateQty = (productId: string, delta: number) => {
    const prod = productById.get(productId);
    const maxStock = prod?.trackStock === false ? undefined : prod?.stockQuantity;
    const outcome = applyCartQtyDelta(cartRef.current, productId, delta, maxStock);
    if (outcome.changed) {
      commitCart(outcome.nextCart);
      clearDraftFor(productId);
    }
    if (outcome.toast) {
      showToast(outcome.toast.message, outcome.toast.type);
    }
  };

  const handleQtyChange = (productId: string, raw: string) => {
    const prod = productById.get(productId);
    const maxStock = prod?.trackStock === false ? undefined : prod?.stockQuantity;
    const res = applyPosCartQtyInput(
      cartRef.current,
      productId,
      raw,
      maxStock,
      prod?.unit || 'pcs'
    );
    setQtyDrafts((prev) => ({ ...prev, [productId]: res.nextDraft }));
    if (res.changed) {
      commitCart(res.nextCart);
    }
    if (res.toast) {
      showToast(res.toast.message, res.toast.type);
    }
  };

  const handleQtyBlur = (productId: string) => {
    const prod = productById.get(productId);
    const maxStock = prod?.trackStock === false ? undefined : prod?.stockQuantity;
    const res = commitPosCartQtyBlur(
      cartRef.current,
      productId,
      qtyDrafts[productId],
      maxStock,
      prod?.unit || 'pcs'
    );
    if (res.changed) {
      commitCart(res.nextCart);
    }
    clearDraftFor(productId);
    if (res.toast) {
      showToast(res.toast.message, res.toast.type);
    }
  };

  const removeCartItem = (productId: string) => {
    commitCart(cartRef.current.filter((item) => item.productId !== productId));
    clearDraftFor(productId);
  };

  const handleScanCode = useCallback(
    (rawCode: string, clearSearchBox = false) => {
      const code = normalizeScannedCode(rawCode);
      if (!code) return;
      const lower = code.toLowerCase();
      const exact = products.find(
        (p) =>
          (p.barcode && normalizeScannedCode(p.barcode).toLowerCase() === lower) ||
          p.sku.trim().toLowerCase() === lower
      );
      if (exact) {
        addToCart(exact, true);
        if (clearSearchBox) setSearch('');
      } else {
        showToast(`No product found for barcode "${code}".`, 'error');
      }
    },
    [products, addToCart, showToast]
  );

  useBarcodeScanner({
    enabled: !completedSale && !scannerOpen,
    onScan: (code) => handleScanCode(code, false),
  });

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    if (!search.trim()) return;
    e.preventDefault();
    handleScanCode(search, true);
  };

  const taxRate = applyTax && settings?.enableGst ? Number(settings?.taxRate ?? 0) : 0;
  const rawDiscountNum = discount.trim() === '' ? 0 : Number(discount);
  const bill = useMemo(
    () =>
      calculateBillTotals({
        items: cart,
        discountType,
        discountValue: rawDiscountNum,
        taxRate,
        taxEnabled: applyTax && Boolean(settings?.enableGst),
        taxInclusive,
      }),
    [cart, discountType, rawDiscountNum, taxRate, applyTax, settings?.enableGst, taxInclusive]
  );
  const billingErrors = cart.length > 0 ? bill.errors : [];

  const handleCheckout = async () => {
    if (submittingRef.current) return;
    if (!cart.length) {
      showToast('Add at least one item to complete checkout.', 'error');
      return;
    }
    if (bill.errors.length > 0) {
      showToast(bill.errors[0], 'error');
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const client = clients.find((c) => c.id === clientId);
      const sale = await completeSale({
        clientId: client?.id || '',
        clientName: client?.name || 'Walk-in Customer',
        items: cart,
        subtotal: bill.subtotal,
        taxAmount: bill.taxAmount,
        discount: bill.discountAmount,
        total: bill.total,
        paymentMethod,
        paymentStatus,
        branchId,
        notes,
      });
      commitCart([]);
      setQtyDrafts({});
      setDiscount('0');
      setNotes('');
      setClientId('');
      showToast(`Invoice ${sale.invoiceNumber} saved and stock updated live.`, 'success');
      if (settings?.enableInvoicePopup !== false) {
        setReceiptMode(resolveDefaultInvoiceTheme(settings?.businessType, settings?.invoiceTheme));
        setCompletedSale(sale);
      }
    } catch (err) {
      showToast(getUserFriendlyError(err, 'Failed to complete sale.'), 'error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start ${cart.length > 0 ? 'pb-16 lg:pb-0' : ''}`}>
      {/* Product Catalog Pane */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4 sm:space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search size={16} strokeWidth={1.85} className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                placeholder="Search name, SKU, or scan barcode..."
                className="w-full h-11 pl-10 sm:pl-11 pr-10 text-[13px] font-medium bg-white border border-[#E2E8F0]/90 rounded-full shadow-card text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] outline-none"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear product search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
                >
                  <X size={14} strokeWidth={2} />
                </button>
              ) : (
                <span
                  title="USB / Bluetooth barcode scanner ready"
                  className="hidden sm:inline-flex absolute right-3.5 top-1/2 -translate-y-1/2 text-[#2563EB]"
                >
                  <ScanLine size={15} strokeWidth={1.85} />
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              aria-label="Scan barcode with camera"
              className="md:hidden w-11 h-11 rounded-full bg-[#2563EB] text-white shadow-card flex items-center justify-center shrink-0 hover:bg-[#1D4ED8] active:scale-[0.97]"
            >
              <Camera size={18} strokeWidth={1.9} />
            </button>
          </div>
          {(categories.length > 0 || products.some((p) => !p.categoryId)) && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Select product category"
                className="w-full sm:w-auto h-11 pl-4 pr-9 rounded-full bg-white border border-[#E2E8F0]/90 shadow-card text-[13px] font-semibold text-[#0F172A] hover:border-[#93C5FD] focus:border-[#2563EB] outline-none cursor-pointer"
              >
                <option value="all">All Categories ({products.length})</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({products.filter((p) => p.categoryId === cat.id).length})
                  </option>
                ))}
                {products.some((p) => !p.categoryId) && (
                  <option value="uncategorized">
                    Uncategorized ({products.filter((p) => !p.categoryId).length})
                  </option>
                )}
              </select>
            </div>
          )}
        </div>

        {categories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 h-9 sm:h-8 text-[12px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-white border border-[#E2E8F0]/90 text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD]'
              }`}
            >
              All ({products.length})
            </button>
            {categories.map((cat) => {
              const count = products.filter((p) => p.categoryId === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 h-9 sm:h-8 text-[12px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-white border border-[#E2E8F0]/90 text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD]'
                  }`}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
            {products.some((p) => !p.categoryId) && (
              <button
                type="button"
                onClick={() => setSelectedCategory('uncategorized')}
                className={`px-3.5 h-9 sm:h-8 text-[12px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === 'uncategorized'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white border border-[#E2E8F0]/90 text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD]'
                }`}
              >
                Uncategorized ({products.filter((p) => !p.categoryId).length})
              </button>
            )}
          </div>
        )}

        {products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No products in catalog"
            description="Add products in Inventory first so they appear here for fast POS billing."
            actionLabel="Go to Inventory"
            onAction={onGoToProducts}
          />
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] p-10 sm:p-12 text-center text-[14px] text-[#64748B] shadow-card">
            No products match your search or category filter.
          </div>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3">
            {filteredProducts.map((p) => {
              const tracksStock = p.trackStock !== false;
              const outOfStock = tracksStock && p.stockQuantity <= 0;
              const low = tracksStock && !outOfStock && p.stockQuantity <= (p.minStockLevel ?? 5);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(p)}
                  className={`group text-left bg-white border rounded-[14px] sm:rounded-[18px] overflow-hidden flex flex-col transition-all shadow-card min-w-0 ${
                    outOfStock
                      ? 'border-[#E2E8F0] opacity-55 cursor-not-allowed'
                      : 'border-[#E2E8F0]/85 hover:border-[#2563EB] hover:-translate-y-0.5 active:scale-[0.98]'
                  }`}
                >
                  <ProductImage
                    src={p.imageUrl}
                    alt={p.name}
                    className="w-full aspect-square sm:aspect-[4/3] border-b border-[#EEF2F6]"
                    imgClassName={
                      outOfStock ? '' : 'group-hover:scale-[1.03] transition-transform duration-200'
                    }
                    iconSize={20}
                  />
                  <div className="p-2 sm:p-2.5 xl:p-3 flex-1 w-full flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11.5px] sm:text-[13px] font-semibold text-[#0F172A] leading-tight truncate">
                        {p.name}
                      </p>
                      <p className="hidden sm:block text-[11px] text-[#94A3B8] font-mono truncate tabular-nums">
                        {p.sku}{p.barcode ? ` · ${p.barcode}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-col items-start xl:flex-row xl:items-center xl:justify-between gap-1 pt-1.5 sm:pt-2 border-t border-[#EEF2F6] min-w-0 w-full">
                      <span className="tabular-nums text-[12.5px] sm:text-[14px] font-bold text-[#2563EB] leading-tight truncate max-w-full">
                        {formatCurrency(p.sellingPrice, currency)}
                      </span>
                      <span
                        className={`text-[9.5px] sm:text-[10.5px] font-semibold tabular-nums px-1.5 sm:px-2 py-0.5 rounded-full border leading-tight whitespace-nowrap max-w-full truncate ${
                          !tracksStock
                            ? 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]'
                            : outOfStock
                            ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                            : low
                            ? 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]'
                            : 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]'
                        }`}
                      >
                        {!tracksStock ? 'Service' : outOfStock ? 'Out' : `${p.stockQuantity} ${p.unit}`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Cart & Checkout Pane */}
      <aside
        ref={cartSectionRef}
        className="lg:col-span-5 xl:col-span-4 bg-white border border-[#E2E8F0]/85 rounded-[22px] sm:rounded-[24px] shadow-card flex flex-col lg:sticky lg:top-[88px] scroll-mt-24 overflow-hidden min-w-0"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-[#EEF2F6] flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-[#0F172A]">Current Bill</h2>
            <p className="text-[12px] text-[#94A3B8] tabular-nums">{sumCartQuantity(cart)} items</p>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                commitCart([]);
                setQtyDrafts({});
              }}
              className="text-[12px] font-semibold text-[#DC2626] px-3 min-h-[36px] rounded-full hover:bg-[#FEF2F2]"
            >
              Clear
            </button>
          )}
        </div>

        {/* Cart Items */}
        <div className="max-h-72 overflow-y-auto divide-y divide-[#E5E7EB] px-4 sm:px-5">
          {cart.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#94A3B8]">
              Select products on the left to add them to this bill.
            </div>
          ) : (
            cart.map((item) => {
              const liveProduct = productById.get(item.productId);
              const productImg = liveProduct?.imageUrl;
              const exceedsLiveStock =
                liveProduct !== undefined &&
                liveProduct.trackStock !== false &&
                item.quantity > Number(liveProduct.stockQuantity ?? 0);
              return (
              <div key={item.productId} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <ProductImage
                    src={productImg}
                    alt={item.name}
                    className="w-10 h-10 sm:w-9 sm:h-9 rounded-[10px] border border-[#E2E8F0] shrink-0"
                    iconSize={15}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] sm:text-xs font-semibold text-[#0F172A] truncate">{item.name}</p>
                    <p className="text-xs text-[#475569] tabular-nums">
                      {formatCurrency(item.price, currency)} / {item.unit}
                    </p>
                    {exceedsLiveStock && (
                      <p className="text-[11px] font-medium text-[#DC2626] tabular-nums mt-0.5">
                        Only {liveProduct.stockQuantity} {liveProduct.unit || item.unit} available in stock
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pl-12 sm:pl-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, -1)}
                      aria-label="Decrease quantity"
                      className="w-10 h-10 sm:w-8 sm:h-8 rounded-[10px] sm:rounded-[8px] border border-[#E5E7EB] flex items-center justify-center text-[#475569] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] transition-colors"
                    >
                      <Minus size={14} strokeWidth={1.75} />
                    </button>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={qtyDrafts[item.productId] ?? String(item.quantity)}
                      onChange={(e) => handleQtyChange(item.productId, e.target.value)}
                      onBlur={() => handleQtyBlur(item.productId)}
                      aria-label={`Quantity for ${item.name}`}
                      className="w-14 sm:w-12 h-10 sm:h-8 text-center text-[13px] sm:text-xs tabular-nums font-semibold text-[#0F172A] border border-[#E5E7EB] rounded-[10px] sm:rounded-[8px] focus:border-[#2563EB] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, 1)}
                      aria-label="Increase quantity"
                      className="w-10 h-10 sm:w-8 sm:h-8 rounded-[10px] sm:rounded-[8px] border border-[#E5E7EB] flex items-center justify-center text-[#475569] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] transition-colors"
                    >
                      <Plus size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCartItem(item.productId)}
                    aria-label="Remove item"
                    className="w-10 h-10 sm:w-8 sm:h-8 rounded-[10px] sm:rounded-[8px] flex items-center justify-center text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                  >
                    <Trash2 size={15} strokeWidth={1.75} />
                  </button>
                </div>
              </div>
              );
            })
          )}
        </div>

        {/* Options & Totals */}
        <div className="p-4 sm:p-5 border-t border-[#E5E7EB] space-y-4">
          <div className="grid grid-cols-1 gap-3">
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className={selectClass}
              aria-label="Select customer"
            >
              <option value="">Walk-in Customer</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.phone ? ` · ${c.phone}` : ''}
                </option>
              ))}
            </select>

            {settings?.enableBranch && branches.length > 0 && (
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className={selectClass}
                aria-label="Select branch"
              >
                <option value="">Main Branch</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-2 gap-2">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className={selectClass}
                aria-label="Payment method"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank">Bank Transfer</option>
                <option value="credit">Credit</option>
              </select>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className={selectClass}
                aria-label="Payment status"
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="partial">Partial</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-2 items-start sm:items-center">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={discount}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (nextVal.trim().startsWith('-')) return;
                    setDiscount(nextVal);
                  }}
                  placeholder="Discount"
                  className={`${inputClass} tabular-nums flex-1 min-w-0`}
                  aria-label="Discount value"
                />
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                  aria-label="Discount type"
                  className="h-11 md:h-10 px-2.5 text-xs font-semibold border border-[#E5E7EB] rounded-[12px] bg-white text-[#475569] shrink-0"
                >
                  <option value="flat">{currency}</option>
                  <option value="percent">%</option>
                </select>
              </div>
              {settings?.enableGst && Number(settings.taxRate ?? 0) > 0 ? (
                <div className="flex flex-col gap-1.5 sm:gap-1 sm:pl-1">
                  <label className="flex items-center gap-2.5 text-[13px] sm:text-xs text-[#0F172A] cursor-pointer min-h-[36px] sm:min-h-0">
                    <input
                      type="checkbox"
                      checked={applyTax}
                      onChange={(e) => setApplyTax(e.target.checked)}
                      className="w-4 h-4 rounded border-[#E5E7EB] accent-[#2563EB]"
                    />
                    Apply GST ({settings.taxRate}%)
                  </label>
                  {applyTax && (
                    <label className="flex items-center gap-2.5 text-[13px] sm:text-xs text-[#475569] cursor-pointer min-h-[36px] sm:min-h-0">
                      <input
                        type="checkbox"
                        checked={taxInclusive}
                        onChange={(e) => setTaxInclusive(e.target.checked)}
                        className="w-4 h-4 rounded border-[#E5E7EB] accent-[#2563EB]"
                      />
                      Price includes GST
                    </label>
                  )}
                </div>
              ) : (
                <span className="text-xs text-[#94A3B8] sm:pl-1">
                  {settings?.enableGst ? 'GST 0%' : 'GST disabled'}
                </span>
              )}
            </div>

            {billingErrors.length > 0 && (
              <p className="text-xs font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3 py-2">
                {billingErrors[0]}
              </p>
            )}

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note on invoice"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5 text-xs border-t border-[#E5E7EB] pt-3">
            <div className="flex justify-between text-[#475569]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(bill.subtotal, currency)}</span>
            </div>
            {bill.discountAmount > 0 && (
              <div className="flex justify-between text-[#DC2626]">
                <span>Discount{discountType === 'percent' ? ` (${rawDiscountNum}%)` : ''}</span>
                <span className="tabular-nums">-{formatCurrency(bill.discountAmount, currency)}</span>
              </div>
            )}
            {bill.taxAmount > 0 && (
              <div className="flex justify-between text-[#475569]">
                <span>GST ({taxRate}%{taxInclusive ? ' incl.' : ''})</span>
                <span className="tabular-nums">{formatCurrency(bill.taxAmount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold text-[#0F172A] pt-2 border-t border-[#E5E7EB]">
              <span>Total</span>
              <span className="tabular-nums text-[#2563EB]">{formatCurrency(bill.total, currency)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={!cart.length || submitting || billingErrors.length > 0}
            onClick={handleCheckout}
            className={`${primaryBtnClass} w-full h-11 text-sm font-semibold`}
          >
            <CheckCircle2 size={16} strokeWidth={1.75} />
            {submitting ? 'Saving Sale...' : `Complete Sale · ${formatCurrency(bill.total, currency)}`}
          </button>
        </div>
      </aside>

      {/* Tablet / Mobile Compact Sticky Jump-to-Cart Bar */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 inset-x-3.5 sm:inset-x-6 z-20 flex justify-center pointer-events-none no-print">
          <button
            type="button"
            onClick={() => cartSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            aria-label="Jump to current bill and checkout"
            className="pointer-events-auto w-full max-w-md min-h-[48px] px-4 sm:px-5 rounded-full bg-[#2563EB] text-white shadow-capsule flex items-center justify-between gap-3 hover:bg-[#1D4ED8] active:scale-[0.99] transition-all"
          >
            <span className="text-[13px] font-semibold text-white/95 tabular-nums whitespace-nowrap">
              {sumCartQuantity(cart)} item{sumCartQuantity(cart) === 1 ? '' : 's'} in bill
            </span>
            <span className="text-[13px] font-bold text-white tabular-nums whitespace-nowrap">
              View Cart · {formatCurrency(bill.total, currency)}
            </span>
          </button>
        </div>
      )}

      {/* Receipt Preview Modal */}
      <Modal
        open={Boolean(completedSale)}
        title={`Invoice ${completedSale?.invoiceNumber || ''}`}
        description="Sale saved and inventory updated in real time."
        onClose={() => setCompletedSale(null)}
        size="xl"
      >
        {completedSale && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-full w-fit max-w-full">
                <button
                  type="button"
                  onClick={() => setReceiptMode('standard')}
                  className={`px-3.5 min-h-[38px] sm:min-h-0 sm:py-1.5 text-[12px] font-semibold rounded-full transition-colors ${
                    receiptMode === 'standard' ? 'bg-white text-[#2563EB] shadow-card' : 'text-[#64748B] hover:text-[#2563EB]'
                  }`}
                >
                  Standard A4
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptMode('thermal')}
                  className={`px-3.5 min-h-[38px] sm:min-h-0 sm:py-1.5 text-[12px] font-semibold rounded-full transition-colors ${
                    receiptMode === 'thermal' ? 'bg-white text-[#2563EB] shadow-card' : 'text-[#64748B] hover:text-[#2563EB]'
                  }`}
                >
                  Thermal 80mm
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className={`${primaryBtnClass} flex-1 sm:flex-none`}
                >
                  <Printer size={15} strokeWidth={1.85} />
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setCompletedSale(null)}
                  className={`${secondaryBtnClass} flex-1 sm:flex-none`}
                >
                  Done
                </button>
              </div>
            </div>
            <div className="print-invoice-sheet bg-[#F4F6F9] border border-[#E2E8F0] rounded-[18px] p-2 sm:p-4 overflow-x-auto flex justify-center">
              {receiptMode === 'thermal' ? (
                <ThermalInvoice sale={completedSale} settings={settings} clients={clients} />
              ) : (
                <StandardInvoice sale={completedSale} settings={settings} clients={clients} />
              )}
            </div>
          </div>
        )}
      </Modal>

      <CameraBarcodeScannerModal
        open={scannerOpen}
        title="Scan Product for POS"
        subtitle="Scan a product barcode to add it straight into the active bill."
        onDetected={(code) => handleScanCode(code, false)}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
