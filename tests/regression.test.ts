import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StandardInvoice } from '../src/components/StandardInvoice.tsx';
import { ThermalInvoice } from '../src/components/ThermalInvoice.tsx';
import { AdminOverviewView } from '../src/components/admin/AdminOverviewView.tsx';
import { AdminAnalyticsView } from '../src/components/admin/AdminAnalyticsView.tsx';
import { calculateOutstandingBalance, deriveEffectiveTaxRate } from '../src/lib/billing.ts';
import {
  applyAddToCart,
  applyCartQtyDelta,
  applyPosCartQtyInput,
  areAllFilteredSelected,
  areProfitCollectionsReady,
  calculateInvoiceTaxableValue,
  clampPageNumber,
  commitPosCartQtyBlur,
  computePeriodProfitMetrics,
  computeProfitRollup,
  computeWeightedPurchaseCost,
  formatLocalDateKey,
  formatLocalMonthKey,
  isPayrollPeriodInRange,
  isValidMonthKey,
  parseDraftNumber,
  parseLocalMonthDate,
  parseProxyHost,
  pruneSelectionIds,
  resolveSafePopupOrigin,
  resolveValidCategoryFilter,
  roundQty,
  sumCartQuantity,
  toggleFilteredSelection,
} from '../src/lib/auditHelpers.ts';
import {
  clipWithFallback,
  normalizeWhatsappDigits,
  sanitizePayrollStaffId,
} from '../src/lib/validation.ts';
import {
  getRouteDisplayLabel,
  isMobileAllowedRoute,
  resolveEffectiveAppRoute,
} from '../src/lib/mobileMode.ts';
import {
  buildUserSearchTokens,
  filterAndRankAdminUsers,
  matchesAdminUserQuery,
  mergeUniqueAdminUsers,
} from '../src/lib/adminUserSearch.ts';

test('profit rollup waits until sales, expenses, and payroll are all loaded', () => {
  assert.equal(areProfitCollectionsReady(new Set(['products', 'categories', 'clients', 'suppliers'])), false);
  assert.equal(areProfitCollectionsReady(new Set(['sales', 'expenses'])), false);
  assert.equal(areProfitCollectionsReady(new Set(['sales', 'payroll'])), false);
  assert.equal(areProfitCollectionsReady(new Set(['expenses', 'payroll'])), false);
  assert.equal(areProfitCollectionsReady(new Set(['sales', 'expenses', 'payroll'])), true);
  assert.equal(
    areProfitCollectionsReady(new Set(['products', 'sales', 'expenses', 'payroll', 'clients'])),
    true
  );
});

test('computeProfitRollup excludes cancelled sales and pending payroll', () => {
  const result = computeProfitRollup(
    [
      { paymentStatus: 'paid', total: 1000.5 },
      { paymentStatus: 'pending', total: 200 },
      { paymentStatus: 'cancelled', total: 999 },
    ],
    [{ amount: 150.25 }, { amount: 50 }],
    [
      { status: 'paid', amount: 300 },
      { status: 'pending', amount: 500 },
    ]
  );
  assert.equal(result.totalRevenue, 1200.5);
  assert.equal(result.totalExpenses, 500.25);
  assert.equal(result.totalProfit, 700.25);
});

test('applyAddToCart prevents fractional-stock overselling and fires a single toast', () => {
  const decimalProduct = {
    id: 'p1',
    name: 'Organic Sugar',
    sku: 'SUG-1',
    unit: 'kg',
    sellingPrice: 80,
    stockQuantity: 1.5,
  };

  const first = applyAddToCart([], decimalProduct, true);
  assert.equal(first.changed, true);
  assert.equal(first.nextCart.length, 1);
  assert.equal(first.nextCart[0].quantity, 1);
  assert.equal(first.toast?.type, 'success');

  const second = applyAddToCart(first.nextCart, decimalProduct, true);
  assert.equal(second.changed, false);
  assert.equal(second.nextCart[0].quantity, 1);
  assert.equal(second.toast?.type, 'info');
  assert.match(second.toast?.message || '', /1\.5 kg/);

  const lowStock = applyAddToCart([], { ...decimalProduct, id: 'p2', stockQuantity: 0.5 }, true);
  assert.equal(lowStock.changed, false);
  assert.equal(lowStock.nextCart.length, 0);
  assert.equal(lowStock.toast?.type, 'info');
});

test('applyAddToCart rejects out-of-stock products and enforces 50-item cap', () => {
  const oos = applyAddToCart(
    [],
    { id: 'oos', name: 'Empty Item', sku: 'E1', sellingPrice: 10, stockQuantity: 0 },
    true
  );
  assert.equal(oos.changed, false);
  assert.equal(oos.toast?.type, 'error');

  const fiftyItems = Array.from({ length: 50 }, (_, i) => ({
    productId: `item-${i}`,
    name: `Item ${i}`,
    sku: `SKU-${i}`,
    unit: 'pcs',
    price: 10,
    quantity: 1,
  }));
  const overCap = applyAddToCart(
    fiftyItems,
    { id: 'item-51', name: 'Extra', sku: 'SKU-51', sellingPrice: 10, stockQuantity: 5 },
    true
  );
  assert.equal(overCap.changed, false);
  assert.equal(overCap.toast?.type, 'error');
  assert.match(overCap.toast?.message || '', /50/);
});

test('applyCartQtyDelta enforces stock cap and removes items at zero', () => {
  const cart = [
    { productId: 'p1', name: 'Tea', sku: 'T1', unit: 'pcs', price: 50, quantity: 1 },
  ];
  const blocked = applyCartQtyDelta(cart, 'p1', 1, 1.5);
  assert.equal(blocked.changed, false);
  assert.equal(blocked.nextCart[0].quantity, 1);
  assert.equal(blocked.toast?.type, 'info');

  const removed = applyCartQtyDelta(cart, 'p1', -1, 1.5);
  assert.equal(removed.changed, true);
  assert.equal(removed.nextCart.length, 0);
  assert.equal(removed.toast, undefined);
});

test('inventory selection helpers handle cross-category filtering and pruning', () => {
  assert.equal(areAllFilteredSelected([], ['a', 'b']), false);
  assert.equal(areAllFilteredSelected(['c', 'd'], ['a', 'b']), false);
  assert.equal(areAllFilteredSelected(['b', 'c'], ['a', 'b', 'c']), true);

  const selectedAfterCheck = toggleFilteredSelection(['c', 'd'], ['a', 'c'], true);
  assert.deepEqual(selectedAfterCheck, ['a', 'c', 'd']);

  const selectedAfterUncheck = toggleFilteredSelection(['c', 'd'], selectedAfterCheck, false);
  assert.deepEqual(selectedAfterUncheck, ['a']);

  const pruned = pruneSelectionIds(['a', 'deleted-1', 'c'], new Set(['a', 'b', 'c']));
  assert.deepEqual(pruned, ['a', 'c']);
});

test('resolveValidCategoryFilter resets deleted category IDs back to all', () => {
  const cats = new Set(['cat-1', 'cat-2']);
  assert.equal(resolveValidCategoryFilter('all', cats), 'all');
  assert.equal(resolveValidCategoryFilter('uncategorized', cats), 'uncategorized');
  assert.equal(resolveValidCategoryFilter('cat-1', cats), 'cat-1');
  assert.equal(resolveValidCategoryFilter('cat-deleted', cats), 'all');
});

test('calculateInvoiceTaxableValue works accurately for GST-exclusive and GST-inclusive invoices', () => {
  // GST-exclusive: subtotal 1000, tax 180, total 1180 => taxable 1000
  assert.equal(calculateInvoiceTaxableValue({ total: 1180, taxAmount: 180 }), 1000);
  // GST-inclusive: subtotal 1180 (stored incl. tax), tax 180, total 1180 => taxable 1000
  assert.equal(calculateInvoiceTaxableValue({ total: 1180, taxAmount: 180 }), 1000);
  // Discounted GST-exclusive: subtotal 1000, discount 100, tax 162, total 1062 => taxable 900
  assert.equal(calculateInvoiceTaxableValue({ total: 1062, taxAmount: 162 }), 900);
  // Guard negative anomalies
  assert.equal(calculateInvoiceTaxableValue({ total: 0, taxAmount: 50 }), 0);
});

test('local date and month helpers avoid UTC drift and parse payroll months safely', () => {
  const lateLocal = new Date(2026, 11, 31, 23, 45, 0);
  assert.equal(formatLocalDateKey(lateLocal), '2026-12-31');
  assert.equal(formatLocalMonthKey(lateLocal), '2026-12');

  const parsed = parseLocalMonthDate('2026-04');
  assert.ok(parsed);
  assert.equal(parsed.getFullYear(), 2026);
  assert.equal(parsed.getMonth(), 3);
  assert.equal(parsed.getDate(), 1);
  assert.equal(parseLocalMonthDate('invalid'), null);
  assert.equal(parseLocalMonthDate('2026-13'), null);
});

test('sanitizePayrollStaffId and clipWithFallback prevent empty Firestore validation rejections', () => {
  assert.equal(sanitizePayrollStaffId(''), 'custom');
  assert.equal(sanitizePayrollStaffId('   '), 'custom');
  assert.equal(sanitizePayrollStaffId(undefined), 'custom');
  assert.equal(sanitizePayrollStaffId('  stf_123  '), 'stf_123');

  assert.equal(clipWithFallback('', 24, 'pcs'), 'pcs');
  assert.equal(clipWithFallback('   ', 24, 'Walk-in Customer'), 'Walk-in Customer');
  assert.equal(clipWithFallback('  box  ', 24, 'pcs'), 'box');
  assert.equal(clipWithFallback('abcdefghij', 5, 'pcs'), 'abcde');
});

