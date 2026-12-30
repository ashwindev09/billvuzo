import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBillTotals,
  calculateLineTotal,
  calculateOutstandingBalance,
  generateDocumentNumber,
  roundCurrency,
  sanitizeCsvCell,
} from '../src/lib/billing';
import {
  clipStr,
  formatCurrency,
  isPrimaryAdminEmailAddress,
  isValidDocId,
  isValidProductImageUrl,
  LIMITS,
  nonNegNum,
  PRIMARY_ADMIN_EMAIL,
  sanitizeProductImageUrl,
} from '../src/lib/validation';
import { estimateDataUrlBytes, formatImageByteSize } from '../src/lib/imageUpload';
import { parseFirestoreDate } from '../src/utils/date';

test('roundCurrency removes floating-point artifacts', () => {
  assert.equal(roundCurrency(0.1 + 0.2), 0.3);
  assert.equal(roundCurrency(19.99 * 3), 59.97);
  assert.equal(roundCurrency(1.005), 1.01);
  assert.equal(roundCurrency(-1.005), -1.01);
  assert.equal(roundCurrency(NaN), 0);
  assert.equal(roundCurrency(Infinity), 0);
});

test('calculateLineTotal handles decimals, zero, and invalid inputs', () => {
  assert.equal(calculateLineTotal(0.1, 3), 0.3);
  assert.equal(calculateLineTotal(125.5, 1.5), 188.25);
  assert.equal(calculateLineTotal(0, 10), 0);
  assert.equal(calculateLineTotal(0.01, 1), 0.01);
  assert.equal(calculateLineTotal(-50, 2), 0);
  assert.equal(calculateLineTotal(100, -3), 0);
});

