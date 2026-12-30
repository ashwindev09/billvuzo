import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ShoppingCart,
  Package,
  BarChart3,
  FileText,
  Users,
  Check,
  ChevronDown,
  LayoutDashboard,
  Settings,
  Plus,
  MoreHorizontal,
  Bell,
  Receipt,
  TrendingUp,
  Wallet,
  Clock,
  ShieldCheck,
  Coffee,
  Store,
  Printer,
  ScanLine,
} from 'lucide-react';
import bilvuzIconRedUrl from '../../assets/images/bilvuz_icon_red.png';
import { BrandMark } from '../BrandMark';
import { COMPARISON_ROWS, HOW_TO_STEPS, LANDING_FAQS } from '../../lib/seo';
import { primaryBtnClass, secondaryBtnClass } from '../ui/WorkspaceUI';
import {
  PublicSiteLayout,
  PublicPageKey,
  LandingSectionId,
  PublicLegalKey,
} from './PublicSiteLayout';

const HERO_MONTH_LABELS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] as const;

type HeroDemoMode = 'retail' | 'cafe';
type HeroCashFlowSeries = 'revenue' | 'expenses';

interface HeroDemoPreset {
  brandLabel: string;
  avatar: string;
  overviewTitle: string;
  overviewSubtitle: string;
  balanceWhole: string;
  balanceCents: string;
  balanceMeta: string;
  newActionLabel: string;
  quickActions: { label: string; icon: typeof ShoppingCart }[];
  kpis: {
    label: string;
    value: string;
    sub: string;
    icon: typeof Clock;
    tint: string;
  }[];
  customersTitle: string;
  customers: string[];
  planTitle: string;
  planDescription: string;
  planCtaLabel: string;
  modeCaption: string;
  cashFlow: Record<
    HeroCashFlowSeries,
    {
      total: string;
      months: { height: number; amount: string }[];
    }
  >;
}

const HERO_DEMO_DATA: Record<HeroDemoMode, HeroDemoPreset> = {
  retail: {
    brandLabel: 'Billvuz',
    avatar: 'AR',
    overviewTitle: 'Store Overview',
    overviewSubtitle: 'Live collected balance',
    balanceWhole: '₹1,48,250',
    balanceCents: '.00',
    balanceMeta: 'INR · 28 invoices',
    newActionLabel: 'New Sale',
    quickActions: [
      { label: 'POS', icon: ShoppingCart },
      { label: 'Stock', icon: Package },
      { label: 'Bills', icon: Receipt },
    ],
    kpis: [
      { label: 'Receivables', value: '₹18,900', sub: '3 pending', icon: Clock, tint: 'bg-[#FFFBEB] text-[#D97706]' },
      { label: 'Collected', value: '₹1,29,350', sub: '+14.2%', icon: ShieldCheck, tint: 'bg-[#EFF6FF] text-[#2563EB]' },
      { label: "Today's Sales", value: '₹24,600', sub: '6 bills', icon: TrendingUp, tint: 'bg-[#F0FDF4] text-[#16A34A]' },
      { label: 'Expenses', value: '₹14,200', sub: '4 entries', icon: Wallet, tint: 'bg-[#FEF2F2] text-[#DC2626]' },
    ],
    customersTitle: 'Quick Customers',
    customers: ['AT', 'MS', 'KM', 'NR', 'VL'],
    planTitle: 'Free Unlimited',
    planDescription: 'All POS, barcode, multi-warehouse & payroll tools unlocked.',
    planCtaLabel: 'All Features Included',
    modeCaption: 'Standard A4 GST invoices · Blue theme',
    cashFlow: {
      revenue: {
        total: '₹3,42,320.44',
        months: [
          { height: 38, amount: '₹20,110' },
          { height: 52, amount: '₹27,520' },
          { height: 66, amount: '₹34,930' },
          { height: 44, amount: '₹23,285' },
          { height: 58, amount: '₹30,695' },
          { height: 49, amount: '₹25,930' },
          { height: 64, amount: '₹33,870' },
          { height: 92, amount: '₹48,689' },
          { height: 54, amount: '₹28,580' },
          { height: 62, amount: '₹32,810' },
          { height: 48, amount: '₹25,401' },
          { height: 36, amount: '₹19,500' },
        ],
      },
      expenses: {
        total: '₹1,48,640.00',
        months: [
          { height: 32, amount: '₹9,420' },
          { height: 40, amount: '₹11,780' },
          { height: 46, amount: '₹13,540' },
          { height: 36, amount: '₹10,610' },
          { height: 52, amount: '₹15,310' },
          { height: 44, amount: '₹12,950' },
          { height: 48, amount: '₹14,130' },
          { height: 56, amount: '₹16,490' },
          { height: 42, amount: '₹12,360' },
          { height: 47, amount: '₹13,840' },
          { height: 34, amount: '₹10,010' },
          { height: 28, amount: '₹8,200' },
        ],
      },
    },
  },
  cafe: {
    brandLabel: 'Billvuz Cafe',
    avatar: 'BC',
    overviewTitle: 'Cafe Overview',
    overviewSubtitle: 'Live counter balance',
    balanceWhole: '₹86,420',
    balanceCents: '.00',
    balanceMeta: 'INR · 142 counter bills',
    newActionLabel: 'New Order',
    quickActions: [
      { label: 'POS', icon: ShoppingCart },
      { label: '80mm', icon: Printer },
      { label: 'Stock', icon: Package },
    ],
    kpis: [
      { label: 'Open Tables', value: '₹6,850', sub: '5 active', icon: Coffee, tint: 'bg-[#FEF2F2] text-[#DC2626]' },
      { label: 'Counter Collected', value: '₹79,570', sub: '+18.4%', icon: ShieldCheck, tint: 'bg-[#FEF2F2] text-[#DC2626]' },
      { label: "Today's Orders", value: '₹18,450', sub: '80mm · 48 bills', icon: Printer, tint: 'bg-[#F0FDF4] text-[#16A34A]' },
      { label: 'Kitchen Expenses', value: '₹9,800', sub: '6 entries', icon: Wallet, tint: 'bg-[#FFFBEB] text-[#D97706]' },
    ],
    customersTitle: 'Regular Guests',
    customers: ['AK', 'RD', 'SN', 'MK', 'PR'],
    planTitle: 'Free Cafe Unlimited',
    planDescription: '80mm thermal receipts, crimson counter theme & GST billing unlocked.',
    planCtaLabel: 'Start Cafe Mode Free',
    modeCaption: '80mm thermal receipts · Red Cafe theme',
    cashFlow: {
      revenue: {
        total: '₹4,18,950.00',
        months: [
          { height: 46, amount: '₹26,840' },
          { height: 55, amount: '₹32,120' },
          { height: 64, amount: '₹37,390' },
          { height: 58, amount: '₹33,880' },
          { height: 68, amount: '₹39,720' },
          { height: 62, amount: '₹36,210' },
          { height: 74, amount: '₹43,240' },
          { height: 94, amount: '₹54,920' },
          { height: 61, amount: '₹35,640' },
          { height: 66, amount: '₹38,560' },
          { height: 45, amount: '₹26,290' },
          { height: 24, amount: '₹14,140' },
        ],
      },
      expenses: {
        total: '₹1,62,400.00',
        months: [
          { height: 34, amount: '₹11,120' },
          { height: 41, amount: '₹13,410' },
          { height: 45, amount: '₹14,720' },
          { height: 39, amount: '₹12,750' },
          { height: 48, amount: '₹15,700' },
          { height: 43, amount: '₹14,060' },
          { height: 50, amount: '₹16,350' },
          { height: 58, amount: '₹18,960' },
          { height: 42, amount: '₹13,730' },
          { height: 44, amount: '₹14,390' },
          { height: 31, amount: '₹10,140' },
          { height: 22, amount: '₹7,070' },
        ],
      },
    },
  },
};

