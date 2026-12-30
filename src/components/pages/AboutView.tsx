import React from 'react';
import {
  ArrowRight,
  ShoppingCart,
  FileText,
  Warehouse,
  Smartphone,
  ShieldCheck,
  Zap,
  Layers,
  HeartHandshake,
} from 'lucide-react';
import {
  PublicSiteLayout,
  PublicPageKey,
  LandingSectionId,
  PublicLegalKey,
} from './PublicSiteLayout';
import { primaryBtnClass, secondaryBtnClass } from '../ui/WorkspaceUI';

const CORE_VALUES = [
  {
    index: '01.',
    title: 'Clarity over clutter',
    description:
      'Billing counters move fast. Every screen in Billvuz removes visual noise so staff issue accurate bills, locate stock, and read totals in seconds.',
    icon: Layers,
    span: 'md:col-span-7',
  },
  {
    index: '02.',
    title: 'Free forever, no traps',
    description:
      'Core billing, GST invoicing, inventory, payroll, and barcode printing stay open to every business without invoice caps or surprise paywalls.',
    icon: HeartHandshake,
    span: 'md:col-span-5',
  },
  {
    index: '03.',
    title: 'Real-time accuracy',
    description:
      'Every sale updates stock atomically and syncs live across your signed-in browsers so inventory numbers always reflect what sits on the shelf.',
    icon: Zap,
    span: 'md:col-span-5',
  },
  {
    index: '04.',
    title: 'Built for everyday privacy',
    description:
      'Each store runs inside an isolated workspace secured by authenticated cloud rules, with formula-safe CSV exports so you always own your records.',
    icon: ShieldCheck,
    span: 'md:col-span-7',
  },
];

const PRODUCT_HIGHLIGHTS = [
  {
    title: 'Fast POS & Live Inventory',
    description:
      'Scan barcodes, apply GST-inclusive or exclusive rates, accept split payments, and keep stock synced across products automatically.',
    icon: ShoppingCart,
  },
  {
    title: 'A4 PDF & 80mm Thermal Receipts',
    description:
      'Generate crisp multi-page A4 invoices and compact thermal receipts with full Unicode and Malayalam font support ready to share or print.',
    icon: FileText,
  },
  {
    title: 'Warehouses, Branches & Payroll',
    description:
      'Track suppliers, purchase orders, operating expenses, staff directories, and monthly payroll cycles inside one connected workspace.',
    icon: Warehouse,
  },
  {
    title: 'Mobile Companion Workspace',
    description:
      'Check your live dashboard, adjust shelf stock with quick steppers, scan barcodes using your phone camera, and create invoices on the go.',
    icon: Smartphone,
  },
];