test('20-bill calculation verification sheet (manual calculator matched)', () => {
  const cases = [
    // 1. Floating-point classic: 0.1 + 0.2
    {
      name: 'Bill #01: 0.1 + 0.2 no tax',
      input: { items: [{ price: 0.1, quantity: 1 }, { price: 0.2, quantity: 1 }], taxEnabled: false },
      expected: { subtotal: 0.3, discountAmount: 0, taxableAmount: 0.3, taxAmount: 0, roundOff: 0, total: 0.3 },
    },
    // 2. Tiny amount 0.01 @ 18% GST
    {
      name: 'Bill #02: tiny 0.01 @ 18% exclusive GST',
      input: { items: [{ price: 0.01, quantity: 1 }], taxEnabled: true, taxRate: 18 },
      expected: { subtotal: 0.01, discountAmount: 0, taxableAmount: 0.01, taxAmount: 0, roundOff: 0, total: 0.01 },
    },
    // 3. Large amount 9,99,999.99 @ 18% GST
    {
      name: 'Bill #03: large 999999.99 @ 18% exclusive GST',
      input: { items: [{ price: 999999.99, quantity: 1 }], taxEnabled: true, taxRate: 18 },
      expected: { subtotal: 999999.99, discountAmount: 0, taxableAmount: 999999.99, taxAmount: 180000, roundOff: 0, total: 1179999.99 },
    },
    // 4. Decimal qty 1.5 kg
    {
      name: 'Bill #04: 1.5 kg @ 120 + 5% GST',
      input: { items: [{ price: 120, quantity: 1.5 }], taxEnabled: true, taxRate: 5 },
      expected: { subtotal: 180, discountAmount: 0, taxableAmount: 180, taxAmount: 9, roundOff: 0, total: 189 },
    },
    // 5. Flat discount + 12% GST
    {
      name: 'Bill #05: 500 - 50 flat + 12% GST',
      input: { items: [{ price: 250, quantity: 2 }], discountType: 'flat' as const, discountValue: 50, taxEnabled: true, taxRate: 12 },
      expected: { subtotal: 500, discountAmount: 50, taxableAmount: 450, taxAmount: 54, roundOff: 0, total: 504 },
    },
    // 6. Percent discount + 18% GST
    {
      name: 'Bill #06: 1000 - 10% + 18% GST',
      input: { items: [{ price: 1000, quantity: 1 }], discountType: 'percent' as const, discountValue: 10, taxEnabled: true, taxRate: 18 },
      expected: { subtotal: 1000, discountAmount: 100, taxableAmount: 900, taxAmount: 162, roundOff: 0, total: 1062 },
    },
    // 7. 100% discount
    {
      name: 'Bill #07: 100% discount -> zero total',
      input: { items: [{ price: 499.5, quantity: 2 }], discountType: 'percent' as const, discountValue: 100, taxEnabled: true, taxRate: 18 },
      expected: { subtotal: 999, discountAmount: 999, taxableAmount: 0, taxAmount: 0, roundOff: 0, total: 0 },
    },
    // 8. 0% GST rate
    {
      name: 'Bill #08: 0% GST rate honored',
      input: { items: [{ price: 750, quantity: 1 }], taxEnabled: true, taxRate: 0 },
      expected: { subtotal: 750, discountAmount: 0, taxableAmount: 750, taxAmount: 0, roundOff: 0, total: 750 },
    },
    // 9. Inclusive GST 18% on 118
    {
      name: 'Bill #09: 118 inclusive @ 18% GST',
      input: { items: [{ price: 118, quantity: 1 }], taxEnabled: true, taxRate: 18, taxInclusive: true },
      expected: { subtotal: 118, discountAmount: 0, taxableAmount: 100, taxAmount: 18, roundOff: 0, total: 118 },
    },
    // 10. Inclusive GST 5% on 1050
    {
      name: 'Bill #10: 1050 inclusive @ 5% GST',
      input: { items: [{ price: 525, quantity: 2 }], taxEnabled: true, taxRate: 5, taxInclusive: true },
      expected: { subtotal: 1050, discountAmount: 0, taxableAmount: 1000, taxAmount: 50, roundOff: 0, total: 1050 },
    },
    // 11. Inclusive GST 12% on 1000 (non-integer base)
    {
      name: 'Bill #11: 1000 inclusive @ 12% GST',
      input: { items: [{ price: 1000, quantity: 1 }], taxEnabled: true, taxRate: 12, taxInclusive: true },
      expected: { subtotal: 1000, discountAmount: 0, taxableAmount: 892.86, taxAmount: 107.14, roundOff: 0, total: 1000 },
    },
    // 12. Round-off up (+0.40)
    {
      name: 'Bill #12: round-off up on 100.60',
      input: { items: [{ price: 100.6, quantity: 1 }], taxEnabled: false, enableRoundOff: true },
      expected: { subtotal: 100.6, discountAmount: 0, taxableAmount: 100.6, taxAmount: 0, roundOff: 0.4, total: 101 },
    },
    // 13. Round-off down (-0.49)
    {
      name: 'Bill #13: round-off down on 100.49',
      input: { items: [{ price: 100.49, quantity: 1 }], taxEnabled: false, enableRoundOff: true },
      expected: { subtotal: 100.49, discountAmount: 0, taxableAmount: 100.49, taxAmount: 0, roundOff: -0.49, total: 100 },
    },
    // 14. Multi-item mixed prices @ 18% GST
    {
      name: 'Bill #14: 3 items @ 18% GST',
      input: {
        items: [
          { price: 2499, quantity: 1 },
          { price: 140, quantity: 5 },
          { price: 4299, quantity: 2 },
        ],
        taxEnabled: true,
        taxRate: 18,
      },
      expected: { subtotal: 11797, discountAmount: 0, taxableAmount: 11797, taxAmount: 2123.46, roundOff: 0, total: 13920.46 },
    },
    // 15. Fractional unit weight 0.25 kg
    {
      name: 'Bill #15: 0.25 kg @ 340 + 5% GST',
      input: { items: [{ price: 340, quantity: 0.25 }], taxEnabled: true, taxRate: 5 },
      expected: { subtotal: 85, discountAmount: 0, taxableAmount: 85, taxAmount: 4.25, roundOff: 0, total: 89.25 },
    },
    // 16. 28% GST + flat discount
    {
      name: 'Bill #16: 2500 - 200 + 28% GST',
      input: { items: [{ price: 2500, quantity: 1 }], discountType: 'flat' as const, discountValue: 200, taxEnabled: true, taxRate: 28 },
      expected: { subtotal: 2500, discountAmount: 200, taxableAmount: 2300, taxAmount: 644, roundOff: 0, total: 2944 },
    },
    // 17. Percent discount 12.5% + exclusive 18% GST
    {
      name: 'Bill #17: 800 - 12.5% + 18% GST',
      input: { items: [{ price: 800, quantity: 1 }], discountType: 'percent' as const, discountValue: 12.5, taxEnabled: true, taxRate: 18 },
      expected: { subtotal: 800, discountAmount: 100, taxableAmount: 700, taxAmount: 126, roundOff: 0, total: 826 },
    },
    // 18. Tax disabled ignores non-zero rate
    {
      name: 'Bill #18: taxDisabled ignores 18%',
      input: { items: [{ price: 500, quantity: 3 }], taxEnabled: false, taxRate: 18 },
      expected: { subtotal: 1500, discountAmount: 0, taxableAmount: 1500, taxAmount: 0, roundOff: 0, total: 1500 },
    },
    // 19. Free/zero-price sample item mixed with paid item
    {
      name: 'Bill #19: free item + paid item',
      input: { items: [{ price: 0, quantity: 2 }, { price: 199.99, quantity: 3 }], taxEnabled: true, taxRate: 5 },
      expected: { subtotal: 599.97, discountAmount: 0, taxableAmount: 599.97, taxAmount: 30, roundOff: 0, total: 629.97 },
    },
    // 20. Inclusive GST + percent discount + round-off
    {
      name: 'Bill #20: 500 - 10% inclusive 18% + round-off',
      input: {
        items: [{ price: 500, quantity: 1 }],
        discountType: 'percent' as const,
        discountValue: 10,
        taxEnabled: true,
        taxRate: 18,
        taxInclusive: true,
        enableRoundOff: true,
      },
      expected: { subtotal: 500, discountAmount: 50, taxableAmount: 381.36, taxAmount: 68.64, roundOff: 0, total: 450 },
    },
  ];

  for (const tc of cases) {
    const res = calculateBillTotals(tc.input);
    assert.deepEqual(res.errors, [], `${tc.name} should have no errors`);
    assert.equal(res.subtotal, tc.expected.subtotal, `${tc.name} subtotal`);
    assert.equal(res.discountAmount, tc.expected.discountAmount, `${tc.name} discountAmount`);
    assert.equal(res.taxableAmount, tc.expected.taxableAmount, `${tc.name} taxableAmount`);
    assert.equal(res.taxAmount, tc.expected.taxAmount, `${tc.name} taxAmount`);
    assert.equal(res.roundOff, tc.expected.roundOff, `${tc.name} roundOff`);
    assert.equal(res.total, tc.expected.total, `${tc.name} total`);
  }
});

