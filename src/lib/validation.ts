// Validation constants synced verbatim with firebase-blueprint.json
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export const LIMITS = {
  id: 128,
  email: 200,
  name: 160,
  displayName: 120,
  businessName: 160,
  phone: 40,
  address: 400,
  taxId: 80,
  businessType: 80,
  currency: 8,
  invoicePrefix: 16,
  invoiceNumber: 48,
  purchaseNumber: 48,
  sku: 64,
  barcode: 64,
  description: 500,
  categoryName: 80,
  categoryDesc: 240,
  unit: 24,
  location: 240,
  capacity: 80,
  role: 80,
  month: 24,
  date: 32,
  notes: 500,
  payrollNotes: 300,
  subject: 160,
  bugDesc: 2000,
  announcement: 500,
  whatsappNote: 400,
  aiMonth: 16,
  auditLabel: 200,
  auditSummary: 400,
  auditDetails: 600,
  actionReason: 200,
  pinHash: 128,
  pinSalt: 64,
  productImageUrl: 120000,
  maxLineItems: 50,
  maxStock: 10000000,
} as const;

export const PRODUCT_IMAGE_PATTERN = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

export function clipStr(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

export function clipWithFallback(value: unknown, maxLen: number, fallback: string): string {
  return clipStr(value, maxLen) || fallback;
}

export function sanitizePayrollStaffId(staffId: unknown): string {
  return clipStr(staffId, LIMITS.id) || 'custom';
}

export function nonNegNum(value: unknown, max = 100000000): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, max);
}

export function generateDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 12) || 'doc';
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 8);
  return `${cleanPrefix}_${Date.now()}_${rand}`.slice(0, LIMITS.id);
}

export function isValidDocId(id: string): boolean {
  return id.length >= 1 && id.length <= LIMITS.id && ID_PATTERN.test(id);
}

export function isValidProductImageUrl(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return trimmed.length <= LIMITS.productImageUrl && PRODUCT_IMAGE_PATTERN.test(trimmed);
}

export function sanitizeProductImageUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > LIMITS.productImageUrl) return '';
  return PRODUCT_IMAGE_PATTERN.test(trimmed) ? trimmed : '';
}

export function formatCurrency(amount: unknown, currency = '₹'): string {
  const n = Number(amount);
  const safe = Number.isFinite(n) ? n : 0;
  return `${currency}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function exportRowsToCsv(rows: Record<string, unknown>[], filename: string): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.map((h) => `"${sanitizeCsvCell(h).replace(/"/g, '""')}"`).join(','),
    ...rows.map((row) =>
      headers
        .map((h) => `"${sanitizeCsvCell(row[h]).replace(/"/g, '""')}"`)
        .join(',')
    ),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const PRIMARY_ADMIN_EMAIL = 'ashwindevv26@gmail.com';

export function isPrimaryAdminEmailAddress(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();
}

export function normalizeWhatsappDigits(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export const LEGACY_USER_PROFILE_FIELDS = [
  'aiAccessEnabled',
  'aiMonthlyLimit',
  'aiApprovedAt',
  'aiUpdatedBy',
  'aiPlanPrice',
  'plan',
  'plusOfferEligible',
  'plusOfferClaimed',
  'plusOfferClaimedAt',
  'plusOfferDismissed',
] as const;

export function hasLegacyUserProfileFields(raw: Record<string, unknown>): boolean {
  return LEGACY_USER_PROFILE_FIELDS.some((field) => field in raw);
}

export function buildLegacyUserProfileCleanupPatch<T>(
  createDeleteSentinel: () => T
): Record<string, T> {
  const patch: Record<string, T> = {};
  for (const field of LEGACY_USER_PROFILE_FIELDS) {
    patch[field] = createDeleteSentinel();
  }
  return patch;
}

export const ALLOWED_PAYMENT_METHODS = ['cash', 'card', 'upi', 'bank', 'credit'] as const;
export const ALLOWED_PAYMENT_STATUSES = [
  'paid',
  'pending',
  'partial',
  'partial_refund',
  'refunded',
  'cancelled',
] as const;
export const ALLOWED_PURCHASE_STATUSES = ['ordered', 'received', 'cancelled'] as const;

export function isSafeGoogleSheetsUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'docs.google.com' &&
      parsed.pathname.startsWith('/spreadsheets/')
    );
  } catch {
    return false;
  }
}

export function canCancelPurchaseStatus(status: unknown): boolean {
  return status === 'ordered';
}

export function shouldAdjustPurchaseStock(trackStock?: boolean): boolean {
  return trackStock !== false;
}

export function isSafeGoogleOAuthUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && parsed.hostname === 'accounts.google.com';
  } catch {
    return false;
  }
}

export function isSafeWhatsAppUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && parsed.hostname === 'wa.me';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (PRODUCT_IMAGE_PATTERN.test(trimmed)) {
    return trimmed.length <= LIMITS.productImageUrl;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSpreadsheetCell(val: unknown): string | number | boolean {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '');
  return /^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function sanitizeSpreadsheetTitle(val: unknown): string {
  const cleaned = String(val ?? '')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .trim()
    .slice(0, 120);
  return cleaned || `Billvuz Export - ${new Date().toISOString().slice(0, 10)}`;
}

