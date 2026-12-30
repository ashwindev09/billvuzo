import React, { useEffect, useRef, useState } from 'react';
import { Building2, Receipt, Layers, ArrowRight, Zap } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getUserFriendlyError } from '../../lib/firebase';
import {
  BUSINESS_TYPE_OPTIONS,
  applyBrandTheme,
  getDefaultInvoiceTheme,
  isCafeBusinessType,
  isCafeThemeActive,
} from '../../lib/theme';
import { inputClass, labelClass, primaryBtnClass, secondaryBtnClass, selectClass } from '../ui/WorkspaceUI';

export function SetupWizard({
  onDone,
  showToast,
}: {
  onDone: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { user } = useAuth();
  const { settings, saveSettings } = useWorkspace();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const dirtyFieldsRef = useRef<Set<string>>(new Set());

  const [businessName, setBusinessName] = useState(settings?.businessName || '');
  const [userName, setUserName] = useState(settings?.userName || '');
  const [businessType, setBusinessType] = useState(settings?.businessType || 'Retail');
  const [businessPhone, setBusinessPhone] = useState(settings?.businessPhone || '');
  const [businessAddress, setBusinessAddress] = useState(settings?.businessAddress || '');
  const [businessTaxId, setBusinessTaxId] = useState(settings?.businessTaxId || '');
  const [currency, setCurrency] = useState(settings?.currency || '₹');
  const [taxRate, setTaxRate] = useState(String(settings?.taxRate ?? 18));
  const [invoicePrefix, setInvoicePrefix] = useState(settings?.invoicePrefix || 'INV');
  const [enableGst, setEnableGst] = useState(settings?.enableGst ?? true);
  const [enableSuppliers, setEnableSuppliers] = useState(settings?.enableSuppliers ?? true);
  const [enableWarehouse, setEnableWarehouse] = useState(settings?.enableWarehouse ?? false);
  const [enableBranch, setEnableBranch] = useState(settings?.enableBranch ?? false);

  useEffect(() => {
    if (!settings) return;
    const dirty = dirtyFieldsRef.current;
    if (!dirty.has('businessName') && settings.businessName) setBusinessName(settings.businessName);
    if (!dirty.has('userName') && settings.userName) setUserName(settings.userName);
    if (!dirty.has('businessType') && settings.businessType) setBusinessType(settings.businessType);
    if (!dirty.has('businessPhone') && settings.businessPhone) setBusinessPhone(settings.businessPhone);
    if (!dirty.has('businessAddress') && settings.businessAddress) setBusinessAddress(settings.businessAddress);
    if (!dirty.has('businessTaxId') && settings.businessTaxId) setBusinessTaxId(settings.businessTaxId);
    if (!dirty.has('currency') && settings.currency) setCurrency(settings.currency);
    if (!dirty.has('taxRate') && settings.taxRate !== undefined) setTaxRate(String(settings.taxRate));
    if (!dirty.has('invoicePrefix') && settings.invoicePrefix) setInvoicePrefix(settings.invoicePrefix);
    if (!dirty.has('enableGst') && settings.enableGst !== undefined) setEnableGst(Boolean(settings.enableGst));
    if (!dirty.has('enableSuppliers') && settings.enableSuppliers !== undefined) {
      setEnableSuppliers(Boolean(settings.enableSuppliers));
    }
    if (!dirty.has('enableWarehouse') && settings.enableWarehouse !== undefined) {
      setEnableWarehouse(Boolean(settings.enableWarehouse));
    }
    if (!dirty.has('enableBranch') && settings.enableBranch !== undefined) {
      setEnableBranch(Boolean(settings.enableBranch));
    }
  }, [settings]);

  useEffect(() => {
    applyBrandTheme(isCafeThemeActive(businessType, settings?.useBlueTheme));
  }, [businessType, settings?.useBlueTheme]);

  useEffect(() => {
    return () => {
      applyBrandTheme(isCafeThemeActive(settings?.businessType, settings?.useBlueTheme));
    };
  }, [settings?.businessType, settings?.useBlueTheme]);

  const markDirty = (field: string) => {
    dirtyFieldsRef.current.add(field);
  };

  const handleContinue = () => {
    if (step === 0) {
      if (!businessName.trim()) {
        showToast('Please enter your business name.', 'error');
        return;
      }
      if (!userName.trim()) {
        showToast('Please enter your name.', 'error');
        return;
      }
    }
    setStep((s) => Math.min(2, s + 1));
  };

  const handleComplete = async () => {
    if (savingRef.current) return;
    if (!businessName.trim()) {
      showToast('Please enter your business name.', 'error');
      setStep(0);
      return;
    }
    if (!userName.trim()) {
      showToast('Please enter your name.', 'error');
      setStep(0);
      return;
    }
    const parsedRate = Number(taxRate);
    if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100) {
      showToast('Default tax rate must be between 0% and 100%.', 'error');
      setStep(1);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveSettings({
        businessName: businessName.trim(),
        businessType,
        businessPhone: businessPhone.trim(),
        businessAddress: businessAddress.trim(),
        businessTaxId: businessTaxId.trim(),
        businessEmail: user?.email || '',
        userName: userName.trim(),
        currency,
        taxRate: parsedRate,
        invoicePrefix: invoicePrefix.trim().toUpperCase() || 'INV',
        enableGst,
        enableSuppliers,
        enableWarehouse,
        enableBranch,
        invoiceTheme: isCafeBusinessType(businessType)
          ? 'thermal'
          : settings?.invoiceTheme || getDefaultInvoiceTheme(businessType),
        useBlueTheme: isCafeBusinessType(businessType) ? Boolean(settings?.useBlueTheme) : false,
        setupComplete: true,
      });
      showToast('Workspace configured and synced live!', 'success');
      onDone();
    } catch (err) {
      showToast(getUserFriendlyError(err, 'Failed to save workspace settings.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const steps = [
    { label: 'Business', icon: Building2 },
    { label: 'Billing & Tax', icon: Receipt },
    { label: 'Modules', icon: Layers },
  ];

  return (
    <div className="min-h-screen bento-canvas flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-xl bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-capsule overflow-hidden">
        <div className="px-6 py-5 border-b border-[#EEF2F6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[#2563EB] text-white flex items-center justify-center shadow-sm">
              <Zap size={16} strokeWidth={2.2} />
            </span>
            <div>
              <h1 className="text-[16px] font-semibold text-[#0F172A]">Workspace Setup</h1>
              <p className="text-[12px] text-[#94A3B8]">Step {step + 1} of 3</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium">
            {steps.map((s, idx) => (
              <span
                key={s.label}
                className={`px-3 py-1 rounded-full transition-colors ${
                  idx === step
                    ? 'bg-[#2563EB] text-white'
                    : idx < step
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'bg-[#F4F6F9] text-[#94A3B8]'
                }`}
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>

        <div className="p-6 space-y-5">
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#0F172A]">Tell us about your business</h2>
                <p className="text-[14px] text-[#475569]">These details appear on every invoice and receipt.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass} htmlFor="biz-name">Business Name *</label>
                  <input
                    id="biz-name"
                    required
                    className={inputClass}
                    value={businessName}
                    onChange={(e) => {
                      markDirty('businessName');
                      setBusinessName(e.target.value);
                    }}
                    placeholder="Enter business name"
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="owner-name">Your Name *</label>
                  <input
                    id="owner-name"
                    required
                    className={inputClass}
                    value={userName}
                    onChange={(e) => {
                      markDirty('userName');
                      setUserName(e.target.value);
                    }}
                    placeholder="Enter your name"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass} htmlFor="biz-type">Business Type</label>
                  <select
                    id="biz-type"
                    className={selectClass}
                    value={businessType}
                    onChange={(e) => {
                      markDirty('businessType');
                      setBusinessType(e.target.value);
                    }}
                  >
                    {BUSINESS_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass} htmlFor="biz-phone">Phone Number</label>
                  <input
                    id="biz-phone"
                    className={inputClass}
                    value={businessPhone}
                    onChange={(e) => {
                      markDirty('businessPhone');
                      setBusinessPhone(e.target.value);
                    }}
                    placeholder="+91 98765 43210"
                  />
                </div>
              </div>
              <div>
                <label className={labelClass} htmlFor="biz-address">Business Address</label>
                <input
                  id="biz-address"
                  className={inputClass}
                  value={businessAddress}
                  onChange={(e) => {
                    markDirty('businessAddress');
                    setBusinessAddress(e.target.value);
                  }}
                  placeholder="Street, City, State, ZIP"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#0F172A]">Billing &amp; tax defaults</h2>
                <p className="text-[14px] text-[#475569]">You can adjust these anytime inside Settings.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={labelClass} htmlFor="biz-currency">Currency</label>
                  <select
                    id="biz-currency"
                    className={selectClass}
                    value={currency}
                    onChange={(e) => {
                      markDirty('currency');
                      setCurrency(e.target.value);
                    }}
                  >
                    <option value="₹">INR (₹)</option>
                    <option value="$">USD ($)</option>
                    <option value="€">EUR (€)</option>
                    <option value="£">GBP (£)</option>
                    <option value="AED ">AED</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass} htmlFor="biz-prefix">Invoice Prefix</label>
                  <input
                    id="biz-prefix"
                    className={`${inputClass} font-mono`}
                    value={invoicePrefix}
                    onChange={(e) => {
                      markDirty('invoicePrefix');
                      setInvoicePrefix(e.target.value);
                    }}
                    maxLength={12}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="biz-tax">Default Tax (%)</label>
                  <input
                    id="biz-tax"
                    type="number"
                    min={0}
                    max={100}
                    className={`${inputClass} font-mono tabular-nums`}
                    value={taxRate}
                    onChange={(e) => {
                      markDirty('taxRate');
                      setTaxRate(e.target.value);
                    }}
                  />
                </div>
              </div>
              <label
                className={`flex items-start gap-3 p-4 border rounded-2xl cursor-pointer transition-colors ${
                  enableGst
                    ? 'border-[#2563EB]/40 bg-[#EFF6FF]/60'
                    : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={enableGst}
                  onChange={(e) => {
                    markDirty('enableGst');
                    setEnableGst(e.target.checked);
                  }}
                  className="mt-0.5 rounded border-[#E2E8F0] accent-[#2563EB]"
                />
                <div>
                  <span className="block text-[14px] font-medium text-[#0F172A]">Enable GST / Tax Calculation</span>
                  <span className="block text-[12px] text-[#475569]">Show tax breakdowns on invoices and GST reports.</span>
                </div>
              </label>
              {enableGst && (
                <div>
                  <label className={labelClass} htmlFor="biz-taxid">GSTIN / Tax Registration Number</label>
                  <input
                    id="biz-taxid"
                    className={`${inputClass} font-mono`}
                    value={businessTaxId}
                    onChange={(e) => {
                      markDirty('businessTaxId');
                      setBusinessTaxId(e.target.value);
                    }}
                    placeholder="29ABCDE1234F1Z5"
                  />
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#0F172A]">Choose active modules</h2>
                <p className="text-[14px] text-[#475569]">Keep navigation clean by enabling only what your team uses.</p>
              </div>
              <div className="space-y-2.5">
                {[
                  {
                    label: 'Suppliers & Purchase Orders',
                    desc: 'Track vendors, create purchase orders, and auto-restock inventory.',
                    checked: enableSuppliers,
                    onChange: (checked: boolean) => {
                      markDirty('enableSuppliers');
                      setEnableSuppliers(checked);
                    },
                  },
                  {
                    label: 'Warehouses',
                    desc: 'Organize stock across multiple storage depots.',
                    checked: enableWarehouse,
                    onChange: (checked: boolean) => {
                      markDirty('enableWarehouse');
                      setEnableWarehouse(checked);
                    },
                  },
                  {
                    label: 'Branches, Staff & Payroll',
                    desc: 'Manage retail branches, employees, and monthly salary payouts.',
                    checked: enableBranch,
                    onChange: (checked: boolean) => {
                      markDirty('enableBranch');
                      setEnableBranch(checked);
                    },
                  },
                ].map((mod) => (
                  <label
                    key={mod.label}
                    className={`flex items-start gap-3 p-4 border rounded-2xl cursor-pointer transition-colors ${
                      mod.checked
                        ? 'border-[#2563EB]/40 bg-[#EFF6FF]/60'
                        : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={mod.checked}
                      onChange={(e) => mod.onChange(e.target.checked)}
                      className="mt-0.5 rounded border-[#E2E8F0] accent-[#2563EB]"
                    />
                    <div>
                      <span className="block text-[14px] font-medium text-[#0F172A]">{mod.label}</span>
                      <span className="block text-[12px] text-[#475569]">{mod.desc}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#EEF2F6] flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || saving}
            className={secondaryBtnClass}
          >
            Back
          </button>
          {step < 2 ? (
            <button
              type="button"
              onClick={handleContinue}
              className={primaryBtnClass}
            >
              <span>Continue</span>
              <ArrowRight size={15} strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleComplete}
              disabled={saving}
              className={primaryBtnClass}
            >
              {saving ? 'Saving...' : 'Launch Workspace'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