test('calculateBillTotals enforces boundary and invalid input blocks', () => {
  // 0 items
  assert.ok(calculateBillTotals({ items: [] }).errors.length > 0);

  // 50 items allowed
  const fifty = Array.from({ length: 50 }, () => ({ price: 10, quantity: 1 }));
  const fiftyRes = calculateBillTotals({ items: fifty, taxEnabled: false });
  assert.deepEqual(fiftyRes.errors, []);
  assert.equal(fiftyRes.subtotal, 500);

  // 51 items blocked
  const fiftyOne = Array.from({ length: 51 }, () => ({ price: 10, quantity: 1 }));
  assert.ok(calculateBillTotals({ items: fiftyOne }).errors.some((e) => e.includes('50')));

  // Discount > subtotal blocked
  assert.ok(
    calculateBillTotals({
      items: [{ price: 100, quantity: 1 }],
      discountType: 'flat',
      discountValue: 150,
    }).errors.some((e) => e.includes('exceed'))
  );

  // Percent discount > 100% blocked
  assert.ok(
    calculateBillTotals({
      items: [{ price: 100, quantity: 1 }],
      discountType: 'percent',
      discountValue: 101,
    }).errors.some((e) => e.includes('100%'))
  );

  // Negative discount blocked
  assert.ok(
    calculateBillTotals({
      items: [{ price: 100, quantity: 1 }],
      discountType: 'flat',
      discountValue: -10,
    }).errors.some((e) => e.includes('negative'))
  );

  // Zero and negative quantity blocked
  assert.ok(calculateBillTotals({ items: [{ price: 100, quantity: 0 }] }).errors.length > 0);
  assert.ok(calculateBillTotals({ items: [{ price: 100, quantity: -2 }] }).errors.length > 0);

  // Negative price blocked
  assert.ok(calculateBillTotals({ items: [{ price: -5, quantity: 1 }] }).errors.length > 0);
});

test('generateDocumentNumber creates unique collision-resistant IDs within limit', () => {
  const seen = new Set<string>();
  const fixed = new Date(2026, 11, 20);
  for (let i = 0; i < 1000; i++) {
    const id = generateDocumentNumber('INV', fixed);
    assert.match(id, /^INV-261220-[A-Z2-9]{6}$/);
    assert.ok(id.length <= 48);
    seen.add(id);
  }
  assert.equal(seen.size, 1000, 'Expected 1,000 unique invoice numbers in rapid loop');
  assert.match(generateDocumentNumber('po', fixed), /^PO-261220-[A-Z2-9]{6}$/);
});

