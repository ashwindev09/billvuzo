import React from 'react';
import { ArrowLeft, Shield, FileText, Scale } from 'lucide-react';

export type LegalTab = 'privacy' | 'terms' | 'legal';

interface LegalPageProps {
  onBack?: () => void;
  onSelectTab?: (tab: LegalTab) => void;
}

function LegalTabBar({
  active,
  onSelect,
}: {
  active: LegalTab;
  onSelect?: (tab: LegalTab) => void;
}) {
  if (!onSelect) return null;
  const tabs: { id: LegalTab; label: string }[] = [
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms of Service' },
    { id: 'legal', label: 'Legal & Compliance' },
  ];
  return (
    <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F4F6F9] border border-[#E2E8F0] rounded-[20px] sm:rounded-full w-full sm:w-fit">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onSelect(t.id)}
          className={`min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-[14px] sm:rounded-full text-[12px] font-semibold transition-colors ${
            active === t.id
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function PrivacyPolicyContent() {
  return (
    <div className="space-y-5 text-[14px] text-[#475569] leading-relaxed">
      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">1. Information We Collect</h3>
        <p>
          Billvuz collects only the information required to operate your billing and inventory workspace:
          your full name, email address, business name, phone number, business address, GSTIN/tax
          registration details, products, invoices, customers, suppliers, purchases, expenses, and optional
          branch, warehouse, staff, or payroll entries.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">2. How Your Data Is Used</h3>
        <p>
          Your records are used strictly to generate GST and non-GST invoices, maintain real-time stock
          quantities, compute financial and tax summaries, synchronize your workspace across signed-in
          devices, and resolve support tickets submitted by you. We never sell or rent merchant data to
          third parties.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">3. Workspace Isolation &amp; Cloud Security</h3>
        <p>
          All store records are stored inside tenant-isolated Cloud Firestore workspaces scoped to your
          verified user account ID and guarded by strict ownership and schema validation rules. Sensitive
          account actions require verified email authentication.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">4. Optional Integrations &amp; Cookies</h3>
        <p>
          If you connect Google Sign-In or optional Google Sheets export, Billvuz uses scoped OAuth
          permissions solely to authenticate your account or create spreadsheets you explicitly export.
          Essential cookies and browser storage are used only for authentication sessions, offline caching,
          and workspace preferences.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">5. Your Rights &amp; Data Deletion</h3>
        <p>
          You can export your invoices, products, and ledgers anytime via CSV or PDF, update your
          business details in Settings, or request full account and workspace deletion by emailing{' '}
          <span className="font-mono text-[#2563EB]">support@billvuz.app</span>.
        </p>
      </section>
    </div>
  );
}

export function TermsOfServiceContent() {
  return (
    <div className="space-y-5 text-[14px] text-[#475569] leading-relaxed">
      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">1. Account &amp; Verification</h3>
        <p>
          You must provide accurate registration details, verify your email address, and safeguard your
          login credentials. You are responsible for all invoices, stock updates, and financial entries
          recorded under your workspace account.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">2. Acceptable Use</h3>
        <p>
          You agree not to misuse Billvuz for unlawful transactions, fraudulent invoicing, unauthorized
          access attempts, automated scraping, or actions that disrupt service availability for other
          merchants.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">3. GST, Tax &amp; Accounting Disclaimer</h3>
        <p>
          Billvuz provides point-of-sale billing, GST calculation helpers, barcode tools, and financial
          summaries as operational software. Merchants remain solely responsible for verifying tax rates,
          HSN/GSTIN compliance, and statutory tax filings with a qualified accountant.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">4. Free Access &amp; Service Availability</h3>
        <p>
          All Billvuz billing, point-of-sale, inventory, barcode, warehouse, branch, and payroll features
          are provided free of charge with no subscription tiers or recurring fees. Scheduled maintenance
          may temporarily pause non-admin access while keeping your workspace data intact.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">5. Limitation of Liability</h3>
        <p>
          To the maximum extent permitted by applicable law, Billvuz is provided on an &ldquo;as is&rdquo;
          and &ldquo;as available&rdquo; basis. Always maintain periodic CSV or PDF backups of critical
          accounting records.
        </p>
      </section>
    </div>
  );
}

export function LegalNoticeContent() {
  return (
    <div className="space-y-5 text-[14px] text-[#475569] leading-relaxed">
      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">1. Platform &amp; Legal Notice</h3>
        <p>
          Billvuz is a cloud billing, point-of-sale, and inventory management software platform. All
          product marks, logos, interface designs, and billing workflows belong to Billvuz and may not be
          redistributed or resold without written permission.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">2. Cookie &amp; Local Storage Disclosure</h3>
        <p>
          Billvuz uses strictly necessary session cookies (such as secure OAuth state/token cookies) and
          local browser storage for pending signup verification, onboarding completion, barcode labels,
          and offline resilience. No third-party advertising trackers are used.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">3. Free Access &amp; Account Closure</h3>
        <p>
          Billvuz is completely free for all users with no paid plans, setup fees, or recurring charges.
          You can export your data or request workspace closure and deletion at any time with zero fees
          or cancellation penalties.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">4. Data Processing &amp; Compliance</h3>
        <p>
          Merchant data is processed strictly on your behalf as a data processor. We enforce TLS
          encryption in transit, role-based access control, immutable administrative audit logs, and
          document-level tenant boundaries.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">5. Legal &amp; Grievance Contact</h3>
        <p>
          For legal notices, compliance inquiries, copyright claims, or privacy requests, contact{' '}
          <span className="font-mono text-[#2563EB]">support@billvuz.app</span>.
        </p>
      </section>
    </div>
  );
}

export function PrivacyPolicy({ onBack, onSelectTab }: LegalPageProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-16">
      <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-bento p-5 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 min-h-[44px] pr-2 text-[14px] font-medium text-[#475569] hover:text-[#2563EB]"
            >
              <ArrowLeft size={16} strokeWidth={1.75} />
              Back
            </button>
          )}
          <LegalTabBar active="privacy" onSelect={onSelectTab} />
        </div>

        <div className="flex items-center gap-3 pb-5 border-b border-[#EEF2F6]">
          <div className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Shield size={20} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-[#0F172A]">Privacy Policy</h1>
            <p className="text-[12px] text-[#94A3B8]">Last updated: December 2026</p>
          </div>
        </div>

        <PrivacyPolicyContent />
      </div>
    </div>
  );
}

export function TermsOfService({ onBack, onSelectTab }: LegalPageProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-16">
      <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-bento p-5 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 min-h-[44px] pr-2 text-[14px] font-medium text-[#475569] hover:text-[#2563EB]"
            >
              <ArrowLeft size={16} strokeWidth={1.75} />
              Back
            </button>
          )}
          <LegalTabBar active="terms" onSelect={onSelectTab} />
        </div>

        <div className="flex items-center gap-3 pb-5 border-b border-[#EEF2F6]">
          <div className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <FileText size={20} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-[#0F172A]">Terms of Service</h1>
            <p className="text-[12px] text-[#94A3B8]">Last updated: December 2026</p>
          </div>
        </div>

        <TermsOfServiceContent />
      </div>
    </div>
  );
}

export function LegalNotice({ onBack, onSelectTab }: LegalPageProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-16">
      <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-bento p-5 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 min-h-[44px] pr-2 text-[14px] font-medium text-[#475569] hover:text-[#2563EB]"
            >
              <ArrowLeft size={16} strokeWidth={1.75} />
              Back
            </button>
          )}
          <LegalTabBar active="legal" onSelect={onSelectTab} />
        </div>

        <div className="flex items-center gap-3 pb-5 border-b border-[#EEF2F6]">
          <div className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Scale size={20} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-[#0F172A]">Legal &amp; Compliance</h1>
            <p className="text-[12px] text-[#94A3B8]">Legal Notice, Cookies, Refunds &amp; Data Protection · December 2026</p>
          </div>
        </div>

        <LegalNoticeContent />
      </div>
    </div>
  );
}
