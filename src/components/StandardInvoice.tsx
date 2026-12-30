import React from 'react';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { calculateLineTotal, deriveEffectiveTaxRate, roundCurrency } from '../lib/billing';
import { getNetSaleTotal, getRefundedAmount } from '../lib/billPermissions';
import { isSafeImageUrl } from '../lib/validation';
import { parseFirestoreDate } from '../utils/date';

interface StandardInvoiceProps {
  sale: any;
  settings: any;
  clients: any[];
}

export function StandardInvoice({ sale, settings, clients }: StandardInvoiceProps) {
  if (!sale) return null;
  const client = (clients || []).find((c: any) => c.id === sale.clientId);

  const items = Array.isArray(sale.items) ? sale.items : [];
  const subtotal = roundCurrency(Number(sale.subtotal) || 0);
  const taxAmount = roundCurrency(Number(sale.taxAmount) || 0);
  const discount = roundCurrency(Number(sale.discount) || 0);
  const total = roundCurrency(Number(sale.total) || 0);
  const taxRate = deriveEffectiveTaxRate({ taxAmount, total });
  const paymentMethod = String(sale.paymentMethod || 'N/A');
  const paymentStatus = String(sale.paymentStatus || 'N/A');
  const normalizedStatus = paymentStatus.toLowerCase();
  const statusLabel =
    paymentStatus
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()) || 'N/A';
  const refundedAmount = getRefundedAmount(sale);
  const netTotal = getNetSaleTotal(sale);
  const actionReason = String(sale.cancelReason || sale.refundReason || '').trim();
  const refundMethod = String(sale.refundMethod || '').trim();
  const customerName = client?.name || sale.clientName || 'Walk-in Customer';
  const currency = settings?.currency || '₹';

  const formattedDate = (() => {
    const d = parseFirestoreDate(sale.createdAt);
    return d.getTime() === 0
      ? format(new Date(), 'MMMM dd, yyyy HH:mm')
      : format(d, 'MMMM dd, yyyy HH:mm');
  })();

  const statusTone =
    normalizedStatus === 'paid'
      ? 'bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]'
      : normalizedStatus === 'cancelled' || normalizedStatus === 'refunded'
      ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
      : 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]';

  return (
    <div
      className="w-full max-w-[800px] mx-auto bg-white p-4 sm:p-10 md:p-12 text-[#0F172A] rounded-[12px] border border-[#E5E7EB] shadow-card print:shadow-none print:border-none print:p-0"
      style={{ fontFamily: "'Inter', 'Noto Sans Malayalam', system-ui, sans-serif" }}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4 sm:gap-6 mb-6 pb-5 sm:mb-10 sm:pb-8 border-b border-[#E5E7EB]">
        <div className="space-y-3">
          {isSafeImageUrl(settings?.logoUrl) ? (
            <img
              src={settings.logoUrl}
              alt={`${settings?.businessName || 'Business'} logo`}
              referrerPolicy="no-referrer"
              className="h-12 object-contain"
            />
          ) : (
            <div className="h-12 w-12 bg-[#2563EB] rounded-[8px] flex items-center justify-center text-white font-semibold text-[20px]">
              {settings?.businessName?.[0] || 'B'}
            </div>
          )}
          <div>
            <h1 className="text-[20px] font-semibold text-[#0F172A] tracking-tight">
              {settings?.businessName || 'Billvuz'}
            </h1>
            <p className="text-[14px] text-[#475569]">{settings?.businessType || 'Business Solutions'}</p>
          </div>
        </div>
        <div className="sm:text-right space-y-1">
          <h2 className="text-[24px] font-semibold text-[#2563EB] uppercase tracking-tight mb-2">
            Invoice
          </h2>
          <p className="text-[14px] font-medium font-mono text-[#0F172A]">
            #{sale.invoiceNumber || 'N/A'}
          </p>
          <p className="text-[12px] text-[#94A3B8]">{formattedDate}</p>
        </div>
      </div>

      {/* Addresses */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-12 mb-6 sm:mb-10">
        <div className="space-y-2">
          <p className="table-header-cell pb-2 border-b border-[#E5E7EB]">From</p>
          <div className="space-y-1 pt-1">
            <p className="font-semibold text-[#0F172A]">{settings?.businessName || 'Billvuz'}</p>
            {settings?.businessAddress && (
              <p className="text-[14px] text-[#475569] leading-relaxed">{settings.businessAddress}</p>
            )}
            {settings?.businessPhone && (
              <p className="text-[14px] text-[#475569]">{settings.businessPhone}</p>
            )}
            {settings?.businessEmail && (
              <p className="text-[14px] text-[#475569]">{settings.businessEmail}</p>
            )}
            {settings?.enableGst && settings?.businessTaxId && (
              <p className="text-[12px] font-medium font-mono text-[#2563EB] pt-1">
                GSTIN: {settings.businessTaxId}
              </p>
            )}
          </div>
        </div>
        <div className="space-y-2">
          <p className="table-header-cell pb-2 border-b border-[#E5E7EB]">Bill To</p>
          <div className="space-y-1 pt-1">
            <p className="font-semibold text-[#0F172A]">{customerName}</p>
            {client?.address && (
              <p className="text-[14px] text-[#475569] leading-relaxed">{client.address}</p>
            )}
            {client?.phone && <p className="text-[14px] text-[#475569]">{client.phone}</p>}
            {client?.email && <p className="text-[14px] text-[#475569]">{client.email}</p>}
            {client?.taxId && (
              <p className="text-[12px] font-medium font-mono text-[#0F172A] pt-1">
                TAX ID: {client.taxId}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="mb-6 sm:mb-10 overflow-x-auto -mx-1 px-1">
        <table className="w-full min-w-[440px] sm:min-w-0 text-[13px] sm:text-[14px]">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left">
              <th className="py-3 pl-3 table-header-cell">Description</th>
              <th className="py-3 text-center table-header-cell">Qty</th>
              <th className="py-3 text-right table-header-cell">Price</th>
              <th className="py-3 text-right pr-3 table-header-cell">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {items.map((item: any, i: number) => {
              const price = roundCurrency(Number(item.price) || 0);
              const qty = Number(item.quantity) || 0;
              const lineTotal = calculateLineTotal(price, qty);
              return (
                <tr key={`${item.productId || i}-${i}`}>
                  <td className="py-4 pl-3">
                    <p className="font-medium text-[#0F172A]">{item.name || 'Unnamed Item'}</p>
                    {item.sku && <p className="text-[12px] font-mono text-[#94A3B8]">{item.sku}</p>}
                  </td>
                  <td className="py-4 text-center tabular-nums text-[#475569]">
                    {qty} {item.unit || ''}
                  </td>
                  <td className="py-4 text-right tabular-nums text-[#475569]">
                    {currency}
                    {price.toLocaleString('en-IN', {
                      minimumFractionDigits: price % 1 === 0 ? 0 : 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="py-4 text-right pr-3 tabular-nums font-medium text-[#0F172A]">
                    {currency}
                    {lineTotal.toLocaleString('en-IN', {
                      minimumFractionDigits: lineTotal % 1 === 0 ? 0 : 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="flex justify-end">
        <div className="w-full sm:w-80 space-y-3">
          <div className="flex justify-between text-[14px] text-[#475569]">
            <span>Subtotal</span>
            <span className="tabular-nums font-medium text-[#0F172A]">
              {currency}
              {subtotal.toLocaleString('en-IN', {
                minimumFractionDigits: subtotal % 1 === 0 ? 0 : 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-[14px] text-[#DC2626]">
              <span>Discount</span>
              <span className="tabular-nums font-medium">
                -{currency}
                {discount.toLocaleString('en-IN', {
                  minimumFractionDigits: discount % 1 === 0 ? 0 : 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          )}
          {taxAmount > 0 && (
            <div className="flex justify-between text-[14px] text-[#475569]">
              <span>{taxRate > 0 ? `GST (${taxRate}%)` : 'GST'}</span>
              <span className="tabular-nums font-medium text-[#0F172A]">
                {currency}
                {taxAmount.toLocaleString('en-IN', {
                  minimumFractionDigits: taxAmount % 1 === 0 ? 0 : 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          )}
          <div className="pt-3 border-t-2 border-[#2563EB] flex justify-between items-baseline">
            <span className="text-[14px] font-semibold text-[#0F172A] uppercase tracking-wide">
              {refundedAmount > 0 || normalizedStatus === 'cancelled' ? 'Original Total' : 'Total'}
            </span>
            <span className="text-[24px] font-semibold tabular-nums text-[#2563EB]">
              {currency}
              {total.toLocaleString('en-IN', {
                minimumFractionDigits: total % 1 === 0 ? 0 : 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>

          {refundedAmount > 0 && (
            <div className="flex justify-between text-[14px] text-[#DC2626]">
              <span>Refunded</span>
              <span className="tabular-nums font-medium">
                -{currency}
                {refundedAmount.toLocaleString('en-IN', {
                  minimumFractionDigits: refundedAmount % 1 === 0 ? 0 : 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          )}

          {(refundedAmount > 0 || normalizedStatus === 'cancelled') && (
            <div className="pt-2 border-t border-[#E5E7EB] flex justify-between items-baseline">
              <span className="text-[13px] font-semibold text-[#0F172A] uppercase tracking-wide">
                Net Retained Total
              </span>
              <span className="text-[18px] font-semibold tabular-nums text-[#0F172A]">
                {currency}
                {netTotal.toLocaleString('en-IN', {
                  minimumFractionDigits: netTotal % 1 === 0 ? 0 : 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          )}

          <div className="pt-4 space-y-2">
            <div className="flex justify-between items-center px-3 py-2 bg-[#F8FAFC] rounded-[8px] border border-[#E5E7EB]">
              <span className="text-[12px] font-medium text-[#94A3B8] uppercase">Status</span>
              <span
                className={cn(
                  'text-[12px] font-medium px-2 py-0.5 rounded-full border',
                  statusTone
                )}
              >
                {statusLabel}
              </span>
            </div>
            <div className="flex justify-between items-center px-3 py-2 bg-[#F8FAFC] rounded-[8px] border border-[#E5E7EB]">
              <span className="text-[12px] font-medium text-[#94A3B8] uppercase">Method</span>
              <span className="text-[12px] font-medium text-[#0F172A] uppercase">
                {paymentMethod}
              </span>
            </div>
            {refundMethod && refundedAmount > 0 && (
              <div className="flex justify-between items-center px-3 py-2 bg-[#FEF2F2] rounded-[8px] border border-[#FECACA]">
                <span className="text-[12px] font-medium text-[#DC2626] uppercase">Refund Via</span>
                <span className="text-[12px] font-medium text-[#991B1B] uppercase">
                  {refundMethod.replace(/_/g, ' ')}
                </span>
              </div>
            )}
            {sale.restocked === true && (
              <div className="flex justify-between items-center px-3 py-2 bg-[#F0FDF4] rounded-[8px] border border-[#BBF7D0]">
                <span className="text-[12px] font-medium text-[#15803D] uppercase">Inventory</span>
                <span className="text-[12px] font-medium text-[#15803D]">Stock Restored</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {(actionReason || sale.notes) && (
        <div className="mt-8 pt-4 border-t border-[#E5E7EB] text-[13px] text-[#475569] space-y-1.5">
          {actionReason && (
            <p>
              <span className="font-semibold text-[#DC2626]">
                {normalizedStatus === 'cancelled' ? 'Cancellation Reason: ' : 'Refund Reason: '}
              </span>
              {actionReason}
            </p>
          )}
          {sale.notes && (
            <p>
              <span className="font-semibold text-[#0F172A]">Note: </span>
              {sale.notes}
            </p>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="mt-8 sm:mt-12 pt-5 sm:pt-6 border-t border-[#E5E7EB] text-center space-y-1.5">
        <p className="text-[14px] font-medium text-[#0F172A]">Thank you for your business.</p>
        <p className="text-[12px] text-[#94A3B8]">
          {[settings?.businessName, settings?.businessPhone, settings?.businessEmail]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </div>
  );
}
