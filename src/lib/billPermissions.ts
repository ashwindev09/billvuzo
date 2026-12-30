import type { PaymentStatus, RefundMethod, Sale, WorkspaceSettings } from '../types';
import { roundCurrency } from './billing';

export const BILL_CANCEL_REASONS = [
  'Customer changed mind',
  'Wrong item billed',
  'Duplicate bill',
  'Pricing or discount error',
  'Order not fulfilled',
  'Other',
] as const;

export const BILL_REFUND_REASONS = [
  'Returned item',
  'Damaged or quality issue',
  'Wrong item served / delivered',
  'Overcharged / pricing error',
  'Customer dissatisfaction',
  'Duplicate payment',
  'Other',
] as const;

export const REFUND_METHOD_OPTIONS: readonly { value: RefundMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'bank', label: 'Bank Transfer' },
  { value: 'store_credit', label: 'Store Credit' },
] as const;

export const ALLOWED_REFUND_METHODS: readonly RefundMethod[] = [
  'cash',
  'card',
  'upi',
  'bank',
  'credit',
  'store_credit',
];

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 6;
export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 60_000;

export function isInactiveSaleStatus(status?: string): boolean {
  return status === 'cancelled' || status === 'refunded';
}

export function isFinalizedSaleStatus(status?: string): boolean {
  return status === 'cancelled' || status === 'refunded';
}

export function getRefundedAmount(sale: { total?: number; refundedAmount?: number }): number {
  const total = Math.max(0, roundCurrency(Number(sale.total) || 0));
  const refunded = Math.max(0, roundCurrency(Number(sale.refundedAmount) || 0));
  return Math.min(total, refunded);
}

export function getRefundableAmount(sale: {
  paymentStatus?: string;
  total?: number;
  refundedAmount?: number;
}): number {
  if (isInactiveSaleStatus(sale.paymentStatus)) return 0;
  const total = Math.max(0, roundCurrency(Number(sale.total) || 0));
  const refunded = getRefundedAmount(sale);
  return Math.max(0, roundCurrency(total - refunded));
}

export function getNetSaleTotal(sale: {
  paymentStatus?: string;
  total?: number;
  refundedAmount?: number;
}): number {
  if (isInactiveSaleStatus(sale.paymentStatus)) return 0;
  const total = Math.max(0, roundCurrency(Number(sale.total) || 0));
  const refunded = getRefundedAmount(sale);
  if (refunded <= 0) return total;
  return Math.max(0, roundCurrency(total - refunded));
}

export function getNetSaleTax(sale: {
  paymentStatus?: string;
  total?: number;
  taxAmount?: number;
  refundedAmount?: number;
}): number {
  if (isInactiveSaleStatus(sale.paymentStatus)) return 0;
  const tax = Math.max(0, roundCurrency(Number(sale.taxAmount) || 0));
  const total = Math.max(0, roundCurrency(Number(sale.total) || 0));
  if (tax <= 0 || total <= 0) return 0;
  const netTotal = getNetSaleTotal(sale);
  if (netTotal >= total) return tax;
  return Math.max(0, roundCurrency((tax * netTotal) / total));
}

export function canCancelSale(sale: Pick<Sale, 'paymentStatus' | 'total' | 'refundedAmount'>): boolean {
  if (isFinalizedSaleStatus(sale.paymentStatus)) return false;
  return getRefundedAmount(sale) === 0;
}

export function canRefundSale(sale: Pick<Sale, 'paymentStatus' | 'total' | 'refundedAmount'>): boolean {
  if (isFinalizedSaleStatus(sale.paymentStatus)) return false;
  const status = sale.paymentStatus as PaymentStatus;
  if (status !== 'paid' && status !== 'partial' && status !== 'partial_refund') return false;
  return getRefundableAmount(sale) > 0;
}

export function getBilledQtyByProduct(
  items?: readonly { productId?: string; quantity?: number }[]
): Map<string, number> {
  const out = new Map<string, number>();
  if (!Array.isArray(items)) return out;
  for (const item of items) {
    if (!item.productId) continue;
    const raw = Number(item.quantity);
    const qty = Number.isFinite(raw) && raw > 0 ? raw : 0;
    if (qty <= 0) continue;
    out.set(item.productId, Math.round(((out.get(item.productId) ?? 0) + qty) * 1000) / 1000);
  }
  return out;
}

export function getRemainingReturnableByProduct(sale: {
  items?: readonly { productId?: string; quantity?: number }[];
  returnedQty?: Record<string, number>;
}): Map<string, number> {
  const billed = getBilledQtyByProduct(sale.items);
  const returned = sale.returnedQty ?? {};
  const remaining = new Map<string, number>();
  for (const [productId, qty] of billed) {
    const already = Math.max(0, Number(returned[productId] ?? 0) || 0);
    remaining.set(productId, Math.max(0, Math.round((qty - already) * 1000) / 1000));
  }
  return remaining;
}

export function isSaleFullyReturned(sale: {
  items?: readonly { productId?: string; quantity?: number }[];
  returnedQty?: Record<string, number>;
}): boolean {
  const billed = getBilledQtyByProduct(sale.items);
  if (billed.size === 0) return true;
  const returned = sale.returnedQty ?? {};
  for (const [productId, qty] of billed) {
    if ((Number(returned[productId] ?? 0) || 0) < qty - 0.0005) return false;
  }
  return true;
}

