import { LineItem } from '../types';
import { roundCurrency } from './billing';
import { getNetSaleTax, getNetSaleTotal, isInactiveSaleStatus } from './billPermissions';
import { LIMITS } from './validation';

export const PROFIT_SYNC_COLLECTIONS = ['sales', 'expenses', 'payroll'] as const;

export function areProfitCollectionsReady(loadedCollections: ReadonlySet<string>): boolean {
  return PROFIT_SYNC_COLLECTIONS.every((name) => loadedCollections.has(name));
}

export interface ProfitRollupResult {
  totalRevenue: number;
  totalExpenses: number;
  totalProfit: number;
}

export function computeProfitRollup(
  sales: { paymentStatus?: string; total?: number; refundedAmount?: number }[],
  expenses: { amount?: number }[],
  payroll: { status?: string; amount?: number }[]
): ProfitRollupResult {
  const totalRevenue = roundCurrency(
    sales
      .filter((s) => !isInactiveSaleStatus(s.paymentStatus))
      .reduce((sum, s) => sum + getNetSaleTotal(s), 0)
  );
  const operatingExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const paidPayroll = payroll
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const totalExpenses = roundCurrency(operatingExpenses + paidPayroll);
  const totalProfit = roundCurrency(totalRevenue - totalExpenses);
  return { totalRevenue, totalExpenses, totalProfit };
}

export interface DetailedProfitMetrics {
  grossSales: number;
  netSalesExGst: number;
  totalTax: number;
  cogs: number;
  totalExpenses: number;
  netProfit: number;
  missingCostItems: number;
}

export function computePeriodProfitMetrics(
  sales: {
    paymentStatus?: string;
    total?: number;
    taxAmount?: number;
    refundedAmount?: number;
    items?: readonly { productId?: string; costPrice?: number; costKnown?: boolean; quantity?: number }[];
    returnedQty?: Record<string, number>;
  }[],
  expenses: { amount?: number }[],
  payroll: { status?: string; amount?: number }[]
): DetailedProfitMetrics {
  let grossSales = 0;
  let totalTax = 0;
  let cogs = 0;
  const missingCostProductIds = new Set<string>();
  let missingAnonCount = 0;

  for (const s of sales) {
    if (isInactiveSaleStatus(s.paymentStatus)) continue;
    const netTotal = getNetSaleTotal(s);
    const netTax = getNetSaleTax(s);
    grossSales += netTotal;
    totalTax += netTax;

    const origTotal = Number(s.total) || 0;
    const retainedRatio = origTotal > 0 ? Math.min(1, Math.max(0, netTotal / origTotal)) : 1;

    for (const item of s.items ?? []) {
      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0) continue;
      const costKnown = item.costKnown === true || (Number(item.costPrice) || 0) > 0;
      if (costKnown) {
        const unitCost = Math.max(0, Number(item.costPrice) || 0);
        const returned = item.productId ? Math.max(0, Number(s.returnedQty?.[item.productId] ?? 0) || 0) : 0;
        const effectiveQty = returned > 0 ? Math.max(0, qty - returned) : qty * retainedRatio;
        cogs += unitCost * effectiveQty;
      } else {
        if (item.productId) missingCostProductIds.add(item.productId);
        else missingAnonCount += 1;
      }
    }
  }

  const operatingExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const paidPayroll = payroll
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const roundedGross = roundCurrency(grossSales);
  const roundedTax = roundCurrency(totalTax);
  const netSalesExGst = Math.max(0, roundCurrency(roundedGross - roundedTax));
  const roundedCogs = roundCurrency(cogs);
  const totalExpenses = roundCurrency(operatingExpenses + paidPayroll);
  const netProfit = roundCurrency(netSalesExGst - roundedCogs - totalExpenses);

  return {
    grossSales: roundedGross,
    netSalesExGst,
    totalTax: roundedTax,
    cogs: roundedCogs,
    totalExpenses,
    netProfit,
    missingCostItems: missingCostProductIds.size + missingAnonCount,
  };
}