test('sanitizeCsvCell neutralizes spreadsheet formula injection while preserving numbers & Unicode', () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), "'=CMD|\"/C calc\"!A0");
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('-1+1'), "'-1+1");
  assert.equal(sanitizeCsvCell('@HYPERLINK("http://evil")'), "'@HYPERLINK(\"http://evil\")");
  assert.equal(sanitizeCsvCell('\t=1+1'), "'\t=1+1");
  assert.equal(sanitizeCsvCell(-50), '-50');
  assert.equal(sanitizeCsvCell(123.45), '123.45');
  assert.equal(sanitizeCsvCell('ചായക്കട ☕ Kerala'), 'ചായക്കട ☕ Kerala');
  assert.equal(sanitizeCsvCell(null), '');
});

test('parseFirestoreDate handles Timestamp, plain seconds, local YYYY-MM-DD, ISO, and invalid values', () => {
  const ref = new Date(2026, 5, 15, 10, 30, 0);
  assert.equal(parseFirestoreDate(ref).getTime(), ref.getTime());
  assert.equal(parseFirestoreDate({ toDate: () => ref }).getTime(), ref.getTime());
  assert.equal(parseFirestoreDate({ seconds: 1700000000, nanoseconds: 0 }).getTime(), 1700000000 * 1000);

  // Local YYYY-MM-DD must NOT shift to previous day across timezones
  const local = parseFirestoreDate('2026-12-20');
  assert.equal(local.getFullYear(), 2026);
  assert.equal(local.getMonth(), 11);
  assert.equal(local.getDate(), 20);

  assert.equal(parseFirestoreDate(null).getTime(), 0);
  assert.equal(parseFirestoreDate(undefined).getTime(), 0);
  assert.equal(parseFirestoreDate('not-a-date').getTime(), 0);
  assert.equal(parseFirestoreDate('').getTime(), 0);
});

test('calculateOutstandingBalance excludes paid/cancelled and avoids float drift', () => {
  const bal = calculateOutstandingBalance([
    { paymentStatus: 'pending', total: 0.1 },
    { paymentStatus: 'partial', total: 0.2 },
    { paymentStatus: 'paid', total: 500 },
    { paymentStatus: 'cancelled', total: 999 },
    { paymentStatus: 'pending', total: 100.55 },
  ]);
  assert.equal(bal, 100.85);
});

test('validation helpers clip strings, clamp numbers, validate IDs, and format currency', () => {
  assert.equal(clipStr('  hello world  ', 5), 'hello');
  assert.equal(nonNegNum(-12), 0);
  assert.equal(nonNegNum(NaN), 0);
  assert.equal(nonNegNum(999, 100), 100);
  assert.equal(isValidDocId('sale_123-abc'), true);
  assert.equal(isValidDocId('../hack'), false);
  assert.equal(isValidDocId(''), false);
  assert.equal(formatCurrency(123456.5, '₹'), '₹1,23,456.50');
  assert.equal(formatCurrency(1000, '₹'), '₹1,000');
});

test('Indian financial year boundary dates parse locally without UTC day shift', () => {
  const fyEnd = parseFirestoreDate('2026-03-31');
  assert.equal(fyEnd.getFullYear(), 2026);
  assert.equal(fyEnd.getMonth(), 2);
  assert.equal(fyEnd.getDate(), 31);

  const fyStart = parseFirestoreDate('2026-04-01');
  assert.equal(fyStart.getFullYear(), 2026);
  assert.equal(fyStart.getMonth(), 3);
  assert.equal(fyStart.getDate(), 1);
  assert.ok(fyStart.getTime() > fyEnd.getTime());
});

test('concurrent Promise.all invoice number generation produces 500 unique IDs', async () => {
  const fixed = new Date(2026, 3, 1);
  const ids = await Promise.all(
    Array.from({ length: 500 }, async () => generateDocumentNumber('INV', fixed))
  );
  assert.equal(new Set(ids).size, 500);
  for (const id of ids) {
    assert.match(id, /^INV-260401-[A-Z2-9]{6}$/);
  }
});