export function buildRestockWantedMap(input: {
  items?: readonly { productId?: string; quantity?: number }[];
  returnedQty?: Record<string, number>;
  actionType: 'cancel' | 'refund' | 'partial_refund';
  restockLines?: readonly { productId: string; quantity: number }[];
  maxQty?: number;
}): Map<string, number> {
  const maxQty = input.maxQty ?? 10_000_000;
  const billed = getBilledQtyByProduct(input.items);
  const returned = input.returnedQty ?? {};
  const wanted = new Map<string, number>();

  if (input.actionType === 'partial_refund') {
    for (const line of input.restockLines ?? []) {
      if (!line.productId) continue;
      const already = Math.max(0, Number(returned[line.productId] ?? 0) || 0);
      const alreadyWanted = wanted.get(line.productId) ?? 0;
      const left = Math.max(0, (billed.get(line.productId) ?? 0) - already - alreadyWanted);
      const rawQ = Number(line.quantity);
      const safeQ = Number.isFinite(rawQ) && rawQ > 0 ? Math.min(rawQ, maxQty) : 0;
      const q = Math.min(left, Math.round(safeQ * 1000) / 1000);
      if (q > 0) wanted.set(line.productId, Math.round((alreadyWanted + q) * 1000) / 1000);
    }
    return wanted;
  }

  for (const [productId, qty] of billed) {
    const already = Math.max(0, Number(returned[productId] ?? 0) || 0);
    const left = Math.round((qty - already) * 1000) / 1000;
    if (left > 0) wanted.set(productId, left);
  }
  return wanted;
}

export function calculateSuggestedPartialRefund(
  sale: {
    items?: readonly { productId?: string; price?: number; quantity?: number }[];
    subtotal?: number;
    total?: number;
    paymentStatus?: string;
    refundedAmount?: number;
    returnedQty?: Record<string, number>;
  },
  restockLines: readonly { productId: string; quantity: number }[]
): number {
  const subtotal = Number(sale.subtotal) || 0;
  const total = Number(sale.total) || 0;
  if (subtotal <= 0 || total <= 0 || !Array.isArray(sale.items) || !restockLines.length) {
    return 0;
  }
  const remainingByProduct = getRemainingReturnableByProduct(sale);
  const priceSumByProduct = new Map<string, number>();
  const qtySumByProduct = new Map<string, number>();
  for (const item of sale.items) {
    if (!item.productId) continue;
    const price = Math.max(0, Number(item.price) || 0);
    const qty = Math.max(0, Number(item.quantity) || 0);
    if (qty <= 0) continue;
    priceSumByProduct.set(item.productId, (priceSumByProduct.get(item.productId) ?? 0) + price * qty);
    qtySumByProduct.set(item.productId, (qtySumByProduct.get(item.productId) ?? 0) + qty);
  }
  let share = 0;
  for (const line of restockLines) {
    const qtySum = qtySumByProduct.get(line.productId) ?? 0;
    if (qtySum <= 0) continue;
    const maxLeft = remainingByProduct.get(line.productId) ?? 0;
    const clampedQty = Math.min(maxLeft, Math.max(0, Number(line.quantity) || 0));
    if (clampedQty <= 0) continue;
    const avgPrice = (priceSumByProduct.get(line.productId) ?? 0) / qtySum;
    share += (avgPrice * clampedQty) / subtotal;
  }
  const suggested = roundCurrency(share * total);
  const refundable = getRefundableAmount(sale);
  return Math.min(refundable, Math.max(0, suggested));
}

export function getBillPermissions(settings?: Partial<WorkspaceSettings> | null) {
  const allowCancel = settings?.enableBillCancellation !== false;
  const allowRefund = settings?.enableBillRefunds !== false;
  const hasPin = Boolean(settings?.billActionPinHash && settings?.billActionPinSalt);
  const requirePin = Boolean(settings?.requireBillActionPin && hasPin);
  return {
    allowCancel,
    allowRefund,
    hasPin,
    requirePin,
  };
}

export function isValidManagerPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generatePinSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

/**
 * Constant-time string equality check for hex hash comparison.
 */
export function constantTimeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashManagerPin(pin: string, salt: string): Promise<string> {
  const cleanPin = pin.trim();
  const cleanSalt = salt.trim();
  if (!isValidManagerPinFormat(cleanPin)) {
    throw new Error(`Manager PIN must be ${PIN_MIN_LENGTH} to ${PIN_MAX_LENGTH} digits.`);
  }
  if (!cleanSalt || cleanSalt.length < 8) {
    throw new Error('Invalid security salt.');
  }
  const encoded = new TextEncoder().encode(`bilvuz-bill-pin-v1:${cleanSalt}:${cleanPin}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

export async function verifyManagerPin(
  pin: string,
  expectedHash?: string,
  salt?: string
): Promise<boolean> {
  const cleanPin = pin.trim();
  if (!expectedHash || !salt || !isValidManagerPinFormat(cleanPin)) return false;
  const computed = await hashManagerPin(cleanPin, salt);
  return constantTimeEqualHex(computed, expectedHash);
}
