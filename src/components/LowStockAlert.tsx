import React from 'react';
import { AlertCircle } from 'lucide-react';

export function LowStockAlert({ products }: { products: any[] }) {
  const lowStockProducts = products.filter(
    (p) => p.trackStock !== false && Number(p.stockQuantity) <= Number(p.minStockLevel ?? 5)
  );
  if (lowStockProducts.length === 0) return null;

  return (
    <div className="bg-white border border-[#E2E8F0]/85 p-5 rounded-[24px] shadow-bento">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="w-8 h-8 rounded-full bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
          <AlertCircle size={16} strokeWidth={1.85} />
        </span>
        <h3 className="text-[14px] font-semibold text-[#0F172A]">Low Stock Alert</h3>
      </div>
      <ul className="divide-y divide-[#EEF2F6]">
        {lowStockProducts.map((p) => (
          <li
            key={p.id}
            className="py-2.5 text-[14px] flex items-center justify-between gap-3"
          >
            <span className="text-[#0F172A] truncate">{p.name}</span>
            <span className="text-[12px] font-medium text-[#DC2626] bg-[#FEF2F2] px-2.5 py-0.5 rounded-full tabular-nums whitespace-nowrap">
              {p.stockQuantity} remaining
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