export function LandingView({
  onGetStarted,
  onSignIn,
  onOpenLegal,
  onNavigatePage,
  scrollTarget = null,
  onConsumeScrollTarget,
}: {
  onGetStarted: () => void;
  onSignIn: () => void;
  onOpenLegal: (page: PublicLegalKey) => void;
  onNavigatePage: (page: PublicPageKey, section?: LandingSectionId) => void;
  scrollTarget?: LandingSectionId | null;
  onConsumeScrollTarget?: () => void;
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [spotlightMode, setSpotlightMode] = useState<'cafe' | 'retail'>('cafe');
  const [heroMode, setHeroMode] = useState<HeroDemoMode>('retail');
  const [heroCashFlowMode, setHeroCashFlowMode] = useState<HeroCashFlowSeries>('revenue');
  const [selectedHeroMonth, setSelectedHeroMonth] = useState<number>(7);

  const isCafeHero = heroMode === 'cafe';
  const heroPreset = HERO_DEMO_DATA[heroMode];
  const heroSeries = heroPreset.cashFlow[heroCashFlowMode];

  useEffect(() => {
    if (!scrollTarget) return;
    const raf = window.requestAnimationFrame(() => {
      const el = document.getElementById(scrollTarget);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      onConsumeScrollTarget?.();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [scrollTarget, onConsumeScrollTarget]);

  return (
    <PublicSiteLayout
      activePage="landing"
      onNavigatePage={onNavigatePage}
      onGetStarted={onGetStarted}
      onSignIn={onSignIn}
      onOpenLegal={onOpenLegal}
    >
      {/* 2. Hero */}
      <section className="bento-canvas -mt-[68px] pt-[108px] pb-12 sm:pt-[140px] sm:pb-24 px-3.5 sm:px-6">
          <div className="max-w-[1200px] mx-auto">
            <div className="max-w-2xl mx-auto text-center space-y-5 sm:space-y-6">
              <div className="inline-flex max-w-full items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E2E8F0] shadow-sm text-[12px] font-medium text-[#475569] leading-snug">
                <span className={`w-2 h-2 rounded-full shrink-0 transition-colors ${isCafeHero ? 'bg-[#DC2626]' : 'bg-[#2563EB]'}`} />
                <span>100% Free Billing Software · Zero subscriptions</span>
              </div>
              <h1 className="text-[30px] sm:text-[50px] leading-[1.1] sm:leading-[1.08] font-bold tracking-tight text-[#0F172A] text-balance">
                Free billing software for shops, cafes, and growing teams.
              </h1>
              <p className="text-[15px] sm:text-[16px] text-[#475569] leading-relaxed max-w-xl mx-auto">
                Billvuz is free cloud billing software with live POS checkout, GST and non-GST invoicing, barcode inventory, and 80mm thermal or A4 PDF printing—free forever with no credit card required.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1 sm:pt-2 max-w-xs sm:max-w-none mx-auto">
                <button type="button" onClick={onGetStarted} className={`${primaryBtnClass} min-h-[44px] h-11 px-6`}>
                  <span>Create free account</span>
                  <ArrowRight size={16} strokeWidth={2} />
                </button>
                <a href="#cafe-spotlight" className={`${secondaryBtnClass} min-h-[44px] h-11 px-6`}>
                  Explore Cafe mode
                </a>
              </div>
            </div>

            {/* Bento Dashboard Preview Mockup */}
            <div
              id="product-preview"
              className={`mt-10 sm:mt-12 lg:mt-16 rounded-[22px] sm:rounded-[28px] shadow-capsule p-2.5 sm:p-5 border transition-colors duration-200 ${
                isCafeHero
                  ? 'bg-[#FFF5F5]/85 border-[#FECACA]'
                  : 'bg-white/75 border-[#E2E8F0]'
              }`}
            >
              {/* Mode Toggle Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-2.5 px-0.5 sm:px-1 pb-2.5 sm:pb-3">
                <div
                  role="tablist"
                  aria-label="Hero dashboard mode"
                  className="flex flex-wrap sm:inline-flex items-center gap-1 sm:gap-0 p-1 bg-white border border-[#E2E8F0] rounded-[20px] sm:rounded-full shadow-sm w-full sm:w-auto max-w-full"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroMode === 'retail'}
                    onClick={() => setHeroMode('retail')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] sm:min-h-0 sm:h-8 py-1.5 sm:py-0 rounded-[14px] sm:rounded-full text-[12px] font-semibold leading-tight text-center sm:whitespace-nowrap transition-colors ${
                      heroMode === 'retail'
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#2563EB]'
                    }`}
                  >
                    <Store size={13} strokeWidth={2} className="shrink-0" />
                    <span>Retail (Blue · A4)</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroMode === 'cafe'}
                    onClick={() => setHeroMode('cafe')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] sm:min-h-0 sm:h-8 py-1.5 sm:py-0 rounded-[14px] sm:rounded-full text-[12px] font-semibold leading-tight text-center sm:whitespace-nowrap transition-colors ${
                      heroMode === 'cafe'
                        ? 'bg-[#DC2626] text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#DC2626]'
                    }`}
                  >
                    <Coffee size={13} strokeWidth={2} className="shrink-0" />
                    <span>Cafe / Restaurant (Red · 80mm)</span>
                  </button>
                </div>
                <p className="text-[12px] font-medium text-[#64748B] px-1">
                  {heroPreset.modeCaption}
                </p>
              </div>

              <div
                className={`rounded-[18px] sm:rounded-[22px] border p-2.5 sm:p-5 space-y-3 sm:space-y-4 transition-colors duration-200 ${
                  isCafeHero
                    ? 'bg-gradient-to-br from-[#FFF7F7] via-[#FFFFFF] to-[#FEF2F2]/75 border-[#FECACA]/75'
                    : 'bento-canvas border-[#E2E8F0]/80'
                }`}
              >
                {/* Mock floating top header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {isCafeHero ? (
                      <img
                        src={bilvuzIconRedUrl}
                        alt="Billvuz Cafe red theme"
                        className="w-7 h-7 rounded-[8px] shadow-[0_4px_12px_rgba(220,38,38,0.28)]"
                      />
                    ) : (
                      <BrandMark className="w-7 h-7 rounded-[8px]" alt="Billvuz" />
                    )}
                    <span className="text-[13px] font-semibold text-[#0F172A] whitespace-nowrap">
                      {heroPreset.brandLabel}
                    </span>
                  </div>

                  <div className="hidden sm:flex items-center gap-1 bg-white border border-[#E2E8F0]/90 rounded-full px-1.5 py-1 shadow-sm text-[11px] font-medium text-[#64748B]">
                    <span
                      className={`px-3 py-1 rounded-full text-white transition-colors ${
                        isCafeHero ? 'bg-[#DC2626]' : 'bg-[#2563EB]'
                      }`}
                    >
                      Dashboard
                    </span>
                    <span className="px-3 py-1">POS</span>
                    <span className="px-3 py-1">Invoices</span>
                    <span className="px-3 py-1">Products</span>
                    <span className="px-3 py-1">Reports</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="w-7 h-7 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-[#475569]">
                      <Bell size={13} strokeWidth={1.75} />
                    </span>
                    <span className="w-7 h-7 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-[#475569]">
                      <Settings size={13} strokeWidth={1.75} />
                    </span>
                    <span
                      className={`w-7 h-7 rounded-full text-white text-[10px] font-semibold flex items-center justify-center transition-colors ${
                        isCafeHero ? 'bg-[#DC2626]' : 'bg-[#2563EB]'
                      }`}
                    >
                      {heroPreset.avatar}
                    </span>
                  </div>
                </div>

                {/* Mock Workspace Grid */}
                <div className="flex gap-3 sm:gap-4">
                  {/* Detached Floating Icon Rail */}
                  <aside className="hidden md:flex flex-col gap-3 shrink-0 pt-1">
                    <div className="bg-white border border-[#E2E8F0]/90 rounded-full p-1.5 shadow-sm flex flex-col items-center gap-1.5">
                      {[
                        { icon: LayoutDashboard, active: true },
                        { icon: ShoppingCart },
                        { icon: FileText },
                        { icon: Package },
                        { icon: Users },
                        { icon: BarChart3 },
                      ].map((item, idx) => {
                        const Icon = item.icon;
                        return (
                          <span
                            key={idx}
                            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                              item.active
                                ? `${isCafeHero ? 'bg-[#DC2626]' : 'bg-[#2563EB]'} text-white shadow-sm`
                                : 'text-[#64748B]'
                            }`}
                          >
                            <Icon size={14} strokeWidth={1.85} />
                          </span>
                        );
                      })}
                    </div>
                  </aside>

                  {/* Main Bento Content */}
                  <div className="flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
                    {/* Left 8 cols */}
                    <div className="lg:col-span-8 space-y-3 sm:space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4">
                        {/* Overview Hero Card */}
                        <div className="sm:col-span-5 bg-white border border-[#E2E8F0]/85 rounded-[18px] sm:rounded-[20px] p-3.5 sm:p-4 shadow-bento flex flex-col justify-between gap-3.5 sm:gap-4 min-w-0">
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="min-w-0">
                              <p className="text-[12px] font-semibold text-[#0F172A] truncate">{heroPreset.overviewTitle}</p>
                              <p className="text-[10px] text-[#94A3B8] truncate">{heroPreset.overviewSubtitle}</p>
                            </div>
                            <button
                              type="button"
                              onClick={onGetStarted}
                              className={`inline-flex items-center gap-1 px-3 sm:px-2.5 min-h-[36px] sm:min-h-0 py-1.5 sm:py-1 rounded-full text-white text-[10.5px] sm:text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                                isCafeHero ? 'bg-[#DC2626] hover:bg-[#B91C1C]' : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                              }`}
                            >
                              {heroPreset.newActionLabel} <Plus size={10} strokeWidth={2.5} />
                            </button>
                          </div>
                          <div>
                            <p className="text-[20px] sm:text-[22px] font-bold tracking-tight tabular-nums text-[#0F172A]">
                              {heroPreset.balanceWhole}
                              <span className="text-[#94A3B8] font-medium">{heroPreset.balanceCents}</span>
                            </p>
                            <p className="text-[10px] text-[#94A3B8] mt-0.5 tabular-nums">{heroPreset.balanceMeta}</p>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {heroPreset.quickActions.map((t) => {
                              const Icon = t.icon;
                              return (
                                <div
                                  key={t.label}
                                  className="bg-[#F4F6F9] rounded-xl py-2 flex flex-col items-center gap-1 text-[10px] font-medium text-[#475569]"
                                >
                                  <Icon
                                    size={13}
                                    strokeWidth={1.85}
                                    className={isCafeHero ? 'text-[#DC2626]' : 'text-[#2563EB]'}
                                  />
                                  <span className="whitespace-nowrap">{t.label}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* 2x2 KPI Grid */}
                        <div className="sm:col-span-7 grid grid-cols-2 gap-2 sm:gap-3">
                          {heroPreset.kpis.map((s) => {
                            const Icon = s.icon;
                            return (
                              <div
                                key={s.label}
                                className="bg-white border border-[#E2E8F0]/85 rounded-[16px] sm:rounded-[20px] p-2.5 sm:p-3.5 shadow-bento flex flex-col justify-between gap-2 min-w-0"
                              >
                                <div className="flex items-center justify-between gap-1.5 min-w-0">
                                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                    <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${s.tint}`}>
                                      <Icon size={12} strokeWidth={2} />
                                    </span>
                                    <span className="text-[11px] font-medium text-[#475569] truncate">{s.label}</span>
                                  </div>
                                  <MoreHorizontal size={12} className="text-[#CBD5E1] shrink-0 hidden sm:block" />
                                </div>
                                <div className="flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5 min-w-0">
                                  <span className="text-[13.5px] sm:text-[15px] font-bold tabular-nums text-[#0F172A]">{s.value}</span>
                                  <span className="text-[10px] font-medium text-[#64748B] whitespace-nowrap">{s.sub}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Cash Flow Bar Chart */}
                      <div className="bg-white border border-[#E2E8F0]/85 rounded-[18px] sm:rounded-[20px] p-3.5 sm:p-4 shadow-bento">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <div>
                            <p className="text-[12px] font-semibold text-[#0F172A]">Cash Flow</p>
                            <p className="text-[17px] sm:text-[18px] font-bold tabular-nums text-[#0F172A] leading-tight">
                              {heroSeries.total}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-pressed={heroCashFlowMode === 'revenue'}
                              onClick={() => setHeroCashFlowMode('revenue')}
                              className={`inline-flex items-center px-3 sm:px-2.5 min-h-[36px] sm:min-h-0 py-1.5 sm:py-1 rounded-full text-[11px] sm:text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                                heroCashFlowMode === 'revenue'
                                  ? `${isCafeHero ? 'bg-[#DC2626]' : 'bg-[#2563EB]'} text-white shadow-sm`
                                  : 'bg-[#F4F6F9] text-[#64748B] hover:text-[#0F172A]'
                              }`}
                            >
                              Revenue
                            </button>
                            <button
                              type="button"
                              aria-pressed={heroCashFlowMode === 'expenses'}
                              onClick={() => setHeroCashFlowMode('expenses')}
                              className={`inline-flex items-center px-3 sm:px-2.5 min-h-[36px] sm:min-h-0 py-1.5 sm:py-1 rounded-full text-[11px] sm:text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                                heroCashFlowMode === 'expenses'
                                  ? 'bg-[#475569] text-white shadow-sm'
                                  : 'bg-[#F4F6F9] text-[#64748B] hover:text-[#0F172A]'
                              }`}
                            >
                              Expenses
                            </button>
                            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#E2E8F0] text-[10px] font-medium text-[#475569] whitespace-nowrap shrink-0">
                              Yearly <ChevronDown size={10} />
                            </span>
                          </div>
                        </div>
                        <div className="flex items-end justify-between gap-1 sm:gap-2 h-28 pt-5 relative">
                          {heroSeries.months.map((m, idx) => {
                            const isSelected = idx === selectedHeroMonth;
                            const activeBarBg =
                              heroCashFlowMode === 'expenses'
                                ? 'bg-[#475569]'
                                : isCafeHero
                                  ? 'bg-[#DC2626]'
                                  : 'bg-[#2563EB]';
                            const idleBarBg = isCafeHero
                              ? 'bg-[#FEE2E2]/70 hover:bg-[#FECACA]'
                              : 'bg-[#EEF2F6] hover:bg-[#DCE4EE]';
                            const tooltipPosClass =
                              idx === 0
                                ? 'left-0'
                                : idx === 1
                                  ? 'left-0 sm:left-1/2 sm:-translate-x-1/2'
                                  : idx === 10
                                    ? 'right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2'
                                    : idx === 11
                                      ? 'right-0'
                                      : 'left-1/2 -translate-x-1/2';
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setSelectedHeroMonth(idx)}
                                aria-label={`Inspect ${HERO_MONTH_LABELS[idx]} ${heroCashFlowMode}: ${m.amount}`}
                                aria-pressed={isSelected}
                                className="flex-1 min-h-[44px] flex flex-col items-center gap-1.5 h-full justify-end relative group focus:outline-none"
                              >
                                {isSelected && (
                                  <span
                                    className={`absolute -top-6 ${tooltipPosClass} whitespace-nowrap px-2 py-0.5 rounded-full bg-[#0F172A] text-white text-[9px] font-semibold shadow-sm tabular-nums pointer-events-none z-10`}
                                  >
                                    {m.amount}
                                  </span>
                                )}
                                <div
                                  className={`w-full rounded-[6px] sm:rounded-[8px] transition-all duration-200 ${
                                    isSelected ? activeBarBg : idleBarBg
                                  }`}
                                  style={{ height: `${m.height}%` }}
                                />
                                <span
                                  className={`text-[9px] ${
                                    isSelected ? 'font-semibold text-[#0F172A]' : 'text-[#94A3B8] group-hover:text-[#475569]'
                                  }`}
                                >
                                  {HERO_MONTH_LABELS[idx]}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Right 4 cols */}
                    <div className="lg:col-span-4 flex flex-col gap-3 sm:gap-4">
                      {/* Quick Customers / Regular Guests */}
                      <div className="bg-white border border-[#E2E8F0]/85 rounded-[18px] sm:rounded-[20px] p-3.5 shadow-bento space-y-2.5">
                        <p className="text-[11px] font-semibold text-[#0F172A]">{heroPreset.customersTitle}</p>
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                          {heroPreset.customers.map((initials, i) => (
                            <span
                              key={initials}
                              className={`w-8 h-8 rounded-full text-[10px] font-semibold flex items-center justify-center shrink-0 transition-colors ${
                                i === 0
                                  ? isCafeHero
                                    ? 'bg-[#FEF2F2] text-[#DC2626] ring-2 ring-[#DC2626]/25'
                                    : 'bg-[#EFF6FF] text-[#2563EB] ring-2 ring-[#2563EB]/25'
                                  : 'bg-[#F4F6F9] text-[#475569]'
                              }`}
                            >
                              {initials}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Free Forever Status Card */}
                      <div className="flex-1 bg-white border border-[#E2E8F0]/85 rounded-[18px] sm:rounded-[20px] p-3.5 sm:p-4 shadow-bento flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[13px] font-bold text-[#0F172A]">{heroPreset.planTitle}</p>
                            <span className="text-[10px] font-semibold text-[#16A34A] bg-[#F0FDF4] px-2 py-0.5 rounded-full whitespace-nowrap">
                              ₹0 Forever
                            </span>
                          </div>
                          <p className="text-[11px] text-[#64748B] leading-relaxed">
                            {heroPreset.planDescription}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={onGetStarted}
                          className={`w-full min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 rounded-full text-white text-[12px] sm:text-[11px] font-semibold text-center transition-colors ${
                            isCafeHero ? 'bg-[#DC2626] hover:bg-[#B91C1C]' : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                          }`}
                        >
                          {heroPreset.planCtaLabel}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Capability Strip */}
        <section className="px-4 sm:px-6 pb-6 sm:pb-8">
          <div className="max-w-[1200px] mx-auto bg-white border border-[#E2E8F0]/85 rounded-[22px] sm:rounded-[24px] shadow-bento px-4 sm:px-6 py-4 sm:py-5 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 text-[13px] text-[#64748B] text-center sm:text-left">
            <span className="font-medium text-[#0F172A]">
              Free billing software built for retail, wholesale, pharmacies &amp; cafes
            </span>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 sm:gap-x-6 gap-y-2 tabular-nums">
              <span>₹0 forever</span>
              <span>A4 &amp; 80mm thermal</span>
              <span>GST 5 / 12 / 18 / 28%</span>
              <span>Real-time cloud sync</span>
              <span>Free CSV &amp; Sheets export</span>
            </div>
          </div>
        </section>

        {/* 4. Asymmetric Core Free Features */}
        <section id="features" className="scroll-mt-24 max-w-[1200px] mx-auto px-4 sm:px-6 py-12 sm:py-20 lg:py-24">
          <div className="max-w-2xl space-y-3 mb-8 sm:mb-12">
            <h2 className="text-[26px] sm:text-[32px] leading-tight font-bold tracking-tight text-[#0F172A]">
              What is included in Billvuz free billing software?
            </h2>
            <p className="text-[15px] sm:text-[16px] text-[#475569] leading-relaxed">
              Billvuz combines fast point-of-sale billing, GST-ready invoicing, inventory tracking, barcodes, expenses, payroll, and live 1D/7D/30D/12M sales charts in one free workspace with no paid add-ons.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5">
            {[
              {
                span: 'lg:col-span-7',
                icon: ShoppingCart,
                title: 'Fast Free Point of Sale & Barcode Checkout',
                desc: 'Search products, scan USB handheld barcodes on desktop or use camera scanning on mobile, apply flat or percent discounts, and complete customer billing in seconds with instant stock deduction.',
              },
              {
                span: 'lg:col-span-5',
                icon: FileText,
                title: 'Free A4 PDF & 80mm Thermal Receipts',
                desc: 'Switch between multi-page Standard A4 GST invoices and compact 80mm thermal receipts with full Unicode and Malayalam font support.',
              },
              {
                span: 'lg:col-span-4',
                icon: Package,
                title: 'Live Stock & Shelf Labels',
                desc: 'Inventory updates atomically on every sale, restocks automatically on received purchase orders, and generates free printable EAN-13 barcode sheets.',
              },
              {
                span: 'lg:col-span-4',
                icon: Users,
                title: 'Customers, Suppliers & Staff',
                desc: 'Store GSTIN numbers, track receivable and payable balances, manage branches, and record monthly staff salary payouts in one place.',
              },
              {
                span: 'lg:col-span-4',
                icon: BarChart3,
                title: '1D / 7D / 30D / 12M Analytics',
                desc: 'Monitor today’s hourly sales, default cash flow expenses, net margins, and export GST tax summaries to CSV or Google Sheets free.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className={`bento-card p-6 sm:p-7 space-y-3.5 ${item.span}`}
                >
                  <div className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                    <Icon size={20} strokeWidth={1.85} />
                  </div>
                  <h3 className="text-[17px] font-semibold text-[#0F172A]">{item.title}</h3>
                  <p className="text-[14px] text-[#475569] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4B. Interactive Cafe Red-Theme & 80mm Thermal Spotlight */}
        <section id="cafe-spotlight" className="scroll-mt-24 px-4 sm:px-6 pb-12 sm:pb-20 lg:pb-24">
          <div className="max-w-[1200px] mx-auto bg-white border border-[#E2E8F0]/85 rounded-[24px] sm:rounded-[28px] shadow-bento overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 p-5 sm:p-10 lg:p-12 flex flex-col justify-between gap-6">
                <div className="space-y-3.5 sm:space-y-4">
                  <div className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#DC2626]">
                    <Coffee size={15} strokeWidth={2.1} />
                    <span>Free Cafe &amp; Counter Mode</span>
                  </div>
                  <h2 className="text-[24px] sm:text-[34px] leading-[1.15] sm:leading-[1.12] font-bold tracking-tight text-[#0F172A]">
                    Built for cafes with an automatic red theme &amp; 80mm thermal receipts.
                  </h2>
                  <p className="text-[14.5px] sm:text-[15px] text-[#475569] leading-relaxed">
                    Choose <strong>Cafe</strong> or <strong>Cafe / Restaurant</strong> during first-time setup or inside Settings. Billvuz automatically switches your workspace and logo to a warm crimson red palette and opens completed POS invoices in <strong>80mm thermal receipt</strong> format by default—free forever.
                  </p>
                </div>

                <div className="space-y-4">
                  <div
                    role="tablist"
                    aria-label="Preview business theme"
                    className="flex flex-wrap sm:inline-flex items-center gap-1 sm:gap-0 p-1 bg-[#F4F6F9] border border-[#E2E8F0] rounded-[20px] sm:rounded-full text-[12.5px] sm:text-[13px] font-semibold w-full sm:w-auto max-w-full"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={spotlightMode === 'cafe'}
                      onClick={() => setSpotlightMode('cafe')}
                      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 min-h-[44px] sm:h-10 py-1.5 sm:py-0 rounded-[14px] sm:rounded-full leading-tight text-center transition-colors ${
                        spotlightMode === 'cafe'
                          ? 'bg-[#DC2626] text-white shadow-sm'
                          : 'text-[#475569] hover:text-[#DC2626]'
                      }`}
                    >
                      <Coffee size={14} strokeWidth={2} className="shrink-0" />
                      <span>Cafe (Red · 80mm)</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={spotlightMode === 'retail'}
                      onClick={() => setSpotlightMode('retail')}
                      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 min-h-[44px] sm:h-10 py-1.5 sm:py-0 rounded-[14px] sm:rounded-full leading-tight text-center transition-colors ${
                        spotlightMode === 'retail'
                          ? 'bg-[#2563EB] text-white shadow-sm'
                          : 'text-[#475569] hover:text-[#2563EB]'
                      }`}
                    >
                      <Store size={14} strokeWidth={2} className="shrink-0" />
                      <span>Retail (Blue · A4)</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] text-[#475569]">
                    <div className="flex items-start gap-2.5">
                      <Printer size={16} strokeWidth={1.9} className={spotlightMode === 'cafe' ? 'text-[#DC2626] shrink-0 mt-0.5' : 'text-[#2563EB] shrink-0 mt-0.5'} />
                      <span>Instant 80mm thermal receipt after checkout with A4 toggle anytime</span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <ScanLine size={16} strokeWidth={1.9} className={spotlightMode === 'cafe' ? 'text-[#DC2626] shrink-0 mt-0.5' : 'text-[#2563EB] shrink-0 mt-0.5'} />
                      <span>Works across Retail, Wholesale, Pharmacy, Cafe, and Services free</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Theme Preview Panel */}
              <div
                className={`lg:col-span-6 p-4 sm:p-10 flex items-center justify-center transition-colors duration-200 ${
                  spotlightMode === 'cafe'
                    ? 'bg-[#FEF2F2] border-t lg:border-t-0 lg:border-l border-[#FECACA]'
                    : 'bg-[#EFF6FF] border-t lg:border-t-0 lg:border-l border-[#BFDBFE]'
                }`}
              >
                <div className="w-full max-w-[360px] bg-white rounded-[22px] sm:rounded-[24px] border border-[#E2E8F0] shadow-capsule overflow-hidden">
                  {/* Mock App Bar */}
                  <div className="px-4 py-3 border-b border-[#EEF2F6] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {spotlightMode === 'cafe' ? (
                        <img
                          src={bilvuzIconRedUrl}
                          alt="Billvuz Cafe red theme logo"
                          className="w-7 h-7 rounded-[8px] shrink-0 shadow-[0_4px_12px_rgba(220,38,38,0.28)]"
                        />
                      ) : (
                        <BrandMark className="w-7 h-7 rounded-[8px] shrink-0" alt="Billvuz Retail blue theme logo" />
                      )}
                      <span className="text-[13px] font-semibold text-[#0F172A] truncate">
                        {spotlightMode === 'cafe' ? 'Brew Corner Cafe' : 'Harbor Retail Mart'}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-semibold text-white whitespace-nowrap shrink-0 ${
                        spotlightMode === 'cafe' ? 'bg-[#DC2626]' : 'bg-[#2563EB]'
                      }`}
                    >
                      {spotlightMode === 'cafe' ? 'Thermal 80mm' : 'Standard A4'}
                    </span>
                  </div>

                  {/* Mock Receipt / Invoice */}
                  <div className="p-4 sm:p-5 space-y-3 text-[12px]">
                    <div className="text-center pb-3 border-b border-dashed border-[#CBD5E1] space-y-0.5">
                      <p className="font-bold text-[#0F172A] text-[13px]">
                        {spotlightMode === 'cafe' ? 'INV-0148 · Counter Receipt' : 'INV-0482 · Tax Invoice (A4)'}
                      </p>
                      <p className="text-[#64748B] text-[11px]">
                        {spotlightMode === 'cafe'
                          ? '80mm Thermal Default · Cafe Red Theme'
                          : 'GST Compliant A4 PDF · Default Blue Theme'}
                      </p>
                    </div>
                    <div className="space-y-2 tabular-nums">
                      {(spotlightMode === 'cafe'
                        ? [
                            { item: 'Cold Brew Coffee × 2', amt: '₹320' },
                            { item: 'Butter Croissant × 1', amt: '₹140' },
                            { item: 'GST (5%)', amt: '₹23' },
                          ]
                        : [
                            { item: 'Cotton Kurta (SKU-104) × 2', amt: '₹1,798' },
                            { item: 'Canvas Tote Bag × 1', amt: '₹499' },
                            { item: 'GST (12%)', amt: '₹275.64' },
                          ]
                      ).map((row) => (
                        <div key={row.item} className="flex items-center justify-between gap-3 text-[#475569]">
                          <span className="min-w-0 truncate">{row.item}</span>
                          <span className="font-semibold text-[#0F172A] shrink-0">{row.amt}</span>
                        </div>
                      ))}
                    </div>
                    <div className="pt-3 border-t border-[#EEF2F6] flex items-center justify-between gap-3 font-bold text-[14px] tabular-nums">
                      <span className="text-[#0F172A]">Total Paid</span>
                      <span className={spotlightMode === 'cafe' ? 'text-[#DC2626]' : 'text-[#2563EB]'}>
                        {spotlightMode === 'cafe' ? '₹483' : '₹2,572.64'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onGetStarted}
                      className={`w-full min-h-[44px] h-11 sm:h-10 rounded-full text-white text-[12px] font-semibold transition-colors ${
                        spotlightMode === 'cafe'
                          ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                          : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                      }`}
                    >
                      {spotlightMode === 'cafe' ? 'Start free Cafe workspace' : 'Start free Retail workspace'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4C. Semantic Comparison Table (Mobile Cards + Desktop Semantic Table) */}
        <section id="compare" className="scroll-mt-24 max-w-[1200px] mx-auto px-4 sm:px-6 pb-12 sm:pb-20 lg:pb-24">
          <div className="max-w-2xl space-y-3 mb-6 sm:mb-8">
            <h2 className="text-[25px] sm:text-[32px] leading-tight font-bold tracking-tight text-[#0F172A]">
              How Billvuz compares to manual billing and paid apps
            </h2>
            <p className="text-[14.5px] sm:text-[15px] text-[#475569]">
              A straightforward breakdown of what you get free with Billvuz compared to paper books and subscription billing software.
            </p>
          </div>
          <div className="bento-card overflow-hidden">
            {/* Mobile Stacked Comparison Cards */}
            <div className="md:hidden divide-y divide-[#EEF2F6]">
              {COMPARISON_ROWS.map((row) => (
                <div key={row.feature} className="p-4 space-y-3">
                  <p className="text-[15px] font-semibold text-[#0F172A] leading-snug">
                    {row.feature}
                  </p>
                  <div className="rounded-[14px] bg-[#EFF6FF]/65 border border-[#BFDBFE]/70 px-3.5 py-2.5 space-y-0.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2563EB]">
                      Billvuz (Free)
                    </p>
                    <p className="text-[13.5px] font-semibold text-[#0F172A] flex items-start gap-2">
                      <Check size={14} strokeWidth={2.5} className="text-[#16A34A] shrink-0 mt-0.5" />
                      <span>{row.billvuz}</span>
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-[12.5px] pt-0.5">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] font-medium text-[#94A3B8]">Manual Books</p>
                      <p className="text-[#475569] leading-snug">{row.manual}</p>
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] font-medium text-[#94A3B8]">Paid Billing Apps</p>
                      <p className="text-[#475569] leading-snug">{row.paidApps}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Semantic Comparison Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[680px] text-left border-collapse text-[14px]">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                    <th className="px-5 py-4 font-semibold text-[#0F172A]">Feature</th>
                    <th className="px-5 py-4 font-medium text-[#64748B]">Manual Books</th>
                    <th className="px-5 py-4 font-medium text-[#64748B]">Paid Billing Apps</th>
                    <th className="px-5 py-4 font-semibold text-[#2563EB] bg-[#EFF6FF]/60">Billvuz (Free)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <td className="px-5 py-4 font-medium text-[#0F172A]">{row.feature}</td>
                      <td className="px-5 py-4 text-[#64748B]">{row.manual}</td>
                      <td className="px-5 py-4 text-[#64748B]">{row.paidApps}</td>
                      <td className="px-5 py-4 font-semibold text-[#0F172A] bg-[#EFF6FF]/35">
                        <span className="inline-flex items-center gap-2">
                          <Check size={14} strokeWidth={2.5} className="text-[#16A34A] shrink-0" />
                          <span>{row.billvuz}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 5. How It Works (3 Steps — Synced with HowTo JSON-LD) */}
        <section id="how-it-works" className="scroll-mt-24 px-4 sm:px-6 py-6 sm:py-10">
          <div className="max-w-[1200px] mx-auto bg-white border border-[#E2E8F0]/85 rounded-[24px] sm:rounded-[28px] shadow-bento p-5 sm:p-12">
            <div className="max-w-xl space-y-2.5 sm:space-y-3 mb-7 sm:mb-10">
              <h2 className="text-[25px] sm:text-[32px] leading-tight font-bold tracking-tight text-[#0F172A]">
                Start free billing in three steps
              </h2>
              <p className="text-[14.5px] sm:text-[16px] text-[#475569]">
                No complex onboarding, installation delays, or spreadsheet imports required.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {HOW_TO_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="bg-[#F4F6F9] rounded-[20px] sm:rounded-[22px] p-5 sm:p-6 space-y-3"
                >
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#2563EB] text-white text-[12px] font-semibold tabular-nums">
                    {step.num}
                  </span>
                  <h3 className="text-[17px] sm:text-[18px] font-semibold text-[#0F172A]">{step.name}</h3>
                  <p className="text-[14px] text-[#475569] leading-relaxed">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. 100% Free Forever */}
        <section id="free-forever" className="scroll-mt-24 max-w-[1200px] mx-auto px-4 sm:px-6 py-12 sm:py-20 lg:py-24">
          <div className="max-w-xl mx-auto text-center space-y-3 mb-8 sm:mb-12">
            <h2 className="text-[26px] sm:text-[32px] leading-tight font-bold tracking-tight text-[#0F172A]">
              100% free forever for every business
            </h2>
            <p className="text-[15px] sm:text-[16px] text-[#475569]">
              No subscriptions, no locked modules, and no per-outlet fees. Every tool is included from day one.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5 bg-white rounded-[24px] p-5 sm:p-8 shadow-bento flex flex-col justify-between gap-7 sm:gap-8 border border-[#2563EB] ring-2 ring-[#2563EB]/15">
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-[20px] font-semibold text-[#0F172A]">Free Unlimited</h3>
                    <p className="text-[14px] text-[#475569] mt-1">
                      Complete workspace access for shops, distributors, and teams.
                    </p>
                  </div>
                  <span className="px-3 py-1 text-[11px] font-semibold text-[#16A34A] bg-[#F0FDF4] rounded-full border border-[#BBF7D0] whitespace-nowrap shrink-0">
                    Full Access
                  </span>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-[40px] font-bold tabular-nums text-[#0F172A] tracking-tight">
                    ₹0
                  </span>
                  <span className="text-[14px] text-[#64748B]">forever · no credit card needed</span>
                </div>

                <ul className="space-y-3 border-t border-[#EEF2F6] pt-5 text-[14px] text-[#475569]">
                  {[
                    'Unlimited products, customers & GST invoices',
                    'Live POS, barcode generator & handheld scanner',
                    'Multi-warehouse stock & supplier purchase orders',
                    'Branches, staff directory & payroll tracking',
                    'Real-time cloud sync, CSV & Sheets export',
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                        <Check size={12} strokeWidth={2.5} />
                      </span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={onGetStarted}
                className={`${primaryBtnClass} w-full h-11`}
              >
                <span>Create free workspace</span>
                <ArrowRight size={16} strokeWidth={2} />
              </button>
            </div>

            <div className="lg:col-span-7 bg-white rounded-[24px] p-5 sm:p-8 shadow-bento border border-[#E2E8F0]/85 flex flex-col justify-between gap-6">
              <div className="space-y-1.5">
                <h3 className="text-[18px] font-semibold text-[#0F172A]">
                  Everything unlocked out of the box
                </h3>
                <p className="text-[14px] text-[#475569]">
                  Enable only the modules your counter needs in Settings — every feature works without paywalls.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                {[
                  {
                    title: 'POS & GST Invoicing',
                    desc: 'Fast checkout with customer auto-fill, discounts, A4 multi-page PDFs, and 80mm thermal receipts.',
                  },
                  {
                    title: 'Inventory & Barcodes',
                    desc: 'Categorized products, EAN-13 barcode generation, printable shelf labels, and low-stock watchlists.',
                  },
                  {
                    title: 'Supply & Warehouses',
                    desc: 'Manage vendors, create purchase orders, receive stock cleanly, and track storage locations.',
                  },
                  {
                    title: 'Branches & Payroll',
                    desc: 'Run multiple retail outlets, maintain staff profiles, record monthly salary payouts, and track expenses.',
                  },
                ].map((block) => (
                  <div key={block.title} className="bg-[#F4F6F9] rounded-[18px] p-4 sm:p-5 space-y-2">
                    <p className="text-[14px] font-semibold text-[#0F172A]">{block.title}</p>
                    <p className="text-[13px] text-[#475569] leading-relaxed">{block.desc}</p>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-[#EEF2F6] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px] text-[#64748B]">
                <span>Real-time Cloud Firestore sync included</span>
                <span className="font-medium text-[#2563EB]">Zero hidden fees</span>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Answer-First FAQ (Synced 1:1 with FAQPage JSON-LD) */}
        <section id="faq" className="scroll-mt-24 max-w-3xl mx-auto px-4 sm:px-6 pb-12 sm:pb-20 lg:pb-24">
          <div className="text-center space-y-3 mb-8 sm:mb-10">
            <h2 className="text-[26px] sm:text-[32px] leading-tight font-bold tracking-tight text-[#0F172A]">
              Frequently asked questions
            </h2>
            <p className="text-[15px] sm:text-[16px] text-[#475569]">
              Direct answers about free billing, GST invoicing, Cafe thermal mode, and data sync.
            </p>
          </div>

          <div className="bento-card divide-y divide-[#EEF2F6] overflow-hidden">
            {LANDING_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-4 sm:px-6 py-4 sm:py-5 min-h-[56px] flex items-center justify-between gap-4 text-left hover:bg-[#F8FAFC] transition-colors"
                  >
                    <span className="text-[14.5px] sm:text-[15px] font-medium text-[#0F172A]">{item.q}</span>
                    <ChevronDown
                      size={18}
                      strokeWidth={1.75}
                      className={`text-[#94A3B8] shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-[#2563EB]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 sm:px-6 pb-5 text-[14px] text-[#475569] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 8. Final CTA Band */}
        <section className="px-4 sm:px-6 pb-12 sm:pb-16">
          <div className="max-w-[1200px] mx-auto bg-[#EFF6FF] border border-[#BFDBFE]/70 rounded-[24px] sm:rounded-[28px] px-5 sm:px-6 py-10 sm:py-20 text-center space-y-5 sm:space-y-6">
            <h2 className="text-[25px] sm:text-[32px] leading-tight font-bold tracking-tight text-[#0F172A] max-w-xl mx-auto">
              Switch to free billing software today
            </h2>
            <p className="text-[14.5px] sm:text-[16px] text-[#475569] max-w-lg mx-auto">
              Create your free Billvuz workspace in under a minute and start printing A4 GST invoices or Cafe 80mm thermal receipts right away.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2 max-w-xs sm:max-w-none mx-auto">
              <button type="button" onClick={onGetStarted} className={`${primaryBtnClass} h-11 px-6`}>
                <span>Create free account</span>
                <ArrowRight size={16} strokeWidth={2} />
              </button>
              <button type="button" onClick={onSignIn} className={`${secondaryBtnClass} h-11 px-6`}>
                Log in
              </button>
            </div>
          </div>
        </section>
    </PublicSiteLayout>
  );
}
