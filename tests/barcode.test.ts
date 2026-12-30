import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEan13CheckDigit,
  detectBarcodeFormat,
  findDuplicateBarcode,
  generateUniqueEan13,
  getBarcodeHint,
  isBarcodePrintable,
  isValidEan13,
  normalizeScannedCode,
} from '../src/lib/barcode.ts';

test('computeEan13CheckDigit matches known GS1 test vectors', () => {
  assert.equal(computeEan13CheckDigit('400638133393'), '1');
  assert.equal(computeEan13CheckDigit('590123412345'), '7');
  assert.equal(computeEan13CheckDigit('890105885129'), '8');
  assert.throws(() => computeEan13CheckDigit('12345'));
});

test('isValidEan13 accepts valid 13-digit codes and rejects corrupted ones', () => {
  assert.equal(isValidEan13('4006381333931'), true);
  assert.equal(isValidEan13('5901234123457'), true);
  assert.equal(isValidEan13('4006381333932'), false);
  assert.equal(isValidEan13('123456789012'), false);
  assert.equal(isValidEan13('ABC1234567890'), false);
});

test('generateUniqueEan13 returns valid unique 13-digit codes in internal 200-299 range', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    const code = generateUniqueEan13(seen);
    assert.match(code, /^2\d{12}$/);
    assert.equal(isValidEan13(code), true);
    assert.equal(seen.has(code), false);
    seen.add(code);
  }
});

test('detectBarcodeFormat picks EAN13 for valid 13-digit codes and CODE128 otherwise', () => {
  assert.equal(detectBarcodeFormat('4006381333931'), 'EAN13');
  assert.equal(detectBarcodeFormat('4006381333930'), 'CODE128');
  assert.equal(detectBarcodeFormat('SKU-1042'), 'CODE128');
});

test('normalizeScannedCode strips scanner control characters and whitespace', () => {
  assert.equal(normalizeScannedCode('  4006381333931\r\n\t '), '4006381333931');
  assert.equal(isBarcodePrintable('SKU-1234'), true);
  assert.equal(isBarcodePrintable(''), false);
  assert.equal(isBarcodePrintable('bad\u0000code'), false);
  assert.equal(isBarcodePrintable('SKU-✓'), false);
});

test('findDuplicateBarcode detects conflicts case-insensitively and ignores current product', () => {
  const products = [
    { id: 'p1', name: 'Thermal Roll', barcode: '4006381333931' },
    { id: 'p2', name: 'Scanner Pro', barcode: 'ABC-999' },
  ];
  assert.equal(findDuplicateBarcode('4006381333931', products)?.id, 'p1');
  assert.equal(findDuplicateBarcode('4006381333931', products, 'p1'), undefined);
  assert.equal(findDuplicateBarcode('abc-999', products, 'p1')?.id, 'p2');
  assert.equal(findDuplicateBarcode('', products), undefined);
});

test('getBarcodeHint returns clear guidance for empty, valid EAN-13, mismatch, and custom values', () => {
  assert.equal(getBarcodeHint('').tone, 'muted');
  assert.equal(getBarcodeHint('4006381333931').format, 'EAN13');
  assert.equal(getBarcodeHint('4006381333931').tone, 'ok');
  assert.equal(getBarcodeHint('4006381333930').format, 'CODE128');
  assert.equal(getBarcodeHint('4006381333930').tone, 'warn');
  assert.equal(getBarcodeHint('ITEM-42').format, 'CODE128');
});
