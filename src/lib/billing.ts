import { LineItem } from '../types';
import { LIMITS } from './validation';

export type DiscountType = 'flat' | 'percent';

export interface BillCalculationInput {
  items: Pick<LineItem, 'price' | 'quantity'>[];
  discountType?: DiscountType;
  discountValue?: number;
  taxRate?: number;
  taxEnabled?: boolean;
  taxInclusive?: boolean;
  enableRoundOff?: boolean;
}

export interface BillCalculationResult {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  roundOff: number;
  rawTotal: number;
  total: number;
  errors: string[];
}

/**
 * Safely rounds any finite number to 2 decimal places using epsilon-adjusted
 * rounding to eliminate IEEE-754 floating-point artifacts like 0.1 + 0.2 = 0.30000000000000004.
 */
export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
}

/**
 * Computes line total safely with 2-decimal precision.
 */
export function calculateLineTotal(price: number, quantity: number): number {
  const safePrice = Number.isFinite(price) && price >= 0 ? price : 0;
  const safeQty = Number.isFinite(quantity) && quantity >= 0 ? quantity : 0;
  return roundCurrency(safePrice * safeQty);
}

/**
 * Derives the effective GST/tax percentage directly from a saved invoice's
 * recorded total and tax amount so historical receipts remain accurate even
 * after the business changes its default tax rate in Settings.
 * Works for both tax-exclusive and tax-inclusive bills.
 * Returns 0 when tax is zero or indeterminate.
 */
export function deriveEffectiveTaxRate(input: {
  taxAmount?: number;
  total?: number;
}): number {
  const taxAmount = roundCurrency(Number(input.taxAmount) || 0);
  const total = roundCurrency(Number(input.total) || 0);
  if (taxAmount <= 0 || total <= taxAmount) return 0;
  const taxableBase = roundCurrency(total - taxAmount);
  if (taxableBase <= 0) return 0;
  const rawPct = (taxAmount / taxableBase) * 100;
  if (!Number.isFinite(rawPct) || rawPct <= 0 || rawPct > 100) return 0;
  const nearestInt = Math.round(rawPct);
  if (Math.abs(rawPct - nearestInt) <= 0.15) return nearestInt;
  return Math.round(rawPct * 10) / 10;
}

/**
 * Pure, centralized billing calculation engine.
 * Supports flat & percentage discounts, inclusive & exclusive GST,
 * decimal quantities (e.g., 1.5 kg), round-off, and strict error reporting.
 */
export function calculateBillTotals(input: BillCalculationInput): BillCalculationResult {
  const errors: string[] = [];
  const items = Array.isArray(input.items) ? input.items : [];

  if (items.length === 0) {
    errors.push('Add at least one item to calculate a bill.');
  }
  if (items.length > LIMITS.maxLineItems) {
    errors.push(`Maximum ${LIMITS.maxLineItems} line items allowed per bill.`);
  }

  let subtotalCents = 0;
  for (let i = 0; i < items.length; i++) {
    const price = Number(items[i].price);
    const qty = Number(items[i].quantity);
    if (!Number.isFinite(price) || price < 0) {
      errors.push(`Line ${i + 1} has an invalid negative or non-numeric price.`);
      continue;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      errors.push(`Line ${i + 1} must have a quantity greater than 0.`);
      continue;
    }
    subtotalCents += Math.round((price * qty + Number.EPSILON) * 100);
  }
  const subtotal = subtotalCents / 100;

  const discountType: DiscountType = input.discountType === 'percent' ? 'percent' : 'flat';
  const rawDiscount = Number(input.discountValue ?? 0);
  let discountAmount = 0;

  if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
    errors.push('Discount cannot be negative.');
  } else if (discountType === 'percent') {
    if (rawDiscount > 100) {
      errors.push('Percentage discount cannot exceed 100%.');
      discountAmount = subtotal;
    } else {
      discountAmount = roundCurrency(subtotal * (rawDiscount / 100));
    }
  } else {
    if (rawDiscount > subtotal && subtotal > 0) {
      errors.push('Discount cannot exceed the subtotal.');
      discountAmount = subtotal;
    } else if (subtotal === 0 && rawDiscount > 0) {
      errors.push('Discount cannot exceed the subtotal.');
      discountAmount = 0;
    } else {
      discountAmount = roundCurrency(rawDiscount);
    }
  }

  const afterDiscount = Math.max(0, roundCurrency(subtotal - discountAmount));
  const rawRate = Number(input.taxRate ?? 0);
  const taxRate =
    input.taxEnabled && Number.isFinite(rawRate) && rawRate > 0
      ? Math.min(100, rawRate)
      : 0;

  let taxableAmount = afterDiscount;
  let taxAmount = 0;
  let rawTotal = afterDiscount;

  if (taxRate > 0) {
    if (input.taxInclusive) {
      taxableAmount = roundCurrency(afterDiscount / (1 + taxRate / 100));
      taxAmount = roundCurrency(afterDiscount - taxableAmount);
      rawTotal = afterDiscount;
    } else {
      taxableAmount = afterDiscount;
      taxAmount = roundCurrency(taxableAmount * (taxRate / 100));
      rawTotal = roundCurrency(taxableAmount + taxAmount);
    }
  }

  let roundOff = 0;
  let total = rawTotal;
  if (input.enableRoundOff) {
    total = Math.round(rawTotal);
    roundOff = roundCurrency(total - rawTotal);
  }

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    roundOff,
    rawTotal,
    total,
    errors,
  };
}

/**
 * Generates collision-resistant, human-readable document numbers
 * (e.g., INV-261220-7K4M9Q) safe under rapid consecutive submissions.
 */
export function generateDocumentNumber(prefix: string, date = new Date()): string {
  const cleanPrefix =
    String(prefix || 'INV')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, LIMITS.invoicePrefix) || 'INV';

  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const datePart = `${yy}${mm}${dd}`;

  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) {
      rand += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      rand += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }

  return `${cleanPrefix}-${datePart}-${rand}`.slice(0, LIMITS.invoiceNumber);
}

export { sanitizeCsvCell } from './validation';

/**
 * Calculates customer outstanding balance from their invoice list,
 * deducting any recorded refunds on pending or partial bills.
 */
export function calculateOutstandingBalance(
  sales: { paymentStatus: string; total: number; refundedAmount?: number }[]
): number {
  let cents = 0;
  for (const s of sales) {
    if (s.paymentStatus === 'pending' || s.paymentStatus === 'partial') {
      const total = Number(s.total);
      if (Number.isFinite(total) && total > 0) {
        const rawRefund = Number(s.refundedAmount ?? 0);
        const safeRefund = Number.isFinite(rawRefund) && rawRefund > 0 ? Math.min(total, rawRefund) : 0;
        const net = Math.max(0, total - safeRefund);
        cents += Math.round((net + Number.EPSILON) * 100);
      }
    }
  }
  return cents / 100;
}