test('plan and subscription logic is completely removed from schema, rules, and types', () => {
  const root = process.cwd();
  const typesSrc = fs.readFileSync(path.join(root, 'src/types.ts'), 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8'));
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const authSrc = fs.readFileSync(path.join(root, 'src/context/AuthContext.tsx'), 'utf8');

  assert.doesNotMatch(typesSrc, /PlanTier|plusOffer|'plans'/);
  assert.equal('plan' in blueprint.entities.UserProfile.properties, false);
  assert.equal('plusOfferEligible' in blueprint.entities.UserProfile.properties, false);
  assert.doesNotMatch(rulesSrc, /starter|enterprise/);
  assert.doesNotMatch(authSrc, /claimFreePlusOffer|dismissPlusOffer/);
});

test('POS cart quantity input preserves intermediate drafts and commits cleanly on blur', () => {
  const cart = [
    { productId: 'p1', name: 'Organic Tea', sku: 'TEA-1', unit: 'kg', price: 120, quantity: 2 },
  ];

  // Clearing input while typing does not delete the item
  const cleared = applyPosCartQtyInput(cart, 'p1', '', 5, 'kg');
  assert.equal(cleared.changed, false);
  assert.equal(cleared.removed, false);
  assert.equal(cleared.nextCart.length, 1);
  assert.equal(cleared.nextDraft, '');

  // Typing "0." or "0.05" stays safe and updates fractional qty accurately
  const zeroDot = applyPosCartQtyInput(cart, 'p1', '0.', 5, 'kg');
  assert.equal(zeroDot.changed, false);
  assert.equal(zeroDot.nextCart.length, 1);

  const zeroDotZero = applyPosCartQtyInput(cart, 'p1', '0.0', 5, 'kg');
  assert.equal(zeroDotZero.changed, false);
  assert.equal(zeroDotZero.nextCart.length, 1);

  const fractional = applyPosCartQtyInput(cart, 'p1', '0.05', 5, 'kg');
  assert.equal(fractional.changed, true);
  assert.equal(fractional.nextCart[0].quantity, 0.05);

  // Exceeding stock clamps to stock and triggers info toast
  const overStock = applyPosCartQtyInput(fractional.nextCart, 'p1', '9', 5, 'kg');
  assert.equal(overStock.changed, true);
  assert.equal(overStock.nextCart[0].quantity, 5);
  assert.equal(overStock.nextDraft, '5');
  assert.equal(overStock.toast?.type, 'info');

  // Blurring blank reverts to last valid quantity
  const blankBlur = commitPosCartQtyBlur(fractional.nextCart, 'p1', '   ', 5, 'kg');
  assert.equal(blankBlur.changed, false);
  assert.equal(blankBlur.removed, false);
  assert.equal(blankBlur.nextDraft, '0.05');
  assert.equal(blankBlur.nextCart.length, 1);

  // Explicitly entering 0 and blurring removes item
  const zeroBlur = commitPosCartQtyBlur(fractional.nextCart, 'p1', '0', 5, 'kg');
  assert.equal(zeroBlur.changed, true);
  assert.equal(zeroBlur.removed, true);
  assert.equal(zeroBlur.nextCart.length, 0);
});

test('roundQty and sumCartQuantity eliminate IEEE-754 floating-point drift', () => {
  assert.equal(roundQty(0.1 + 0.2), 0.3);
  assert.equal(roundQty(Number.NaN), 0);
  const totalQty = sumCartQuantity([
    { quantity: 0.1 },
    { quantity: 0.2 },
    { quantity: 1.25 },
  ]);
  assert.equal(totalQty, 1.55);
});

test('parseDraftNumber validates decimals, min/max bounds, and blank strings', () => {
  assert.equal(parseDraftNumber(''), null);
  assert.equal(parseDraftNumber('   '), null);
  assert.equal(parseDraftNumber('abc'), null);
  assert.equal(parseDraftNumber('-5', { min: 0 }), null);
  assert.equal(parseDraftNumber('12.3456', { decimals: 2 }), 12.35);
  assert.equal(parseDraftNumber('999', { max: 100 }), 100);
  assert.equal(parseDraftNumber('0', { min: 0 }), 0);
});

test('isValidMonthKey accepts strict YYYY-MM strings and rejects invalid months', () => {
  assert.equal(isValidMonthKey('2026-01'), true);
  assert.equal(isValidMonthKey('2026-12'), true);
  assert.equal(isValidMonthKey('2026-00'), false);
  assert.equal(isValidMonthKey('2026-13'), false);
  assert.equal(isValidMonthKey('2026-4'), false);
  assert.equal(isValidMonthKey(''), false);
  assert.equal(isValidMonthKey(undefined), false);
});

test('clampPageNumber clamps out-of-range page numbers when items shrink', () => {
  assert.equal(clampPageNumber(5, 0, 12), 1);
  assert.equal(clampPageNumber(5, 10, 12), 1);
  assert.equal(clampPageNumber(3, 25, 12), 3);
  assert.equal(clampPageNumber(4, 25, 12), 3);
  assert.equal(clampPageNumber(0, 25, 12), 1);
});

test('parseProxyHost and resolveSafePopupOrigin handle multi-hop proxies and invalid inputs safely', () => {
  assert.equal(parseProxyHost('app.billvuz.com, 10.0.0.1', 'internal:3000'), 'app.billvuz.com');
  assert.equal(parseProxyHost(undefined, 'localhost:3000'), 'localhost:3000');

  assert.equal(
    resolveSafePopupOrigin('https://custom.billvuz.com/path', 'proxy.local', 'localhost:3000', 'http'),
    'https://custom.billvuz.com'
  );
  assert.equal(
    resolveSafePopupOrigin(undefined, undefined, 'localhost:3000', 'http'),
    'http://localhost:3000'
  );
  assert.equal(
    resolveSafePopupOrigin(undefined, 'ais-dev.example.com, 10.1.2.3', 'localhost:3000', 'http'),
    'https://ais-dev.example.com'
  );
  assert.equal(
    resolveSafePopupOrigin(undefined, 'evil.com/path"><script>', undefined, 'https'),
    ''
  );
});

test('OAuth cookie config and checkout transaction maintain security & integrity contracts', () => {
  const root = process.cwd();
  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
  const workspaceSrc = fs.readFileSync(path.join(root, 'src/context/WorkspaceContext.tsx'), 'utf8');
  const adminUsersSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminUsersView.tsx'), 'utf8');

  assert.doesNotMatch(serverSrc, /partitioned:\s*true/);
  assert.match(serverSrc, /\/auth\/google\/callback\//);
  assert.match(workspaceSrc, /no longer exists in your catalog\. Remove it from cart before checkout/);
  assert.match(adminUsersSrc, /Administrative privileges are exclusive to/);
});

test('normalizeWhatsappDigits formats 10-digit Indian numbers and strips formatting', () => {
  assert.equal(normalizeWhatsappDigits('98470 11223'), '919847011223');
  assert.equal(normalizeWhatsappDigits('+91 98470-11223'), '919847011223');
  assert.equal(normalizeWhatsappDigits('919847011223'), '919847011223');
  assert.equal(normalizeWhatsappDigits(''), '');
});

test('cart helpers allow adding and incrementing untracked service items with zero stock', () => {
  const serviceProduct = {
    id: 'srv-1',
    name: 'Delivery Service',
    sku: 'SRV-DEL',
    unit: 'trip',
    sellingPrice: 60,
    stockQuantity: 0,
    trackStock: false,
  };

  const first = applyAddToCart([], serviceProduct, true);
  assert.equal(first.changed, true);
  assert.equal(first.nextCart[0].quantity, 1);

  const second = applyAddToCart(first.nextCart, serviceProduct, true);
  assert.equal(second.changed, true);
  assert.equal(second.nextCart[0].quantity, 2);

  const delta = applyCartQtyDelta(second.nextCart, 'srv-1', 5, undefined);
  assert.equal(delta.changed, true);
  assert.equal(delta.nextCart[0].quantity, 7);

  const typed = applyPosCartQtyInput(delta.nextCart, 'srv-1', '25', undefined, 'trip');
  assert.equal(typed.changed, true);
  assert.equal(typed.nextCart[0].quantity, 25);

  const blurred = commitPosCartQtyBlur(typed.nextCart, 'srv-1', '30', undefined, 'trip');
  assert.equal(blurred.changed, true);
  assert.equal(blurred.nextCart[0].quantity, 30);

  // Tracked or omitted trackStock still blocks zero-stock products
  const blocked = applyAddToCart(
    [],
    { ...serviceProduct, id: 'p-tracked', trackStock: true },
    true
  );
  assert.equal(blocked.changed, false);
  assert.equal(blocked.toast?.type, 'error');
});

test('audit regression contracts hold for inventory barcodes, untracked checkout, and rules', () => {
  const root = process.cwd();
  const inventorySrc = fs.readFileSync(path.join(root, 'src/components/pages/InventoryView.tsx'), 'utf8');
  const adminCfgSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminSupportAndGovernanceViews.tsx'), 'utf8');
  const adminPortalSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminPortal.tsx'), 'utf8');
  const workspaceSrc = fs.readFileSync(path.join(root, 'src/context/WorkspaceContext.tsx'), 'utf8');
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const validationSrc = fs.readFileSync(path.join(root, 'src/lib/validation.ts'), 'utf8');

  assert.match(inventorySrc, /costConfigured:\s*p\.costConfigured === true/);
  assert.match(inventorySrc, /trackStock:\s*p\.trackStock !== false/);
  assert.match(adminCfgSrc, /merge:\s*true/);
  assert.match(workspaceSrc, /const tracksStock = prodData\.trackStock !== false;/);

  // ₹299 AI subscription, unlock flow, request queue, and AI Assistant rules are completely removed
  assert.equal(fs.existsSync(path.join(root, 'src/components/pages/AiUnlockView.tsx')), false);
  assert.equal(fs.existsSync(path.join(root, 'src/components/admin/AdminAiRequestsView.tsx')), false);
  assert.doesNotMatch(validationSrc, /AI_PLAN_PRICE|AI_MONTHLY_LIMIT|AI_ASSISTANT_COMING_SOON/);
  assert.doesNotMatch(adminPortalSrc, /AdminAiRequestsView|ai_requests|pendingAiRequestCount/);
  assert.doesNotMatch(adminCfgSrc, /299|aiMonthlyPrice|aiPaymentNote|aiWhatsappNumber|ai_request_/);
  assert.doesNotMatch(rulesSrc, /match \/aiAccessRequests|isValidAiAccessRequest|matchesConfiguredAiPlan|ai_request_delete|299|match \/aiUsage|matchesProfileAiLimit|isValidAiMonthlyUsage/);
});

test('AI Assistant is completely removed from files, server, UI, blueprint, and dependencies', () => {
  const root = process.cwd();
  for (const rel of [
    'src/components/pages/AiAssistantView.tsx',
    'src/components/pages/AiActionPlanCard.tsx',
    'src/lib/aiAgentActions.ts',
    'src/lib/aiAnalytics.ts',
    'src/lib/aiChatHistory.ts',
    'src/lib/aiServerHelpers.ts',
    'src/lib/aiVoice.ts',
    'tests/ai-assistant.test.ts',
  ]) {
    assert.equal(fs.existsSync(path.join(root, rel)), false, `${rel} should be deleted`);
  }

  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(root, 'src/components/shell/AppShell.tsx'), 'utf8');
  const dashSrc = fs.readFileSync(path.join(root, 'src/components/pages/DashboardView.tsx'), 'utf8');
  const aboutSrc = fs.readFileSync(path.join(root, 'src/components/pages/AboutView.tsx'), 'utf8');
  const seoSrc = fs.readFileSync(path.join(root, 'src/lib/seo.ts'), 'utf8');
  const invSrc = fs.readFileSync(path.join(root, 'src/components/pages/InventoryView.tsx'), 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8')) as {
    entities: Record<string, { properties?: Record<string, unknown> }>;
    firestore: Record<string, unknown>;
  };
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
  };

  assert.doesNotMatch(serverSrc, /\/api\/ai|@google\/genai|GoogleGenAI|aiAgentActions|aiServerHelpers/);
  assert.doesNotMatch(appSrc, /AiAssistantView|ai_assistant/);
  assert.doesNotMatch(shellSrc, /ai_assistant|AI_ASSISTANT_COMING_SOON/);
  assert.doesNotMatch(dashSrc, /Ask AI|ai_assistant|AI_ASSISTANT_COMING_SOON/);
  assert.doesNotMatch(aboutSrc, /AI assistant/i);
  assert.doesNotMatch(seoSrc, /AI Assistant|Coming Soon/i);
  assert.doesNotMatch(invSrc, /AI insights/i);

  assert.equal('AiMonthlyUsage' in blueprint.entities, false);
  assert.equal('/workspaces/{workspaceId}/aiUsage/{monthId}' in blueprint.firestore, false);
  assert.equal('aiMonthlyLimit' in (blueprint.entities.AppConfig?.properties || {}), false);
  assert.equal('aiAccessEnabled' in (blueprint.entities.UserProfile?.properties || {}), false);
  assert.equal(pkg.dependencies?.['@google/genai'], undefined);
  assert.equal(pkg.dependencies?.['react-markdown'], undefined);
});

test('mobileMode helpers unlock all merchant workspace routes on phones while protecting admin portal boundaries', () => {
  for (const route of [
    'dashboard',
    'pos',
    'invoices',
    'sales_history',
    'products',
    'purchases',
    'warehouses',
    'clients',
    'suppliers',
    'branches',
    'staff',
    'payroll',
    'expenses',
    'reports',
    'settings',
    'contact',
  ] as const) {
    assert.equal(isMobileAllowedRoute(route), true, `Expected ${route} to be unlocked on mobile`);
  }
  assert.equal(isMobileAllowedRoute('admin'), false);

  // Mobile default opens Dashboard first
  assert.equal(
    resolveEffectiveAppRoute({
      selectedRoute: null,
      isMobile: true,
      isPrimaryAdmin: false,
      isAdmin: false,
    }),
    'dashboard'
  );
  // Mobile allows navigating to POS, Invoices, Expenses, Products, Reports, and Settings
  for (const route of ['products', 'pos', 'invoices', 'expenses', 'reports', 'settings'] as const) {
    assert.equal(
      resolveEffectiveAppRoute({
        selectedRoute: route,
        isMobile: true,
        isPrimaryAdmin: false,
        isAdmin: false,
      }),
      route
    );
  }
  // Secondary admin on mobile clamps admin route to dashboard
  assert.equal(
    resolveEffectiveAppRoute({
      selectedRoute: 'admin',
      isMobile: true,
      isPrimaryAdmin: false,
      isAdmin: true,
    }),
    'dashboard'
  );
  // Primary admin stays on admin portal
  assert.equal(
    resolveEffectiveAppRoute({
      selectedRoute: 'products',
      isMobile: true,
      isPrimaryAdmin: true,
      isAdmin: true,
    }),
    'admin'
  );
  // Desktop preserves dashboard, pos, and admin routes
  assert.equal(
    resolveEffectiveAppRoute({
      selectedRoute: null,
      isMobile: false,
      isPrimaryAdmin: false,
      isAdmin: false,
    }),
    'dashboard'
  );
  assert.equal(
    resolveEffectiveAppRoute({
      selectedRoute: 'pos',
      isMobile: false,
      isPrimaryAdmin: false,
      isAdmin: false,
    }),
    'pos'
  );
  assert.equal(getRouteDisplayLabel('expenses'), 'Expenses');
});

test('unlocked mobile workspace, camera barcode scanner across Inventory & POS, and login contracts hold', () => {
  const root = process.cwd();
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(root, 'src/components/shell/AppShell.tsx'), 'utf8');
  const scannerSrc = fs.readFileSync(path.join(root, 'src/components/CameraBarcodeScannerModal.tsx'), 'utf8');
  const inventorySrc = fs.readFileSync(path.join(root, 'src/components/pages/InventoryView.tsx'), 'utf8');
  const posSrc = fs.readFileSync(path.join(root, 'src/components/pages/PosView.tsx'), 'utf8');

  // Same logged-in account required on mobile and all merchant pages unlocked cleanly
  assert.match(appSrc, /useIsMobile/);
  assert.match(appSrc, /resolveEffectiveAppRoute/);
  assert.doesNotMatch(appSrc, /MobileDesktopNoticeModal/);
  assert.doesNotMatch(appSrc, /navigateWithMobileGuard/);
  assert.match(appSrc, /isMobile=\{isMobile\}/);

  // 5-slot docked mobile bottom navigation (Home, POS, Bills, Stock, More) + full All Modules drawer
  assert.match(shellSrc, /aria-label="Mobile quick navigation"/);
  assert.match(shellSrc, /grid grid-cols-5/);
  assert.doesNotMatch(shellSrc, /Mobile mode: Dashboard, Products &amp; AI Assistant/);

  // ZXing live rear camera barcode scanner + cleanup + manual fallback
  assert.match(scannerSrc, /BrowserMultiFormatReader/);
  assert.match(scannerSrc, /facingMode:\s*\{\s*ideal:\s*'environment'\s*\}/);
  assert.match(scannerSrc, /getTracks\(\)\.forEach/);
  assert.match(scannerSrc, /reader\.reset\(\)/);
  assert.match(scannerSrc, /Or enter barcode manually/);

  // Inventory & POS integrate CameraBarcodeScannerModal cleanly on mobile
  assert.match(inventorySrc, /<CameraBarcodeScannerModal/);
  assert.match(inventorySrc, /Scan Barcode/);
  assert.match(inventorySrc, /handleInventoryScan\(code\)/);
  assert.match(inventorySrc, /md:hidden space-y-2\.5/);
  assert.match(posSrc, /<CameraBarcodeScannerModal/);
  assert.match(posSrc, /aria-label="Scan barcode with camera"/);
  assert.match(posSrc, /aria-label="Clear product search"/);
});

test('adminUserSearch helpers match multi-token queries, UIDs, digit-normalized phones, and rank exact matches first', () => {
  const users = [
    {
      id: 'uid_rahul_101',
      ownerId: 'uid_rahul_101',
      email: 'rahul.traders@example.com',
      displayName: 'Rahul Menon',
      businessName: 'Menon Fresh Mart',
      phone: '+91 98470 11223',
      address: 'MG Road, Kochi',
      role: 'user' as const,
      isSuspended: false,
      createdAt: null,
      updatedAt: null,
    },
    {
      id: 'uid_ananya_202',
      ownerId: 'uid_ananya_202',
      email: 'ananya@example.com',
      displayName: 'Ananya Nair',
      businessName: 'Rahul Textiles',
      phone: '+91 99950 44556',
      address: 'Calicut',
      role: 'user' as const,
      isSuspended: false,
      createdAt: null,
      updatedAt: null,
    },
  ];

  assert.deepEqual(buildUserSearchTokens('  Rahul   Kochi '), ['rahul', 'kochi']);

  // Multi-token across name + address
  assert.equal(matchesAdminUserQuery(users[0], 'rahul kochi'), true);
  assert.equal(matchesAdminUserQuery(users[1], 'rahul kochi'), false);

  // UID exact / partial match
  assert.equal(matchesAdminUserQuery(users[0], 'uid_rahul_101'), true);
  assert.equal(matchesAdminUserQuery(users[1], 'uid_rahul_101'), false);

  // Digit-normalized phone search (no spaces/+91)
  assert.equal(matchesAdminUserQuery(users[0], '9847011223'), true);
  assert.equal(matchesAdminUserQuery(users[1], '9847011223'), false);

  // Exact email ranks first, name prefix ranks before business substring match
  const ranked = filterAndRankAdminUsers(users, 'rahul');
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].id, 'uid_rahul_101');

  const exactEmailRanked = filterAndRankAdminUsers(users, 'ananya@example.com');
  assert.equal(exactEmailRanked.length, 1);
  assert.equal(exactEmailRanked[0].id, 'uid_ananya_202');

  // mergeUniqueAdminUsers deduplicates by ID
  const merged = mergeUniqueAdminUsers([users[0]], [users[0], users[1]]);
  assert.equal(merged.length, 2);
});

test('admin portal user search and find contracts hold across header modal, directory, overview, and inspector', () => {
  const root = process.cwd();
  const portalSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminPortal.tsx'), 'utf8');
  const finderSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminUserFinderModal.tsx'), 'utf8');
  const usersSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminUsersView.tsx'), 'utf8');
  const inspectorSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminWorkspaceInspector.tsx'), 'utf8');
  const overviewSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminOverviewView.tsx'), 'utf8');
  const lookupSrc = fs.readFileSync(path.join(root, 'src/lib/adminUserLookup.ts'), 'utf8');

  // Global Find User modal + Ctrl/Cmd+K + header button
  assert.match(portalSrc, /<AdminUserFinderModal/);
  assert.match(portalSrc, /aria-label="Find user"/);
  assert.match(portalSrc, /e\.metaKey \|\| e\.ctrlKey/);
  assert.match(portalSrc, /directorySearch/);

  // Finder modal supports exact DB lookup and jump actions
  assert.match(finderSrc, /findUserProfilesInDatabase/);
  assert.match(finderSrc, /Filter in Directory/);
  assert.match(finderSrc, /aria-label="Clear search query"/);

  // Bounded Firestore exact lookup helper enforces limit(10)
  assert.match(lookupSrc, /limit\(10\)/);
  assert.match(lookupSrc, /getDoc\(doc\(db, 'userProfiles', trimmed\)\)/);

  // Users directory & grid support synced search, clear, and DB fallback (no AI access filter)
  assert.match(usersSrc, /matchesAdminUserQuery/);
  assert.match(usersSrc, /aria-label="Clear user search"/);
  assert.doesNotMatch(usersSrc, /aria-label="Filter by AI access"/);
  assert.match(usersSrc, /Find in DB/);

  // Account Details inspector has inline searchable user finder
  assert.match(inspectorSrc, /aria-label="Find merchant account"/);
  assert.match(inspectorSrc, /aria-label="Clear account search"/);

  // Admin overview exposes quick Find user action
  assert.match(overviewSrc, /Find user/);
});

