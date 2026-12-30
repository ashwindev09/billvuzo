# Billvuz — How to Fix

Fixes for the findings in *Billvuz-Test-Report.md*, in priority order. File paths are relative to the repo root (`ashwindev09/billvuz`). Per AGENTS.md, after any change run `npm run lint`, `npx eslint --no-ignore firestore.rules` and `npm test`.

---

## FIX-1 (High) — A partial refund should restock only the refunded quantity

**Root cause:** `src/context/WorkspaceContext.tsx` → `cancelOrRefundSale` builds `qtyByProduct` from **all** `liveSale.items` and then sets `restocked: true`. The partial-refund dialog in `src/components/pages/InvoicesView.tsx` only collects an amount, so the server can't know which items came back.

### Step 1 — Store per-item returned quantities on the sale
`src/types.ts` → `interface Sale`:
```ts
returnedQty?: Record<string, number>; // productId -> units already put back in stock
```
Allow the new field in `firestore.rules` (sales update rule) and in `firebase-blueprint.json`.

### Step 2 — Accept the returned lines in `cancelOrRefundSale`
```ts
// payload
restockLines?: { productId: string; quantity: number }[];
```
Replace the restock block (~lines 1241–1268) with:
```ts
const returned: Record<string, number> = { ...(liveSale.returnedQty ?? {}) };
const billedByProduct = new Map<string, number>();
for (const item of liveSale.items ?? []) {
  if (!item.productId) continue;
  billedByProduct.set(item.productId, (billedByProduct.get(item.productId) ?? 0) + nonNegNum(item.quantity, LIMITS.maxStock));
}

// What to put back now:
//  - cancel or full refund: everything not yet returned
//  - partial refund: only the lines the user picked, capped at what's left
const wanted = new Map<string, number>();
if (payload.actionType === 'partial_refund') {
  for (const l of payload.restockLines ?? []) {
    const left = (billedByProduct.get(l.productId) ?? 0) - (returned[l.productId] ?? 0);
    const q = Math.min(left, nonNegNum(l.quantity, LIMITS.maxStock));
    if (q > 0) wanted.set(l.productId, q);
  }
} else {
  for (const [pid, billed] of billedByProduct) {
    const left = billed - (returned[pid] ?? 0);
    if (left > 0) wanted.set(pid, left);
  }
}

if (shouldAttemptRestock) {
  for (const [productId, qty] of wanted) {
    const prodRef = doc(db, \`workspaces/\${ownerId}/products\`, productId);
    const prodSnap = await tx.get(prodRef);
    if (!prodSnap.exists() || !shouldAdjustPurchaseStock(prodSnap.data().trackStock)) continue;
    const current = Number(prodSnap.data().stockQuantity ?? 0);
    productUpdates.push({ ref: prodRef, nextStock: Math.min(LIMITS.maxStock, Math.round((current + qty) * 1000) / 1000) });
    returned[productId] = Math.round(((returned[productId] ?? 0) + qty) * 1000) / 1000;
  }
}

const fullyReturned = [...billedByProduct].every(([pid, b]) => (returned[pid] ?? 0) >= b - 0.0005);
salePatch.returnedQty = returned;
salePatch.restocked = fullyReturned;   // only true once every unit is back
```
Remove the old `alreadyRestocked` short-circuit, so each partial refund can restock its own units.

> Note: all `tx.get` calls must run before any `tx.update`. The block above only reads, and the writes stay at the end of the transaction as today.

### Step 3 — Let the user pick items in the partial-refund dialog
In `InvoicesView.tsx`, when **Partial Refund** is chosen:
- List each invoice line with a quantity box (0 … billed − already returned).
- **Suggest the refund amount** from the chosen quantities, using each line's share of the final total (this includes its share of discount and GST):
```ts
const lineShare = (price * qty) / sale.subtotal;   // share of the pre-discount subtotal
const suggested = roundCurrency(Σ lineShare * sale.total);
```
  Example: 1 of 2 × ₹100 on a ₹212.40 bill gives ₹106.20. Keep the amount editable.
- Pass `restockLines` to `cancelOrRefundSale`. When "Restore product stock" is off, pass none.
- Stop disabling the switch when `sale.restocked === true`. Use `fullyReturned` instead.

