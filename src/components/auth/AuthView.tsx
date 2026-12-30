import React, { useState } from 'react';
import { ArrowLeft, Mail, Lock, User, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getUserFriendlyError } from '../../lib/firebase';
import { BrandMark } from '../BrandMark';
import { LegalTab } from '../LegalPages';
import { inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../ui/WorkspaceUI';

type Mode = 'signin' | 'signup' | 'forgot';

export function AuthView({
  initialMode = 'signin',
  onBack,
  onOpenLegal,
  showToast,
}: {
  initialMode?: 'signin' | 'signup';
  onBack?: () => void;
  onOpenLegal?: (tab: LegalTab) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, sendResetEmail } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    if (mode === 'signup' && !acceptedLegal) {
      setError('Please tick the Privacy Policy and Legal agreement checkbox before signing up.');
      return;
    }
    setLoading(true);
    try {
      await signInWithGoogle();
      showToast('Signed in with Google.', 'success');
    } catch (err) {
      setError(getUserFriendlyError(err, 'Unable to sign in with Google.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (mode !== 'forgot' && !password) {
      setError('Please enter your password.');
      return;
    }
    if (mode === 'signup' && !acceptedLegal) {
      setError('Please tick the Privacy Policy and Legal agreement checkbox before creating your account.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(cleanEmail, password);
        showToast('Signed in successfully.', 'success');
      } else if (mode === 'signup') {
        if (!fullName.trim()) {
          throw new Error('Please enter your full name.');
        }
        if (!businessName.trim()) {
          throw new Error('Please enter your business name.');
        }
        if (!phone.trim()) {
          throw new Error('Please enter your phone number.');
        }
        if (!address.trim()) {
          throw new Error('Please enter your business address.');
        }
        await signUpWithEmail(cleanEmail, password, fullName, businessName, phone, address);
        setInfo('Verification email sent. Please verify your inbox to unlock your workspace.');
        showToast('Account created. Check your email to verify.', 'success');
      } else {
        await sendResetEmail(cleanEmail);
        setInfo('Password reset link sent to your email address.');
        showToast('Password reset email sent.', 'success');
      }
    } catch (err) {
      setError(getUserFriendlyError(err, 'Authentication request failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bento-canvas flex flex-col justify-center items-center px-4 py-6 sm:py-12">
      <div className="w-full max-w-md space-y-5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] py-1.5 rounded-full bg-white/80 border border-[#E2E8F0] text-[13px] font-medium text-[#475569] hover:text-[#2563EB] hover:border-[#93C5FD] hover:bg-[#EFF6FF] shadow-sm transition-colors"
          >
            <ArrowLeft size={15} strokeWidth={1.75} />
            Back to overview
          </button>
        )}

        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-capsule p-5 sm:p-8 space-y-5 sm:space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 mb-4">
              <BrandMark className="w-9 h-9 rounded-[11px]" alt="Billvuz" />
              <span className="text-[16px] font-semibold text-[#0F172A] tracking-tight">
                Billvuz
              </span>
            </div>
            <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
              {mode === 'signin'
                ? 'Log in to your workspace'
                : mode === 'signup'
                ? 'Create your account'
                : 'Reset your password'}
            </h1>
            <p className="text-[14px] text-[#475569]">
              {mode === 'signin'
                ? 'Access live billing, inventory, and reports.'
                : mode === 'signup'
                ? 'Start issuing clean GST invoices in minutes.'
                : 'Enter your email and we will send a reset link.'}
            </p>
          </div>

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className={`${secondaryBtnClass} w-full h-11`}
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-3 text-[12px] text-[#94A3B8]">
                <div className="h-px flex-1 bg-[#EEF2F6]" />
                <span>or with email</span>
                <div className="h-px flex-1 bg-[#EEF2F6]" />
              </div>
            </>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] text-[12px] text-[#DC2626]">
              <AlertCircle size={15} strokeWidth={1.75} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] text-[12px] text-[#16A34A]">
              <CheckCircle2 size={15} strokeWidth={1.75} className="shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className={labelClass} htmlFor="auth-name">Full Name *</label>
                  <div className="relative">
                    <User size={15} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                      className={`${inputClass} pl-9`}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelClass} htmlFor="auth-biz">Business Name *</label>
                  <input
                    id="auth-biz"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Acme Retail Store"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="auth-phone">Phone Number *</label>
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="auth-address">Business Address *</label>
                  <input
                    id="auth-address"
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, City, State, ZIP"
                    className={inputClass}
                  />
                </div>
              </>
            )}

            <div>
              <label className={labelClass} htmlFor="auth-email">Email Address</label>
              <div className="relative">
                <Mail size={15} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-[12px] font-medium text-[#475569]" htmlFor="auth-password">
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                        setInfo(null);
                      }}
                      className="min-h-[36px] -my-2 inline-flex items-center text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock size={15} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className={`${inputClass} pl-9`}
                  />
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <label
                className={`flex items-start gap-2.5 p-3.5 rounded-2xl border cursor-pointer transition-colors ${
                  acceptedLegal
                    ? 'border-[#2563EB]/45 bg-[#EFF6FF]/65'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#93C5FD]'
                }`}
              >
                <input
                  id="auth-legal-agree"
                  type="checkbox"
                  checked={acceptedLegal}
                  onChange={(e) => {
                    setAcceptedLegal(e.target.checked);
                    if (e.target.checked) setError(null);
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-[#CBD5E1] accent-[#2563EB] shrink-0"
                />
                <span className="text-[12px] text-[#334155] leading-relaxed">
                  I agree to the{' '}
                  {onOpenLegal ? (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenLegal('privacy');
                        }}
                        className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] underline underline-offset-2"
                      >
                        Privacy Policy
                      </button>
                      ,{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenLegal('terms');
                        }}
                        className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] underline underline-offset-2"
                      >
                        Terms of Service
                      </button>
                      , and{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenLegal('legal');
                        }}
                        className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] underline underline-offset-2"
                      >
                        Legal Notice
                      </button>
                    </>
                  ) : (
                    <span>Privacy Policy, Terms of Service, and Legal Notice</span>
                  )}
                  .
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`${primaryBtnClass} w-full h-11 md:h-10`}
            >
              {loading
                ? 'Please wait...'
                : mode === 'signin'
                ? 'Log in'
                : mode === 'signup'
                ? 'Create account'
                : 'Send reset link'}
            </button>
          </form>

          <div className="pt-2 text-center text-[12px] text-[#475569] space-y-3">
            <div>
              {mode === 'signin' && (
                <>
                  New to Billvuz?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                      setInfo(null);
                    }}
                    className="inline-flex items-center min-h-[36px] font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    Create an account
                  </button>
                </>
              )}
              {mode === 'signup' && (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError(null);
                      setInfo(null);
                    }}
                    className="inline-flex items-center min-h-[36px] font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    Log in
                  </button>
                </>
              )}
              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setInfo(null);
                  }}
                  className="inline-flex items-center min-h-[36px] font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                >
                  Back to log in
                </button>
              )}
            </div>

            {onOpenLegal && (
              <div className="pt-2 border-t border-[#EEF2F6] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-[#64748B]">
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="min-h-[36px] inline-flex items-center px-1 hover:text-[#2563EB]"
                >
                  Privacy Policy
                </button>
                <span className="text-[#CBD5E1]">·</span>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="min-h-[36px] inline-flex items-center px-1 hover:text-[#2563EB]"
                >
                  Terms of Service
                </button>
                <span className="text-[#CBD5E1]">·</span>
                <button
                  type="button"
                  onClick={() => onOpenLegal('legal')}
                  className="min-h-[36px] inline-flex items-center px-1 hover:text-[#2563EB]"
                >
                  Legal &amp; Compliance
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function VerifyEmailGate({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { user, resendVerification, refreshVerification, signOut } = useAuth();
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);

  const handleCheck = async () => {
    setChecking(true);
    try {
      const ok = await refreshVerification();
      if (ok) {
        showToast('Email verified! Opening your workspace.', 'success');
      } else {
        showToast('Email is not verified yet. Please click the link in your inbox.', 'info');
      }
    } catch (err) {
      showToast(getUserFriendlyError(err, 'Could not check verification status.'), 'error');
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    setSending(true);
    try {
      await resendVerification();
      showToast('Verification link resent to your email.', 'success');
    } catch (err) {
      showToast(getUserFriendlyError(err, 'Could not resend email.'), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bento-canvas flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-capsule p-6 sm:p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto">
          <Mail size={22} strokeWidth={1.85} />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">Verify your email address</h1>
          <p className="text-[14px] text-[#475569] leading-relaxed">
            We sent a verification link to{' '}
            <span className="font-medium text-[#0F172A] break-all">{user?.email}</span>. Click the link to
            unlock your workspace.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCheck}
            disabled={checking}
            className={`${primaryBtnClass} w-full h-11 md:h-10`}
          >
            <RefreshCw size={15} strokeWidth={1.75} className={checking ? 'animate-spin' : ''} />
            {checking ? 'Checking...' : "I've verified my email"}
          </button>
          <button
            type="button"
            onClick={handleResend}
            disabled={sending}
            className={`${secondaryBtnClass} w-full h-11 md:h-10`}
          >
            {sending ? 'Sending...' : 'Resend verification email'}
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="min-h-[44px] inline-flex items-center justify-center text-[12px] font-medium text-[#475569] hover:text-[#2563EB] py-2"
          >
            Sign out and use a different account
          </button>
        </div>
      </div>
    </div>
  );
}