test('isPayrollPeriodInRange includes active overlapping payroll months for mid-month cutoffs', () => {
  const now = new Date(2026, 4, 20, 14, 0, 0); // May 20, 2026
  const cutoff7d = new Date(2026, 4, 14, 0, 0, 0); // May 14, 2026 (7-day window)
  const cutoff30d = new Date(2026, 3, 21, 0, 0, 0); // Apr 21, 2026 (30-day window)

  // Current month overlaps 7-day window even though cutoff is mid-month (May 14 > May 1)
  assert.equal(isPayrollPeriodInRange('2026-05', 0, cutoff7d, now), true);
  // Prior month (ends Apr 30) is excluded from 7d window starting May 14, included in 30d starting Apr 21
  assert.equal(isPayrollPeriodInRange('2026-04', 0, cutoff7d, now), false);
  assert.equal(isPayrollPeriodInRange('2026-04', 0, cutoff30d, now), true);
  // Future month is excluded, earlier month outside window is excluded
  assert.equal(isPayrollPeriodInRange('2026-06', 0, cutoff30d, now), false);
  assert.equal(isPayrollPeriodInRange('2026-03', 0, cutoff30d, now), false);
  // Null cutoff (all time) includes everything
  assert.equal(isPayrollPeriodInRange('2024-01', 0, null, now), true);
  // Fallback creation timestamp when month string missing
  assert.equal(isPayrollPeriodInRange('', new Date(2026, 4, 18).getTime(), cutoff7d, now), true);
  assert.equal(isPayrollPeriodInRange('', new Date(2026, 3, 10).getTime(), cutoff7d, now), false);
});

