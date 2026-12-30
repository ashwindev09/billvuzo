import React, { useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { format, subDays, isSameDay, startOfDay, endOfDay, startOfMonth, endOfMonth, isWithinInterval, subMonths } from 'date-fns';
import {
  ShoppingCart,
  Package,
  FileText,
  Plus,
  Search,
  MoreHorizontal,
  MoreVertical,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Wallet,
  CheckCircle2,
  Receipt,
  TrendingUp,
  ScanLine,
  AlertTriangle,
  Tag,
  Eye,
  BarChart2,
  Activity,
} from 'lucide-react';
import { CameraBarcodeScannerModal } from '../CameraBarcodeScannerModal';
import { useWorkspace } from '../../context/WorkspaceContext';
import { parseFirestoreDate } from '../../utils/date';
import { formatCurrency } from '../../lib/validation';
import { calculateOutstandingBalance, roundCurrency } from '../../lib/billing';
import { computePeriodProfitMetrics, computeProfitRollup, parseLocalMonthDate } from '../../lib/auditHelpers';
import { getNetSaleTotal, getRefundedAmount, isInactiveSaleStatus } from '../../lib/billPermissions';
import { getBrandPalette, isCafeThemeActive } from '../../lib/theme';
import { cn } from '../../lib/utils';
import { PageRoute, Product, Sale } from '../../types';
import { StatusBadge, EmptyState, TableSkeleton, Modal, primaryBtnClass, secondaryBtnClass } from '../ui/WorkspaceUI';

type FlowMode = 'revenue' | 'expenses' | 'net';
type FlowPeriod = 'yearly' | '30d' | '7d';

const AVATAR_TINTS = [
  'bg-[#EFF6FF] text-[#2563EB]',
  'bg-[#F0FDF4] text-[#16A34A]',
  'bg-[#FFFBEB] text-[#D97706]',
  'bg-[#F1F5F9] text-[#0F172A]',
  'bg-[#FEF2F2] text-[#DC2626]',
];

function getCurrencyCode(symbol: string): string {
  switch (symbol.trim()) {
    case '₹':
      return 'INR';
    case '$':
      return 'USD';
    case '€':
      return 'EUR';
    case '£':
      return 'GBP';
    case 'AED':
      return 'AED';
    default:
      return symbol.trim() || 'INR';
  }
}

function splitMoneyParts(amount: number, currency: string): { whole: string; frac: string } {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = formatCurrency(safe, currency);
  const dotIdx = formatted.lastIndexOf('.');
  if (dotIdx === -1) return { whole: formatted, frac: '' };
  return {
    whole: formatted.slice(0, dotIdx),
    frac: formatted.slice(dotIdx),
  };
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardView({
  onNavigate,
  onOpenMoreDrawer,
  onStartPosForClient,
  onOpenProductModal,
  onOpenInventorySearch,
  showToast,
}: {
  onNavigate: (route: PageRoute) => void;
  onOpenMoreDrawer: () => void;
  onStartPosForClient: (clientId: string) => void;
  onOpenProductModal: () => void;
  onOpenInventorySearch: (query: string) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { settings, sales, products, clients, purchases, expenses, payroll, dataLoading } = useWorkspace();
  const currency = settings?.currency || '₹';
  const currencyCode = getCurrencyCode(currency);
  const isCafeTheme = isCafeThemeActive(settings?.businessType, settings?.useBlueTheme);
  const palette = getBrandPalette(isCafeTheme);

  const [productQuery, setProductQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [flowMode, setFlowMode] = useState<FlowMode>('expenses');
  const [flowPeriod, setFlowPeriod] = useState<FlowPeriod>('yearly');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [trendPeriod, setTrendPeriod] = useState<'1d' | '7d' | '30d' | 'yearly'>('1d');
  const [trendSeries, setTrendSeries] = useState<'all' | 'revenue' | 'expenses'>('all');
  const [cashFlowChartType, setCashFlowChartType] = useState<'bar' | 'line'>('bar');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedProduct, setScannedProduct] = useState<Product | null>(null);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const customerScrollRef = useRef<HTMLDivElement>(null);

  const firstName = useMemo(() => {
    const raw = (settings?.userName || '').trim();
    return raw ? raw.split(/\s+/)[0] : '';
  }, [settings?.userName]);

  const metrics = useMemo(() => {
    const today = new Date();
    const activeSales = sales.filter((s) => !isInactiveSaleStatus(s.paymentStatus));
    const grossTotal = roundCurrency(activeSales.reduce((acc, s) => acc + getNetSaleTotal(s), 0));

    const todaySales = activeSales.filter((s) => {
      const d = parseFirestoreDate(s.createdAt);
      return d.getTime() > 0 && isSameDay(d, today);
    });
    const todayRevenue = roundCurrency(todaySales.reduce((acc, s) => acc + getNetSaleTotal(s), 0));

    const paidSales = sales.filter(
      (s) => s.paymentStatus === 'paid' || s.paymentStatus === 'partial_refund'
    );
    const paidTotal = roundCurrency(paidSales.reduce((acc, s) => acc + getNetSaleTotal(s), 0));

    const pendingSales = sales.filter(
      (s) => s.paymentStatus === 'pending' || s.paymentStatus === 'partial'
    );
    const pendingTotal = calculateOutstandingBalance(pendingSales);

    const totalExpenses = computeProfitRollup(sales, expenses, payroll).totalExpenses;
    const lowStockProducts = products.filter(
      (p) => p.trackStock !== false && Number(p.stockQuantity) <= Number(p.minStockLevel ?? 5)
    );

    return {
      grossTotal,
      activeCount: activeSales.length,
      todayRevenue,
      todayCount: todaySales.length,
      paidTotal,
      paidCount: paidSales.length,
      pendingTotal,
      pendingCount: pendingSales.length,
      totalExpenses,
      expenseCount: expenses.length,
      lowStockProducts,
    };
  }, [sales, products, expenses, payroll]);

  const matchingProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [products, productQuery]);

  const flowData = useMemo(() => {
    const today = new Date();
    const activeSales = sales.filter((s) => !isInactiveSaleStatus(s.paymentStatus));
    const collectedSales = activeSales.filter(
      (s) => s.paymentStatus === 'paid' || s.paymentStatus === 'partial_refund'
    );
    const receivedPurchases = purchases.filter((p) => p.status === 'received');
    const paidPayroll = payroll.filter((p) => p.status === 'paid');

    const getExpenseDate = (e: { date?: string; createdAt?: unknown }) => {
      if (e.date) {
        const parsed = parseFirestoreDate(e.date);
        if (parsed.getTime() > 0) return parsed;
      }
      return parseFirestoreDate(e.createdAt);
    };

    const getPayrollDate = (p: { month?: string; createdAt?: unknown }) => {
      const monthDate = parseLocalMonthDate(p.month);
      if (monthDate) return monthDate;
      return parseFirestoreDate(p.createdAt);
    };

    if (flowPeriod === 'yearly') {
      return Array.from({ length: 12 }).map((_, idx) => {
        const monthRef = subMonths(today, 11 - idx);
        const start = startOfMonth(monthRef);
        const end = endOfMonth(monthRef);
        const rev = activeSales
          .filter((s) => {
            const d = parseFirestoreDate(s.createdAt);
            return d.getTime() > 0 && isWithinInterval(d, { start, end });
          })
          .reduce((sum, s) => sum + getNetSaleTotal(s), 0);
        const collected = collectedSales
          .filter((s) => {
            const d = parseFirestoreDate(s.createdAt);
            return d.getTime() > 0 && isWithinInterval(d, { start, end });
          })
          .reduce((sum, s) => sum + getNetSaleTotal(s), 0);
        const exp =
          expenses
            .filter((e) => {
              const d = getExpenseDate(e);
              return d.getTime() > 0 && isWithinInterval(d, { start, end });
            })
            .reduce((sum, e) => sum + (Number(e.amount) || 0), 0) +
          paidPayroll
            .filter((p) => {
              const d = getPayrollDate(p);
              return d.getTime() > 0 && isWithinInterval(d, { start, end });
            })
            .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const poSpend = receivedPurchases
          .filter((po) => {
            const d = parseFirestoreDate(po.createdAt);
            return d.getTime() > 0 && isWithinInterval(d, { start, end });
          })
          .reduce((sum, po) => sum + (Number(po.total) || 0), 0);
        const val = flowMode === 'revenue' ? rev : flowMode === 'expenses' ? exp : collected - exp - poSpend;
        return {
          label: format(monthRef, 'MMM'),
          value: roundCurrency(val),
          rawValue: roundCurrency(val),
        };
      });
    }

    if (flowPeriod === '7d') {
      return Array.from({ length: 7 }).map((_, idx) => {
        const date = subDays(today, 6 - idx);
        const rev = activeSales
          .filter((s) => {
            const d = parseFirestoreDate(s.createdAt);
            return d.getTime() > 0 && isSameDay(d, date);
          })
          .reduce((sum, s) => sum + getNetSaleTotal(s), 0);
        const collected = collectedSales
          .filter((s) => {
            const d = parseFirestoreDate(s.createdAt);
            return d.getTime() > 0 && isSameDay(d, date);
          })
          .reduce((sum, s) => sum + getNetSaleTotal(s), 0);
        const exp =
          expenses
            .filter((e) => {
              const d = getExpenseDate(e);
              return d.getTime() > 0 && isSameDay(d, date);
            })
            .reduce((sum, e) => sum + (Number(e.amount) || 0), 0) +
          paidPayroll
            .filter((p) => {
              const d = getPayrollDate(p);
              return d.getTime() > 0 && isSameDay(d, date);
            })
            .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const poSpend = receivedPurchases
          .filter((po) => {
            const d = parseFirestoreDate(po.createdAt);
            return d.getTime() > 0 && isSameDay(d, date);
          })
          .reduce((sum, po) => sum + (Number(po.total) || 0), 0);
        const val = flowMode === 'revenue' ? rev : flowMode === 'expenses' ? exp : collected - exp - poSpend;
        return {
          label: format(date, 'EEE'),
          value: roundCurrency(val),
          rawValue: roundCurrency(val),
        };
      });
    }

    // 30-day grouped into 10 crisp 3-day buckets (full local day bounds)
    return Array.from({ length: 10 }).map((_, idx) => {
      const endRef = subDays(today, (9 - idx) * 3);
      const start = startOfDay(subDays(endRef, 2));
      const end = endOfDay(endRef);
      const rev = activeSales
        .filter((s) => {
          const d = parseFirestoreDate(s.createdAt);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        })
        .reduce((sum, s) => sum + getNetSaleTotal(s), 0);
      const collected = collectedSales
        .filter((s) => {
          const d = parseFirestoreDate(s.createdAt);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        })
        .reduce((sum, s) => sum + getNetSaleTotal(s), 0);
      const exp =
        expenses
          .filter((e) => {
            const d = getExpenseDate(e);
            return d.getTime() > 0 && isWithinInterval(d, { start, end });
          })
          .reduce((sum, e) => sum + (Number(e.amount) || 0), 0) +
        paidPayroll
          .filter((p) => {
            const d = getPayrollDate(p);
            return d.getTime() > 0 && isWithinInterval(d, { start, end });
          })
          .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      const poSpend = receivedPurchases
        .filter((po) => {
          const d = parseFirestoreDate(po.createdAt);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        })
        .reduce((sum, po) => sum + (Number(po.total) || 0), 0);
      const val = flowMode === 'revenue' ? rev : flowMode === 'expenses' ? exp : collected - exp - poSpend;
      return {
        label: format(endRef, 'dd MMM'),
        value: roundCurrency(val),
        rawValue: roundCurrency(val),
      };
    });
  }, [sales, purchases, expenses, payroll, flowMode, flowPeriod]);

  const flowTotal = useMemo(
    () => roundCurrency(flowData.reduce((sum, b) => sum + b.rawValue, 0)),
    [flowData]
  );

  const trendData = useMemo(() => {
    const today = new Date();
    const activeSales = sales.filter((s) => !isInactiveSaleStatus(s.paymentStatus));
    const paidPayroll = payroll.filter((p) => p.status === 'paid');

    const getExpenseDate = (e: { date?: string; createdAt?: unknown }) => {
      if (e.date) {
        const parsed = parseFirestoreDate(e.date);
        if (parsed.getTime() > 0) return parsed;
      }
      return parseFirestoreDate(e.createdAt);
    };

    const getPayrollDate = (p: { month?: string; createdAt?: unknown }) => {
      const monthDate = parseLocalMonthDate(p.month);
      if (monthDate) return monthDate;
      return parseFirestoreDate(p.createdAt);
    };

    if (trendPeriod === '1d') {
      const dayStart = startOfDay(today);
      return Array.from({ length: 12 }).map((_, idx) => {
        const hourStart = idx * 2;
        const start = new Date(
          dayStart.getFullYear(),
          dayStart.getMonth(),
          dayStart.getDate(),
          hourStart,
          0,
          0,
          0
        );
        const end = new Date(
          dayStart.getFullYear(),
          dayStart.getMonth(),
          dayStart.getDate(),
          hourStart + 1,
          59,
          59,
          999
        );
        const labelEnd = new Date(
          dayStart.getFullYear(),
          dayStart.getMonth(),
          dayStart.getDate(),
          (hourStart + 2) % 24,
          0,
          0,
          0
        );
        const periodSales = activeSales.filter((s) => {
          const d = parseFirestoreDate(s.createdAt);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const periodExpenses = expenses.filter((e) => {
          const rawDate = typeof e.date === 'string' ? e.date : '';
          const hasTime = rawDate.includes('T') || rawDate.includes(':');
          let d = getExpenseDate(e);
          if (!hasTime && d.getTime() > 0 && isSameDay(d, today)) {
            const created = parseFirestoreDate(e.createdAt);
            if (created.getTime() > 0 && isSameDay(created, today)) {
              d = created;
            }
          }
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const periodPayroll = paidPayroll.filter((p) => {
          const d = getPayrollDate(p);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const pm = computePeriodProfitMetrics(periodSales, periodExpenses, periodPayroll);
        return {
          label: format(start, 'ha'),
          fullLabel: `${format(today, 'EEE, MMM dd')} · ${format(start, 'h a')} - ${format(labelEnd, 'h a')}`,
          revenue: pm.grossSales,
          expenses: pm.totalExpenses,
          cogs: pm.cogs,
          missingCostItems: pm.missingCostItems,
          net: pm.netProfit,
          salesCount: periodSales.length,
        };
      });
    }

    if (trendPeriod === 'yearly') {
      return Array.from({ length: 12 }).map((_, idx) => {
        const monthRef = subMonths(today, 11 - idx);
        const start = startOfMonth(monthRef);
        const end = endOfMonth(monthRef);
        const periodSales = activeSales.filter((s) => {
          const d = parseFirestoreDate(s.createdAt);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const periodExpenses = expenses.filter((e) => {
          const d = getExpenseDate(e);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const periodPayroll = paidPayroll.filter((p) => {
          const d = getPayrollDate(p);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const pm = computePeriodProfitMetrics(periodSales, periodExpenses, periodPayroll);
        return {
          label: format(monthRef, 'MMM'),
          fullLabel: format(monthRef, 'MMMM yyyy'),
          revenue: pm.grossSales,
          expenses: pm.totalExpenses,
          cogs: pm.cogs,
          missingCostItems: pm.missingCostItems,
          net: pm.netProfit,
          salesCount: periodSales.length,
        };
      });
    }

    if (trendPeriod === '30d') {
      return Array.from({ length: 10 }).map((_, idx) => {
        const endRef = subDays(today, (9 - idx) * 3);
        const start = startOfDay(subDays(endRef, 2));
        const end = endOfDay(endRef);
        const periodSales = activeSales.filter((s) => {
          const d = parseFirestoreDate(s.createdAt);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const periodExpenses = expenses.filter((e) => {
          const d = getExpenseDate(e);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const periodPayroll = paidPayroll.filter((p) => {
          const d = getPayrollDate(p);
          return d.getTime() > 0 && isWithinInterval(d, { start, end });
        });
        const pm = computePeriodProfitMetrics(periodSales, periodExpenses, periodPayroll);
        return {
          label: format(endRef, 'dd MMM'),
          fullLabel: `${format(start, 'MMM dd')} - ${format(end, 'MMM dd')}`,
          revenue: pm.grossSales,
          expenses: pm.totalExpenses,
          cogs: pm.cogs,
          missingCostItems: pm.missingCostItems,
          net: pm.netProfit,
          salesCount: periodSales.length,
        };
      });
    }

    // Default 7 days
    return Array.from({ length: 7 }).map((_, idx) => {
      const date = subDays(today, 6 - idx);
      const periodSales = activeSales.filter((s) => {
        const d = parseFirestoreDate(s.createdAt);
        return d.getTime() > 0 && isSameDay(d, date);
      });
      const periodExpenses = expenses.filter((e) => {
        const d = getExpenseDate(e);
        return d.getTime() > 0 && isSameDay(d, date);
      });
      const periodPayroll = paidPayroll.filter((p) => {
        const d = getPayrollDate(p);
        return d.getTime() > 0 && isSameDay(d, date);
      });
      const pm = computePeriodProfitMetrics(periodSales, periodExpenses, periodPayroll);
      return {
        label: format(date, 'EEE'),
        fullLabel: format(date, 'EEEE, MMM dd'),
        revenue: pm.grossSales,
        expenses: pm.totalExpenses,
        cogs: pm.cogs,
        missingCostItems: pm.missingCostItems,
        net: pm.netProfit,
        salesCount: periodSales.length,
      };
    });
  }, [sales, expenses, payroll, trendPeriod]);

  const trendTotalRevenue = useMemo(
    () => roundCurrency(trendData.reduce((sum, d) => sum + d.revenue, 0)),
    [trendData]
  );
  const trendTotalExpenses = useMemo(
    () => roundCurrency(trendData.reduce((sum, d) => sum + d.expenses, 0)),
    [trendData]
  );
  const trendTotalCogs = useMemo(
    () => roundCurrency(trendData.reduce((sum, d) => sum + d.cogs, 0)),
    [trendData]
  );
  const trendMissingCostItems = useMemo(
    () => trendData.reduce((sum, d) => sum + d.missingCostItems, 0),
    [trendData]
  );
  const trendNetProfit = useMemo(
    () => roundCurrency(trendData.reduce((sum, d) => sum + d.net, 0)),
    [trendData]
  );

  const peakIndex = useMemo(() => {
    let bestIdx = -1;
    let bestVal = 0;
    flowData.forEach((b, i) => {
      if (b.value > bestVal) {
        bestVal = b.value;
        bestIdx = i;
      }
    });
    return bestIdx;
  }, [flowData]);

  const activeBarIdx = hoveredIdx !== null ? hoveredIdx : peakIndex;

  const quickCustomers = useMemo(() => {
    const recency = new Map<string, number>();
    sales.forEach((s) => {
      if (!s.clientId) return;
      const ms = parseFirestoreDate(s.createdAt).getTime();
      if (ms > (recency.get(s.clientId) || 0)) {
        recency.set(s.clientId, ms);
      }
    });
    return [...clients]
      .sort((a, b) => (recency.get(b.id) || 0) - (recency.get(a.id) || 0))
      .slice(0, 12);
  }, [clients, sales]);

  const heroMoney = splitMoneyParts(metrics.grossTotal, currency);

  if (dataLoading) {
    return (
      <div className="space-y-6">
        <div className="h-14 w-72 bg-white/80 rounded-2xl animate-pulse" />
        <div className="h-80 bg-white rounded-[24px] shadow-card animate-pulse" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 space-y-5">
            <div className="h-64 bg-white rounded-[24px] shadow-card animate-pulse" />
            <div className="h-80 bg-white rounded-[24px] shadow-card animate-pulse" />
          </div>
          <div className="xl:col-span-4 space-y-5">
            <div className="h-32 bg-white rounded-[24px] shadow-card animate-pulse" />
            <div className="h-80 bg-white rounded-[24px] shadow-card animate-pulse" />
          </div>
        </div>
        <TableSkeleton rows={4} cols={5} />
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Pinned Mobile Quick Action Shortcuts (hidden on desktop) */}
      <div className="grid grid-cols-2 gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="md:hidden flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 min-h-[48px] py-2.5 px-2.5 sm:px-4 rounded-[20px] bg-white border border-[#E2E8F0]/90 shadow-card text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] active:scale-[0.98] transition-all"
        >
          <span className="w-7 h-7 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <ScanLine size={15} strokeWidth={2.2} />
          </span>
          <span className="text-[12px] sm:text-[13px] font-semibold truncate">Scan Barcode</span>
        </button>
        <button
          type="button"
          onClick={onOpenProductModal}
          className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 min-h-[48px] py-2.5 px-2.5 sm:px-4 rounded-[20px] bg-white border border-[#E2E8F0]/90 shadow-card text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] active:scale-[0.98] transition-all"
        >
          <span className="w-7 h-7 rounded-full bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center shrink-0">
            <Plus size={15} strokeWidth={2.2} />
          </span>
          <span className="text-[12px] sm:text-[13px] font-semibold truncate">Add Product</span>
        </button>
      </div>

      {/* Greeting Row + Live Product Search Pill */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-[28px] sm:text-[34px] leading-[1.15] font-semibold tracking-[-0.03em] text-[#0F172A]">
            {firstName ? `${getGreeting()}, ${firstName}` : getGreeting()}
          </h1>
          <p className="text-[14px] text-[#64748B]">
            Stay on top of your bills, monitor stock, and track cash flow.
          </p>
        </div>

        {/* Live Product Search Pill */}
        <div className="relative w-full md:w-72 shrink-0">
          <Search
            size={16}
            strokeWidth={1.85}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[#94A3B8]"
          />
          <input
            type="text"
            value={productQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 160)}
            onChange={(e) => setProductQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && productQuery.trim()) {
                onOpenInventorySearch(productQuery.trim());
                setSearchFocused(false);
              }
            }}
            placeholder="Search product..."
            aria-label="Search product"
            className="w-full h-11 pl-11 pr-4 text-[13px] font-medium bg-white border border-[#E2E8F0]/90 rounded-full shadow-card text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] outline-none"
          />

          {searchFocused && productQuery.trim().length > 0 && (
            <div className="absolute right-0 left-0 mt-2 bg-white border border-[#E2E8F0] rounded-[20px] shadow-capsule py-2 z-40">
              {matchingProducts.length === 0 ? (
                <p className="px-4 py-3 text-[12px] text-[#94A3B8]">
                  No products match &ldquo;{productQuery}&rdquo;
                </p>
              ) : (
                <>
                  {matchingProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onOpenInventorySearch(p.name);
                        setProductQuery('');
                      }}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC]"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] font-mono truncate">
                          {p.sku} · {p.stockQuantity} {p.unit}
                        </p>
                      </div>
                      <span className="text-[12px] font-semibold text-[#2563EB] tabular-nums shrink-0">
                        {formatCurrency(p.sellingPrice, currency)}
                      </span>
                    </button>
                  ))}
                  <div className="border-t border-[#EEF2F6] mt-1 pt-1 px-2">
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onOpenInventorySearch(productQuery.trim());
                        setProductQuery('');
                      }}
                      className="w-full text-center text-[12px] font-semibold text-[#2563EB] hover:bg-[#EFF6FF] rounded-xl py-1.5"
                    >
                      View all in Inventory
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Empty Workspace Quick Start Strip */}
      {products.length === 0 && sales.length === 0 && (
        <div className="bg-white border border-[#DBEAFE] rounded-[24px] shadow-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">Your live workspace is ready</h2>
            <p className="text-[13px] text-[#64748B]">
              Add your first products in Inventory to start billing in POS right away.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onOpenProductModal}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full text-[13px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              <Plus size={15} strokeWidth={2} />
              Add First Product
            </button>
          </div>
        </div>
      )}

      {/* Top Today's Sales & Trend Line Graph Card */}
      <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-7 h-7 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <TrendingUp size={15} strokeWidth={2.2} />
              </span>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">Today's Sales</h2>
              <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
              <span className="text-[13px] font-medium text-[#64748B]">Sales Trend Line Graph</span>
            </div>
            <div className="flex items-baseline gap-2.5 flex-wrap pt-0.5">
              <span className="text-[30px] sm:text-[36px] leading-none font-bold tracking-[-0.03em] tabular-nums text-[#0F172A]">
                {formatCurrency(metrics.todayRevenue, currency)}
              </span>
              <span className="text-[13px] font-semibold text-[#16A34A] tabular-nums">
                {metrics.todayCount} invoice{metrics.todayCount === 1 ? '' : 's'} today
              </span>
              <span className="text-[12px] font-medium text-[#94A3B8] tabular-nums">
                {formatCurrency(trendTotalRevenue, currency)}{' '}
                {trendPeriod === '1d'
                  ? 'today'
                  : trendPeriod === '7d'
                    ? 'past 7 days'
                    : trendPeriod === '30d'
                      ? 'past 30 days'
                      : 'past 12 months'}
              </span>
            </div>
          </div>

          {/* Controls: Series Filters + Period Switcher */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto shrink-0">
            {/* Series filter */}
            <div className="inline-flex items-center p-1 bg-[#F4F6F9] border border-[#E2E8F0] rounded-full text-[12px] font-semibold text-[#475569] max-w-full overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setTrendSeries('all')}
                className={cn(
                  'px-2.5 sm:px-3 min-h-[34px] sm:min-h-0 sm:py-1 rounded-full transition-colors whitespace-nowrap',
                  trendSeries === 'all' ? 'bg-white text-[#0F172A] shadow-sm' : 'hover:text-[#2563EB]'
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setTrendSeries('revenue')}
                className={cn(
                  'px-2.5 sm:px-3 min-h-[34px] sm:min-h-0 sm:py-1 rounded-full transition-colors whitespace-nowrap',
                  trendSeries === 'revenue' ? 'bg-[#2563EB] text-white shadow-sm' : 'hover:text-[#2563EB]'
                )}
              >
                Sales
              </button>
              <button
                type="button"
                onClick={() => setTrendSeries('expenses')}
                className={cn(
                  'px-2.5 sm:px-3 min-h-[34px] sm:min-h-0 sm:py-1 rounded-full transition-colors whitespace-nowrap',
                  trendSeries === 'expenses'
                    ? isCafeTheme
                      ? 'bg-[#475569] text-white shadow-sm'
                      : 'bg-[#DC2626] text-white shadow-sm'
                    : 'hover:text-[#2563EB]'
                )}
              >
                Expenses
              </button>
            </div>

            {/* Time Period switcher */}
            <div className="inline-flex items-center p-1 bg-[#F4F6F9] border border-[#E2E8F0] rounded-full text-[12px] font-semibold text-[#475569] max-w-full overflow-x-auto no-scrollbar">
              {(['1d', '7d', '30d', 'yearly'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setTrendPeriod(p)}
                  className={cn(
                    'px-2.5 sm:px-3 min-h-[34px] sm:min-h-0 sm:py-1 rounded-full transition-colors whitespace-nowrap',
                    trendPeriod === p ? 'bg-[#0F172A] text-white shadow-sm' : 'hover:text-[#0F172A]'
                  )}
                >
                  {p === '1d' ? '1D' : p === '7d' ? '7D' : p === '30d' ? '30D' : '12M'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sub-metrics summary strip */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 pt-2 border-t border-[#EEF2F6] text-[12px]">
          <div className="min-w-0">
            <p className="text-[11px] text-[#64748B] truncate">Total Sales</p>
            <p className="font-bold tabular-nums text-[#2563EB] text-[13px] sm:text-[15px] truncate">
              {formatCurrency(trendTotalRevenue, currency)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#64748B] truncate">Total Expenses</p>
            <p
              className={cn(
                'font-bold tabular-nums text-[13px] sm:text-[15px] truncate',
                isCafeTheme ? 'text-[#475569]' : 'text-[#DC2626]'
              )}
            >
              {formatCurrency(trendTotalExpenses, currency)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#64748B] truncate">Net Margin</p>
            <p className={cn('font-bold tabular-nums text-[13px] sm:text-[15px] truncate', trendNetProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]')}>
              {formatCurrency(trendNetProfit, currency)}
            </p>
            <p className="text-[10.5px] text-[#64748B] truncate">
              {trendMissingCostItems > 0
                ? `Ex-GST · Cost not set for ${trendMissingCostItems} item${trendMissingCostItems === 1 ? '' : 's'}`
                : trendTotalCogs > 0
                  ? `Ex-GST · COGS ${formatCurrency(trendTotalCogs, currency)}`
                  : 'Ex-GST'}
            </p>
          </div>
        </div>

        {/* Spline Line Graph with Gradient Fill */}
        <div className="h-[220px] sm:h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 640, height: 260 }}>
            <AreaChart
              data={trendData}
              margin={{ top: 16, right: 10, left: -4, bottom: 0 }}
            >
              <defs>
                <linearGradient id="trendRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={palette.primary} stopOpacity={0.24} />
                  <stop offset="95%" stopColor={palette.primary} stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="trendExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={palette.expenseLine} stopOpacity={0.16} />
                  <stop offset="95%" stopColor={palette.expenseLine} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
              <XAxis
                dataKey="label"
                minTickGap={16}
                tick={{ fontSize: 11, fill: '#94A3B8', fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
                dy={6}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#94A3B8' }}
                axisLine={false}
                tickLine={false}
                width={44}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : String(v)
                }
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const d = payload[0]?.payload;
                  if (!d) return null;
                  return (
                    <div
                      className="text-white p-3 rounded-2xl shadow-capsule border text-[12px] space-y-1.5 min-w-[170px]"
                      style={{ backgroundColor: palette.tooltipBg, borderColor: palette.tooltipBorder }}
                    >
                      <p
                        className="text-[11px] font-medium border-b border-white/20 pb-1"
                        style={{ color: palette.tooltipMutedText }}
                      >
                        {d.fullLabel || d.label}
                      </p>
                      <div className="flex items-center justify-between gap-3 text-[12px]">
                        <span className="flex items-center gap-1.5 text-white/95">
                          <span className="w-2 h-2 rounded-full bg-white" />
                          Revenue
                        </span>
                        <span className="font-bold tabular-nums text-white">
                          {formatCurrency(d.revenue, currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-[12px]">
                        <span className="flex items-center gap-1.5 text-white/95">
                          <span
                            className="w-2 h-2 rounded-full ring-1 ring-white/50"
                            style={{ backgroundColor: palette.expenseDotOnTooltip }}
                          />
                          Expenses
                        </span>
                        <span className="font-bold tabular-nums text-white/95">
                          {formatCurrency(d.expenses, currency)}
                        </span>
                      </div>
                      {d.cogs > 0 && (
                        <div className="flex items-center justify-between gap-3 text-[12px]">
                          <span style={{ color: palette.tooltipMutedText }}>COGS</span>
                          <span className="font-semibold tabular-nums text-white/95">
                            {formatCurrency(d.cogs, currency)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3 text-[12px] pt-1 border-t border-white/20">
                        <span style={{ color: palette.tooltipMutedText }}>Net Profit (Ex-GST)</span>
                        <span
                          className="font-bold tabular-nums"
                          style={{ color: d.net >= 0 ? palette.tooltipPositiveText : palette.tooltipNegativeText }}
                        >
                          {formatCurrency(d.net, currency)}
                        </span>
                      </div>
                      {d.missingCostItems > 0 && (
                        <p className="text-[10.5px]" style={{ color: palette.tooltipMutedText }}>
                          Cost not set for {d.missingCostItems} item{d.missingCostItems === 1 ? '' : 's'}
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              {(trendSeries === 'all' || trendSeries === 'revenue') && (
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke={palette.primary}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#trendRevenueGrad)"
                  dot={{ r: 3, fill: palette.primary, strokeWidth: 1.5, stroke: '#FFFFFF' }}
                  activeDot={{ r: 6, fill: palette.primary, stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              )}
              {(trendSeries === 'all' || trendSeries === 'expenses') && (
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke={palette.expenseLine}
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  fillOpacity={1}
                  fill="url(#trendExpenseGrad)"
                  dot={{ r: 2.5, fill: palette.expenseLine }}
                  activeDot={{ r: 5, fill: palette.expenseLine, stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Main 12-Column Bento Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT REGION (8 cols): Hero + 2x2 KPIs + Cash Flow Chart */}
        <div className="xl:col-span-8 space-y-5">
          {/* Top Split Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Store Overview Hero Card */}
            <div className="lg:col-span-6 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-6 flex flex-col justify-between gap-5 sm:gap-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#0F172A]">Store Overview</h2>
                  <p className="text-[12px] text-[#94A3B8] mt-0.5">Total active billing revenue.</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('pos')}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] sm:h-9 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-semibold whitespace-nowrap shrink-0"
                >
                  New Sale
                  <Plus size={14} strokeWidth={2.2} />
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-[32px] sm:text-[38px] leading-none font-bold tracking-[-0.03em] tabular-nums text-[#0F172A]">
                    {heroMoney.whole}
                    {heroMoney.frac && (
                      <span className="text-[#94A3B8] font-semibold">{heroMoney.frac}</span>
                    )}
                  </span>
                  <span className="text-[12px] font-semibold text-[#94A3B8] uppercase">
                    {currencyCode}
                  </span>
                </div>
                <p className="text-[12px] text-[#94A3B8] tabular-nums">
                  {metrics.activeCount} active invoice{metrics.activeCount === 1 ? '' : 's'}
                </p>
              </div>

              {/* 3 Soft Rounded Quick Module Tiles */}
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    label: 'POS',
                    icon: ShoppingCart,
                    tint: 'bg-[#EFF6FF] text-[#2563EB]',
                    onClick: () => onNavigate('pos'),
                  },
                  {
                    label: 'Products',
                    icon: Package,
                    tint: 'bg-[#F0FDF4] text-[#16A34A]',
                    onClick: () => onNavigate('products'),
                  },
                  {
                    label: 'Invoices',
                    icon: FileText,
                    tint: 'bg-[#FFFBEB] text-[#D97706]',
                    onClick: () => onNavigate('invoices'),
                  },
                ].map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.label}
                      type="button"
                      onClick={tile.onClick}
                      className="flex flex-col items-center justify-center gap-2 py-3.5 px-2 rounded-[18px] bg-[#F4F6F9] hover:bg-[#EFF6FF] transition-colors"
                    >
                      <span
                        className={cn(
                          'w-9 h-9 rounded-full flex items-center justify-center',
                          tile.tint
                        )}
                      >
                        <Icon size={17} strokeWidth={1.9} />
                      </span>
                      <span className="text-[12px] font-semibold text-[#0F172A]">{tile.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2x2 Compact KPI Bento Grid (4-across row on tablet portrait) */}
            <div className="lg:col-span-6 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-2 gap-2.5 sm:gap-4">
              {[
                {
                  label: "Today's Sales",
                  value: formatCurrency(metrics.todayRevenue, currency),
                  caption: `${metrics.todayCount} today`,
                  captionTone: 'text-[#16A34A]',
                  icon: TrendingUp,
                  iconTone: 'bg-[#F0FDF4] text-[#16A34A]',
                  onClick: () => onNavigate('reports'),
                },
                {
                  label: 'Collected',
                  value: formatCurrency(metrics.paidTotal, currency),
                  caption: `${metrics.paidCount} paid`,
                  captionTone: 'text-[#2563EB]',
                  icon: CheckCircle2,
                  iconTone: 'bg-[#EFF6FF] text-[#2563EB]',
                  onClick: () => onNavigate('sales_history'),
                },
                {
                  label: 'Receivables',
                  value: formatCurrency(metrics.pendingTotal, currency),
                  caption:
                    metrics.pendingCount > 0
                      ? `${metrics.pendingCount} unpaid`
                      : 'All settled',
                  captionTone: metrics.pendingCount > 0 ? 'text-[#D97706]' : 'text-[#16A34A]',
                  icon: Wallet,
                  iconTone: 'bg-[#FFFBEB] text-[#D97706]',
                  onClick: () => onNavigate('invoices'),
                },
                {
                  label: 'Stock Alerts',
                  value: `${metrics.lowStockProducts.length}`,
                  caption:
                    metrics.lowStockProducts.length === 1
                      ? '1 low stock'
                      : `${metrics.lowStockProducts.length} low stock`,
                  captionTone:
                    metrics.lowStockProducts.length > 0 ? 'text-[#DC2626]' : 'text-[#64748B]',
                  icon: Package,
                  iconTone:
                    metrics.lowStockProducts.length > 0
                      ? 'bg-[#FEF2F2] text-[#DC2626]'
                      : 'bg-[#F1F5F9] text-[#64748B]',
                  onClick: () => {
                    onOpenInventorySearch('');
                    onNavigate('products');
                  },
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={kpi.onClick}
                    className="bg-white border border-[#E2E8F0]/85 rounded-[22px] shadow-card p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 hover:border-[#93C5FD] text-left transition-colors min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                        <span
                          className={cn(
                            'w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0',
                            kpi.iconTone
                          )}
                        >
                          <Icon size={14} strokeWidth={1.9} />
                        </span>
                        <span className="text-[12px] sm:text-[13px] font-medium text-[#475569] truncate">
                          {kpi.label}
                        </span>
                      </div>
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[#CBD5E1] shrink-0">
                        <ChevronRight size={13} strokeWidth={2} />
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 min-w-0">
                      <span className="text-[17px] sm:text-[22px] leading-tight font-bold tracking-[-0.02em] tabular-nums text-[#0F172A] truncate">
                        {kpi.value}
                      </span>
                      <span className={cn('text-[11px] font-semibold whitespace-nowrap', kpi.captionTone)}>
                        {kpi.caption}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wide Cash Flow Bar & Line Chart Card */}
          <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[13px] font-medium text-[#64748B]">Cash Flow</p>
                <p className="text-[26px] sm:text-[32px] leading-tight font-bold tracking-[-0.025em] tabular-nums text-[#0F172A]">
                  {formatCurrency(flowTotal, currency)}
                </p>
                {flowMode === 'net' && (
                  <p className="text-[11px] text-[#64748B]">
                    Collected − refunds − expenses − received purchase orders
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 self-start flex-wrap">
                {/* View type switcher: Bar vs Line */}
                <div className="inline-flex items-center p-1 bg-[#F4F6F9] border border-[#E2E8F0] rounded-full text-[12px] font-semibold text-[#475569]">
                  <button
                    type="button"
                    onClick={() => setCashFlowChartType('bar')}
                    className={cn(
                      'px-3 min-h-[34px] sm:min-h-0 sm:py-1 rounded-full transition-colors flex items-center gap-1.5',
                      cashFlowChartType === 'bar' ? 'bg-white text-[#0F172A] shadow-sm' : 'hover:text-[#2563EB]'
                    )}
                  >
                    <BarChart2 size={13} strokeWidth={2} />
                    <span>Bars</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCashFlowChartType('line')}
                    className={cn(
                      'px-3 min-h-[34px] sm:min-h-0 sm:py-1 rounded-full transition-colors flex items-center gap-1.5',
                      cashFlowChartType === 'line' ? 'bg-[#2563EB] text-white shadow-sm' : 'hover:text-[#2563EB]'
                    )}
                  >
                    <Activity size={13} strokeWidth={2} />
                    <span>Line</span>
                  </button>
                </div>

                <div className="relative inline-flex items-center">
                  <select
                    value={flowPeriod}
                    onChange={(e) => {
                      setFlowPeriod(e.target.value as FlowPeriod);
                      setHoveredIdx(null);
                    }}
                    aria-label="Chart period"
                    className="appearance-none h-10 sm:h-9 pl-4 pr-9 rounded-full border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A] hover:border-[#93C5FD] hover:text-[#2563EB] cursor-pointer outline-none"
                  >
                    <option value="yearly">Yearly</option>
                    <option value="30d">30 Days</option>
                    <option value="7d">7 Days</option>
                  </select>
                  <ChevronDown
                    size={14}
                    strokeWidth={2}
                    className="pointer-events-none absolute right-3 text-[#64748B]"
                  />
                </div>
              </div>
            </div>

            {/* Pill Mode Tabs */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'revenue', label: 'Revenue' },
                  { id: 'expenses', label: 'Expenses' },
                  { id: 'net', label: 'Net Cash' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFlowMode(tab.id);
                    setHoveredIdx(null);
                  }}
                  className={cn(
                    'px-3.5 min-h-[36px] sm:h-8 rounded-full text-[12px] font-semibold transition-colors',
                    flowMode === tab.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Chart Area: Bar or Line */}
            <div className="h-[230px] sm:h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 480, height: 250 }}>
                {cashFlowChartType === 'bar' ? (
                  <BarChart
                    data={flowData}
                    margin={{ top: 20, right: 6, left: -4, bottom: 0 }}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                    <XAxis
                      dataKey="label"
                      minTickGap={14}
                      tick={{ fontSize: 11, fill: '#94A3B8', fontWeight: 500 }}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#94A3B8' }}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                      tickFormatter={(v: number) =>
                        v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : String(v)
                      }
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(241, 245, 249, 0.55)', radius: 12 }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload || !payload.length) return null;
                        const raw = Number(payload[0]?.payload?.rawValue ?? payload[0]?.value ?? 0);
                        return (
                          <div
                            className="text-white px-3.5 py-2 rounded-full shadow-capsule text-[12px] font-bold tabular-nums flex items-center gap-2"
                            style={{ backgroundColor: isCafeTheme ? palette.tooltipBg : '#0F172A' }}
                          >
                            <span
                              className="font-medium"
                              style={{ color: isCafeTheme ? palette.tooltipMutedText : '#94A3B8' }}
                            >
                              {label}
                            </span>
                            <span>{formatCurrency(raw, currency)}</span>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="value"
                      radius={[12, 12, 6, 6]}
                      maxBarSize={42}
                      onMouseEnter={(_, index) => setHoveredIdx(index)}
                    >
                      {flowData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={
                            entry.rawValue < 0
                              ? index === activeBarIdx
                                ? palette.negativeBarActive
                                : palette.negativeBarInactive
                              : index === activeBarIdx
                                ? palette.primary
                                : palette.barInactive
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                ) : (
                  <AreaChart
                    data={flowData}
                    margin={{ top: 20, right: 10, left: -4, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="flowAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={palette.primary} stopOpacity={0.25} />
                        <stop offset="95%" stopColor={palette.primary} stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                    <XAxis
                      dataKey="label"
                      minTickGap={14}
                      tick={{ fontSize: 11, fill: '#94A3B8', fontWeight: 500 }}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#94A3B8' }}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                      tickFormatter={(v: number) =>
                        v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : String(v)
                      }
                    />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload || !payload.length) return null;
                        const raw = Number(payload[0]?.payload?.rawValue ?? payload[0]?.value ?? 0);
                        return (
                          <div
                            className="text-white px-3.5 py-2 rounded-full shadow-capsule text-[12px] font-bold tabular-nums flex items-center gap-2"
                            style={{ backgroundColor: isCafeTheme ? palette.tooltipBg : '#0F172A' }}
                          >
                            <span
                              className="font-medium"
                              style={{ color: isCafeTheme ? palette.tooltipMutedText : '#94A3B8' }}
                            >
                              {label}
                            </span>
                            <span>{formatCurrency(raw, currency)}</span>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={palette.primary}
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#flowAreaGrad)"
                      dot={{ r: 3, fill: palette.primary, strokeWidth: 1.5, stroke: '#FFFFFF' }}
                      activeDot={{ r: 6, fill: palette.primary, stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* RIGHT RAIL (4 cols): Quick Customers + Quick Actions + Free Unlimited */}
        <div className="xl:col-span-4 space-y-5">
          {/* Quick Customers Card */}
          <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[#0F172A]">Quick customers</h2>
                <p className="text-[12px] text-[#94A3B8]">Tap a customer to start billing</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('clients')}
                className="text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
              >
                All ({clients.length})
              </button>
            </div>

            {quickCustomers.length === 0 ? (
              <div className="flex items-center justify-between gap-3 py-2 px-3 rounded-2xl bg-[#F4F6F9]">
                <span className="text-[12px] text-[#64748B]">No customers added yet</span>
                <button
                  type="button"
                  onClick={() => onNavigate('clients')}
                  className="text-[12px] font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                >
                  Add customer
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div
                  ref={customerScrollRef}
                  className="flex-1 flex items-center gap-2.5 overflow-x-auto no-scrollbar px-1.5 py-1.5 -mx-1.5"
                >
                  {quickCustomers.map((c, idx) => {
                    const ini = c.name
                      .split(/\s+/)
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onStartPosForClient(c.id)}
                        title={`Bill ${c.name}`}
                        className="flex flex-col items-center gap-1.5 shrink-0 group p-0.5"
                      >
                        <span
                          className={cn(
                            'w-11 h-11 rounded-full flex items-center justify-center text-[13px] font-bold ring-2 transition-all',
                            idx === 0
                              ? 'ring-[#2563EB]'
                              : 'ring-transparent group-hover:ring-[#2563EB]',
                            AVATAR_TINTS[idx % AVATAR_TINTS.length]
                          )}
                        >
                          {ini || '?'}
                        </span>
                        <span className="text-[10px] font-medium text-[#64748B] max-w-[46px] truncate">
                          {c.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {quickCustomers.length > 4 && (
                  <button
                    type="button"
                    aria-label="Scroll customers"
                    onClick={() =>
                      customerScrollRef.current?.scrollBy({ left: 160, behavior: 'smooth' })
                    }
                    className="w-10 h-10 rounded-full bg-[#F4F6F9] hover:bg-[#EFF6FF] hover:text-[#2563EB] flex items-center justify-center text-[#475569] shrink-0"
                  >
                    <ChevronRight size={16} strokeWidth={2} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons + Quick Action Grid */}
          <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-5 space-y-4">
            {/* Dual Pill Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="h-11 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5"
              >
                New Sale
              </button>
              <button
                type="button"
                onClick={onOpenProductModal}
                className="h-11 rounded-full bg-[#F4F6F9] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[#0F172A] text-[13px] font-semibold flex items-center justify-center gap-1.5"
              >
                Add Product
              </button>
            </div>

            {/* Quick Action Tiles */}
            <div className="space-y-2.5 pt-1">
              <p className="text-[13px] font-semibold text-[#0F172A]">Quick Action</p>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'Invoices', icon: ArrowDownLeft, onClick: () => onNavigate('invoices') },
                  { label: 'Expenses', icon: ArrowUpRight, onClick: () => onNavigate('expenses') },
                  { label: 'More', icon: MoreVertical, onClick: onOpenMoreDrawer },
                ].map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.label}
                      type="button"
                      onClick={act.onClick}
                      className="flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-[18px] bg-[#F4F6F9] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[#0F172A] transition-colors"
                    >
                      <Icon size={17} strokeWidth={1.9} className="text-[#475569]" />
                      <span className="text-[12px] font-medium">{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Free Unlimited Workspace Badge Card */}
          <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#0F172A]">
                  Free Unlimited
                </h2>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0] whitespace-nowrap">
                  Free Forever · ₹0
                </span>
              </div>
              <p className="text-[13px] text-[#64748B] leading-relaxed">
                All POS, barcode labels, multi-warehouse, branch, and payroll tools are unlocked with no subscription limits.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full h-10 rounded-full bg-[#F4F6F9] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[#0F172A] text-[13px] font-semibold transition-colors"
            >
              Configure Modules
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Split: Recent Invoices + Stock Watchlist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="px-6 py-4 flex items-center justify-between border-b border-[#EEF2F6]">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">Recent Invoices</h2>
              <p className="text-[12px] text-[#94A3B8]">Latest billing activity across counters</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
            >
              View all
            </button>
          </div>

          {sales.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={ShoppingCart}
                title="No sales recorded yet"
                description="Open Point of Sale to ring up your first bill and see it appear live here."
                actionLabel="Open Point of Sale"
                onAction={() => onNavigate('pos')}
              />
            </div>
          ) : (
            <>
              {/* Mobile Recent Sales Feed */}
              <div className="md:hidden divide-y divide-[#EEF2F6]">
                {sales.slice(0, 6).map((sale) => (
                  <button
                    key={sale.id}
                    type="button"
                    onClick={() => setSelectedSale(sale)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] active:bg-[#EFF6FF] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center font-bold text-[12px] shrink-0">
                        {(sale.clientName || 'W').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#0F172A] truncate">
                          {sale.clientName || 'Walk-in Customer'}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                          <span className="font-mono">{sale.invoiceNumber}</span>
                          <span>·</span>
                          <span>
                            {(() => {
                              const d = parseFirestoreDate(sale.createdAt);
                              return d.getTime() > 0 ? format(d, 'MMM dd, HH:mm') : '—';
                            })()}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p className="text-[14px] font-bold tabular-nums text-[#0F172A]">
                        {formatCurrency(getNetSaleTotal(sale), currency)}
                      </p>
                      {getRefundedAmount(sale) > 0 && (
                        <p className="text-[10px] font-medium tabular-nums text-[#DC2626]">
                          -{formatCurrency(getRefundedAmount(sale), currency)} refunded
                        </p>
                      )}
                      <StatusBadge status={sale.paymentStatus} />
                    </div>
                  </button>
                ))}
              </div>

              {/* Desktop Recent Sales Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-[13px] text-left">
                  <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]">
                    <tr>
                      <th className="px-5 py-3 table-header-cell">Invoice</th>
                      <th className="px-4 py-3 table-header-cell">Customer</th>
                      <th className="px-4 py-3 table-header-cell">Date</th>
                      <th className="px-4 py-3 table-header-cell">Status</th>
                      <th className="px-5 py-3 table-header-cell text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6]">
                    {sales.slice(0, 6).map((sale) => (
                      <tr
                        key={sale.id}
                        onClick={() => setSelectedSale(sale)}
                        className="hover:bg-[#F8FAFC] cursor-pointer h-[44px]"
                      >
                        <td className="px-5 py-2.5 font-mono text-[12px] font-semibold text-[#0F172A] whitespace-nowrap">
                          {sale.invoiceNumber}
                        </td>
                        <td className="px-4 py-2.5 text-[#475569] truncate max-w-[180px]">
                          {sale.clientName || 'Walk-in Customer'}
                        </td>
                        <td className="px-4 py-2.5 text-[12px] text-[#94A3B8] tabular-nums whitespace-nowrap">
                          {(() => {
                            const d = parseFirestoreDate(sale.createdAt);
                            return d.getTime() > 0 ? format(d, 'MMM dd, HH:mm') : '—';
                          })()}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={sale.paymentStatus} />
                        </td>
                        <td className="px-5 py-2.5 text-right tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                          <span>{formatCurrency(getNetSaleTotal(sale), currency)}</span>
                          {getRefundedAmount(sale) > 0 && (
                            <span className="block text-[10px] font-medium text-[#DC2626]">
                              -{formatCurrency(getRefundedAmount(sale), currency)} refunded
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Low Stock Watchlist */}
        <div className="xl:col-span-4 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">Stock Watchlist</h2>
              <p className="text-[12px] text-[#94A3B8]">Items at or below alert level</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
            >
              Manage
            </button>
          </div>

          {metrics.lowStockProducts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-2">
              <span className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <Package size={20} strokeWidth={1.8} />
              </span>
              <p className="text-[14px] font-semibold text-[#0F172A]">Inventory looks healthy</p>
              <p className="text-[12px] text-[#94A3B8]">Low-stock SKUs will appear here automatically.</p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-64 pr-1">
              {metrics.lowStockProducts.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenInventorySearch(p.name)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F6F9] hover:bg-[#EFF6FF] flex items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#0F172A] truncate">{p.name}</p>
                    <p className="text-[11px] text-[#94A3B8] font-mono truncate">
                      {p.sku} · min {p.minStockLevel}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'tabular-nums text-[11px] font-semibold shrink-0 px-2.5 py-0.5 rounded-full border',
                      p.stockQuantity <= 0
                        ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                        : 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]'
                    )}
                  >
                    {p.stockQuantity} {p.unit}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Scanned Product Quick Modal */}
      {scannedProduct && (
        <Modal
          open={Boolean(scannedProduct)}
          title="Product Scanned"
          description="Barcode lookup result"
          onClose={() => setScannedProduct(null)}
          size="sm"
        >
          <div className="space-y-4">
            <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[16px] font-bold text-[#0F172A] truncate">{scannedProduct.name}</p>
                <p className="text-[12px] font-mono text-[#64748B]">{scannedProduct.sku}</p>
                {scannedProduct.barcode && (
                  <p className="text-[11px] font-mono text-[#94A3B8]">Barcode: {scannedProduct.barcode}</p>
                )}
              </div>
              <span className="text-[18px] font-bold tabular-nums text-[#2563EB] shrink-0">
                {formatCurrency(scannedProduct.sellingPrice, currency)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 bg-white border border-[#E2E8F0] rounded-xl">
                <p className="text-[11px] text-[#94A3B8]">Stock on hand</p>
                <p className="text-[16px] font-bold tabular-nums text-[#0F172A]">
                  {scannedProduct.stockQuantity} {scannedProduct.unit}
                </p>
              </div>
              <div className="p-3 bg-white border border-[#E2E8F0] rounded-xl">
                <p className="text-[11px] text-[#94A3B8]">Alert Level</p>
                <p className="text-[16px] font-bold tabular-nums text-[#0F172A]">
                  {scannedProduct.minStockLevel} {scannedProduct.unit}
                </p>
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setScannedProduct(null)}
                className={`${secondaryBtnClass} flex-1`}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetName = scannedProduct.name;
                  setScannedProduct(null);
                  onOpenInventorySearch(targetName);
                  onNavigate('products');
                }}
                className={`${primaryBtnClass} flex-1`}
              >
                View in Stock
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Selected Sale Detail Modal */}
      {selectedSale && (
        <Modal
          open={Boolean(selectedSale)}
          title={`Invoice ${selectedSale.invoiceNumber}`}
          description={
            (() => {
              const d = parseFirestoreDate(selectedSale.createdAt);
              return d.getTime() > 0 ? format(d, 'MMMM dd, yyyy · HH:mm') : undefined;
            })()
          }
          onClose={() => setSelectedSale(null)}
          size="md"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Customer</p>
                <p className="text-[14px] font-bold text-[#0F172A]">
                  {selectedSale.clientName || 'Walk-in Customer'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Status</p>
                <StatusBadge status={selectedSale.paymentStatus} />
              </div>
            </div>

            <div className="space-y-2 border border-[#E2E8F0] rounded-2xl p-3.5">
              <p className="text-[12px] font-semibold text-[#0F172A]">
                Items ({(selectedSale.items || []).length})
              </p>
              <div className="divide-y divide-[#EEF2F6] max-h-48 overflow-y-auto pr-1">
                {(selectedSale.items || []).map((item, idx) => (
                  <div key={idx} className="py-2 flex items-center justify-between text-[13px]">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#94A3B8]">
                        {item.quantity} × {formatCurrency(item.price, currency)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-[#0F172A] shrink-0">
                      {formatCurrency(item.quantity * item.price, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 bg-[#EFF6FF] border border-[#BFDBFE]/60 rounded-2xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-[#1E40AF]">
                  {getRefundedAmount(selectedSale) > 0 || isInactiveSaleStatus(selectedSale.paymentStatus)
                    ? 'Original Total'
                    : 'Total Amount'}
                </span>
                <span className="text-[18px] font-bold tabular-nums text-[#1E40AF]">
                  {formatCurrency(selectedSale.total, currency)}
                </span>
              </div>
              {getRefundedAmount(selectedSale) > 0 && (
                <div className="flex items-center justify-between text-[13px] text-[#DC2626]">
                  <span>Refunded</span>
                  <span className="font-semibold tabular-nums">
                    -{formatCurrency(getRefundedAmount(selectedSale), currency)}
                  </span>
                </div>
              )}
              {(getRefundedAmount(selectedSale) > 0 || isInactiveSaleStatus(selectedSale.paymentStatus)) && (
                <div className="pt-2 border-t border-[#BFDBFE]/70 flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#0F172A]">Net Retained Total</span>
                  <span className="text-[16px] font-bold tabular-nums text-[#0F172A]">
                    {formatCurrency(getNetSaleTotal(selectedSale), currency)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedSale(null)}
              className={`${primaryBtnClass} w-full`}
            >
              Close
            </button>
          </div>
        </Modal>
      )}

      {/* Camera Barcode Scanner Modal for Mobile Dashboard */}
      <CameraBarcodeScannerModal
        open={scannerOpen}
        onDetected={(code) => {
          setScannerOpen(false);
          const clean = code.trim();
          const matched = products.find(
            (p) => (p.barcode && p.barcode.trim() === clean) || p.sku.trim() === clean
          );
          if (matched) {
            setScannedProduct(matched);
            showToast?.(`Found: ${matched.name}`, 'success');
          } else {
            showToast?.(`No product found with barcode "${clean}".`, 'info');
          }
        }}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