test('calculateBillTotals safely handles NaN and Infinity discountValue and taxRate', () => {
  const nanDiscount = calculateBillTotals({
    items: [{ price: 100, quantity: 1 }],
    discountType: 'flat',
    discountValue: Number.NaN,
    taxEnabled: true,
    taxRate: 18,
  });
  assert.ok(nanDiscount.errors.length > 0);
  assert.equal(Number.isFinite(nanDiscount.total), true);

  const infDiscount = calculateBillTotals({
    items: [{ price: 100, quantity: 1 }],
    discountType: 'percent',
    discountValue: Number.POSITIVE_INFINITY,
    taxEnabled: true,
    taxRate: 18,
  });
  assert.ok(infDiscount.errors.length > 0);
  assert.equal(Number.isFinite(infDiscount.total), true);

  const nanTax = calculateBillTotals({
    items: [{ price: 100, quantity: 1 }],
    taxEnabled: true,
    taxRate: Number.NaN,
  });
  assert.deepEqual(nanTax.errors, []);
  assert.equal(nanTax.taxAmount, 0);
  assert.equal(nanTax.total, 100);

  const infTax = calculateBillTotals({
    items: [{ price: 100, quantity: 1 }],
    taxEnabled: true,
    taxRate: Number.POSITIVE_INFINITY,
  });
  assert.deepEqual(infTax.errors, []);
  assert.equal(infTax.taxAmount, 0);
  assert.equal(infTax.total, 100);
});

test('product image validation accepts bounded WebP/JPEG/PNG data URIs and rejects unsafe or oversized payloads', () => {
  const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const validJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2w==';
  const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  assert.equal(isValidProductImageUrl(''), true);
  assert.equal(isValidProductImageUrl(undefined), true);
  assert.equal(isValidProductImageUrl(validWebp), true);
  assert.equal(isValidProductImageUrl(validJpeg), true);
  assert.equal(isValidProductImageUrl(validPng), true);

  assert.equal(sanitizeProductImageUrl(validWebp), validWebp);
  assert.equal(sanitizeProductImageUrl(`  ${validJpeg}  `), validJpeg);
  assert.equal(sanitizeProductImageUrl(''), '');
  assert.equal(sanitizeProductImageUrl(null), '');

  // Reject unsafe schemes, SVG scripts, remote URLs, or oversized payloads
  assert.equal(isValidProductImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidProductImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);
  assert.equal(isValidProductImageUrl('https://evil.example/img.png'), false);
  assert.equal(sanitizeProductImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeProductImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), '');

  const oversized = `data:image/webp;base64,${'A'.repeat(LIMITS.productImageUrl)}`;
  assert.equal(isValidProductImageUrl(oversized), false);
  assert.equal(sanitizeProductImageUrl(oversized), '');

  assert.ok(estimateDataUrlBytes(validPng) > 0);
  assert.equal(formatImageByteSize(24576), '24 KB');
});

test('primary admin email matcher is strict, trimmed, and case-insensitive', () => {
  assert.equal(isPrimaryAdminEmailAddress(PRIMARY_ADMIN_EMAIL), true);
  assert.equal(isPrimaryAdminEmailAddress('  AshwinDevv26@Gmail.com  '), true);
  assert.equal(isPrimaryAdminEmailAddress('other.user@example.com'), false);
  assert.equal(isPrimaryAdminEmailAddress('merchant@store.com'), false);
  assert.equal(isPrimaryAdminEmailAddress('ashwindevv26+test@gmail.com'), false);
  assert.equal(isPrimaryAdminEmailAddress(''), false);
  assert.equal(isPrimaryAdminEmailAddress(null), false);
  assert.equal(isPrimaryAdminEmailAddress(undefined), false);
});

test('calculateOutstandingBalance deducts refundedAmount on pending and partial invoices safely', () => {
  assert.equal(calculateOutstandingBalance([{ total: 1000, paymentStatus: 'partial', refundedAmount: 250 }]), 750);
  assert.equal(calculateOutstandingBalance([{ total: 1000, paymentStatus: 'pending', refundedAmount: 400 }]), 600);
  assert.equal(calculateOutstandingBalance([{ total: 500, paymentStatus: 'partial', refundedAmount: 750 }]), 0);
  assert.equal(calculateOutstandingBalance([{ total: 500, paymentStatus: 'partial', refundedAmount: -50 }]), 500);
  assert.equal(calculateOutstandingBalance([{ total: 500, paymentStatus: 'pending', refundedAmount: Number.NaN }]), 500);
  assert.equal(calculateOutstandingBalance([{ total: 500, paymentStatus: 'paid', refundedAmount: 100 }]), 0);
  assert.equal(calculateOutstandingBalance([{ total: 500, paymentStatus: 'refunded', refundedAmount: 500 }]), 0);
  assert.equal(calculateOutstandingBalance([{ total: 500, paymentStatus: 'cancelled', refundedAmount: 0 }]), 0);
});
