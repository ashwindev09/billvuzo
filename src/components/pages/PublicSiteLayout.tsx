import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { primaryBtnClass, secondaryBtnClass, ghostBtnClass } from '../ui/WorkspaceUI';

export type PublicPageKey = 'landing' | 'about' | 'contact';
export type LandingSectionId = 'features' | 'free-forever' | 'faq';
export type PublicLegalKey = 'privacy' | 'terms' | 'legal' | 'contact';

export interface PublicSiteLayoutProps {
  activePage: PublicPageKey;
  onNavigatePage: (page: PublicPageKey, section?: LandingSectionId) => void;
  onGetStarted: () => void;
  onSignIn: () => void;
  onOpenLegal: (page: PublicLegalKey) => void;
  children: React.ReactNode;
}

export function PublicSiteLayout({
  activePage,
  onNavigatePage,
  onGetStarted,
  onSignIn,
  onOpenLegal,
  children,
}: PublicSiteLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSectionLink = (section: LandingSectionId) => {
    setMobileMenuOpen(false);
    if (activePage === 'landing') {
      const el = document.getElementById(section);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    onNavigatePage('landing', section);
  };

  const handlePageLink = (page: PublicPageKey) => {
    setMobileMenuOpen(false);
    onNavigatePage(page);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#0F172A] flex flex-col overflow-x-hidden">
      {/* Floating Sticky Top Nav */}
      <header className="sticky top-0 z-30 px-3 sm:px-6 pt-3">
        <div className="max-w-[1200px] mx-auto h-14 px-3 sm:px-4 bg-white border border-[#E2E8F0]/90 rounded-full shadow-capsule flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              if (activePage === 'landing') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } else {
                onNavigatePage('landing');
              }
            }}
            className="flex items-center gap-2.5 min-h-[44px] text-[15px] font-semibold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 pl-1"
          >
            <BrandMark className="w-8 h-8 rounded-[10px]" alt="Billvuz" />
            Billvuz
          </button>

          <nav
            aria-label="Primary public navigation"
            className="hidden md:flex items-center gap-1 bg-[#F4F6F9] p-1 rounded-full border border-[#E2E8F0]/70 text-[13px] font-medium text-[#475569]"
          >
            <button
              type="button"
              onClick={() => handleSectionLink('features')}
              className="px-4 py-1.5 rounded-full hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => handlePageLink('about')}
              aria-current={activePage === 'about' ? 'page' : undefined}
              className={`px-4 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'about'
                  ? 'bg-white text-[#2563EB] shadow-sm font-semibold'
                  : 'hover:bg-[#EFF6FF] hover:text-[#2563EB]'
              }`}
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handlePageLink('contact')}
              aria-current={activePage === 'contact' ? 'page' : undefined}
              className={`px-4 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'contact'
                  ? 'bg-white text-[#2563EB] shadow-sm font-semibold'
                  : 'hover:bg-[#EFF6FF] hover:text-[#2563EB]'
              }`}
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => handleSectionLink('faq')}
              className="px-4 py-1.5 rounded-full hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-1.5 shrink-0 pr-0.5">
            <button type="button" onClick={onSignIn} className={ghostBtnClass}>
              Log in
            </button>
            <button type="button" onClick={onGetStarted} className={primaryBtnClass}>
              Get started
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden w-11 h-11 flex items-center justify-center text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-full shrink-0"
          >
            {mobileMenuOpen ? <X size={19} strokeWidth={1.85} /> : <Menu size={19} strokeWidth={1.85} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden max-w-[1200px] mx-auto mt-2 max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain bg-white border border-[#E2E8F0]/90 rounded-[24px] shadow-capsule px-4 py-4 space-y-3">
            <div className="flex flex-col space-y-1 text-[14px] font-medium text-[#475569]">
              <button
                type="button"
                onClick={() => handleSectionLink('features')}
                className="min-h-[44px] flex items-center px-3.5 rounded-xl text-left hover:bg-[#EFF6FF] hover:text-[#2563EB]"
              >
                Features
              </button>
              <button
                type="button"
                onClick={() => handleSectionLink('free-forever')}
                className="min-h-[44px] flex items-center px-3.5 rounded-xl text-left hover:bg-[#EFF6FF] hover:text-[#2563EB]"
              >
                Free Forever
              </button>
              <button
                type="button"
                onClick={() => handlePageLink('about')}
                aria-current={activePage === 'about' ? 'page' : undefined}
                className={`min-h-[44px] flex items-center px-3.5 rounded-xl text-left ${
                  activePage === 'about'
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                    : 'hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                }`}
              >
                About
              </button>
              <button
                type="button"
                onClick={() => handlePageLink('contact')}
                aria-current={activePage === 'contact' ? 'page' : undefined}
                className={`min-h-[44px] flex items-center px-3.5 rounded-xl text-left ${
                  activePage === 'contact'
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                    : 'hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                }`}
              >
                Contact
              </button>
              <button
                type="button"
                onClick={() => handleSectionLink('faq')}
                className="min-h-[44px] flex items-center px-3.5 rounded-xl text-left hover:bg-[#EFF6FF] hover:text-[#2563EB]"
              >
                FAQ
              </button>
            </div>
            <div className="pt-3 border-t border-[#EEF2F6] flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignIn();
                }}
                className={`${secondaryBtnClass} w-full h-11`}
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onGetStarted();
                }}
                className={`${primaryBtnClass} w-full h-11`}
              >
                Get started
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {children}
      </main>

      {/* Light Minimal Footer */}
      <footer className="bg-white border-t border-[#E2E8F0]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-x-6 gap-y-7 sm:gap-8">
            <div className="col-span-2 md:col-span-1 space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigatePage('landing')}
                className="inline-flex items-center gap-2.5 min-h-[44px] text-[15px] font-semibold text-[#0F172A]"
              >
                <BrandMark className="w-7 h-7 rounded-[8px]" alt="Billvuz" />
                Billvuz
              </button>
              <p className="text-[12px] text-[#94A3B8] leading-relaxed max-w-xs">
                Minimal real-time billing, inventory, and accounting for growing businesses.
              </p>
            </div>

            <div className="space-y-1.5 sm:space-y-2.5 text-[12px]">
              <p className="font-semibold text-[#0F172A]">Product</p>
              <ul className="space-y-0.5 sm:space-y-1.5 text-[#475569]">
                <li>
                  <button type="button" onClick={() => handleSectionLink('features')} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    Features
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleSectionLink('free-forever')} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    Free Forever
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleSectionLink('faq')} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    FAQ
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 sm:space-y-2.5 text-[12px]">
              <p className="font-semibold text-[#0F172A]">Company</p>
              <ul className="space-y-0.5 sm:space-y-1.5 text-[#475569]">
                <li>
                  <button type="button" onClick={() => handlePageLink('about')} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    About
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handlePageLink('contact')} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    Contact
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 sm:space-y-2.5 text-[12px]">
              <p className="font-semibold text-[#0F172A]">Account</p>
              <ul className="space-y-0.5 sm:space-y-1.5 text-[#475569]">
                <li>
                  <button type="button" onClick={onSignIn} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    Log in
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onGetStarted} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    Get started
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 sm:space-y-2.5 text-[12px]">
              <p className="font-semibold text-[#0F172A]">Legal</p>
              <ul className="space-y-0.5 sm:space-y-1.5 text-[#475569]">
                <li>
                  <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenLegal('legal')} className="hover:text-[#2563EB] inline-flex items-center min-h-[40px] sm:min-h-[30px] text-left">
                    Legal &amp; Compliance
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 sm:mt-10 pt-6 border-t border-[#EEF2F6] flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-[12px] text-[#94A3B8]">
            <span>© {new Date().getFullYear()} Billvuz. All rights reserved.</span>
            <span>Real-time cloud billing workspace</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
