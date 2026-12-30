import React, { useEffect, useRef, useState } from 'react';
import { Save, LifeBuoy, Mail, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { BugSeverity, InvoiceTheme, PageRoute, WorkspaceSettings } from '../../types';
import { getUserFriendlyError } from '../../lib/firebase';
import {
  BUSINESS_TYPE_OPTIONS,
  applyBrandTheme,
  isCafeBusinessType,
  isCafeThemeActive,
} from '../../lib/theme';
import {
  PageHeader,
  inputClass,
  selectClass,
  textareaClass,
  primaryBtnClass,
  labelClass,
} from '../ui/WorkspaceUI';

interface NotifyProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function SettingsView({
  onNotify,
  onNavigate,
}: NotifyProps & { onNavigate?: (route: PageRoute) => void }) {
  const { settings, saveSettings } = useWorkspace();
  const [form, setForm] = useState<Partial<WorkspaceSettings>>({});
  const [taxRateDraft, setTaxRateDraft] = useState('18');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    if (settings) {
      setForm(settings);
      setTaxRateDraft(String(settings.taxRate ?? 18));
    }
  }, [settings]);

  // Live theme preview while editing Business Type / Cafe Theme Color
  useEffect(() => {
    if (!form.businessType) return;
    applyBrandTheme(isCafeThemeActive(form.businessType, form.useBlueTheme));
  }, [form.businessType, form.useBlueTheme]);

  // Revert unsaved live theme preview cleanly when leaving Settings
  useEffect(() => {
    return () => {
      applyBrandTheme(isCafeThemeActive(settings?.businessType, settings?.useBlueTheme));
    };
  }, [settings?.businessType, settings?.useBlueTheme]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    const cleanBusinessName = (form.businessName || '').trim();
    const cleanUserName = (form.userName || '').trim();
    if (!cleanBusinessName) {
      onNotify('Please enter your business name.', 'error');
      return;
    }
    if (!cleanUserName) {
      onNotify('Please enter your owner name.', 'error');
      return;
    }
    const cleanRateStr = taxRateDraft.trim();
    const rate = cleanRateStr === '' ? 0 : Number(cleanRateStr);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      onNotify('Default tax rate must be between 0% and 100%.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveSettings({
        ...form,
        businessName: cleanBusinessName,
        userName: cleanUserName,
        taxRate: rate,
        setupComplete: true,
      });
      setTaxRateDraft(String(rate));
      onNotify('Workspace settings saved.', 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save settings.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const toggle = (key: keyof WorkspaceSettings) => {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Settings"
        description="Configure business details, invoice formatting, tax rates, and active ERP modules."
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Business profile */}
        <section className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-7 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#0F172A]">Business Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Business Name *</label>
              <input
                type="text"
                required
                value={form.businessName || ''}
                onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
                placeholder="Enter business name"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="settings-business-type">Business Type</label>
              <select
                id="settings-business-type"
                value={form.businessType || 'Retail'}
                onChange={(e) => {
                  const nextType = e.target.value;
                  setForm((p) => {
                    const nextUseBlue = isCafeBusinessType(nextType) ? Boolean(p.useBlueTheme) : false;
                    return {
                      ...p,
                      businessType: nextType,
                      useBlueTheme: nextUseBlue,
                      ...(isCafeBusinessType(nextType) && !isCafeBusinessType(p.businessType)
                        ? { invoiceTheme: 'thermal' as InvoiceTheme }
                        : {}),
                    };
                  });
                }}
                className={selectClass}
              >
                {BUSINESS_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {form.businessType &&
                  !BUSINESS_TYPE_OPTIONS.some((opt) => opt.value === form.businessType) && (
                    <option value={form.businessType}>{form.businessType}</option>
                  )}
              </select>
            </div>
            <div>
              <label className={labelClass}>Business Email</label>
              <input
                type="email"
                value={form.businessEmail || ''}
                onChange={(e) => setForm((p) => ({ ...p, businessEmail: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Phone</label>
              <input
                type="text"
                value={form.businessPhone || ''}
                onChange={(e) => setForm((p) => ({ ...p, businessPhone: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Tax ID / GSTIN</label>
              <input
                type="text"
                value={form.businessTaxId || ''}
                onChange={(e) => setForm((p) => ({ ...p, businessTaxId: e.target.value }))}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Owner Name *</label>
              <input
                type="text"
                required
                value={form.userName || ''}
                onChange={(e) => setForm((p) => ({ ...p, userName: e.target.value }))}
                placeholder="Enter owner name"
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Business Address</label>
            <textarea
              rows={2}
              value={form.businessAddress || ''}
              onChange={(e) => setForm((p) => ({ ...p, businessAddress: e.target.value }))}
              className={textareaClass}
            />
          </div>
          {isCafeBusinessType(form.businessType) && (
            <div className="pt-3 border-t border-[#EEF2F6] flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#0F172A]">Cafe Theme Color</p>
                <p className="text-xs text-[#475569]">
                  Choose between the default crimson red Cafe theme or switch manually to the royal blue theme.
                </p>
              </div>
              <div className="inline-flex items-center p-1 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] gap-1 shrink-0" role="group" aria-label="Cafe theme color">
                <button
                  type="button"
                  aria-pressed={!form.useBlueTheme}
                  onClick={() => setForm((p) => ({ ...p, useBlueTheme: false }))}
                  className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full text-xs font-semibold transition-all ${
                    !form.useBlueTheme
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${!form.useBlueTheme ? 'bg-white' : 'bg-red-600'}`} />
                  Red (Cafe)
                </button>
                <button
                  type="button"
                  aria-pressed={Boolean(form.useBlueTheme)}
                  onClick={() => setForm((p) => ({ ...p, useBlueTheme: true }))}
                  className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full text-xs font-semibold transition-all ${
                    form.useBlueTheme
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${form.useBlueTheme ? 'bg-white' : 'bg-blue-600'}`} />
                  Blue
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Billing & Invoice */}
        <section className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-7 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#0F172A]">Billing &amp; Invoice Preferences</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={labelClass}>Currency Symbol</label>
              <input
                type="text"
                maxLength={8}
                value={form.currency || '₹'}
                onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Default Tax Rate (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={taxRateDraft}
                onChange={(e) => setTaxRateDraft(e.target.value)}
                onBlur={() => {
                  if (taxRateDraft.trim() === '') setTaxRateDraft('0');
                }}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Invoice Prefix</label>
              <input
                type="text"
                maxLength={16}
                value={form.invoicePrefix || 'INV'}
                onChange={(e) => setForm((p) => ({ ...p, invoicePrefix: e.target.value.toUpperCase() }))}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Print Format</label>
              <select
                value={form.invoiceTheme || 'standard'}
                onChange={(e) => setForm((p) => ({ ...p, invoiceTheme: e.target.value as InvoiceTheme }))}
                className={selectClass}
              >
                <option value="standard">Standard A4</option>
                <option value="thermal">Thermal 80mm</option>
              </select>
            </div>
          </div>
        </section>

        {/* Feature toggles */}
        <section className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-7 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#0F172A]">Workspace Modules</h2>
          <div className="divide-y divide-[#EEF2F6]">
            {[
              {
                key: 'enableGst' as const,
                title: 'GST & Tax Calculation',
                desc: 'Apply default GST rate at POS checkout and show GSTIN on invoices.',
              },
              {
                key: 'enableSuppliers' as const,
                title: 'Suppliers & Purchase Orders',
                desc: 'Enable vendor management and incoming stock purchase orders.',
              },
              {
                key: 'enableWarehouse' as const,
                title: 'Warehouses',
                desc: 'Track multiple stock storage rooms and assign SKUs to locations.',
              },
              {
                key: 'enableBranch' as const,
                title: 'Branches, Staff & Payroll',
                desc: 'Unlock multi-outlet management, employee directory, and salary payouts.',
              },
              {
                key: 'enableInvoicePopup' as const,
                title: 'Auto-open Receipt After Sale',
                desc: 'Immediately display printable invoice preview when POS checkout finishes.',
              },
            ].map((item) => {
              const enabled = Boolean(form[item.key]);
              return (
                <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-[#0F172A]">{item.title}</p>
                    <p className="text-xs text-[#475569]">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={item.title}
                    onClick={() => toggle(item.key)}
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                      enabled ? 'bg-[#2563EB]' : 'bg-[#E5E7EB]'
                    }`}
                  >
                    <span
                      className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${
                        enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {onNavigate && (
          <section className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-7 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-[15px] font-semibold text-[#0F172A]">Legal &amp; Privacy</h2>
              <p className="text-xs text-[#475569]">Review data handling, service terms, and compliance notices.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
              <button type="button" onClick={() => onNavigate('privacy')} className="text-[#2563EB] hover:underline min-h-[36px]">
                Privacy Policy
              </button>
              <span className="text-[#CBD5E1]">·</span>
              <button type="button" onClick={() => onNavigate('terms')} className="text-[#2563EB] hover:underline min-h-[36px]">
                Terms of Service
              </button>
              <span className="text-[#CBD5E1]">·</span>
              <button type="button" onClick={() => onNavigate('legal')} className="text-[#2563EB] hover:underline min-h-[36px]">
                Legal &amp; Compliance
              </button>
            </div>
          </section>
        )}

        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-5 z-10 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-full shadow-capsule px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3">
          <p className="hidden sm:block text-[12px] text-[#64748B] truncate">Changes sync immediately across all active sessions.</p>
          <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>
            <Save size={15} strokeWidth={1.85} />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

export function SupportView({
  onNotify,
  onNavigate,
}: NotifyProps & { onNavigate: (route: PageRoute) => void }) {
  const { submitBugReport } = useWorkspace();
  const [subject, setSubject] = useState('');
  const [severity, setSeverity] = useState<BugSeverity>('medium');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!subject.trim() || !description.trim()) {
      onNotify('Please provide both a subject and description.', 'error');
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await submitBugReport(subject, description, severity);
      setSubject('');
      setDescription('');
      setSeverity('medium');
      onNotify('Support ticket submitted to the admin team.', 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Could not submit report.'), 'error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Support"
        description="Report a bug, share product feedback, or reach the Billvuz team."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-7 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <LifeBuoy size={16} strokeWidth={1.75} className="text-[#2563EB]" />
            <span>Submit Issue or Request</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Subject *</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue or request"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as BugSeverity)}
                className={selectClass}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass}>Description *</label>
            <textarea
              rows={5}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include steps to reproduce, expected behavior, or workspace questions..."
              className={textareaClass}
            />
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={submitting} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>

        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-4 sm:p-6 space-y-5 h-fit">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Mail size={15} strokeWidth={1.75} className="text-[#2563EB]" />
              <span>Direct Contact</span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Reach us for onboarding, bulk data migration, or workspace inquiries.
            </p>
            <p className="text-xs font-medium text-[#2563EB] pt-1">support@billvuz.app</p>
          </div>

          <div className="pt-4 border-t border-[#E5E7EB] space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <ShieldCheck size={15} strokeWidth={1.75} className="text-[#2563EB]" />
              <span>Legal</span>
            </div>
            <div className="flex flex-col gap-1.5 items-start">
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="text-xs font-medium text-[#475569] hover:text-[#2563EB] transition-colors"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('terms')}
                className="text-xs font-medium text-[#475569] hover:text-[#2563EB] transition-colors"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => onNavigate('legal')}
                className="text-xs font-medium text-[#475569] hover:text-[#2563EB] transition-colors"
              >
                Legal &amp; Compliance
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