export function computeWeightedPurchaseCost(input: {
  currentStock: number;
  currentCost: number;
  costConfigured?: boolean;
  receivedQty: number;
  receivedUnitCost: number;
}): number | null {
  const recQty = Number(input.receivedQty);
  const recCost = Number(input.receivedUnitCost);
  if (!Number.isFinite(recQty) || recQty <= 0 || !Number.isFinite(recCost) || recCost <= 0) {
    return null;
  }
  const curStock = Number(input.currentStock);
  const curCost = Number(input.currentCost);
  const hasExistingCost =
    input.costConfigured !== false && Number.isFinite(curCost) && curCost > 0 && Number.isFinite(curStock) && curStock > 0;
  if (!hasExistingCost) {
    return roundCurrency(recCost);
  }
  const totalQty = curStock + recQty;
  return totalQty > 0 ? roundCurrency((curStock * curCost + recQty * recCost) / totalQty) : roundCurrency(recCost);
}

export interface CartAddProductInput {
  id: string;
  name: string;
  sku: string;
  unit?: string;
  sellingPrice?: number;
  stockQuantity: number;
  trackStock?: boolean;
}

export interface CartActionOutcome {
  nextCart: LineItem[];
  changed: boolean;
  toast?: { message: string; type: 'success' | 'error' | 'info' };
}

export function applyAddToCart(
  prev: LineItem[],
  product: CartAddProductInput,
  announce = false
): CartActionOutcome {
  const tracksStock = product.trackStock !== false;
  const stock = Number(product.stockQuantity) || 0;
  if (tracksStock && stock <= 0) {
    return {
      nextCart: prev,
      changed: false,
      toast: { message: `${product.name} is out of stock.`, type: 'error' },
    };
  }
  const unit = product.unit || 'pcs';
  const idx = prev.findIndex((i) => i.productId === product.id);
  if (idx >= 0) {
    const current = prev[idx];
    const nextQty = Math.round((current.quantity + 1) * 1000) / 1000;
    if (tracksStock && nextQty > stock) {
      return {
        nextCart: prev,
        changed: false,
        toast: { message: `Only ${stock} ${unit} available in stock.`, type: 'info' },
      };
    }
    const nextCart = [...prev];
    nextCart[idx] = { ...current, quantity: nextQty };
    return {
      nextCart,
      changed: true,
      toast: announce
        ? { message: `Added "${product.name}" to cart.`, type: 'success' }
        : undefined,
    };
  }
  if (prev.length >= LIMITS.maxLineItems) {
    return {
      nextCart: prev,
      changed: false,
      toast: { message: `Maximum ${LIMITS.maxLineItems} line items per invoice.`, type: 'error' },
    };
  }
  if (tracksStock && 1 > stock) {
    return {
      nextCart: prev,
      changed: false,
      toast: { message: `Only ${stock} ${unit} available in stock.`, type: 'info' },
    };
  }
  return {
    nextCart: [
      ...prev,
      {
        productId: product.id,
        name: product.name,
        sku: product.sku,
        unit,
        price: Number(product.sellingPrice) || 0,
        quantity: 1,
      },
    ],
    changed: true,
    toast: announce
      ? { message: `Added "${product.name}" to cart.`, type: 'success' }
      : undefined,
  };
}

export function applyCartQtyDelta(
  prev: LineItem[],
  productId: string,
  delta: number,
  stockQuantity?: number
): CartActionOutcome {
  let toast: CartActionOutcome['toast'];
  let changed = false;
  const nextCart: LineItem[] = [];
  for (const item of prev) {
    if (item.productId !== productId) {
      nextCart.push(item);
      continue;
    }
    const nextQty = Math.round((item.quantity + delta) * 1000) / 1000;
    if (stockQuantity !== undefined && nextQty > stockQuantity) {
      toast = { message: `Only ${stockQuantity} available.`, type: 'info' };
      nextCart.push(item);
      continue;
    }
    changed = true;
    if (nextQty > 0) {
      nextCart.push({ ...item, quantity: nextQty });
    }
  }
  return { nextCart, changed, toast };
}

export function areAllFilteredSelected(
  filteredIds: readonly string[],
  selectedIds: readonly string[]
): boolean {
  if (filteredIds.length === 0) return false;
  const selectedSet = new Set(selectedIds);
  return filteredIds.every((id) => selectedSet.has(id));
}

