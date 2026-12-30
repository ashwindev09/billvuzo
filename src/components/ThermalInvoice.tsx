import React from 'react';
import { format } from 'date-fns';
import { calculateLineTotal, deriveEffectiveTaxRate, roundCurrency } from '../lib/billing';
import { getNetSaleTotal, getRefundedAmount } from '../lib/billPermissions';
import { parseFirestoreDate } from '../utils/date';

interface ThermalInvoiceProps {
  sale: any;
  settings: any;
  clients: any[];
}

export function ThermalInvoice({ sale, settings, clients }: ThermalInvoiceProps) {
  if (!sale) return null;
  const client = (clients || []).find((c: any) => c.id === sale.clientId);

  const items = Array.isArray(sale.items) ? sale.items : [];
  const subtotal = roundCurrency(Number(sale.subtotal) || 0);
  const taxAmount = roundCurrency(Number(sale.taxAmount) || 0);
  const discount = roundCurrency(Number(sale.discount) || 0);
  const total = roundCurrency(Number(sale.total) || 0);
  const taxRate = deriveEffectiveTaxRate({ taxAmount, total });
  const paymentMethod = String(sale.paymentMethod || 'N/A').toUpperCase();
  const normalizedStatus = String(sale.paymentStatus || 'N/A').toLowerCase();
  const paymentStatus = String(sale.paymentStatus || 'N/A').replace(/_/g, ' ').toUpperCase();
  const refundedAmount = getRefundedAmount(sale);
  const netTotal = getNetSaleTotal(sale);
  const actionReason = String(sale.cancelReason || sale.refundReason || '').trim();
  const refundMethod = String(sale.refundMethod || '').replace(/_/g, ' ').toUpperCase();
  const customerName = client?.name || sale.clientName || 'Walk-in';
  const currency = settings?.currency || '₹';

  const formattedDate = (() => {
    const d = parseFirestoreDate(sale.createdAt);
    return d.getTime() === 0 ? format(new Date(), 'dd/MM/yyyy HH:mm') : format(d, 'dd/MM/yyyy HH:mm');
  })();

  return (
    <div
      style={{
        width: '80mm',
        padding: '5mm',
        backgroundColor: 'white',
        color: 'black',
        fontFamily: "'Inter', ui-monospace, SFMono-Regular, 'Noto Sans Malayalam', monospace",
        fontSize: '12px',
        lineHeight: '1.3',
      }}
    >
      <div style={{ textAlign: 'center', marginBottom: '5mm' }}>
        <h2 style={{ margin: '0', fontSize: '16px', fontWeight: 'bold' }}>{settings?.businessName || 'Billvuz'}</h2>
        {settings?.businessAddress && <p style={{ margin: '2px 0' }}>{settings.businessAddress}</p>}
        {settings?.businessPhone && <p style={{ margin: '2px 0' }}>Tel: {settings.businessPhone}</p>}
        {settings?.enableGst && settings?.businessTaxId && (
          <p style={{ margin: '2px 0' }}>GSTIN: {settings.businessTaxId}</p>
        )}
      </div>

      <div style={{ borderBottom: '1px dashed black', marginBottom: '3mm' }}></div>

      <div style={{ marginBottom: '3mm' }}>
        <p style={{ margin: '2px 0' }}><strong>Invoice:</strong> #{sale.invoiceNumber || 'N/A'}</p>
        <p style={{ margin: '2px 0' }}><strong>Date:</strong> {formattedDate}</p>
        <p style={{ margin: '2px 0' }}><strong>Customer:</strong> {customerName}</p>
        {client?.phone && <p style={{ margin: '2px 0' }}><strong>Phone:</strong> {client.phone}</p>}
      </div>

      <div style={{ borderBottom: '1px dashed black', marginBottom: '3mm' }}></div>

      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '3mm' }}>
        <thead>
          <tr style={{ borderBottom: '1px dashed black' }}>
            <th style={{ textAlign: 'left', padding: '2px 0' }}>Item</th>
            <th style={{ textAlign: 'center', padding: '2px 0' }}>Qty</th>
            <th style={{ textAlign: 'right', padding: '2px 0' }}>Price</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item: any, i: number) => {
            const price = roundCurrency(Number(item.price) || 0);
            const qty = Number(item.quantity) || 0;
            const lineTotal = calculateLineTotal(price, qty);
            return (
              <tr key={`${item.productId || i}-${i}`}>
                <td style={{ padding: '4px 0', verticalAlign: 'top' }}>
                  {item.name || 'Unnamed Item'}
                </td>
                <td style={{ padding: '4px 0', textAlign: 'center', verticalAlign: 'top' }}>
                  {qty} {item.unit || ''}
                </td>
                <td style={{ padding: '4px 0', textAlign: 'right', verticalAlign: 'top' }}>
                  {lineTotal.toLocaleString('en-IN', { minimumFractionDigits: lineTotal % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ borderBottom: '1px dashed black', marginBottom: '3mm' }}></div>

      <div style={{ marginBottom: '3mm' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
          <span>Subtotal:</span>
          <span>{currency}{subtotal.toLocaleString('en-IN', { minimumFractionDigits: subtotal % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}</span>
        </div>
        {discount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
            <span>Discount:</span>
            <span>-{currency}{discount.toLocaleString('en-IN', { minimumFractionDigits: discount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}</span>
          </div>
        )}
        {taxAmount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
            <span>{taxRate > 0 ? `GST (${taxRate}%):` : 'GST:'}</span>
            <span>{currency}{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: taxAmount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', margin: '4px 0', fontWeight: 'bold', fontSize: '14px' }}>
          <span>{refundedAmount > 0 || normalizedStatus === 'cancelled' ? 'GROSS TOTAL:' : 'TOTAL:'}</span>
          <span>{currency}{total.toLocaleString('en-IN', { minimumFractionDigits: total % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}</span>
        </div>
        {refundedAmount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
            <span>Refunded:</span>
            <span>-{currency}{refundedAmount.toLocaleString('en-IN', { minimumFractionDigits: refundedAmount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}</span>
          </div>
        )}
        {(refundedAmount > 0 || normalizedStatus === 'cancelled') && (
          <div style={{ display: 'flex', justifyContent: 'space-between', margin: '4px 0', fontWeight: 'bold', fontSize: '14px' }}>
            <span>NET TOTAL:</span>
            <span>{currency}{netTotal.toLocaleString('en-IN', { minimumFractionDigits: netTotal % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}</span>
          </div>
        )}
      </div>

      <div style={{ borderBottom: '1px dashed black', marginBottom: '3mm' }}></div>

      <div style={{ textAlign: 'center', marginTop: '5mm' }}>
        <p style={{ margin: '2px 0' }}>Payment: {paymentMethod}</p>
        <p style={{ margin: '2px 0' }}>Status: {paymentStatus}</p>
        {refundMethod && refundedAmount > 0 && (
          <p style={{ margin: '2px 0' }}>Refund Via: {refundMethod}</p>
        )}
        {sale.restocked === true && (
          <p style={{ margin: '2px 0', fontSize: '10px' }}>Stock Restored: YES</p>
        )}
        {actionReason && (
          <p style={{ margin: '4px 0', fontSize: '10px' }}>Reason: {actionReason}</p>
        )}
        {sale.notes && <p style={{ margin: '4px 0', fontSize: '10px' }}>Note: {sale.notes}</p>}
        <p style={{ marginTop: '5mm', fontWeight: 'bold' }}>THANK YOU!</p>
        <p style={{ fontSize: '10px' }}>Visit again</p>
      </div>

      <div style={{ height: '10mm' }}></div>
    </div>
  );
}