test('bugfix audit contracts: cleanup ownerId constraint, PDF color normalization, poster meta, and admin grid isolation hold', () => {
  const root = process.cwd();
  const cleanupSrc = fs.readFileSync(path.join(root, 'src/lib/adminCleanup.ts'), 'utf8');
  const workspaceSrc = fs.readFileSync(path.join(root, 'src/context/WorkspaceContext.tsx'), 'utf8');
  const invoicesSrc = fs.readFileSync(path.join(root, 'src/components/pages/InvoicesView.tsx'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const adminPortalSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminPortal.tsx'), 'utf8');
  const adminUsersSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminUsersView.tsx'), 'utf8');

  // Cleanup query includes ownerId filter and omits removed aiUsage subcollection
  assert.doesNotMatch(cleanupSrc, /'aiUsage'/);
  assert.match(cleanupSrc, /where\('ownerId', '==', actor\.uid\)/);

  // WorkspaceContext omits removed AI usage listener and month rollover state
  assert.doesNotMatch(workspaceSrc, /aiUsageMonthKey|setAiUsage|\/aiUsage/);

  // InvoicesView PDF normalizer strips color(...) alongside oklch/oklab/color-mix
  assert.match(invoicesSrc, /\\bcolor\\\(/);

  // index.html references existing Billvuz assets in public/
  assert.doesNotMatch(htmlSrc, /og-image\.png/);
  assert.match(htmlSrc, /billvuz-poster\.png/);
  assert.match(htmlSrc, /billvuz-icon\.png/);
  assert.ok(fs.existsSync(path.join(root, 'public/billvuz-poster.png')));
  assert.ok(fs.existsSync(path.join(root, 'public/billvuz-icon.png')));
  assert.ok(!fs.existsSync(path.join(root, 'public/bilvuz-poster.png')));
  assert.ok(!fs.existsSync(path.join(root, 'public/bilvuz-icon.png')));

  // Admin portal keys directory vs grid and labels legacy admins cleanly
  assert.match(adminPortalSrc, /key="directory"/);
  assert.match(adminPortalSrc, /key="grid"/);
  assert.match(adminUsersSrc, /Admin \(Legacy\)/);
});

test('retired mobile desktop notice modal is removed while landing, auth, and workspace card views enforce mobile contracts', () => {
  const root = process.cwd();
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const landingSrc = fs.readFileSync(path.join(root, 'src/components/pages/LandingView.tsx'), 'utf8');
  const authSrc = fs.readFileSync(path.join(root, 'src/components/auth/AuthView.tsx'), 'utf8');

  // Legacy MobileDesktopNoticeModal retired
  assert.equal(fs.existsSync(path.join(root, 'src/components/MobileDesktopNoticeModal.tsx')), false);
  assert.doesNotMatch(appSrc, /MobileDesktopNoticeModal/);

  // Signed-out mobile shows LandingView and keeps AuthView Back to overview active
  assert.match(appSrc, /onBack=\{\(\) => setPublicScreen\('landing'\)\}/);
  assert.doesNotMatch(appSrc, /onBack=\{isMobile \? undefined/);
  assert.doesNotMatch(appSrc, /if \(isMobile\) \{\s*return \(\s*<PageErrorBoundary pageName="Sign In"/);

  // LandingView shares PublicSiteLayout enforcing overflow containment and >=44px mobile touch targets
  const publicLayoutSrc = fs.readFileSync(path.join(root, 'src/components/pages/PublicSiteLayout.tsx'), 'utf8');
  assert.match(landingSrc, /<PublicSiteLayout/);
  assert.match(publicLayoutSrc, /overflow-x-hidden/);
  assert.match(publicLayoutSrc, /w-11 h-11/);
  assert.match(publicLayoutSrc, /min-h-\[44px\]/);
  assert.match(authSrc, /min-h-\[44px\]/);
});

test('modern responsive mobile dashboard contracts hold', () => {
  const root = process.cwd();
  const dashSrc = fs.readFileSync(path.join(root, 'src/components/pages/DashboardView.tsx'), 'utf8');

  // Top pinned quick action shortcuts: Scan Barcode and Add Product with >=44px hitboxes (no Ask AI)
  assert.match(dashSrc, /Scan Barcode/);
  assert.match(dashSrc, /Add Product/);
  assert.doesNotMatch(dashSrc, /Ask AI/);
  assert.match(dashSrc, /min-h-\[48px\]/);

  // 2x2 Bento KPI grid (4-across row on tablet portrait): Today's Sales, Collected, Receivables, Stock Alerts
  assert.match(dashSrc, /grid grid-cols-2 md:grid-cols-4 lg:grid-cols-2 gap-2\.5 sm:gap-4/);
  assert.match(dashSrc, /Today's Sales/);
  assert.match(dashSrc, /Collected/);
  assert.match(dashSrc, /Receivables/);
  assert.match(dashSrc, /Stock Alerts/);

  // Touch-friendly recent sales card feed on mobile + table on desktop
  assert.match(dashSrc, /md:hidden divide-y divide-\[#EEF2F6\]/);
  assert.match(dashSrc, /hidden md:block overflow-x-auto/);

  // Barcode scanner integration directly on dashboard
  assert.match(dashSrc, /<CameraBarcodeScannerModal/);
  assert.match(dashSrc, /setScannerOpen\(true\)/);
  assert.match(dashSrc, /Product Scanned/);

  // Dedicated Sales Trend Line Graph card with spline curve and gradient fill placed at the top with Today's Sales headline
  assert.match(dashSrc, /Sales Trend Line Graph/);
  assert.match(dashSrc, /id="trendRevenueGrad"/);
  assert.match(dashSrc, /id="trendExpenseGrad"/);
  assert.match(dashSrc, /useState<'1d' \| '7d' \| '30d' \| 'yearly'>\('1d'\)/);
  assert.match(dashSrc, /trendPeriod === '1d'/);
  assert.match(dashSrc, /trendPeriod === '7d'/);
  assert.match(dashSrc, /\['1d', '7d', '30d', 'yearly'\]/);
  assert.match(dashSrc, /trendSeries === 'revenue'/);
  assert.match(dashSrc, /trendNetProfit/);
  const topGraphIdx = dashSrc.indexOf('Top Today\'s Sales & Trend Line Graph Card');
  const bentoIdx = dashSrc.indexOf('Main 12-Column Bento Workspace');
  assert.ok(topGraphIdx !== -1 && bentoIdx !== -1 && topGraphIdx < bentoIdx, "Today's Sales line graph card should render above the main bento workspace");
  assert.match(dashSrc.slice(topGraphIdx, bentoIdx), /formatCurrency\(metrics\.todayRevenue, currency\)/);

  // Cash Flow card defaults to Expenses and toggles between Bars and Line
  assert.match(dashSrc, /useState<FlowMode>\('expenses'\)/);
  assert.match(dashSrc, /cashFlowChartType === 'bar'/);
  assert.match(dashSrc, /cashFlowChartType === 'line'/);
});

test('modern responsive mobile products page contracts hold', () => {
  const root = process.cwd();
  const invSrc = fs.readFileSync(path.join(root, 'src/components/pages/InventoryView.tsx'), 'utf8');

  // Horizontal swipeable category pills on mobile + desktop select preserved
  assert.match(invSrc, /aria-label="Filter products by category"/);
  assert.match(invSrc, /overflow-x-auto no-scrollbar/);
  assert.match(invSrc, /hidden md:block min-h-\[44px\] sm:w-48/);

  // Stock status filter strip with counts & >=44px mobile touch targets
  assert.match(invSrc, /aria-label="Filter products by stock status"/);
  assert.match(invSrc, /All Stock/);
  assert.match(invSrc, /Low Stock/);
  assert.match(invSrc, /Out of Stock/);

  // Integrated mobile camera barcode scan trigger and clear search button
  assert.match(invSrc, /aria-label="Scan barcode with camera"/);
  assert.match(invSrc, /aria-label="Clear search"/);

  // Rich mobile product cards with photo, copyable barcode, and quick stock stepper
  assert.match(invSrc, /w-20 h-20 rounded-\[16px\]/);
  assert.match(invSrc, /handleCopyCardBarcode/);
  assert.match(invSrc, /handleQuickStockAdjust/);
  assert.match(invSrc, /Decrease stock for/);
  assert.match(invSrc, /Increase stock for/);
  assert.match(invSrc, /Clear filters/);

  // Quick stock persistence preserves full product fields so saveProduct updateDoc does not wipe metadata
  assert.match(invSrc, /sellingPrice: current\.sellingPrice \?\? 0/);
  assert.match(invSrc, /barcode: current\.barcode \|\| ''/);
  assert.match(invSrc, /imageUrl: current\.imageUrl \|\| ''/);
});

test('camera barcode scanning buttons are mobile-only and hidden on desktop', () => {
  const root = process.cwd();
  const invSrc = fs.readFileSync(path.join(root, 'src/components/pages/InventoryView.tsx'), 'utf8');
  const dashSrc = fs.readFileSync(path.join(root, 'src/components/pages/DashboardView.tsx'), 'utf8');

  // Inventory header, empty state, search bar, and modal camera scan triggers are hidden on md+ desktop
  assert.match(invSrc, /className="md:hidden col-span-2 inline-flex items-center justify-center/);
  assert.match(invSrc, /className="flex justify-center md:hidden"/);
  assert.match(invSrc, /aria-label="Scan barcode with camera"\s+className="md:hidden/);
  assert.match(invSrc, /onClick=\{\(\) => setCameraScannerTarget\('form'\)\}\s+className="md:hidden/);
  // USB Scan remains visible on desktop
  assert.match(invSrc, /USB Scan/);

  // Dashboard quick-action bar (Scan Barcode + Add Product) is mobile-only and hidden on md+ desktop
  assert.match(dashSrc, /grid grid-cols-2 gap-2 md:hidden/);
  assert.match(dashSrc, /onClick=\{\(\) => setScannerOpen\(true\)\}\s+className="md:hidden/);
});

test('standalone About and Contact public pages share layout, navigation, and validated inquiry contracts', () => {
  const root = process.cwd();
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const layoutSrc = fs.readFileSync(path.join(root, 'src/components/pages/PublicSiteLayout.tsx'), 'utf8');
  const aboutSrc = fs.readFileSync(path.join(root, 'src/components/pages/AboutView.tsx'), 'utf8');
  const contactSrc = fs.readFileSync(path.join(root, 'src/components/pages/ContactView.tsx'), 'utf8');

  // App wires standalone About and Contact routes with section scroll helper
  assert.match(appSrc, /'about'/);
  assert.match(appSrc, /<AboutView/);
  assert.match(appSrc, /<ContactView/);
  assert.match(appSrc, /landingSectionTarget/);

  // Shared PublicSiteLayout connects Features, About, Contact, and FAQ
  assert.match(layoutSrc, /aria-label="Primary public navigation"/);
  assert.match(layoutSrc, /handlePageLink\('about'\)/);
  assert.match(layoutSrc, /handlePageLink\('contact'\)/);
  assert.match(layoutSrc, /handleSectionLink\('faq'\)/);

  // AboutView covers mission, story, core values, product highlights, and FAQ link
  assert.match(aboutSrc, /<PublicSiteLayout/);
  assert.match(aboutSrc, /About Billvuz/);
  assert.match(aboutSrc, /Why we built Billvuz/);
  assert.match(aboutSrc, /CORE_VALUES/);
  assert.match(aboutSrc, /PRODUCT_HIGHLIGHTS/);
  assert.match(aboutSrc, /Browse FAQ/);

  // ContactView covers email support, hours, callback/ticket guidance, FAQ shortcut, and validated mailto inquiry form
  assert.match(contactSrc, /<PublicSiteLayout/);
  assert.match(contactSrc, /support@billvuz\.app/);
  assert.match(contactSrc, /Support hours/);
  assert.match(contactSrc, /9:00 AM – 6:00 PM IST/);
  assert.match(contactSrc, /mailto:/);
  assert.match(contactSrc, /Open in Email App/);
  assert.match(contactSrc, /Copy Message/);
  assert.match(contactSrc, /noValidate/);
  assert.doesNotMatch(contactSrc, /\+91\s?\d{5}/);
});

test('Firestore uses auto-detect long-polling with connectivity checks and Add Customer requires name plus phone or email', () => {
  const root = process.cwd();
  const firebaseSrc = fs.readFileSync(path.join(root, 'src/lib/firebase.ts'), 'utf8');
  const directorySrc = fs.readFileSync(path.join(root, 'src/components/pages/DirectoryViews.tsx'), 'utf8');

  assert.match(firebaseSrc, /experimentalAutoDetectLongPolling:\s*true/);
  assert.doesNotMatch(firebaseSrc, /experimentalForceLongPolling/);
  assert.match(firebaseSrc, /export function isConnectivityError\(/);
  assert.match(firebaseSrc, /if \(isConnectivityError\(error\)\) \{\s*return \{ connected: false,/);

  assert.match(directorySrc, /Customer Name \*/);
  assert.match(directorySrc, /if \(!cleanPhone && !cleanEmail\)/);
  assert.match(directorySrc, /Please enter either a phone number or an email address\./);
  assert.match(directorySrc, /Tax ID \/ GSTIN \(optional\)/);
  assert.match(directorySrc, /Opening Balance \(\{currency\}\) \(optional\)/);
  assert.match(directorySrc, /Billing Address \(optional\)/);
});

test('deep audit: legacy userProfile cleanup self-healing across rules, validation helper, auth, workspace, and admin paths', async () => {
  const validation = await import('../src/lib/validation.ts');
  const sentinel = Symbol('deleteField');
  const patch = validation.buildLegacyUserProfileCleanupPatch(() => sentinel);
  for (const field of validation.LEGACY_USER_PROFILE_FIELDS) {
    assert.equal(patch[field], sentinel, `Expected cleanup patch to include ${field}`);
  }
  assert.equal(validation.hasLegacyUserProfileFields({ aiPlanPrice: 199 }), true);
  assert.equal(validation.hasLegacyUserProfileFields({ plusOfferClaimed: false }), true);
  assert.equal(validation.hasLegacyUserProfileFields({ email: 'test@example.com' }), false);

  const root = process.cwd();
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const authSrc = fs.readFileSync(path.join(root, 'src/context/AuthContext.tsx'), 'utf8');
  const wsSrc = fs.readFileSync(path.join(root, 'src/context/WorkspaceContext.tsx'), 'utf8');
  const usersSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminUsersView.tsx'), 'utf8');
  const inspectorSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminWorkspaceInspector.tsx'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminPortal.tsx'), 'utf8');

  // Owner and admin update allowlists permit removing all legacy fields
  const selfUpdateSlice = rulesSrc.slice(
    rulesSrc.indexOf('match /userProfiles/{userId}'),
    rulesSrc.indexOf('match /bugReports/{reportId}')
  );
  const aiPriceOccurrences = selfUpdateSlice.match(/'aiPlanPrice'/g) || [];
  assert.equal(aiPriceOccurrences.length, 2, 'aiPlanPrice must be in both owner and admin affectedKeys allowlists');

  assert.match(authSrc, /hasLegacyUserProfileFields\(raw\)/);
  assert.match(authSrc, /buildLegacyUserProfileCleanupPatch\(\(\) => deleteField\(\)\)/);
  assert.ok((wsSrc.match(/buildLegacyUserProfileCleanupPatch\(\(\) => deleteField\(\)\)/g) || []).length >= 2);
  assert.ok((usersSrc.match(/buildLegacyUserProfileCleanupPatch\(\(\) => deleteField\(\)\)/g) || []).length >= 4);
  assert.match(inspectorSrc, /buildLegacyUserProfileCleanupPatch\(\(\) => deleteField\(\)\)/);
  assert.match(portalSrc, /buildLegacyUserProfileCleanupPatch\(\(\) => deleteField\(\)\)/);
  assert.match(portalSrc, /handledCleanupIds/);
});

test('deep audit: purchase cancellation locks received orders, skips non-tracked stock, and preserves 0.001 sale qty', async () => {
  const validation = await import('../src/lib/validation.ts');
  assert.equal(validation.canCancelPurchaseStatus('ordered'), true);
  assert.equal(validation.canCancelPurchaseStatus('received'), false);
  assert.equal(validation.canCancelPurchaseStatus('cancelled'), false);
  assert.equal(validation.shouldAdjustPurchaseStock(true), true);
  assert.equal(validation.shouldAdjustPurchaseStock(undefined), true);
  assert.equal(validation.shouldAdjustPurchaseStock(false), false);

  const root = process.cwd();
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const wsSrc = fs.readFileSync(path.join(root, 'src/context/WorkspaceContext.tsx'), 'utf8');

  assert.match(rulesSrc, /\(existing\(\)\.status != 'received' \|\| incoming\(\)\.status == 'received'\)/);
  assert.match(wsSrc, /Received purchase orders cannot be cancelled/);
  assert.ok((wsSrc.match(/shouldAdjustPurchaseStock\(/g) || []).length >= 2);
  assert.match(wsSrc, /Math\.max\(0\.001,\s*Math\.round\(nonNegNum\(item\.quantity/);
  assert.match(wsSrc, /Cancelled(?: or refunded)? invoices are locked and cannot be modified/);
});

test('deep audit: Google Sheets URL validation, non-partitioned OAuth cookies, and double-submit guards', async () => {
  const validation = await import('../src/lib/validation.ts');
  assert.equal(validation.isSafeGoogleSheetsUrl('https://docs.google.com/spreadsheets/d/abc123/edit'), true);
  assert.equal(validation.isSafeGoogleSheetsUrl('http://docs.google.com/spreadsheets/d/abc123/edit'), false);
  assert.equal(validation.isSafeGoogleSheetsUrl('https://evil.example.com/spreadsheets/d/abc'), false);
  assert.equal(validation.isSafeGoogleSheetsUrl('javascript:alert(1)'), false);
  assert.equal(validation.isSafeGoogleSheetsUrl(''), false);

  const root = process.cwd();
  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
  const financeSrc = fs.readFileSync(path.join(root, 'src/components/pages/FinanceViews.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(root, 'src/components/pages/SettingsAndSupportViews.tsx'), 'utf8');

  assert.doesNotMatch(serverSrc, /partitioned:\s*true/);
  assert.match(serverSrc, /sameSite:\s*'none'/);
  assert.match(financeSrc, /exportingSheetsRef\.current/);
  assert.match(financeSrc, /isSafeGoogleSheetsUrl\(json\.url\)/);
  assert.match(settingsSrc, /taxRateDraft/);
  assert.match(settingsSrc, /savingRef\.current/);
  assert.match(settingsSrc, /submittingRef\.current/);
});

test('deep audit: POS, Invoices, HRM, Dashboard, App sign-out isolation, and dead dateUtils removal', () => {
  const root = process.cwd();
  const posSrc = fs.readFileSync(path.join(root, 'src/components/pages/PosView.tsx'), 'utf8');
  const invSrc = fs.readFileSync(path.join(root, 'src/components/pages/InvoicesView.tsx'), 'utf8');
  const hrmSrc = fs.readFileSync(path.join(root, 'src/components/pages/HrmView.tsx'), 'utf8');
  const dashSrc = fs.readFileSync(path.join(root, 'src/components/pages/DashboardView.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');

  // POS warns on live over-stock cart lines, rejects negative discount typing, hides GST when 0%
  assert.match(posSrc, /exceedsLiveStock/);
  assert.match(posSrc, /nextVal\.trim\(\)\.startsWith\('-'\)/);
  assert.match(posSrc, /settings\?\.enableGst && Number\(settings\.taxRate \?\? 0\) > 0/);

  // Invoices modal reads live sale by ID instead of stale snapshot
  assert.match(invSrc, /viewingId/);
  assert.match(invSrc, /sales\.find\(\(s\) => s\.id === viewingId\)/);

  // HRM empty-state defaults and clearing stale staffId on manual name edit
  assert.match(hrmSrc, /branchId:\s*branches\[0\]\?\.id \|\| '',\s*joinedDate:\s*formatLocalDateKey\(\)/);
  assert.match(hrmSrc, /keepStaffId/);

  // Dashboard includes paid payroll in totalExpenses and preserves signed negative cash flow bars
  assert.match(dashSrc, /computeProfitRollup\(sales,\s*expenses,\s*payroll\)\.totalExpenses/);
  assert.doesNotMatch(dashSrc, /value:\s*roundCurrency\(Math\.max\(0,\s*val\)\)/);
  assert.match(dashSrc, /entry\.rawValue < 0/);

  // App sign-out clears transient selections/seeds
  assert.match(appSrc, /setAdminSubTab\('overview'\)/);
  assert.match(appSrc, /setPosClientId\(''\)/);
  assert.match(appSrc, /setInventorySearchSeed\(''\)/);
  assert.match(appSrc, /setInventoryOpenCreate\(false\)/);

  // Dead timezone-unsafe duplicate date utility removed
  assert.equal(fs.existsSync(path.join(root, 'src/utils/dateUtils.ts')), false);
});

test('mobile and tablet responsive UI layout contracts across shell, UI primitives, POS, Dashboard, Inventory, Invoices, Purchases, Directories, HRM, Reports, and Settings', () => {
  const root = process.cwd();
  const shellSrc = fs.readFileSync(path.join(root, 'src/components/shell/AppShell.tsx'), 'utf8');
  const uiSrc = fs.readFileSync(path.join(root, 'src/components/ui/WorkspaceUI.tsx'), 'utf8');
  const posSrc = fs.readFileSync(path.join(root, 'src/components/pages/PosView.tsx'), 'utf8');
  const dashSrc = fs.readFileSync(path.join(root, 'src/components/pages/DashboardView.tsx'), 'utf8');
  const invSrc = fs.readFileSync(path.join(root, 'src/components/pages/InventoryView.tsx'), 'utf8');
  const financeSrc = fs.readFileSync(path.join(root, 'src/components/pages/FinanceViews.tsx'), 'utf8');
  const invoicesSrc = fs.readFileSync(path.join(root, 'src/components/pages/InvoicesView.tsx'), 'utf8');
  const purchasesSrc = fs.readFileSync(path.join(root, 'src/components/pages/PurchasesView.tsx'), 'utf8');
  const directorySrc = fs.readFileSync(path.join(root, 'src/components/pages/DirectoryViews.tsx'), 'utf8');
  const hrmSrc = fs.readFileSync(path.join(root, 'src/components/pages/HrmView.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(root, 'src/components/pages/SettingsAndSupportViews.tsx'), 'utf8');
  const stdInvSrc = fs.readFileSync(path.join(root, 'src/components/StandardInvoice.tsx'), 'utf8');

  // Shell: compact top bar + All Modules drawer trigger on mobile/tablet, docked 6-tab bottom bar with safe-area padding
  assert.match(shellSrc, /aria-label="Open all modules menu"/);
  assert.match(shellSrc, /hidden lg:flex items-center gap-1 bg-white/);
  assert.match(shellSrc, /aria-label="Mobile quick navigation"/);
  assert.match(shellSrc, /pb-\[env\(safe-area-inset-bottom\)\]/);
  assert.match(shellSrc, /pb-24 md:pb-8 lg:pb-10/);

  // WorkspaceUI: 44px mobile controls, bottom-sheet modals, mobile card skeletons
  assert.match(uiSrc, /h-11 md:h-10/);
  assert.match(uiSrc, /rounded-t-\[24px\] sm:rounded-\[24px\]/);
  assert.match(uiSrc, /TableSkeleton/);
  assert.match(uiSrc, /md:hidden space-y-2\.5/);

  // POS: 3-col phone/tablet, 5-col desktop product grid + camera scan + sticky Jump-to-Cart summary bar below lg
  assert.match(posSrc, /grid-cols-3 md:grid-cols-3 lg:grid-cols-5/);
  assert.match(posSrc, /aria-label="Jump to current bill and checkout"/);
  assert.match(posSrc, /scroll-mt-24/);

  // Dashboard, Inventory (3-col mobile / 4-col tablet / 5-col desktop Grid default), Reports, Settings, and StandardInvoice adapt cleanly
  assert.match(dashSrc, /grid-cols-2 md:grid-cols-4 lg:grid-cols-2/);
  assert.match(invSrc, /const PAGE_SIZE = 15;/);
  assert.match(invSrc, /useState<'table' \| 'grid'>\('grid'\)/);
  assert.match(invSrc, /grid-cols-3 md:grid-cols-4 lg:grid-cols-5/);
  assert.match(invSrc, /aria-label="Products view mode"[\s\S]*?min-h-\[44px\]/);
  assert.match(financeSrc, /grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5/);
  assert.match(financeSrc, /w-fit max-w-full overflow-x-auto no-scrollbar/);
  assert.match(invoicesSrc, /overflow-x-auto no-scrollbar max-w-full/);
  assert.match(settingsSrc, /grid-cols-1 sm:grid-cols-2 lg:grid-cols-4/);
  assert.match(settingsSrc, /bottom-\[calc\(4\.5rem\+env\(safe-area-inset-bottom\)\)\]/);
  assert.match(stdInvSrc, /min-w-\[440px\] sm:min-w-0/);

  // All remaining workspace tables pair md:hidden mobile card views with hidden md:block desktop tables
  for (const src of [invoicesSrc, purchasesSrc, directorySrc, hrmSrc, financeSrc]) {
    assert.match(src, /md:hidden divide-y divide-\[#EEF2F6\]/);
    assert.match(src, /hidden md:block overflow-x-auto/);
  }
});

test('public GitHub security hygiene, URL validators, spreadsheet sanitization, and server hardening hold', async () => {
  const validation = await import('../src/lib/validation.ts');

  // URL allowlist validators block unsafe schemes, hosts, and SVG data URLs
  assert.equal(validation.isSafeGoogleOAuthUrl('https://accounts.google.com/o/oauth2/v2/auth?client_id=1'), true);
  assert.equal(validation.isSafeGoogleOAuthUrl('https://evil.example.com/o/oauth2/v2/auth'), false);
  assert.equal(validation.isSafeGoogleOAuthUrl('http://accounts.google.com/o/oauth2/v2/auth'), false);

  assert.equal(validation.isSafeWhatsAppUrl('https://wa.me/919876543210?text=hi'), true);
  assert.equal(validation.isSafeWhatsAppUrl('javascript:alert(1)'), false);
  assert.equal(validation.isSafeWhatsAppUrl('https://evil.example.com/919876543210'), false);

  assert.equal(validation.isSafeImageUrl('https://example.com/logo.png'), true);
  assert.equal(validation.isSafeImageUrl('data:image/png;base64,AAAA'), true);
  assert.equal(validation.isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(validation.isSafeImageUrl('javascript:alert(1)'), false);

  // Spreadsheet sanitizers block leading-whitespace formulas and strip control characters from titles
  assert.equal(validation.sanitizeSpreadsheetCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(validation.sanitizeSpreadsheetCell('  +1+1'), "'  +1+1");
  assert.equal(validation.sanitizeSpreadsheetCell(42), 42);
  assert.equal(validation.sanitizeSpreadsheetCell(Number.NaN), 0);
  assert.equal(validation.sanitizeSpreadsheetTitle('Report\r\nTitle\x00'), 'Report  Title');

  const root = process.cwd();
  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
  const financeSrc = fs.readFileSync(path.join(root, 'src/components/pages/FinanceViews.tsx'), 'utf8');
  const invoiceSrc = fs.readFileSync(path.join(root, 'src/components/StandardInvoice.tsx'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(root, 'src/components/shell/AppShell.tsx'), 'utf8');

  // Scratch outputs, unused SQL schema, and stale backend references removed
  for (const stale of ['output.txt', 'output2.txt', 'text_colors.txt', 'schema.sql']) {
    assert.equal(fs.existsSync(path.join(root, stale)), false, `${stale} should be removed`);
  }
  assert.doesNotMatch(agents, /insforge\.app/i);

  // Unused dependencies removed from package.json
  assert.equal(pkg.dependencies?.['@insforge/sdk'], undefined);
  assert.equal(pkg.dependencies?.['compression'], undefined);
  assert.equal(pkg.dependencies?.['express-http-proxy'], undefined);
  assert.equal(pkg.devDependencies?.['@types/compression'], undefined);

  // .gitignore protects dist/, .aistudio/, env files, and private key files
  assert.match(gitignore, /^dist\/$/m);
  assert.match(gitignore, /^\.aistudio\/$/m);
  assert.match(gitignore, /^\.env\*$/m);
  assert.match(gitignore, /^\*\.pem$/m);
  assert.match(gitignore, /^\*\.key$/m);

  // Server hardening: timing-safe OAuth state, Referer check, array/prototype-key guards
  assert.match(serverSrc, /crypto\.timingSafeEqual/);
  assert.match(serverSrc, /req\.get\('referer'\)/);
  assert.match(serverSrc, /Array\.isArray\(row\)/);
  assert.match(serverSrc, /forbiddenKeys/);

  // Client URL hardening
  assert.match(financeSrc, /isSafeGoogleOAuthUrl\(urlJson\.url\)/);
  assert.match(invoiceSrc, /isSafeImageUrl\(settings\?\.logoUrl\)/);
  assert.match(shellSrc, /isSafeImageUrl\(user\.photoURL\)/);
});

test('Cafe business category enables scoped warm crimson red theme across app, setup wizard, settings, and charts', async () => {
  const { BUSINESS_TYPE_OPTIONS, isCafeBusinessType, getBrandPalette } = await import('../src/lib/theme.ts');
  const root = process.cwd();
  const cssSrc = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const wizardSrc = fs.readFileSync(path.join(root, 'src/components/auth/SetupWizard.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(root, 'src/components/pages/SettingsAndSupportViews.tsx'), 'utf8');
  const dashSrc = fs.readFileSync(path.join(root, 'src/components/pages/DashboardView.tsx'), 'utf8');
  const financeSrc = fs.readFileSync(path.join(root, 'src/components/pages/FinanceViews.tsx'), 'utf8');

  // Business type options include explicit Cafe and existing Restaurant (Cafe / Restaurant)
  assert.ok(BUSINESS_TYPE_OPTIONS.some((o) => o.value === 'Cafe' && o.label === 'Cafe'));
  assert.ok(BUSINESS_TYPE_OPTIONS.some((o) => o.value === 'Restaurant' && /Cafe/.test(o.label)));

  // Cafe detection matches Cafe and Cafe / Restaurant case-insensitively and rejects others
  assert.equal(isCafeBusinessType('Cafe'), true);
  assert.equal(isCafeBusinessType(' cafe '), true);
  assert.equal(isCafeBusinessType('Restaurant'), true);
  assert.equal(isCafeBusinessType('Cafe / Restaurant'), true);
  assert.equal(isCafeBusinessType('Retail'), false);
  assert.equal(isCafeBusinessType('Wholesale'), false);
  assert.equal(isCafeBusinessType('Pharmacy'), false);
  assert.equal(isCafeBusinessType('Services'), false);
  assert.equal(isCafeBusinessType(''), false);
  assert.equal(isCafeBusinessType(undefined), false);

  // Palette uses warm crimson red (#DC2626 / #B91C1C) for Cafe with contrasting Expenses color (#475569)
  const cafePalette = getBrandPalette(true);
  const defaultPalette = getBrandPalette(false);
  assert.equal(cafePalette.primary, '#DC2626');
  assert.equal(cafePalette.primaryHover, '#B91C1C');
  assert.equal(cafePalette.tooltipBg, '#B91C1C');
  assert.notEqual(cafePalette.expenseLine, cafePalette.primary);
  assert.equal(cafePalette.expenseLine, '#475569');
  assert.equal(defaultPalette.primary, '#2563EB');
  assert.equal(defaultPalette.tooltipBg, '#1D4ED8');

  // Scoped CSS overrides only activate under html[data-theme="cafe"]
  assert.match(cssSrc, /html\[data-theme="cafe"\]\s*\{[\s\S]*--accent:\s*#dc2626;/);
  assert.match(cssSrc, /html\[data-theme="cafe"\]\s*\.bg-\\\[\\#2563EB\\\]/);
  assert.match(cssSrc, /html\[data-theme="cafe"\]\s*\.hover\\:bg-\\\[\\#1D4ED8\\\]:hover/);
  assert.match(cssSrc, /html\[data-theme="cafe"\]\s*\.business-summary-card/);

  // App syncs theme only for signed-in Cafe users (unless Blue Theme override is enabled) and resets on sign-out / unmount
  assert.match(appSrc, /applyBrandTheme\(Boolean\(user && isCafeThemeActive\(settings\?\.businessType, settings\?\.useBlueTheme\)\)\)/);
  assert.match(appSrc, /return \(\) => applyBrandTheme\(false\)/);

  // Setup Wizard renders BUSINESS_TYPE_OPTIONS and previews theme live on selection
  assert.match(wizardSrc, /BUSINESS_TYPE_OPTIONS\.map/);
  assert.match(wizardSrc, /applyBrandTheme\(isCafeThemeActive\(businessType, settings\?\.useBlueTheme\)\)/);

  // Settings uses select dropdown with BUSINESS_TYPE_OPTIONS and preserves legacy custom values
  assert.match(settingsSrc, /<select[\s\S]*id="settings-business-type"/);
  assert.match(settingsSrc, /BUSINESS_TYPE_OPTIONS\.map/);
  assert.match(settingsSrc, /!BUSINESS_TYPE_OPTIONS\.some/);

  // Dashboard and Reports charts use dynamic brand palette
  assert.match(dashSrc, /const palette = getBrandPalette\(isCafeTheme\)/);
  assert.match(dashSrc, /stroke=\{palette\.primary\}/);
  assert.match(dashSrc, /stroke=\{palette\.expenseLine\}/);
  assert.match(dashSrc, /backgroundColor: palette\.tooltipBg/);
  assert.match(financeSrc, /const palette = getBrandPalette\(isCafeTheme\)/);
  assert.match(financeSrc, /fill=\{palette\.primary\}/);
  assert.match(financeSrc, /fill=\{palette\.reportExpenseBar\}/);

  // BrandMark switches logo asset and shadow to crimson red strictly under html[data-theme="cafe"]
  assert.ok(fs.existsSync(path.join(root, 'src/assets/images/bilvuz_icon_red.png')));
  const brandMarkSrc = fs.readFileSync(path.join(root, 'src/components/BrandMark.tsx'), 'utf8');
  assert.match(brandMarkSrc, /bilvuz_icon_red\.png/);
  assert.match(brandMarkSrc, /brand-mark-blue/);
  assert.match(brandMarkSrc, /brand-mark-red/);
  assert.match(cssSrc, /html\[data-theme="cafe"\]\s*\.brand-mark-blue\s*\{\s*display:\s*none;\s*\}/);
  assert.match(cssSrc, /html\[data-theme="cafe"\]\s*\.brand-mark-red\s*\{\s*display:\s*block;\s*\}/);

  // Default invoice format: Thermal 80mm for Cafe / Restaurant, Standard A4 (or saved preference) for others
  const { getDefaultInvoiceTheme, resolveDefaultInvoiceTheme } = await import('../src/lib/theme.ts');
  assert.equal(getDefaultInvoiceTheme('Cafe'), 'thermal');
  assert.equal(getDefaultInvoiceTheme('Restaurant'), 'thermal');
  assert.equal(getDefaultInvoiceTheme('Retail'), 'standard');
  assert.equal(resolveDefaultInvoiceTheme('Cafe', 'standard'), 'thermal');
  assert.equal(resolveDefaultInvoiceTheme('Cafe / Restaurant', 'standard'), 'thermal');
  assert.equal(resolveDefaultInvoiceTheme('Retail', 'standard'), 'standard');
  assert.equal(resolveDefaultInvoiceTheme('Retail', 'thermal'), 'thermal');
  assert.equal(resolveDefaultInvoiceTheme('Retail', undefined), 'standard');

  const posSrc = fs.readFileSync(path.join(root, 'src/components/pages/PosView.tsx'), 'utf8');
  const invoicesSrc = fs.readFileSync(path.join(root, 'src/components/pages/InvoicesView.tsx'), 'utf8');
  assert.match(posSrc, /resolveDefaultInvoiceTheme\(settings\?\.businessType, settings\?\.invoiceTheme\)/);
  assert.match(invoicesSrc, /resolveDefaultInvoiceTheme\(settings\?\.businessType, settings\?\.invoiceTheme\)/);
  assert.match(wizardSrc, /invoiceTheme:\s*isCafeBusinessType\(businessType\)/);
  assert.match(settingsSrc, /invoiceTheme:\s*'thermal'\s*as\s*InvoiceTheme/);
});

test('Landing pages, index.html, and SEO/AEO/GEO builders enforce free-keyword focus, zero fake ratings, dynamic domains, and Cafe spotlight', async () => {
  const seo = await import('../src/lib/seo.ts');
  const root = process.cwd();
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const landingSrc = fs.readFileSync(path.join(root, 'src/components/pages/LandingView.tsx'), 'utf8');
  const aboutSrc = fs.readFileSync(path.join(root, 'src/components/pages/AboutView.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');

  // index.html omits fabricated ratings/reviews and hardcoded domains, uses name="twitter:..."
  assert.doesNotMatch(indexHtml, /AggregateRating/i);
  assert.doesNotMatch(indexHtml, /15,?240/);
  assert.doesNotMatch(indexHtml, /4\.9/);
  assert.doesNotMatch(indexHtml, /https:\/\/bilvuz\.app/i);
  assert.doesNotMatch(indexHtml, /https:\/\/billvuz\.app/i);
  assert.doesNotMatch(indexHtml, /\bBilvuz\b/);
  assert.match(indexHtml, /<meta\s+name="twitter:card"/);
  assert.match(indexHtml, /<meta\s+name="twitter:title"/);
  assert.match(indexHtml, /<meta\s+name="twitter:description"/);

  const titleMatch = indexHtml.match(/<title>([^<]+)<\/title>/);
  assert.ok(titleMatch, 'index.html must contain a <title>');
  assert.ok(titleMatch[1].length >= 30 && titleMatch[1].length <= 60, `Title length ${titleMatch[1].length} out of 30..60 range`);
  assert.match(titleMatch[1], /free/i);

  const descMatch = indexHtml.match(/<meta\s+name="description"\s+content="([^"]+)"/);
  assert.ok(descMatch, 'index.html must contain meta description');
  assert.ok(descMatch[1].length >= 120 && descMatch[1].length <= 160, `Description length ${descMatch[1].length} out of 120..160 range`);

  // PAGE_SEO_META stays within strict SEO length targets
  for (const page of ['landing', 'about', 'contact'] as const) {
    const meta = seo.PAGE_SEO_META[page];
    assert.ok(meta.title.length >= 30 && meta.title.length <= 60, `${page} title length ${meta.title.length} invalid`);
    assert.ok(meta.description.length >= 120 && meta.description.length <= 160, `${page} description length ${meta.description.length} invalid`);
  }

  // Structured data graph contains factual entities, free pricing, no AggregateRating
  const graph = seo.buildStructuredDataGraph('https://example.test', 'landing') as {
    '@context': string;
    '@graph': Array<Record<string, unknown>>;
  };
  assert.equal(graph['@context'], 'https://schema.org');
  const types = graph['@graph'].map((node) => node['@type']);
  for (const requiredType of ['Organization', 'WebSite', 'SoftwareApplication', 'BreadcrumbList', 'HowTo', 'FAQPage']) {
    assert.ok(types.includes(requiredType), `Missing JSON-LD @type: ${requiredType}`);
  }
  assert.ok(!types.includes('AggregateRating'));
  const serializedGraph = JSON.stringify(graph);
  assert.doesNotMatch(serializedGraph, /AggregateRating|15240|4\.9/);
  const softwareNode = graph['@graph'].find((n) => n['@type'] === 'SoftwareApplication') as {
    isAccessibleForFree?: boolean;
    offers?: { price?: string };
  };
  assert.equal(softwareNode.isAccessibleForFree, true);
  assert.equal(softwareNode.offers?.price, '0');

  // Dynamic robots.txt, sitemap.xml, llms.txt, llms-full.txt builders respect caller origin
  const origin = 'https://billing.example.org';
  const robots = seo.buildRobotsTxt(origin);
  assert.match(robots, /User-agent:\s*OAI-SearchBot/);
  assert.match(robots, /User-agent:\s*PerplexityBot/);
  assert.match(robots, /User-agent:\s*ClaudeBot/);
  assert.match(robots, /Sitemap:\s*https:\/\/billing\.example\.org\/sitemap\.xml/);

  const sitemap = seo.buildSitemapXml(origin);
  assert.match(sitemap, /<urlset/);
  assert.match(sitemap, /https:\/\/billing\.example\.org\//);
  assert.match(sitemap, /https:\/\/billing\.example\.org\/about/);
  assert.match(sitemap, /https:\/\/billing\.example\.org\/contact/);

  const llms = seo.buildLlmsTxt(origin);
  assert.match(llms, /^# Billvuz/m);
  assert.match(llms, /support@billvuz\.app/);
  assert.doesNotMatch(llms, /AI Assistant|Coming Soon/i);
  assert.match(llms, /https:\/\/billing\.example\.org\/llms-full\.txt/);

  const llmsFull = seo.buildLlmsFullTxt(origin);
  assert.match(llmsFull, /Manual Books/i);
  assert.match(llmsFull, /Frequently Asked Questions/i);
  assert.doesNotMatch(llmsFull, /AI Assistant|Coming Soon/i);

  // LandingView includes Cafe red-theme spotlight, semantic comparison table, and shared SEO constants
  assert.match(landingSrc, /id="cafe-spotlight"/);
  assert.match(landingSrc, /bilvuzIconRedUrl/);
  assert.match(landingSrc, /COMPARISON_ROWS/);
  assert.match(landingSrc, /HOW_TO_STEPS/);
  assert.match(landingSrc, /LANDING_FAQS/);
  assert.match(landingSrc, /<table/);

  // App syncs document SEO on public views; AboutView no longer claims AI assistant is live
  assert.match(appSrc, /syncDocumentSeo\(publicScreen\)/);
  assert.doesNotMatch(aboutSrc, /on-demand AI assistant/i);

  // server.ts registers dynamic SEO endpoints
  assert.match(serverSrc, /app\.get\("\/robots\.txt"/);
  assert.match(serverSrc, /app\.get\("\/sitemap\.xml"/);
  assert.match(serverSrc, /app\.get\("\/llms\.txt"/);
  assert.match(serverSrc, /app\.get\("\/llms-full\.txt"/);
});

test('Live server responds dynamically on /robots.txt, /sitemap.xml, /llms.txt, and /llms-full.txt', async () => {
  const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
  const [robotsRes, sitemapRes, llmsRes, llmsFullRes] = await Promise.all([
    fetch(`${baseUrl}/robots.txt`),
    fetch(`${baseUrl}/sitemap.xml`),
    fetch(`${baseUrl}/llms.txt`),
    fetch(`${baseUrl}/llms-full.txt`),
  ]);

  assert.equal(robotsRes.status, 200);
  assert.match(robotsRes.headers.get('content-type') || '', /text\/plain/i);
  const robotsBody = await robotsRes.text();
  assert.match(robotsBody, /OAI-SearchBot/);
  assert.match(robotsBody, /PerplexityBot/);
  assert.match(robotsBody, /ClaudeBot/);
  assert.match(robotsBody, /Sitemap:\s*http:\/\/127\.0\.0\.1:3000\/sitemap\.xml|Sitemap:\s*https?:\/\//);

  assert.equal(sitemapRes.status, 200);
  assert.match(sitemapRes.headers.get('content-type') || '', /application\/xml|text\/xml/i);
  const sitemapBody = await sitemapRes.text();
  assert.match(sitemapBody, /<urlset/);
  assert.match(sitemapBody, /\/about/);
  assert.match(sitemapBody, /\/contact/);

  assert.equal(llmsRes.status, 200);
  assert.match(llmsRes.headers.get('content-type') || '', /text\/plain/i);
  const llmsBody = await llmsRes.text();
  assert.match(llmsBody, /# Billvuz/);
  assert.match(llmsBody, /support@billvuz\.app/);
  assert.doesNotMatch(llmsBody, /AI Assistant|Coming Soon/i);
  assert.match(llmsBody, /llms-full\.txt/);

  assert.equal(llmsFullRes.status, 200);
  assert.match(llmsFullRes.headers.get('content-type') || '', /text\/plain/i);
  const llmsFullBody = await llmsFullRes.text();
  assert.match(llmsFullBody, /Manual Books/i);
  assert.match(llmsFullBody, /Frequently Asked Questions/i);
  assert.doesNotMatch(llmsFullBody, /AI Assistant|Coming Soon/i);
});

test('Cancel and refund bills require no permission or PIN, support partial/full refunds with default-on restocking, and update net revenue/tax accurately', async () => {
  const {
    canCancelSale,
    canRefundSale,
    getNetSaleTotal,
    getNetSaleTax,
    getRefundableAmount,
  } = await import('../src/lib/billPermissions.ts');
  const { computeProfitRollup } = await import('../src/lib/auditHelpers.ts');

  const root = process.cwd();
  const workspaceSrc = fs.readFileSync(path.join(root, 'src/context/WorkspaceContext.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(root, 'src/components/pages/SettingsAndSupportViews.tsx'), 'utf8');
  const invoicesSrc = fs.readFileSync(path.join(root, 'src/components/pages/InvoicesView.tsx'), 'utf8');
  const uiSrc = fs.readFileSync(path.join(root, 'src/components/ui/WorkspaceUI.tsx'), 'utf8');
  const dashSrc = fs.readFileSync(path.join(root, 'src/components/pages/DashboardView.tsx'), 'utf8');
  const financeSrc = fs.readFileSync(path.join(root, 'src/components/pages/FinanceViews.tsx'), 'utf8');
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const blueprintSrc = fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8');

  // WorkspaceContext removes all permission, toggle, authorizer, and PIN gates from cancelOrRefundSale
  assert.doesNotMatch(workspaceSrc, /permissionConfirmed/);
  assert.doesNotMatch(workspaceSrc, /verifyManagerPin/);
  assert.doesNotMatch(workspaceSrc, /Bill cancellation is disabled/);
  assert.doesNotMatch(workspaceSrc, /Bill refunds are disabled/);
  assert.doesNotMatch(workspaceSrc, /Invalid Manager Approval PIN/);
  assert.doesNotMatch(workspaceSrc, /Please provide a reason for this action/);
  assert.match(workspaceSrc, /const shouldAttemptRestock = payload\.restockItems !== false;/);

  // Settings removes Billing Permissions section and Manager PIN controls completely
  assert.doesNotMatch(settingsSrc, /Bill Cancel &amp; Refund Permissions/);
  assert.doesNotMatch(settingsSrc, /Manager Approval PIN/);
  assert.doesNotMatch(settingsSrc, /requireBillActionPin/);
  assert.doesNotMatch(settingsSrc, /handleSavePin/);

  // InvoicesView uses streamlined Cancel & Refund modal with optional reason and default-on restock toggle
  assert.match(invoicesSrc, /cancelOrRefundSale\(/);
  assert.doesNotMatch(invoicesSrc, /handleStatusChange\(cancelTarget,\s*'cancelled'\)/);
  assert.match(invoicesSrc, /Full Refund/);
  assert.match(invoicesSrc, /Partial Refund/);
  assert.match(invoicesSrc, /Reason \(optional\)/);
  assert.match(invoicesSrc, /Restore product stock/);
  assert.match(invoicesSrc, /setRestockItems\(!isSaleFullyReturned\(sale\)\)/);
  assert.match(invoicesSrc, /'partial_refund',\s*'refunded',\s*'cancelled'/);
  assert.match(invoicesSrc, /canRefundSale\(s\)/);
  assert.match(invoicesSrc, /canCancelSale\(s\)/);

  // StatusBadge maps partial_refund and refunded distinctly
  assert.match(uiSrc, /'partial_refund'/);
  assert.match(uiSrc, /'refunded'/);

  // Eligibility and net revenue / tax math
  assert.equal(canCancelSale({ paymentStatus: 'paid', total: 500, refundedAmount: 0 }), true);
  assert.equal(canCancelSale({ paymentStatus: 'partial_refund', total: 500, refundedAmount: 100 }), false);
  assert.equal(canCancelSale({ paymentStatus: 'cancelled', total: 500, refundedAmount: 0 }), false);
  assert.equal(canRefundSale({ paymentStatus: 'paid', total: 500, refundedAmount: 0 }), true);
  assert.equal(canRefundSale({ paymentStatus: 'partial_refund', total: 500, refundedAmount: 200 }), true);
  assert.equal(canRefundSale({ paymentStatus: 'refunded', total: 500, refundedAmount: 500 }), false);
  assert.equal(canRefundSale({ paymentStatus: 'pending', total: 500, refundedAmount: 0 }), false);
  assert.equal(getRefundableAmount({ paymentStatus: 'partial_refund', total: 500, refundedAmount: 175 }), 325);
  assert.equal(getNetSaleTotal({ paymentStatus: 'partial_refund', total: 1180, refundedAmount: 590 }), 590);
  assert.equal(getNetSaleTax({ paymentStatus: 'partial_refund', total: 1180, taxAmount: 180, refundedAmount: 590 }), 90);
  assert.equal(getNetSaleTotal({ paymentStatus: 'refunded', total: 1180, refundedAmount: 1180 }), 0);
  assert.equal(getNetSaleTax({ paymentStatus: 'refunded', total: 1180, taxAmount: 180, refundedAmount: 1180 }), 0);
  assert.equal(getNetSaleTotal({ paymentStatus: 'cancelled', total: 1180 }), 0);

  const rollup = computeProfitRollup(
    [
      { paymentStatus: 'paid', total: 1000 },
      { paymentStatus: 'partial_refund', total: 500, refundedAmount: 200 },
      { paymentStatus: 'refunded', total: 400, refundedAmount: 400 },
      { paymentStatus: 'cancelled', total: 300 },
    ],
    [{ amount: 150 }],
    [{ status: 'paid', amount: 50 }]
  );
  assert.equal(rollup.totalRevenue, 1300);
  assert.equal(rollup.totalExpenses, 200);
  assert.equal(rollup.totalProfit, 1100);

  // Dashboard and Reports consistently use net sale helpers
  assert.match(dashSrc, /isInactiveSaleStatus\(s\.paymentStatus\)/);
  assert.match(dashSrc, /getNetSaleTotal\(s\)/);
  assert.match(financeSrc, /isInactiveSaleStatus\(s\.paymentStatus\)/);
  assert.match(financeSrc, /getNetSaleTotal\(s\)/);
  assert.match(financeSrc, /getNetSaleTax\(s\)/);

  // Firestore rules & blueprint accept optional/empty reason on BillActionLog while preserving finalized lock
  assert.match(rulesSrc, /isOptString\(data, 'reason', 200\)/);
  assert.match(rulesSrc, /existing\(\)\.paymentStatus != 'cancelled'/);
  assert.match(rulesSrc, /existing\(\)\.paymentStatus != 'refunded'/);
  const blueprint = JSON.parse(blueprintSrc) as { entities: { BillActionLog: { required: string[] } } };
  assert.ok(!blueprint.entities.BillActionLog.required.includes('reason'));
});

test('LandingView hero dashboard includes interactive Retail and Cafe / Restaurant demo switch and Cash Flow chart', () => {
  const landingSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/pages/LandingView.tsx'), 'utf8');

  // Mode tabs on #product-preview
  assert.match(landingSrc, /aria-label="Hero dashboard mode"/);
  assert.match(landingSrc, /Retail \(Blue · A4\)/);
  assert.match(landingSrc, /Cafe \/ Restaurant \(Red · 80mm\)/);
  assert.match(landingSrc, /setHeroMode\('retail'\)/);
  assert.match(landingSrc, /setHeroMode\('cafe'\)/);

  // Red logo, cafe metrics & 80mm thermal focus
  assert.match(landingSrc, /isCafeHero \? \([\s\S]*bilvuzIconRedUrl/);
  assert.match(landingSrc, /Store Overview/);
  assert.match(landingSrc, /Cafe Overview/);
  assert.match(landingSrc, /Open Tables/);
  assert.match(landingSrc, /80mm · 48 bills/);
  assert.match(landingSrc, /Start Cafe Mode Free/);

  // Interactive Revenue/Expenses toggle and clickable 12-month bars + live CTAs
  assert.match(landingSrc, /setHeroCashFlowMode\('revenue'\)/);
  assert.match(landingSrc, /setHeroCashFlowMode\('expenses'\)/);
  assert.match(landingSrc, /setSelectedHeroMonth\(idx\)/);
  assert.match(landingSrc, /bg-\[#475569\]/);
  assert.match(landingSrc, /onClick=\{onGetStarted\}/);
});

test('StandardInvoice and ThermalInvoice render formatted statuses, refund deductions, net retained total, and audit details', () => {
  const settings = {
    businessName: 'Malabar Roasters',
    businessType: 'Cafe / Restaurant',
    currency: '₹',
    enableGst: true,
    taxRate: 18,
  };
  const partialSale = {
    id: 'sale-pr-1',
    invoiceNumber: 'INV-PR-101',
    clientName: 'Riya Thomas',
    items: [{ productId: 'p1', name: 'Pour Over Coffee', sku: 'CAF-1', price: 1000, quantity: 1, unit: 'cup' }],
    subtotal: 1000,
    taxAmount: 180,
    discount: 0,
    total: 1180,
    refundedAmount: 590,
    refundMethod: 'upi',
    refundReason: 'Wrong size served',
    restocked: true,
    paymentMethod: 'upi',
    paymentStatus: 'partial_refund',
    createdAt: new Date(2026, 11, 20, 14, 30),
  };

  const a4Html = renderToStaticMarkup(
    React.createElement(StandardInvoice, { sale: partialSale, settings, clients: [] })
  );
  assert.match(a4Html, /Original Total/);
  assert.match(a4Html, /Refunded/);
  assert.match(a4Html, /-₹590/);
  assert.match(a4Html, /Net Retained Total/);
  assert.match(a4Html, /Partial Refund/);
  assert.doesNotMatch(a4Html, />partial_refund</);
  assert.match(a4Html, /Refund Via/);
  assert.match(a4Html, /Wrong size served/);
  assert.match(a4Html, /Stock Restored/);

  const thermalHtml = renderToStaticMarkup(
    React.createElement(ThermalInvoice, { sale: partialSale, settings, clients: [] })
  );
  assert.match(thermalHtml, /GROSS TOTAL:/);
  assert.match(thermalHtml, /Refunded:/);
  assert.match(thermalHtml, /NET TOTAL:/);
  assert.match(thermalHtml, /PARTIAL REFUND/);
  assert.doesNotMatch(thermalHtml, /PARTIAL_REFUND/);
  assert.match(thermalHtml, /Stock Restored: YES/);
  assert.match(thermalHtml, /Reason: Wrong size served/);

  const cancelledHtml = renderToStaticMarkup(
    React.createElement(StandardInvoice, {
      sale: {
        ...partialSale,
        paymentStatus: 'cancelled',
        refundedAmount: 0,
        cancelReason: 'Customer walked out',
      },
      settings,
      clients: [],
    })
  );
  assert.match(cancelledHtml, /Cancellation Reason:/);
  assert.match(cancelledHtml, /Customer walked out/);
  assert.match(cancelledHtml, /Net Retained Total/);
  assert.match(cancelledHtml, /₹0/);
});

test('deep audit: account suspension, Firestore partial_refund locks, GST ledger/export parity, Inventory drafts, AppShell alerts, and modal Escape handling', () => {
  const root = process.cwd();
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const workspaceSrc = fs.readFileSync(path.join(root, 'src/context/WorkspaceContext.tsx'), 'utf8');
  const financeSrc = fs.readFileSync(path.join(root, 'src/components/pages/FinanceViews.tsx'), 'utf8');
  const dashSrc = fs.readFileSync(path.join(root, 'src/components/pages/DashboardView.tsx'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(root, 'src/components/shell/AppShell.tsx'), 'utf8');
  const lowStockSrc = fs.readFileSync(path.join(root, 'src/components/LowStockAlert.tsx'), 'utf8');
  const invSrc = fs.readFileSync(path.join(root, 'src/components/pages/InventoryView.tsx'), 'utf8');
  const purchasesSrc = fs.readFileSync(path.join(root, 'src/components/pages/PurchasesView.tsx'), 'utf8');
  const uiSrc = fs.readFileSync(path.join(root, 'src/components/ui/WorkspaceUI.tsx'), 'utf8');

  // Suspension enforcement across Firestore rules, AppShell router, and WorkspaceContext
  assert.match(rulesSrc, /function isNotSuspendedWorkspace\(workspaceId\)/);
  assert.match(rulesSrc, /existing\(\)\.isSuspended != true/);
  assert.match(rulesSrc, /&& isNotSuspendedWorkspace\(workspaceId\)/);
  assert.match(appSrc, /function SuspendedAccountScreen/);
  assert.match(appSrc, /Account Suspended/);
  assert.match(appSrc, /isSuspendedAccount/);
  assert.match(workspaceSrc, /This account is currently suspended and cannot save changes\./);

  // Firestore rules & updateSale lock partial_refund financials and bound refund amounts
  assert.match(rulesSrc, /existing\(\)\.paymentStatus != 'partial_refund'/);
  assert.match(rulesSrc, /incoming\(\)\.refundedAmount >= existing\(\)\.total - 0\.001/);
  assert.match(rulesSrc, /incoming\(\)\.refundedAmount < existing\(\)\.total/);
  assert.match(workspaceSrc, /getDoc\(ref\)/);
  assert.match(workspaceSrc, /existingSale\.paymentStatus === 'partial_refund'/);

  // FinanceViews GST Tax Ledger (mobile cards & desktop table), CSV export, and Google Sheets export align net taxable subtotal & GST
  const netTaxableMatches = financeSrc.match(/calculateInvoiceTaxableValue\(\{\s*total:\s*netTotal,\s*taxAmount:\s*netTax/g) || [];
  assert.equal(netTaxableMatches.length, 4);
  assert.match(financeSrc, /Refunded:\s*getRefundedAmount\(s\)/);
  assert.match(financeSrc, /-\{formatCurrency\(refunded,\s*currency\)\} refunded/);

  // DashboardView recent invoices & modal show net total + refund badge
  assert.match(dashSrc, /formatCurrency\(getNetSaleTotal\(sale\),\s*currency\)/);
  assert.match(dashSrc, /Net Retained Total/);

  // AppShell & LowStockAlert ignore untracked service items and AppShell renders net sale total
  assert.match(shellSrc, /p\.trackStock !== false && Number\(p\.stockQuantity\) <= Number\(p\.minStockLevel \?\? 5\)/);
  assert.match(shellSrc, /formatCurrency\(getNetSaleTotal\(s\),\s*currency\)/);
  assert.match(lowStockSrc, /p\.trackStock !== false && Number\(p\.stockQuantity\)/);

  // InventoryView uses effective optimistic stockDrafts across filters, grid, and desktop table
  const effMatches = invSrc.match(/const effectiveStock = stockDrafts\[p\.id\] \?\? p\.stockQuantity;/g) || [];
  assert.ok(effMatches.length >= 4);

  // PurchasesView keeps cancel confirm dialog open when cancelPurchase fails & WorkspaceUI modals close on Escape
  assert.match(purchasesSrc, /const ok = await handleCancel\(cancelTarget\);\s*if \(ok\) setCancelTarget\(null\);/);
  assert.match(uiSrc, /if \(e\.key === 'Escape'\)/);
});

test('public landing, navigation drawer, About, Contact, Legal, and Auth views enforce mobile UI responsiveness and zero-overflow contracts', () => {
  const root = process.cwd();
  const layoutSrc = fs.readFileSync(path.join(root, 'src/components/pages/PublicSiteLayout.tsx'), 'utf8');
  const landingSrc = fs.readFileSync(path.join(root, 'src/components/pages/LandingView.tsx'), 'utf8');
  const aboutSrc = fs.readFileSync(path.join(root, 'src/components/pages/AboutView.tsx'), 'utf8');
  const contactSrc = fs.readFileSync(path.join(root, 'src/components/pages/ContactView.tsx'), 'utf8');
  const legalSrc = fs.readFileSync(path.join(root, 'src/components/LegalPages.tsx'), 'utf8');
  const authSrc = fs.readFileSync(path.join(root, 'src/components/auth/AuthView.tsx'), 'utf8');

  // PublicSiteLayout: scroll-bounded mobile drawer & comfortable footer tap targets
  assert.match(layoutSrc, /max-h-\[calc\(100dvh-5\.5rem\)\] overflow-y-auto overscroll-contain/);
  assert.match(layoutSrc, /min-h-\[40px\] sm:min-h-\[30px\]/);

  // LandingView: wrapping Retail/Cafe tablists, clamped mobile bar tooltips, scroll-mt-24 anchor clearance, stacked comparison cards + desktop table
  assert.equal((landingSrc.match(/rounded-\[20px\] sm:rounded-full/g) || []).length, 2);
  assert.match(landingSrc, /idx === 1\s*\?\s*'left-0 sm:left-1\/2 sm:-translate-x-1\/2'/);
  assert.match(landingSrc, /idx === 10\s*\?\s*'right-0 sm:right-auto sm:left-1\/2 sm:-translate-x-1\/2'/);
  assert.match(landingSrc, /id="features" className="scroll-mt-24/);
  assert.match(landingSrc, /id="cafe-spotlight" className="scroll-mt-24/);
  assert.match(landingSrc, /id="compare" className="scroll-mt-24/);
  assert.match(landingSrc, /id="how-it-works" className="scroll-mt-24/);
  assert.match(landingSrc, /id="free-forever" className="scroll-mt-24/);
  assert.match(landingSrc, /id="faq" className="scroll-mt-24/);
  assert.match(landingSrc, /md:hidden divide-y divide-\[#EEF2F6\]/);
  assert.match(landingSrc, /hidden md:block overflow-x-auto/);
  assert.match(landingSrc, /text-balance/);

  // AboutView, ContactView, LegalPages, AuthView: responsive wrapping, vertical stacking, touch heights, and centered input icons
  assert.match(aboutSrc, /text-balance/);
  assert.match(aboutSrc, /flex-wrap items-center justify-between gap-x-4 gap-y-1/);
  assert.match(contactSrc, /flex-col sm:flex-row sm:items-center justify-between gap-0\.5 sm:gap-4/);
  assert.match(contactSrc, /flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2/);
  assert.match(legalSrc, /rounded-\[20px\] sm:rounded-full/);
  assert.match(authSrc, /top-1\/2 -translate-y-1\/2 text-\[#94A3B8\] pointer-events-none/);
  assert.match(authSrc, /h-11 md:h-10/);
});

test('deep backend audit: proxy origin resolution, Sheets OAuth/disconnect, Firestore sync banner, rules exclusivity, and enum guards', async () => {
  const { resolveSafePopupOrigin } = await import('../src/lib/auditHelpers.ts');
  const validation = await import('../src/lib/validation.ts');

  // resolveSafePopupOrigin normalizes proxy protocol values (including trailing colon & multi-value lists)
  assert.equal(
    resolveSafePopupOrigin('', 'app.billvuz.test', 'localhost:3000', 'https:, http'),
    'https://app.billvuz.test'
  );
  assert.equal(
    resolveSafePopupOrigin('', '', 'localhost:3000', 'http:'),
    'http://localhost:3000'
  );
  assert.equal(
    resolveSafePopupOrigin('', '', 'localhost:3000', 'https:'),
    'https://localhost:3000'
  );
  assert.equal(
    resolveSafePopupOrigin('https://custom.example.com/path', 'evil.example.com', 'localhost:3000', 'http'),
    'https://custom.example.com'
  );
  assert.equal(
    resolveSafePopupOrigin('', 'bad host/with spaces', 'bad host', 'https'),
    ''
  );

  // Enum allowlists match Firestore rule sets
  assert.deepEqual(validation.ALLOWED_PAYMENT_METHODS, ['cash', 'card', 'upi', 'bank', 'credit']);
  assert.deepEqual(validation.ALLOWED_PAYMENT_STATUSES, [
    'paid',
    'pending',
    'partial',
    'partial_refund',
    'refunded',
    'cancelled',
  ]);
  assert.deepEqual(validation.ALLOWED_PURCHASE_STATUSES, ['ordered', 'received', 'cancelled']);

  const root = process.cwd();
  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
  const firebaseSrc = fs.readFileSync(path.join(root, 'src/lib/firebase.ts'), 'utf8');
  const wsSrc = fs.readFileSync(path.join(root, 'src/context/WorkspaceContext.tsx'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(root, 'src/components/shell/AppShell.tsx'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminPortal.tsx'), 'utf8');
  const financeSrc = fs.readFileSync(path.join(root, 'src/components/pages/FinanceViews.tsx'), 'utf8');
  const usersSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminUsersView.tsx'), 'utf8');
  const inspectorSrc = fs.readFileSync(path.join(root, 'src/components/admin/AdminWorkspaceInspector.tsx'), 'utf8');
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

  // Express OAuth & Sheets hardening
  assert.match(serverSrc, /function resolveForwardedProto\(/);
  assert.match(serverSrc, /const isValidGoogleTokens = \(value: unknown\)/);
  assert.match(serverSrc, /apiRouter\.post\("\/auth\/google\/disconnect"/);
  assert.match(serverSrc, /if \(!req\.body \|\| typeof req\.body !== 'object' \|\| Array\.isArray\(req\.body\)\)/);
  assert.match(serverSrc, /auth\.on\('tokens'/);
  assert.match(serverSrc, /if \(path\.extname\(req\.path\)\) \{\s*return res\.status\(404\)\.end\(\);\s*\}/);
  assert.match(financeSrc, /GOOGLE_AUTH_ERROR/);
  assert.match(financeSrc, /handleDisconnectGoogleSheets/);
  assert.match(financeSrc, /Disconnect Sheets/);

  // Firestore connectivity error mapping + live sync monitoring + Reconnecting/Offline banners
  assert.match(firebaseSrc, /not-found/);
  assert.match(firebaseSrc, /failed-precondition/);
  assert.match(firebaseSrc, /deadline-exceeded/);
  assert.match(firebaseSrc, /didn'\?t respond within \\d\+ seconds/);
  assert.match(wsSrc, /!snap\.metadata\.fromCache/);
  assert.doesNotMatch(wsSrc, /onSnapshotsInSync/);
  assert.match(wsSrc, /orderBy\(orderField, 'desc'\)/);
  assert.match(wsSrc, /retrySync/);
  assert.match(wsSrc, /syncStatus/);
  assert.match(wsSrc, /serverAliveSeqRef/);
  assert.doesNotMatch(wsSrc, /watchdogTimer/);
  assert.doesNotMatch(shellSrc, /Reconnecting to sync server\.\.\. Live updates will resume automatically\./);
  assert.match(shellSrc, /effectiveSyncStatus === 'offline'/);
  assert.match(shellSrc, /onRetrySync/);
  assert.doesNotMatch(portalSrc, /Reconnecting to sync server\.\.\. Admin updates will resume automatically\./);
  assert.match(portalSrc, /effectiveSyncStatus === 'offline'/);
  assert.match(portalSrc, /onRetrySync/);

  // Sync integrity: doc ID guards, enum guards, rawTotal full refund equality, duplicate user check, generalized admin demotion
  assert.ok((wsSrc.match(/isValidDocId\(/g) || []).length >= 20);
  assert.match(wsSrc, /\(ALLOWED_PAYMENT_METHODS as readonly string\[\]\)\.includes/);
  assert.match(wsSrc, /\(ALLOWED_PAYMENT_STATUSES as readonly string\[\]\)\.includes/);
  assert.match(wsSrc, /\(ALLOWED_PURCHASE_STATUSES as readonly string\[\]\)\.includes/);
  assert.match(wsSrc, /nextRefundedTotal =[\s\S]*?rawTotal/);
  assert.match(usersSrc, /An account with this email already exists in the directory\./);
  assert.match(inspectorSrc, /if \(hasLiveProfileDoc\)/);
  assert.match(portalSrc, /!isPrimaryAdminEmailAddress\(data\.email\) && data\.role === 'admin'/);

  // Firestore rules harden userProfiles admin create & role assignment exclusivity
  const userProfilesSlice = rulesSrc.slice(
    rulesSrc.indexOf('match /userProfiles/{userId}'),
    rulesSrc.indexOf('match /bugReports/{reportId}')
  );
  assert.match(
    userProfilesSlice,
    /isAdmin\(\)\s*&& incoming\(\)\.createdAt == request\.time\s*&& \(incoming\(\)\.role == 'user' \|\| incoming\(\)\.email\.lower\(\) == 'ashwindevv26@gmail\.com'\)/
  );
  assert.match(
    userProfilesSlice,
    /isAdmin\(\)\s*&& \(incoming\(\)\.role == 'user' \|\| incoming\(\)\.email\.lower\(\) == 'ashwindevv26@gmail\.com'\)/
  );
});

test('deriveEffectiveTaxRate calculates historical tax labels accurately for inclusive, exclusive, and edge-case invoices', () => {
  // Exclusive 18% GST
  assert.equal(deriveEffectiveTaxRate({ taxAmount: 18, total: 118 }), 18);
  // Inclusive 18% GST
  assert.equal(deriveEffectiveTaxRate({ taxAmount: 15.25, total: 100 }), 18);
  // Exclusive 5% GST with decimal total
  assert.equal(deriveEffectiveTaxRate({ taxAmount: 19.98, total: 419.48 }), 5);
  // Fractional 2.5% and 12.5% GST preserved
  assert.equal(deriveEffectiveTaxRate({ taxAmount: 2.5, total: 102.5 }), 2.5);
  assert.equal(deriveEffectiveTaxRate({ taxAmount: 12.5, total: 112.5 }), 12.5);
  // Zero / corrupt / indeterminate values return 0
  assert.equal(deriveEffectiveTaxRate({ taxAmount: 0, total: 100 }), 0);
  assert.equal(deriveEffectiveTaxRate({ taxAmount: 50, total: 50 }), 0);
  assert.equal(deriveEffectiveTaxRate({ taxAmount: 120, total: 100 }), 0);
  assert.equal(deriveEffectiveTaxRate({ taxAmount: Number.NaN, total: 100 }), 0);
});

test('StandardInvoice and ThermalInvoice preserve historical GST rate label when Settings rate changes', () => {
  const historicalSale = {
    id: 'sale_hist_1',
    invoiceNumber: 'INV-HIST-1',
    clientName: 'Walk-in Customer',
    items: [{ productId: 'p1', name: 'Widget', qty: 1, quantity: 1, price: 100, unit: 'pcs' }],
    subtotal: 100,
    discount: 0,
    taxAmount: 18,
    total: 118,
    paymentMethod: 'cash',
    paymentStatus: 'paid',
    createdAt: new Date('2026-01-10T10:00:00Z'),
  };
  const updatedSettings = {
    businessName: 'Test Mart',
    currency: '₹',
    enableGst: true,
    taxRate: 5, // Changed later in Settings!
  };

  const standardHtml = renderToStaticMarkup(
    React.createElement(StandardInvoice, { sale: historicalSale, settings: updatedSettings, clients: [] })
  );
  const thermalHtml = renderToStaticMarkup(
    React.createElement(ThermalInvoice, { sale: historicalSale, settings: updatedSettings, clients: [] })
  );

  assert.match(standardHtml, /GST \(18%\)/);
  assert.doesNotMatch(standardHtml, /GST \(5%\)/);
  assert.match(thermalHtml, /GST \(18%\)/);
  assert.doesNotMatch(thermalHtml, /GST \(5%\)/);
});

test('deep audit fixes remove dead crypto key, align list rules, hydrate SetupWizard, and harden admin mutations', () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

  // Unused crypto helper with hardcoded fallback secret removed
  assert.equal(fs.existsSync(path.join(process.cwd(), 'src/utils/crypto.ts')), false);

  // savePurchase rethrows plain validation errors consistently
  const wsSrc = read('src/context/WorkspaceContext.tsx');
  const savePurchaseSlice = wsSrc.slice(
    wsSrc.indexOf('const savePurchase = useCallback'),
    wsSrc.indexOf('const receivePurchase = useCallback')
  );
  assert.match(savePurchaseSlice, /if \(error instanceof Error && !\('code' in error\)\) throw error;/);

  // All tenant-scoped workspace subcollection list rules use isValidId(workspaceId) && isWorkspaceOwner(workspaceId)
  const rulesSrc = read('firestore.rules');
  const wsRulesSlice = rulesSrc.slice(rulesSrc.indexOf('match /workspaces/{workspaceId}'));
  assert.doesNotMatch(wsRulesSlice, /resource\.data\.ownerId == request\.auth\.uid/);
  assert.match(
    wsRulesSlice,
    /match \/settings\/\{settingId\}[\s\S]*?allow list: if isValidId\(workspaceId\) && \(isWorkspaceOwner\(workspaceId\) \|\| isAdmin\(\)\);/
  );
  assert.ok(
    (wsRulesSlice.match(/allow list: if isValidId\(workspaceId\) && isWorkspaceOwner\(workspaceId\);/g) || []).length === 12
  );

  // SetupWizard hydrates all boolean toggles and marks them dirty
  const setupSrc = read('src/components/auth/SetupWizard.tsx');
  assert.match(setupSrc, /!dirty\.has\('enableGst'\)/);
  assert.match(setupSrc, /!dirty\.has\('enableSuppliers'\)/);
  assert.match(setupSrc, /!dirty\.has\('enableWarehouse'\)/);
  assert.match(setupSrc, /!dirty\.has\('enableBranch'\)/);
  assert.match(setupSrc, /markDirty\('enableGst'\)/);

  // Admin lookup uses strict isValidDocId validation
  const lookupSrc = read('src/lib/adminUserLookup.ts');
  assert.match(lookupSrc, /if \(isValidDocId\(trimmed\)\)/);

  // Admin mutation double-submit ref guards + Firestore duplicate-email check + normalized email
  const adminUsersSrc = read('src/components/admin/AdminUsersView.tsx');
  assert.match(adminUsersSrc, /savingRef\.current/);
  assert.match(adminUsersSrc, /bulkBusyRef\.current/);
  assert.match(adminUsersSrc, /where\('email', 'in', emailCandidates\)/);
  assert.match(adminUsersSrc, /const cleanEmail = rawCleanEmail\.toLowerCase\(\);/);

  const adminInspectorSrc = read('src/components/admin/AdminWorkspaceInspector.tsx');
  assert.match(adminInspectorSrc, /savingRef\.current/);
  assert.match(adminInspectorSrc, /setHasLiveProfileDoc\(exists\)/);

  const adminSupportSrc = read('src/components/admin/AdminSupportAndGovernanceViews.tsx');
  assert.match(adminSupportSrc, /busyRef\.current/);
});

test('admin pages and admin dashboard display merchant profit metrics and columns', () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

  const sampleUsers = [
    {
      id: 'usr_1',
      ownerId: 'usr_1',
      email: 'merchant@example.com',
      displayName: 'Aarav Store',
      businessName: 'Aarav Mart',
      currency: '₹',
      totalRevenue: 150000,
      totalExpenses: 40000,
      totalProfit: 110000,
      role: 'user' as const,
      isSuspended: false,
      createdAt: new Date('2026-06-01T10:00:00Z'),
      updatedAt: new Date('2026-06-02T10:00:00Z'),
    },
  ];

  const overviewHtml = renderToStaticMarkup(
    React.createElement(AdminOverviewView, {
      users: sampleUsers,
      reports: [],
      auditLogs: [],
      onNavigateTab: () => {},
      onInspectUser: () => {},
    })
  );
  assert.match(overviewHtml, /Merchant Profit/);
  assert.match(overviewHtml, /Profit Synced Accounts/);
  assert.match(overviewHtml, /1,10,000|110,000/);
  assert.match(overviewHtml, /Total Accounts/);
  assert.match(overviewHtml, /Support Tickets/);
  assert.match(overviewHtml, /Audit Entries/);

  const analyticsHtml = renderToStaticMarkup(
    React.createElement(AdminAnalyticsView, {
      users: sampleUsers,
      reports: [],
    })
  );
  assert.match(analyticsHtml, /Merchant Net Profit/);
  assert.match(analyticsHtml, /merchant profit rollups/);
  assert.match(analyticsHtml, /1,10,000|110,000/);
  assert.match(analyticsHtml, /Total Accounts/);
  assert.match(analyticsHtml, /Ticket Resolution Rate/);

  assert.match(read('src/components/admin/AdminPortal.tsx'), /merchant profit/i);
  assert.match(read('src/components/admin/AdminOverviewView.tsx'), /totalProfit/);
  assert.match(read('src/components/admin/AdminAnalyticsView.tsx'), /totalProfit/);
  assert.match(read('src/components/admin/AdminUsersView.tsx'), /Net Profit/);
  assert.match(read('src/components/admin/AdminUsersView.tsx'), /totalProfit/);
  assert.match(read('src/components/admin/AdminWorkspaceInspector.tsx'), /totalProfit/);
  assert.match(read('src/components/admin/AdminWorkspaceInspector.tsx'), /Net Profit/);
  assert.match(read('src/components/admin/AdminUserFinderModal.tsx'), /totalProfit/);
  assert.match(read('src/components/admin/AdminUserFinderModal.tsx'), /Profit /);
});

test('pre-GitHub security audit: SEO XML escaping, server hardening, sign-out cleanup, and prod log redaction', async () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const seo = await import('../src/lib/seo.ts');

  // SEO builders escape XML entities and reject control-char / invalid origins
  const sitemap = seo.buildSitemapXml('https://billing.example.org/path?a=1&b=2');
  assert.match(sitemap, /<loc>https:\/\/billing\.example\.org\/<\/loc>/);
  assert.doesNotMatch(sitemap, /\?a=1&b=2/);

  const robots = seo.buildRobotsTxt('javascript:alert(1)\nDisallow: /');
  assert.doesNotMatch(robots, /javascript:|Sitemap:/i);

  // Server includes redacted error logging, script JSON escaping, rate limiting, no-store, and 413 handling
  const serverSrc = read('server.ts');
  assert.match(serverSrc, /function serializeJsonForScript/);
  assert.match(serverSrc, /function formatSafeServerError/);
  assert.match(serverSrc, /function createRateLimiter/);
  assert.match(serverSrc, /isValidSpreadsheetId/);
  assert.match(serverSrc, /isSafeHostHeader/);
  assert.match(serverSrc, /entity\.too\.large/);
  assert.match(serverSrc, /Cache-Control.*no-store/);
  assert.doesNotMatch(serverSrc, /console\.error\("Google Auth Callback Error:", error\)/);
  assert.doesNotMatch(serverSrc, /console\.error\("Google Sheets Export Error:", error\)/);

  // Frontend clears pending signup state on sign-out and redacts email in prod error logs
  const authSrc = read('src/context/AuthContext.tsx');
  assert.match(authSrc, /if \(uid\) clearPendingSignup\(uid\);/);

  const fbSrc = read('src/lib/firebase.ts');
  assert.match(fbSrc, /env\?\.\s*PROD/);

  // .gitignore blocks credential/key/db files
  const gitignoreSrc = read('.gitignore');
  assert.match(gitignoreSrc, /serviceAccount\*\.json/);
  assert.match(gitignoreSrc, /secrets\.\*/);
  assert.match(gitignoreSrc, /\.env\*/);

  // No stray personal email in billing test fixtures
  const billingTestSrc = read('tests/billing.test.ts');
  assert.doesNotMatch(billingTestSrc, /ashwin\.dev\.904@gmail\.com/i);
});

test('hidden bug fixes: payroll chart parity, expense date fallbacks, safe Sheets JSON parsing, and silent sync recovery', () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const dashSrc = read('src/components/pages/DashboardView.tsx');
  assert.match(dashSrc, /parseLocalMonthDate/);
  assert.ok((dashSrc.match(/const paidPayroll = payroll\.filter/g) || []).length >= 2);
  assert.match(dashSrc, /payroll\]/);

  const financeSrc = read('src/components/pages/FinanceViews.tsx');
  assert.match(financeSrc, /parseLocalMonthDate/);
  assert.match(financeSrc, /formatLocalMonthKey\(effectiveDate\) === monthKey/);
  assert.match(financeSrc, /getExpenseDate/);
  assert.match(financeSrc, /filteredPayroll\.forEach/);
  assert.match(financeSrc, /startOfDay\(d\)\.getTime\(\)/);
  assert.match(financeSrc, /statusRes\.json\(\)\.catch\(\(\) => \(\{\}\)\)/);
  assert.match(financeSrc, /res\.json\(\)\.catch\(\(\) => null\)/);

  const fbSrc = read('src/lib/firebase.ts');
  assert.match(fbSrc, /Promise\.race\(\[getDocFromServer\(targetRef\), timeoutPromise\]\)/);

  const wsSrc = read('src/context/WorkspaceContext.tsx');
  assert.match(wsSrc, /hydratedUidRef/);
  assert.match(wsSrc, /retryAttemptRef\.current < 3/);
  assert.match(wsSrc, /Math\.min\(30000, 5000 \* Math\.pow\(2,/);

  const shellSrc = read('src/components/shell/AppShell.tsx');
  assert.doesNotMatch(shellSrc, /Reconnecting to sync server/);
  const portalSrc = read('src/components/admin/AdminPortal.tsx');
  assert.doesNotMatch(portalSrc, /Reconnecting to sync server/);
});

test('cafe category supports manual blue theme override across settings, theme helper, rules, and blueprint', async () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const { isCafeThemeActive, isCafeBusinessType } = await import('../src/lib/theme.ts');

  assert.equal(isCafeBusinessType('Cafe'), true);
  assert.equal(isCafeBusinessType('Restaurant'), true);
  assert.equal(isCafeThemeActive('Cafe', false), true);
  assert.equal(isCafeThemeActive('Cafe', undefined), true);
  assert.equal(isCafeThemeActive('Cafe', true), false);
  assert.equal(isCafeThemeActive('Restaurant', true), false);
  assert.equal(isCafeThemeActive('Retail', false), false);
  assert.equal(isCafeThemeActive('Retail', true), false);

  assert.match(read('src/components/pages/SettingsAndSupportViews.tsx'), /Cafe Theme Color/);
  assert.match(read('src/components/pages/SettingsAndSupportViews.tsx'), /useBlueTheme/);
  assert.match(read('src/components/pages/SettingsAndSupportViews.tsx'), /bg-blue-600/);
  assert.match(read('src/context/WorkspaceContext.tsx'), /useBlueTheme: Boolean\(patch\.useBlueTheme/);
  assert.match(read('src/App.tsx'), /isCafeThemeActive\(settings\?\.businessType, settings\?\.useBlueTheme\)/);
  assert.match(read('src/components/pages/DashboardView.tsx'), /isCafeThemeActive\(settings\?\.businessType, settings\?\.useBlueTheme\)/);
  assert.match(read('src/components/pages/FinanceViews.tsx'), /isCafeThemeActive\(settings\?\.businessType, settings\?\.useBlueTheme\)/);
  assert.match(read('firebase-blueprint.json'), /"useBlueTheme": \{ "type": "boolean" \}/);
  assert.match(read('firestore.rules'), /\(!\('useBlueTheme' in data\) \|\| data\.useBlueTheme is bool\)/);
});

test('public repo hygiene: firebase-applet-config.json is gitignored and example template contains no real credentials', () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const gitignoreSrc = read('.gitignore');
  assert.match(gitignoreSrc, /^firebase-applet-config\.json$/m);
  assert.match(gitignoreSrc, /^!firebase-applet-config\.example\.json$/m);

  const exampleCfg = JSON.parse(read('firebase-applet-config.example.json')) as Record<string, string>;
  for (const [k, v] of Object.entries(exampleCfg)) {
    assert.equal(v, '', `Expected empty placeholder for ${k}`);
  }
  assert.doesNotMatch(read('.env.example'), /AIza|GOCSPX|sk-/);
});

test('FIX-1: partial refunds restock only selected quantities and suggest proportional refund', async () => {
  const {
    buildRestockWantedMap,
    calculateSuggestedPartialRefund,
    getRemainingReturnableByProduct,
    isSaleFullyReturned,
  } = await import('../src/lib/billPermissions.ts');

  const sale = {
    items: [{ productId: 'p1', name: 'Widget', price: 100, quantity: 2 }],
    subtotal: 200,
    total: 212.4,
    paymentStatus: 'paid',
    refundedAmount: 0,
    returnedQty: {} as Record<string, number>,
  };

  // Partial refund with no selected lines does not restock anything
  assert.equal(
    buildRestockWantedMap({
      items: sale.items,
      returnedQty: sale.returnedQty,
      actionType: 'partial_refund',
      restockLines: [],
    }).size,
    0
  );

  // Returning 1 of 2 units restocks 1 and suggests proportional ₹106.20
  const suggested1 = calculateSuggestedPartialRefund(sale, [{ productId: 'p1', quantity: 1 }]);
  assert.equal(suggested1, 106.2);
  const firstWanted = buildRestockWantedMap({
    items: sale.items,
    returnedQty: sale.returnedQty,
    actionType: 'partial_refund',
    restockLines: [{ productId: 'p1', quantity: 1 }],
  });
  assert.equal(firstWanted.get('p1'), 1);

  const afterFirst = { ...sale, paymentStatus: 'partial_refund', refundedAmount: 106.2, returnedQty: { p1: 1 } };
  assert.equal(isSaleFullyReturned(afterFirst), false);
  assert.equal(getRemainingReturnableByProduct(afterFirst).get('p1'), 1);

  // Second partial refund of 1 unit restocks remaining 1 (clamped) and completes return
  const secondWanted = buildRestockWantedMap({
    items: afterFirst.items,
    returnedQty: afterFirst.returnedQty,
    actionType: 'partial_refund',
    restockLines: [{ productId: 'p1', quantity: 5 }],
  });
  assert.equal(secondWanted.get('p1'), 1);
  assert.equal(isSaleFullyReturned({ ...afterFirst, returnedQty: { p1: 2 } }), true);

  // Cancelling after partial return only restocks unreturned quantity
  const cancelRemaining = buildRestockWantedMap({
    items: afterFirst.items,
    returnedQty: afterFirst.returnedQty,
    actionType: 'cancel',
  });
  assert.equal(cancelRemaining.get('p1'), 1);

  // Contract checks across types, blueprint, rules, context, and UI
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  assert.match(read('src/types.ts'), /returnedQty\?: Record<string, number>/);
  assert.match(read('firebase-blueprint.json'), /"returnedQty": \{ "type": "object" \}/);
  assert.match(read('firestore.rules'), /'returnedQty'/);
  assert.match(read('src/context/WorkspaceContext.tsx'), /buildRestockWantedMap/);
  assert.match(read('src/components/pages/InvoicesView.tsx'), /Items being returned \(optional\)/);
  assert.match(read('src/components/pages/InvoicesView.tsx'), /calculateSuggestedPartialRefund/);
});

test('FIX-2: customer balance includes unpaid invoices across directory, dashboard, and invoices', () => {
  assert.equal(calculateOutstandingBalance([{ paymentStatus: 'pending', total: 118 }]), 118);
  assert.equal(calculateOutstandingBalance([{ paymentStatus: 'paid', total: 118 }]), 0);
  assert.equal(
    calculateOutstandingBalance([{ paymentStatus: 'partial', total: 118, refundedAmount: 18 }]),
    100
  );
  assert.equal(
    calculateOutstandingBalance([
      { paymentStatus: 'pending', total: 118 },
      { paymentStatus: 'cancelled', total: 500 },
      { paymentStatus: 'refunded', total: 200, refundedAmount: 200 },
    ]),
    118
  );

  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const dirSrc = read('src/components/pages/DirectoryViews.tsx');
  assert.match(dirSrc, /calculateOutstandingBalance/);
  assert.match(dirSrc, /Unpaid bills/);
  assert.match(dirSrc, /Starting amount only; unpaid invoices are added automatically\./);
  assert.match(read('src/components/pages/DashboardView.tsx'), /calculateOutstandingBalance\(pendingSales\)/);
  assert.match(read('src/components/pages/InvoicesView.tsx'), /calculateOutstandingBalance\(active\)/);
});

test('FIX-3: dashboard profit excludes GST, subtracts COGS, surfaces missing costs, and net cash subtracts received POs', () => {
  const metrics = computePeriodProfitMetrics(
    [
      {
        paymentStatus: 'paid',
        total: 1180,
        taxAmount: 180,
        items: [
          { productId: 'p1', costPrice: 300, costKnown: true, quantity: 2 },
          { productId: 'p2', costPrice: 0, costKnown: false, quantity: 1 },
        ],
      },
      {
        paymentStatus: 'partial_refund',
        total: 590,
        taxAmount: 90,
        refundedAmount: 295,
        returnedQty: { p1: 1 },
        items: [{ productId: 'p1', costPrice: 100, costKnown: true, quantity: 2 }],
      },
      {
        paymentStatus: 'cancelled',
        total: 999,
        taxAmount: 150,
        items: [{ productId: 'p3', costPrice: 50, costKnown: true, quantity: 1 }],
      },
    ],
    [{ amount: 100 }],
    [{ status: 'paid', amount: 50 }]
  );

  // Gross net sales = 1180 + (590 - 295) = 1475; tax = 180 + 45 = 225; ex-GST = 1250
  assert.equal(metrics.grossSales, 1475);
  assert.equal(metrics.totalTax, 225);
  assert.equal(metrics.netSalesExGst, 1250);
  // COGS = (300 * 2) + (100 * (2 - 1)) = 700
  assert.equal(metrics.cogs, 700);
  // Expenses = 100 + 50 = 150; Net profit = 1250 - 700 - 150 = 400
  assert.equal(metrics.totalExpenses, 150);
  assert.equal(metrics.netProfit, 400);
  // One unique item missing cost (p2)
  assert.equal(metrics.missingCostItems, 1);

  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const dashSrc = read('src/components/pages/DashboardView.tsx');
  assert.match(dashSrc, /computePeriodProfitMetrics/);
  assert.match(dashSrc, /Cost not set for/);
  assert.match(dashSrc, /collected - exp - poSpend/);
  assert.match(dashSrc, /Net Cash/);
  assert.match(dashSrc, /Collected − refunds − expenses − received purchase orders/);
});

test('FIX-4: purchase cost uses weighted average and PO form does not fall back to sellingPrice', () => {
  assert.equal(
    computeWeightedPurchaseCost({
      currentStock: 0,
      currentCost: 0,
      costConfigured: false,
      receivedQty: 10,
      receivedUnitCost: 50,
    }),
    50
  );
  assert.equal(
    computeWeightedPurchaseCost({
      currentStock: 10,
      currentCost: 100,
      costConfigured: true,
      receivedQty: 10,
      receivedUnitCost: 200,
    }),
    150
  );
  assert.equal(
    computeWeightedPurchaseCost({
      currentStock: 5,
      currentCost: 80,
      costConfigured: true,
      receivedQty: 5,
      receivedUnitCost: 0,
    }),
    null
  );

  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const poSrc = read('src/components/pages/PurchasesView.tsx');
  assert.match(poSrc, /prod\.costConfigured !== false/);
  assert.doesNotMatch(poSrc, /purchasePrice \|\| prod\.sellingPrice/);
  assert.match(read('src/context/WorkspaceContext.tsx'), /computeWeightedPurchaseCost/);
  assert.match(read('src/context/WorkspaceContext.tsx'), /costConfigured: true/);
});

test('FIX-6: non-cancelled invoices cannot be hard-deleted in UI, context, or Firestore rules', () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  assert.match(read('firestore.rules'), /existing\(\)\.paymentStatus == 'cancelled'/);
  assert.match(read('src/context/WorkspaceContext.tsx'), /Only cancelled invoices can be deleted/);
  const invoicesSrc = read('src/components/pages/InvoicesView.tsx');
  assert.match(invoicesSrc, /s\.paymentStatus === 'cancelled'/);
  assert.match(invoicesSrc, /Delete cancelled invoice\?/);
});