export function toggleFilteredSelection(
  filteredIds: readonly string[],
  selectedIds: readonly string[],
  checked: boolean
): string[] {
  if (checked) {
    return Array.from(new Set([...selectedIds, ...filteredIds]));
  }
  const filteredSet = new Set(filteredIds);
  return selectedIds.filter((id) => !filteredSet.has(id));
}

export function pruneSelectionIds(
  selectedIds: readonly string[],
  validIds: ReadonlySet<string>
): string[] {
  return selectedIds.filter((id) => validIds.has(id));
}

export function resolveValidCategoryFilter(
  currentFilter: string,
  validCategoryIds: ReadonlySet<string>
): string {
  if (currentFilter === 'all' || currentFilter === 'uncategorized') {
    return currentFilter;
  }
  return validCategoryIds.has(currentFilter) ? currentFilter : 'all';
}

/**
 * Returns the true pre-tax taxable amount for both GST-exclusive and GST-inclusive invoices.
 * Since `total = taxableValue + taxAmount` (after discounts), `total - taxAmount` yields the
 * accurate taxable base in both modes.
 */
export function calculateInvoiceTaxableValue(sale: {
  total?: number;
  taxAmount?: number;
}): number {
  const total = Number(sale.total) || 0;
  const tax = Number(sale.taxAmount) || 0;
  return Math.max(0, roundCurrency(total - tax));
}

/**
 * Formats a Date into local YYYY-MM-DD (avoiding UTC midnight shift).
 */
export function formatLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Date into local YYYY-MM (avoiding UTC midnight shift).
 */
export function formatLocalMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Parses a payroll month string (YYYY-MM) into a local Date (1st of month), or returns null.
 */
export function parseLocalMonthDate(month?: string | null): Date | null {
  if (!month) return null;
  const m = /^(\d{4})-(\d{2})$/.exec(month.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  if (!Number.isFinite(y) || mo < 0 || mo > 11) return null;
  return new Date(y, mo, 1);
}

export function isValidMonthKey(month?: string | null): boolean {
  return parseLocalMonthDate(month) !== null;
}

/**
 * Checks whether a payroll entry's accounting month (YYYY-MM) overlaps [cutoff, now].
 * Falls back to parsed creation date when month string is absent/unparseable.
 */
export function isPayrollPeriodInRange(
  month: string | null | undefined,
  fallbackCreatedMs: number,
  cutoff: Date | null,
  now: Date = new Date()
): boolean {
  if (!cutoff) return true;
  const monthStart = parseLocalMonthDate(month);
  if (monthStart) {
    const monthEndMs = new Date(
      monthStart.getFullYear(),
      monthStart.getMonth() + 1,
      0,
      23,
      59,
      59,
      999
    ).getTime();
    const endOfTodayMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999
    ).getTime();
    return monthEndMs >= cutoff.getTime() && monthStart.getTime() <= endOfTodayMs;
  }
  return fallbackCreatedMs > 0 && fallbackCreatedMs >= cutoff.getTime();
}

export function roundQty(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

export function sumCartQuantity(items: readonly { quantity: number }[]): number {
  return roundQty(items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0));
}

export interface PosQtyInputResult {
  nextDraft: string;
  nextCart: LineItem[];
  changed: boolean;
  removed: boolean;
  toast?: { message: string; type: 'success' | 'error' | 'info' };
}

/**
 * Handles controlled typing inside a POS cart quantity field without deleting
 * the line item on intermediate drafts like "", "0", or "0.".
 */
