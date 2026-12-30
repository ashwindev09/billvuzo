export type BarcodeSymbology = 'EAN13' | 'CODE128';

const PRINTABLE_ASCII_RE = /^[\x20-\x7E]+$/;
const DIGITS_12_RE = /^\d{12}$/;
const DIGITS_13_RE = /^\d{13}$/;

export function normalizeScannedCode(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\t\x00-\x1F\x7F]+/g, '')
    .trim();
}

export function computeEan13CheckDigit(first12: string): string {
  if (!DIGITS_12_RE.test(first12)) {
    throw new Error('EAN-13 base must contain exactly 12 digits.');
  }
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(first12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return String(check);
}

export function isValidEan13(raw: string): boolean {
  const code = normalizeScannedCode(raw);
  if (!DIGITS_13_RE.test(code)) return false;
  return computeEan13CheckDigit(code.slice(0, 12)) === code[12];
}

export function isBarcodePrintable(raw: string): boolean {
  const code = String(raw || '').trim();
  if (!code || code.length > 64) return false;
  return PRINTABLE_ASCII_RE.test(code);
}

export function detectBarcodeFormat(raw: string): BarcodeSymbology {
  return isValidEan13(raw) ? 'EAN13' : 'CODE128';
}

function randomDigits(length: number): string {
  let out = '';
  const hasCrypto = typeof globalThis !== 'undefined' && Boolean(globalThis.crypto?.getRandomValues);
  if (hasCrypto) {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    for (let i = 0; i < length; i += 1) {
      out += String(buf[i] % 10);
    }
    return out;
  }
  for (let i = 0; i < length; i += 1) {
    out += String(Math.floor(Math.random() * 10));
  }
  return out;
}

/**
 * Generates a unique, valid 13-digit EAN-13 barcode using the GS1 in-store
 * internal prefix range (200-299) and a mathematically valid modulo-10 check digit.
 */
export function generateUniqueEan13(existingCodes: Iterable<string> = []): string {
  const taken = new Set<string>();
  for (const code of existingCodes) {
    const clean = normalizeScannedCode(code);
    if (clean) taken.add(clean);
  }

  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const prefix = '2' + randomDigits(2); // 200-299 internal retail range
    const body = randomDigits(9);
    const base12 = prefix + body;
    const candidate = base12 + computeEan13CheckDigit(base12);
    if (!taken.has(candidate)) return candidate;
  }

  // Deterministic timestamp fallback still producing a valid EAN-13
  const fallbackBase = ('299' + String(Date.now()).slice(-9)).padEnd(12, '0').slice(0, 12);
  return fallbackBase + computeEan13CheckDigit(fallbackBase);
}

export function findDuplicateBarcode<T extends { id: string; name: string; barcode?: string }>(
  rawBarcode: string,
  products: T[],
  excludeProductId?: string | null
): T | undefined {
  const clean = normalizeScannedCode(rawBarcode).toLowerCase();
  if (!clean) return undefined;
  return products.find(
    (p) =>
      p.id !== excludeProductId &&
      p.barcode &&
      normalizeScannedCode(p.barcode).toLowerCase() === clean
  );
}

export function getBarcodeHint(raw: string): {
  valid: boolean;
  format: BarcodeSymbology;
  label: string;
  tone: 'ok' | 'warn' | 'muted';
} {
  const code = normalizeScannedCode(raw);
  if (!code) {
    return {
      valid: false,
      format: 'CODE128',
      label: 'Scan with a USB/Bluetooth scanner or generate a 13-digit EAN-13 code.',
      tone: 'muted',
    };
  }
  if (!isBarcodePrintable(code)) {
    return {
      valid: false,
      format: 'CODE128',
      label: 'Only standard letters, numbers, and symbols can be printed as a barcode.',
      tone: 'warn',
    };
  }
  if (DIGITS_13_RE.test(code)) {
    if (isValidEan13(code)) {
      return {
        valid: true,
        format: 'EAN13',
        label: 'Valid EAN-13 barcode (check digit verified)',
        tone: 'ok',
      };
    }
    return {
      valid: true,
      format: 'CODE128',
      label: '13-digit check digit mismatch — printing as CODE-128 so it stays scannable.',
      tone: 'warn',
    };
  }
  return {
    valid: true,
    format: 'CODE128',
    label: 'Custom barcode — renders as CODE-128',
    tone: 'muted',
  };
}