export function AboutView({
  onNavigatePage,
  onGetStarted,
  onSignIn,
  onOpenLegal,
}: {
  onNavigatePage: (page: PublicPageKey, section?: LandingSectionId) => void;
  onGetStarted: () => void;
  onSignIn: () => void;
  onOpenLegal: (page: PublicLegalKey) => void;
}) {
  return (
    <PublicSiteLayout
      activePage="about"
      onNavigatePage={onNavigatePage}
      onGetStarted={onGetStarted}
      onSignIn={onSignIn}
      onOpenLegal={onOpenLegal}
    >
      {/* 1. Mission Hero */}
      <section className="bento-canvas -mt-[68px] pt-[108px] pb-12 sm:pt-[144px] sm:pb-20 px-4 sm:px-6">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-[13px] font-semibold text-[#2563EB] tracking-[-0.01em]">
              About Billvuz
            </p>
            <h1 className="text-[30px] sm:text-[48px] leading-[1.1] sm:leading-[1.08] font-bold tracking-[-0.035em] text-[#0F172A] max-w-2xl text-balance">
              Practical billing software built for real shop counters.
            </h1>
            <p className="text-[15px] sm:text-[17px] leading-[1.65] text-[#475569] max-w-xl">
              Our mission is simple: give independent retailers, wholesalers, and service businesses a calm, fast, and completely free workspace to manage GST billing, stock, and everyday accounting.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 max-w-xs sm:max-w-none">
              <button
                type="button"
                onClick={onGetStarted}
                className={`${primaryBtnClass} min-h-[44px] h-11 px-6`}
              >
                <span>Start free workspace</span>
                <ArrowRight size={16} strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('contact')}
                className={`${secondaryBtnClass} min-h-[44px] h-11 px-6`}
              >
                Contact our team
              </button>
            </div>
          </div>

          {/* Right editorial statement card */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-[#E2E8F0]/90 rounded-[24px] sm:rounded-[28px] shadow-card p-5 sm:p-8 space-y-5 sm:space-y-6">
              <div className="space-y-1.5">
                <p className="text-[12px] font-semibold text-[#64748B]">Our promise</p>
                <p className="text-[26px] sm:text-[32px] font-bold tracking-[-0.03em] text-[#0F172A] tabular-nums">
                  100% Free Forever
                </p>
              </div>
              <div className="divide-y divide-[#EEF2F6] text-[13.5px] sm:text-[14px]">
                <div className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="text-[#64748B]">Invoice &amp; product limits</span>
                  <span className="font-semibold text-[#0F172A]">Unlimited</span>
                </div>
                <div className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="text-[#64748B]">Tax modes</span>
                  <span className="font-semibold text-[#0F172A]">GST &amp; Non-GST</span>
                </div>
                <div className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="text-[#64748B]">Print formats</span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">A4 &amp; 80mm Thermal</span>
                </div>
                <div className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="text-[#64748B]">Data sync</span>
                  <span className="font-semibold text-[#0F172A]">Real-time cloud</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Our Story */}
      <section className="px-4 sm:px-6 py-12 sm:py-20 bg-white border-y border-[#E2E8F0]/80">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-2.5 sm:space-y-3">
            <h2 className="text-[25px] sm:text-[34px] leading-[1.15] font-bold tracking-[-0.03em] text-[#0F172A]">
              Why we built Billvuz
            </h2>
            <p className="text-[14px] text-[#64748B] leading-relaxed">
              Less time wrestling spreadsheets and renewal bills. More time serving customers.
            </p>
          </div>
          <div className="lg:col-span-7 space-y-4 text-[15px] sm:text-[16px] leading-[1.7] text-[#475569] max-w-[68ch]">
            <p>
              Most growing shops face an awkward choice: stay stuck with messy spreadsheets and paper bill books, or pay recurring fees for bloated accounting suites built for large enterprises.
            </p>
            <p>
              Billvuz was designed to bridge that gap right inside the browser. Opening your billing counter should feel instant — add products once, generate clean barcodes, issue GST-compliant invoices, and see daily cash flow without hunting through dozens of nested menus.
            </p>
            <p>
              Because desktop counters handle high-volume billing while shop owners often walk the floor with a phone, we built focused mobile workflows too: quick dashboard checks, camera barcode scanning, and instant product stock adjustments right in your pocket. Dedicated Cafe accounts also automatically unlock a crimson red theme and 80mm thermal receipt default.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Core Values (Asymmetric Bento Grid) */}
      <section className="px-4 sm:px-6 py-12 sm:py-20">
        <div className="max-w-[1200px] mx-auto space-y-7 sm:space-y-10">
          <div className="max-w-xl space-y-2">
            <h2 className="text-[25px] sm:text-[34px] leading-[1.15] font-bold tracking-[-0.03em] text-[#0F172A]">
              Principles that guide every release
            </h2>
            <p className="text-[14.5px] sm:text-[15px] text-[#64748B]">
              Every workflow decision is measured against speed, clarity, and fairness for small businesses.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
            {CORE_VALUES.map((val) => {
              const Icon = val.icon;
              return (
                <div
                  key={val.index}
                  className={`${val.span} bg-white border border-[#E2E8F0]/90 rounded-[24px] shadow-card p-5 sm:p-8 flex flex-col justify-between gap-5 sm:gap-6`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-mono text-[13px] font-semibold text-[#2563EB] tabular-nums">
                      {val.index}
                    </span>
                    <span className="w-10 h-10 rounded-[14px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                      <Icon size={19} strokeWidth={1.85} />
                    </span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-[18px] sm:text-[19px] font-semibold tracking-[-0.02em] text-[#0F172A]">
                      {val.title}
                    </h3>
                    <p className="text-[14px] sm:text-[14.5px] leading-[1.65] text-[#475569]">
                      {val.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Product Highlights */}
      <section className="px-4 sm:px-6 py-12 sm:py-20 bg-white border-y border-[#E2E8F0]/80">
        <div className="max-w-[1200px] mx-auto space-y-7 sm:space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-[25px] sm:text-[34px] leading-[1.15] font-bold tracking-[-0.03em] text-[#0F172A]">
                One workspace, ready out of the box
              </h2>
              <p className="text-[14.5px] sm:text-[15px] text-[#64748B]">
                Everything needed to run daily counter billing and keep clean financial books.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigatePage('landing', 'features')}
              className={`${secondaryBtnClass} min-h-[44px] h-11 px-5 self-start sm:self-auto`}
            >
              Explore features
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {PRODUCT_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-[#F8FAFC] border border-[#E2E8F0]/90 rounded-[22px] p-5 sm:p-6 space-y-3"
                >
                  <span className="w-10 h-10 rounded-[14px] bg-white border border-[#E2E8F0] text-[#2563EB] flex items-center justify-center">
                    <Icon size={19} strokeWidth={1.85} />
                  </span>
                  <h3 className="text-[17px] font-semibold text-[#0F172A] tracking-[-0.015em]">
                    {item.title}
                  </h3>
                  <p className="text-[14px] text-[#475569] leading-[1.65]">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. CTA & FAQ Link Band */}
      <section className="px-4 sm:px-6 py-12 sm:py-16">
        <div className="max-w-[1200px] mx-auto bg-[#EFF6FF] border border-[#BFDBFE]/70 rounded-[24px] sm:rounded-[28px] px-5 sm:px-6 py-10 sm:py-16 text-center space-y-5">
          <h2 className="text-[24px] sm:text-[32px] leading-tight font-bold tracking-tight text-[#0F172A] max-w-xl mx-auto">
            Have questions before getting started?
          </h2>
          <p className="text-[15px] text-[#475569] max-w-lg mx-auto">
            Browse common answers about GST setup, cloud sync, and exports — or create your free workspace in under a minute.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2 max-w-xs sm:max-w-none mx-auto">
            <button
              type="button"
              onClick={onGetStarted}
              className={`${primaryBtnClass} min-h-[44px] h-11 px-6`}
            >
              <span>Start free</span>
              <ArrowRight size={16} strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('landing', 'faq')}
              className={`${secondaryBtnClass} min-h-[44px] h-11 px-6`}
            >
              Browse FAQ
            </button>
          </div>
        </div>
      </section>
    </PublicSiteLayout>
  );
}