export function applyPosCartQtyInput(
  prevCart: LineItem[],
  productId: string,
  rawDraft: string,
  stockQuantity?: number,
  unit = 'pcs'
): PosQtyInputResult {
  const trimmed = rawDraft.trim();
  if (trimmed === '') {
    return { nextDraft: rawDraft, nextCart: prevCart, changed: false, removed: false };
  }
  // Allow user to type intermediate decimals like "0.", "0.0", or "1."
  if (/^\d+\.$/.test(trimmed) || /^0\.0*$/.test(trimmed) || trimmed === '0') {
    return { nextDraft: rawDraft, nextCart: prevCart, changed: false, removed: false };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { nextDraft: rawDraft, nextCart: prevCart, changed: false, removed: false };
  }
  const rounded = roundQty(parsed);
  if (rounded <= 0) {
    return { nextDraft: rawDraft, nextCart: prevCart, changed: false, removed: false };
  }
  if (stockQuantity !== undefined && rounded > stockQuantity) {
    const capped = Math.max(0.001, roundQty(stockQuantity));
    const nextCart = prevCart.map((item) =>
      item.productId === productId ? { ...item, quantity: capped } : item
    );
    return {
      nextDraft: String(capped),
      nextCart,
      changed: true,
      removed: false,
      toast: { message: `Only ${stockQuantity} ${unit} available in stock.`, type: 'info' },
    };
  }
  const nextCart = prevCart.map((item) =>
    item.productId === productId ? { ...item, quantity: rounded } : item
  );
  return {
    nextDraft: rawDraft,
    nextCart,
    changed: true,
    removed: false,
  };
}

/**
 * Commits or reverts a POS quantity draft on blur. Explicitly entering 0 removes the item;
 * blank or invalid drafts revert to the item's last valid quantity.
 */
export function commitPosCartQtyBlur(
  prevCart: LineItem[],
  productId: string,
  rawDraft: string | undefined,
  stockQuantity?: number,
  unit = 'pcs'
): PosQtyInputResult {
  const existing = prevCart.find((i) => i.productId === productId);
  if (!existing) {
    return { nextDraft: '', nextCart: prevCart, changed: false, removed: false };
  }
  const trimmed = (rawDraft ?? String(existing.quantity)).trim();
  if (trimmed === '') {
    return {
      nextDraft: String(existing.quantity),
      nextCart: prevCart,
      changed: false,
      removed: false,
    };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return {
      nextDraft: String(existing.quantity),
      nextCart: prevCart,
      changed: false,
      removed: false,
    };
  }
  if (parsed === 0) {
    return {
      nextDraft: '',
      nextCart: prevCart.filter((i) => i.productId !== productId),
      changed: true,
      removed: true,
    };
  }
  const rounded = Math.max(0.001, roundQty(parsed));
  if (stockQuantity !== undefined && rounded > stockQuantity) {
    const capped = Math.max(0.001, roundQty(stockQuantity));
    return {
      nextDraft: String(capped),
      nextCart: prevCart.map((item) =>
        item.productId === productId ? { ...item, quantity: capped } : item
      ),
      changed: existing.quantity !== capped,
      removed: false,
      toast: { message: `Only ${stockQuantity} ${unit} available in stock.`, type: 'info' },
    };
  }
  return {
    nextDraft: String(rounded),
    nextCart: prevCart.map((item) =>
      item.productId === productId ? { ...item, quantity: rounded } : item
    ),
    changed: existing.quantity !== rounded,
    removed: false,
  };
}

export function parseDraftNumber(
  raw: string,
  options: { min?: number; max?: number; decimals?: number } = {}
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  if (options.min !== undefined && parsed < options.min) return null;
  const clamped = options.max !== undefined ? Math.min(parsed, options.max) : parsed;
  const decimals = options.decimals ?? 2;
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

export function clampPageNumber(page: number, totalItems: number, pageSize: number): number {
  const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)));
  return Math.min(Math.max(1, page), totalPages);
}

export function parseProxyHost(forwardedHost?: string | null, directHost?: string | null): string {
  const candidate = forwardedHost || directHost || '';
  return candidate.split(',')[0].trim();
}

export function resolveSafePopupOrigin(
  appUrl?: string | null,
  forwardedHost?: string | null,
  directHost?: string | null,
  protocol?: string | null
): string {
  if (appUrl) {
    try {
      const parsed = new URL(appUrl.trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall back to request host
    }
  }
  const host = parseProxyHost(forwardedHost, directHost);
  if (!host || /[\s/<>"'`]/.test(host)) return '';
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const cleanProto = String(protocol || '').split(',')[0].trim().replace(/:$/, '').toLowerCase();
  const proto = isLocal ? (cleanProto === 'https' ? 'https' : 'http') : 'https';
  try {
    return new URL(`${proto}://${host}`).origin;
  } catch {
    return '';
  }
}