### Step 4 — Tests
Add to `tests/regression.test.ts` (or a new test):
- 2 units sold, partial refund of 1 → stock +1, `returnedQty` = 1, `restocked` false.
- A second partial refund of 1 → stock +1, `restocked` true.
- A partial refund with no lines picked → stock unchanged.
- Cancel after a partial return → only the units not yet returned come back (or keep the current rule that bills with refunds can't be cancelled).

---

## FIX-2 (High) — A customer's balance must include unpaid invoices

**Root cause:** `src/components/pages/DirectoryViews.tsx` (ClientsView) shows `client.balance`, a static opening balance. `calculateOutstandingBalance()` in `src/lib/billing.ts` exists but isn't used.

```ts
// ClientsView
const { settings, clients, sales, branches, dataLoading, saveClient, deleteClient } = useWorkspace();

const outstandingByClient = useMemo(() => {
  const byClient = new Map<string, typeof sales>();
  for (const s of sales) {
    if (!s.clientId) continue;
    const list = byClient.get(s.clientId) ?? [];
    list.push(s);
    byClient.set(s.clientId, list);
  }
  const out = new Map<string, number>();
  for (const [id, list] of byClient) out.set(id, calculateOutstandingBalance(list));
  return out;
}, [sales]);

const clientBalance = (c: Client) =>
  roundCurrency((Number(c.balance) || 0) + (outstandingByClient.get(c.id) ?? 0));

const totalBalance = useMemo(
  () => roundCurrency(clients.reduce((sum, c) => sum + clientBalance(c), 0)),
  [clients, outstandingByClient]
);
```
- Use `clientBalance(c)` in the card view (~line 238), the table (~line 290) and the CSV export (~line 153).
- Rename the form field to **"Opening Balance"** everywhere it's shown, so it's clear it is only the starting figure. Optionally show both: "Opening ₹X · Unpaid bills ₹Y".
- Use `calculateOutstandingBalance` for Dashboard → Receivables too, so all three screens agree.

**Test:** customer with opening ₹0 plus a Pending ₹118 sale → balance ₹118; mark it paid → ₹0; partial status with a ₹18 refund → ₹100.

---

## FIX-3 (Medium) — Profit numbers on the Dashboard
In `src/components/pages/DashboardView.tsx` (`trendNetProfit`, and the "Net Margin" card ~line 812):
1. **Leave GST out of revenue:** use `sale.total − sale.taxAmount − refunds` (net sales) for profit. Keep the GST-inclusive total for "Total Sales / Collected".
2. **Subtract the cost of goods sold:** at sale time, store each line's `costPrice` (the product's `purchaseCost` then) in `completeSale`. Profit = net sales − Σ(costPrice × qty) − expenses. When the cost isn't set, show "Cost not set for N items" rather than silently counting it as 0.
3. **Cash Flow:** define it as collected payments − refunds − expenses − received purchase orders, or rename the card to "Expenses" if that's all it should show.

## FIX-4 (Low) — Purchase orders and product cost
`src/components/pages/PurchasesView.tsx`:
- When adding a line, pre-fill the unit cost from `product.purchaseCost` (fall back to empty, not the selling price).
- In `WorkspaceContext.tsx` receive (~line 1447): optionally set `purchaseCost` to the received unit cost, or a weighted average.

## FIX-5 (Low) — Missing success messages
- `InvoicesView.tsx` cancel handler: after `cancelOrRefundSale({actionType:'cancel'})` call `showToast(\`Invoice \${no} cancelled.\${restockNote}\`, 'success')`.
- Expenses save: `onNotify('Expense saved.', 'success')`.

## FIX-6 (Recommendation) — Don't hard-delete issued invoices
GST invoices should stay on record. Remove "Delete invoice" for Paid / Partial / Refunded invoices (allow it only for cancelled drafts, if at all), and enforce this in `firestore.rules` (`allow delete` on `sales` only when `resource.data.paymentStatus == 'cancelled'`). Cancel already restores stock and keeps the record.

---

## Fixing the blocked automated runs (TestSprite, not the app)
TestSprite → Billvuz project → **Environments → default** → change sign-in from *saved sign-in* to the **TestSprite inbox / one-time code** option, username `testsprite-12302026-cu71@test.testsprite.com` → save → re-run. After FIX-1 and FIX-2 ship, REFUNDS-003 and CUSTOMERS-001 should pass.
