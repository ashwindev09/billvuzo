import React, { useMemo, useState } from 'react';
import {
  Mail,
  Clock,
  Phone,
  HelpCircle,
  Copy,
  Check,
  Send,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import {
  PublicSiteLayout,
  PublicPageKey,
  LandingSectionId,
  PublicLegalKey,
} from './PublicSiteLayout';
import {
  inputClass,
  labelClass,
  selectClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../ui/WorkspaceUI';

const SUPPORT_EMAIL = 'support@billvuz.app';

const INQUIRY_TOPICS = [
  'General Inquiry',
  'Billing & GST Setup',
  'Technical Support',
  'Feature Feedback',
  'Account Help',
] as const;

type FormErrors = Partial<Record<'name' | 'email' | 'phone' | 'message', string>>;

export function ContactView({
  onNavigatePage,
  onGetStarted,
  onSignIn,
  onOpenLegal,
  showToast,
}: {
  onNavigatePage: (page: PublicPageKey, section?: LandingSectionId) => void;
  onGetStarted: () => void;
  onSignIn: () => void;
  onOpenLegal: (page: PublicLegalKey) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState<string>(INQUIRY_TOPICS[0]);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const formattedSummary = useMemo(() => {
    const lines = [
      `Topic: ${topic}`,
      `Name: ${name.trim()}`,
      `Email: ${email.trim()}`,
    ];
    if (phone.trim()) lines.push(`Phone / Callback: ${phone.trim()}`);
    lines.push('', message.trim());
    return lines.join('\n');
  }, [topic, name, email, phone, message]);

  const mailtoHref = useMemo(() => {
    const subject = encodeURIComponent(`[Billvuz] ${topic} — ${name.trim() || 'Inquiry'}`);
    const body = encodeURIComponent(formattedSummary);
    return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
  }, [topic, name, formattedSummary]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      showToast?.('Support email copied.', 'success');
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      showToast?.('Could not copy email address.', 'error');
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(`To: ${SUPPORT_EMAIL}\n${formattedSummary}`);
      setCopiedSummary(true);
      showToast?.('Inquiry summary copied.', 'success');
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      showToast?.('Could not copy inquiry message.', 'error');
    }
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!name.trim()) {
      next.name = 'Please enter your name.';
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      next.email = 'Please enter your email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      next.email = 'Please enter a valid email address.';
    }
    const cleanPhone = phone.trim();
    if (cleanPhone && cleanPhone.replace(/\D/g, '').length < 7) {
      next.phone = 'Please enter a valid phone number or leave it blank.';
    }
    if (message.trim().length < 10) {
      next.message = 'Please include at least 10 characters describing how we can help.';
    }
    return next;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitted(true);
  };

  const handleReset = () => {
    setSubmitted(false);
    setName('');
    setEmail('');
    setPhone('');
    setTopic(INQUIRY_TOPICS[0]);
    setMessage('');
    setErrors({});
    setCopiedSummary(false);
  };

  return (
    <PublicSiteLayout
      activePage="contact"
      onNavigatePage={onNavigatePage}
      onGetStarted={onGetStarted}
      onSignIn={onSignIn}
      onOpenLegal={onOpenLegal}
    >
      {/* Hero Header */}
      <section className="bento-canvas -mt-[68px] pt-[108px] pb-8 sm:pt-[144px] sm:pb-12 px-4 sm:px-6">
        <div className="max-w-[1200px] mx-auto space-y-4">
          <p className="text-[13px] font-semibold text-[#2563EB] tracking-[-0.01em]">
            Contact Billvuz
          </p>
          <h1 className="text-[30px] sm:text-[46px] leading-[1.1] font-bold tracking-[-0.035em] text-[#0F172A] max-w-2xl text-balance">
            Get help with your billing workspace.
          </h1>
          <p className="text-[15px] sm:text-[17px] leading-[1.6] text-[#475569] max-w-xl">
            Questions about GST setup, barcode printing, exports, or your account? Reach our support team directly or prepare an inquiry below.
          </p>
        </div>
      </section>

      {/* Main 2-Column Contact Layout */}
      <section className="px-4 sm:px-6 pb-16 sm:pb-20">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Support Email, Hours, Phone/Callback & FAQ */}
          <div className="lg:col-span-5 space-y-4">
            {/* Direct Email Card */}
            <div className="bg-white border border-[#E2E8F0]/90 rounded-[24px] shadow-card p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-[14px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Mail size={19} strokeWidth={1.85} />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[16px] font-semibold text-[#0F172A]">Email support</h2>
                  <p className="text-[13px] text-[#64748B]">
                    Direct assistance for onboarding, billing questions, and technical issues.
                  </p>
                  <p className="font-mono text-[14px] font-semibold text-[#2563EB] break-all pt-1">
                    {SUPPORT_EMAIL}
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 pt-1">
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className={`${primaryBtnClass} min-h-[44px] h-11 px-4 w-full sm:w-auto`}
                >
                  <Mail size={15} strokeWidth={1.9} />
                  Send email
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className={`${secondaryBtnClass} min-h-[44px] h-11 px-4 w-full sm:w-auto`}
                >
                  {copiedEmail ? (
                    <>
                      <Check size={15} strokeWidth={2.2} className="text-[#16A34A]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy size={15} strokeWidth={1.85} />
                      Copy address
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Hours Card */}
            <div className="bg-white border border-[#E2E8F0]/90 rounded-[24px] shadow-card p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-[14px] bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center shrink-0">
                  <Clock size={19} strokeWidth={1.85} />
                </span>
                <h2 className="text-[16px] font-semibold text-[#0F172A]">Support hours</h2>
              </div>
              <div className="divide-y divide-[#EEF2F6] text-[13.5px]">
                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-4">
                  <span className="text-[#64748B]">Monday – Saturday</span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">9:00 AM – 6:00 PM IST</span>
                </div>
                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-4">
                  <span className="text-[#64748B]">Sunday</span>
                  <span className="font-medium text-[#475569]">Email queue monitored</span>
                </div>
                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-4">
                  <span className="text-[#64748B]">Typical reply time</span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">Within 1 business day</span>
                </div>
              </div>
            </div>

            {/* Phone Callback & Tracked Tickets Card */}
            <div className="bg-white border border-[#E2E8F0]/90 rounded-[24px] shadow-card p-5 sm:p-6 space-y-3">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-[14px] bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] flex items-center justify-center shrink-0">
                  <Phone size={18} strokeWidth={1.85} />
                </span>
                <div className="space-y-1">
                  <h2 className="text-[16px] font-semibold text-[#0F172A]">
                    Phone callbacks &amp; tickets
                  </h2>
                  <p className="text-[13.5px] text-[#64748B] leading-relaxed">
                    Add your phone number in the inquiry form to request a callback during support hours. Already have an account? Sign in to submit tracked tickets directly from your Help Center.
                  </p>
                </div>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onSignIn}
                  className={`${secondaryBtnClass} min-h-[44px] h-11 px-4 w-full sm:w-auto`}
                >
                  Sign in for support tickets
                  <ArrowRight size={15} strokeWidth={1.9} />
                </button>
              </div>
            </div>

            {/* FAQ Link Card */}
            <button
              type="button"
              onClick={() => onNavigatePage('landing', 'faq')}
              className="w-full text-left bg-[#EFF6FF] border border-[#BFDBFE]/80 hover:border-[#60A5FA] rounded-[24px] p-4 sm:p-5 flex items-center justify-between gap-4 transition-colors min-h-[44px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-[14px] bg-white text-[#2563EB] flex items-center justify-center shrink-0">
                  <HelpCircle size={19} strokeWidth={1.85} />
                </span>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-[#0F172A]">
                    Looking for quick answers?
                  </p>
                  <p className="text-[12.5px] text-[#475569]">
                    Browse our FAQ for GST, sync, and export guides.
                  </p>
                </div>
              </div>
              <ArrowRight size={18} strokeWidth={2} className="text-[#2563EB] shrink-0" />
            </button>
          </div>

          {/* Right Column: Validated Quick Inquiry Form */}
          <div className="lg:col-span-7">
            <div className="bg-white border border-[#E2E8F0]/90 rounded-[24px] sm:rounded-[28px] shadow-card p-5 sm:p-8">
              {submitted ? (
                <div className="space-y-6">
                  <div className="flex items-start gap-3.5">
                    <span className="w-11 h-11 rounded-[16px] bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center shrink-0">
                      <CheckCircle2 size={22} strokeWidth={2} />
                    </span>
                    <div className="space-y-1">
                      <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#0F172A]">
                        Your inquiry is ready to send
                      </h2>
                      <p className="text-[14px] text-[#475569] leading-relaxed">
                        Launch your email app below to send this pre-filled message directly to{' '}
                        <span className="font-mono font-medium text-[#2563EB]">{SUPPORT_EMAIL}</span>, or copy it to paste anywhere.
                      </p>
                    </div>
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[18px] p-4 sm:p-5">
                    <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-[#334155]">
                      {formattedSummary}
                    </pre>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <a
                      href={mailtoHref}
                      className={`${primaryBtnClass} min-h-[44px] h-11 px-5`}
                    >
                      <ExternalLink size={15} strokeWidth={2} />
                      Open in Email App
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopySummary()}
                      className={`${secondaryBtnClass} min-h-[44px] h-11 px-5`}
                    >
                      {copiedSummary ? (
                        <>
                          <Check size={15} strokeWidth={2.2} className="text-[#16A34A]" />
                          Message Copied
                        </>
                      ) : (
                        <>
                          <Copy size={15} strokeWidth={1.85} />
                          Copy Message
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="min-h-[44px] h-11 px-4 rounded-full text-[13px] font-semibold text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
                    >
                      Send another inquiry
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                  <div className="space-y-1">
                    <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#0F172A]">
                      Quick inquiry form
                    </h2>
                    <p className="text-[13.5px] text-[#64748B]">
                      Share your details and we will prepare a ready-to-send email for our support team.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className={labelClass}>
                        Full name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                        }}
                        placeholder="Your name"
                        autoComplete="name"
                        aria-invalid={Boolean(errors.name)}
                        aria-describedby={errors.name ? 'contact-name-err' : undefined}
                        className={`${inputClass} min-h-[44px]`}
                      />
                      {errors.name && (
                        <p id="contact-name-err" className="text-[12px] text-[#DC2626] mt-1">
                          {errors.name}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="contact-email" className={labelClass}>
                        Email address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                        }}
                        placeholder="you@store.com"
                        autoComplete="email"
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? 'contact-email-err' : undefined}
                        className={`${inputClass} min-h-[44px]`}
                      />
                      {errors.email && (
                        <p id="contact-email-err" className="text-[12px] text-[#DC2626] mt-1">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="contact-phone" className={labelClass}>
                        Phone number (optional)
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                        }}
                        placeholder="For callback requests"
                        autoComplete="tel"
                        aria-invalid={Boolean(errors.phone)}
                        aria-describedby={errors.phone ? 'contact-phone-err' : undefined}
                        className={`${inputClass} min-h-[44px]`}
                      />
                      {errors.phone && (
                        <p id="contact-phone-err" className="text-[12px] text-[#DC2626] mt-1">
                          {errors.phone}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="contact-topic" className={labelClass}>
                        Topic
                      </label>
                      <select
                        id="contact-topic"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        className={`${selectClass} min-h-[44px]`}
                      >
                        {INQUIRY_TOPICS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className={labelClass}>
                      How can we help?
                    </label>
                    <textarea
                      id="contact-message"
                      rows={5}
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (errors.message) setErrors((prev) => ({ ...prev, message: undefined }));
                      }}
                      placeholder="Tell us about your store, GST setup, or the issue you ran into..."
                      aria-invalid={Boolean(errors.message)}
                      aria-describedby={errors.message ? 'contact-message-err' : undefined}
                      className={`${inputClass} py-3 resize-y min-h-[132px]`}
                    />
                    {errors.message && (
                      <p id="contact-message-err" className="text-[12px] text-[#DC2626] mt-1">
                        {errors.message}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <p className="text-[12px] text-[#64748B]">
                      Sending prepares a pre-filled email to{' '}
                      <span className="font-mono text-[#475569]">{SUPPORT_EMAIL}</span>.
                    </p>
                    <button
                      type="submit"
                      className={`${primaryBtnClass} min-h-[44px] h-11 px-6 shrink-0`}
                    >
                      <Send size={15} strokeWidth={1.9} />
                      Prepare inquiry
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </PublicSiteLayout>
  );
}
