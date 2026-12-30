import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Wrench, RefreshCw, LogOut, ShieldAlert } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { purgePrimaryAdminAccountData } from './lib/adminCleanup';
import { applyBrandTheme, isCafeThemeActive } from './lib/theme';
import { syncDocumentSeo } from './lib/seo';
import { BrandMark } from './components/BrandMark';
import { AppShell } from './components/shell/AppShell';
import { PageErrorBoundary } from './components/PageErrorBoundary';
import { ToastStack } from './components/ui/WorkspaceUI';
import { LandingView } from './components/pages/LandingView';
import { AboutView } from './components/pages/AboutView';
import { ContactView } from './components/pages/ContactView';
import { LandingSectionId, PublicPageKey } from './components/pages/PublicSiteLayout';
import { AuthView, VerifyEmailGate } from './components/auth/AuthView';
import { SetupWizard } from './components/auth/SetupWizard';
import { DashboardView } from './components/pages/DashboardView';
import { PosView } from './components/pages/PosView';
import { InvoicesView } from './components/pages/InvoicesView';
import { InventoryView } from './components/pages/InventoryView';
import { PurchasesView } from './components/pages/PurchasesView';
import {
  ClientsView,
  SuppliersView,
  WarehousesView,
  BranchesView,
} from './components/pages/DirectoryViews';
import { StaffView, PayrollView } from './components/pages/HrmView';
import { ExpensesView, ReportsView } from './components/pages/FinanceViews';
import { SettingsView, SupportView } from './components/pages/SettingsAndSupportViews';
import { AdminPortal } from './components/admin/AdminPortal';
import { LegalNotice, PrivacyPolicy, TermsOfService } from './components/LegalPages';
import { useIsMobile } from './hooks/useIsMobile';
import {
  isMobileAllowedRoute,
  resolveEffectiveAppRoute,
} from './lib/mobileMode';
import { AdminSubTab, PageRoute, ToastItem } from './types';

function FullScreenLoader({ label = 'Loading Billvuz...' }: { label?: string }) {
  return (
    <div className="min-h-screen bento-canvas flex flex-col items-center justify-center gap-4 p-6">
      <BrandMark className="w-12 h-12 rounded-[16px]" alt="Billvuz" />
      <div className="h-1.5 w-36 bg-[#E2E8F0] rounded-full overflow-hidden">
        <div className="h-full w-1/2 bg-[#2563EB] rounded-full animate-pulse" />
      </div>
      <p className="text-[13px] font-medium text-[#64748B]">{label}</p>
    </div>
  );
}

function MaintenanceScreen({
  announcement,
  onSignOut,
}: {
  announcement?: string;
  onSignOut: () => void;
}) {
  return (
    <div className="min-h-screen bento-canvas flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-[#E2E8F0] rounded-[28px] shadow-card p-8 sm:p-10 text-center space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <BrandMark className="w-10 h-10 rounded-[14px]" alt="Billvuz" />
          <span className="text-[19px] font-bold tracking-[-0.02em] text-[#0F172A]">
            Billvuz
          </span>
        </div>

        <div className="w-14 h-14 rounded-2xl bg-[#FFFBEB] text-[#D97706] flex items-center justify-center mx-auto border border-[#FDE68A]">
          <Wrench size={26} strokeWidth={1.85} />
        </div>

        <div className="space-y-2">
          <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[#0F172A]">
            Scheduled Maintenance
          </h1>
          <p className="text-[14px] text-[#64748B] leading-relaxed">
            We are performing brief maintenance to keep your billing workspace fast and reliable. Your store data is safe — please check back shortly.
          </p>
        </div>

        {announcement && (
          <div className="rounded-[16px] bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-3 text-[13px] font-medium text-[#1E40AF]">
            {announcement}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 px-5 h-10 text-[13px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-full"
          >
            <RefreshCw size={14} />
            Check Status
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-2 px-5 h-10 text-[13px] font-semibold text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-full"
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

function SuspendedAccountScreen({
  email,
  onSignOut,
}: {
  email?: string | null;
  onSignOut: () => void;
}) {
  return (
    <div className="min-h-screen bento-canvas flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-[#FECACA] rounded-[28px] shadow-card p-8 sm:p-10 text-center space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <BrandMark className="w-10 h-10 rounded-[14px]" alt="Billvuz" />
          <span className="text-[19px] font-bold tracking-[-0.02em] text-[#0F172A]">
            Billvuz
          </span>
        </div>

        <div className="w-14 h-14 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto border border-[#FECACA]">
          <ShieldAlert size={26} strokeWidth={1.85} />
        </div>

        <div className="space-y-2">
          <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[#0F172A]">
            Account Suspended
          </h1>
          <p className="text-[14px] text-[#64748B] leading-relaxed">
            Access to this billing workspace{email ? ` (${email})` : ''} has been temporarily suspended by an administrator. Workspace edits and billing actions are disabled until restored.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-2 px-5 h-10 text-[13px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-full"
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

type PublicScreen = 'landing' | 'about' | 'signin' | 'signup' | 'privacy' | 'terms' | 'legal' | 'contact';

function AppRouter({
  activeRoute,
  setActiveRoute,
  isMobile,
}: {
  activeRoute: PageRoute;
  setActiveRoute: (route: PageRoute | null) => void;
  isMobile: boolean;
}) {
  const { user, profile, authReady, signOut } = useAuth();
  const { settings, settingsLoading, appConfig, isOnline, syncStatus, retrySync } = useWorkspace();
  const isSuspendedAccount = Boolean(
    profile?.isSuspended && !user?.isAdmin && !user?.isPrimaryAdminEmail
  );

  const [publicScreen, setPublicScreen] = useState<PublicScreen>('landing');
  const [legalReturnScreen, setLegalReturnScreen] = useState<
    'landing' | 'about' | 'contact' | 'signin' | 'signup'
  >('landing');
  const [landingSectionTarget, setLandingSectionTarget] = useState<LandingSectionId | null>(null);
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [posClientId, setPosClientId] = useState<string>('');
  const [inventorySearchSeed, setInventorySearchSeed] = useState<string>('');
  const [inventoryOpenCreate, setInventoryOpenCreate] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    applyBrandTheme(Boolean(user && isCafeThemeActive(settings?.businessType, settings?.useBlueTheme)));
    return () => applyBrandTheme(false);
  }, [user, settings?.businessType, settings?.useBlueTheme]);

  useEffect(() => {
    if (!user) {
      syncDocumentSeo(publicScreen);
    }
  }, [user, publicScreen]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut();
      setPublicScreen('landing');
      setActiveRoute(null);
      setAdminSubTab('overview');
      setPosClientId('');
      setInventorySearchSeed('');
      setInventoryOpenCreate(false);
      setDrawerOpen(false);
      showToast('Signed out.', 'info');
    } catch {
      showToast('Could not sign out. Please try again.', 'error');
    }
  }, [signOut, showToast, setActiveRoute]);

  const handleStartPosForClient = useCallback((clientId: string) => {
    setPosClientId(clientId);
    setActiveRoute('pos');
  }, [setActiveRoute]);

  const handleOpenProductModal = useCallback(() => {
    setInventoryOpenCreate(true);
    setActiveRoute('products');
  }, [setActiveRoute]);

  const handleOpenInventorySearch = useCallback((query: string) => {
    setInventorySearchSeed(query);
    setActiveRoute('products');
  }, [setActiveRoute]);

  useEffect(() => {
    if (!user?.isPrimaryAdminEmail || !user?.emailVerified) return;
    let active = true;
    void purgePrimaryAdminAccountData(user)
      .then(({ deletedProfiles, deletedWorkspaceDocs }) => {
        if (!active) return;
        if (deletedProfiles > 0 || deletedWorkspaceDocs > 0) {
          showToast(
            'Removed admin email user profile and store workspace data.',
            'success'
          );
        }
      })
      .catch((err) => {
        console.warn('Admin account cleanup skipped:', err);
      });
    return () => {
      active = false;
    };
  }, [user, showToast]);

  const renderContent = () => {
    if (!authReady) {
      return <FullScreenLoader label="Connecting to workspace..." />;
    }

    if (!user) {
      if (publicScreen === 'signin' || publicScreen === 'signup') {
        return (
          <PageErrorBoundary pageName="Sign In" onGoHome={() => setPublicScreen('landing')}>
            <AuthView
              initialMode={publicScreen}
              onBack={() => setPublicScreen('landing')}
              onOpenLegal={(tab) => {
                setLegalReturnScreen(publicScreen);
                setPublicScreen(tab);
              }}
              showToast={showToast}
            />
          </PageErrorBoundary>
        );
      }
      if (publicScreen === 'privacy') {
        return (
          <div className="min-h-screen bento-canvas">
            <PageErrorBoundary pageName="Privacy Policy" onGoHome={() => setPublicScreen('landing')}>
              <PrivacyPolicy
                onBack={() => setPublicScreen(legalReturnScreen)}
                onSelectTab={(tab) => setPublicScreen(tab)}
              />
            </PageErrorBoundary>
          </div>
        );
      }
      if (publicScreen === 'terms') {
        return (
          <div className="min-h-screen bento-canvas">
            <PageErrorBoundary pageName="Terms of Service" onGoHome={() => setPublicScreen('landing')}>
              <TermsOfService
                onBack={() => setPublicScreen(legalReturnScreen)}
                onSelectTab={(tab) => setPublicScreen(tab)}
              />
            </PageErrorBoundary>
          </div>
        );
      }
      if (publicScreen === 'legal') {
        return (
          <div className="min-h-screen bento-canvas">
            <PageErrorBoundary pageName="Legal & Compliance" onGoHome={() => setPublicScreen('landing')}>
              <LegalNotice
                onBack={() => setPublicScreen(legalReturnScreen)}
                onSelectTab={(tab) => setPublicScreen(tab)}
              />
            </PageErrorBoundary>
          </div>
        );
      }
      const navigatePublic = (page: PublicPageKey, section?: LandingSectionId) => {
        setPublicScreen(page);
        if (page === 'landing' && section) {
          setLandingSectionTarget(section);
        } else {
          setLandingSectionTarget(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      };

      if (publicScreen === 'about') {
        return (
          <PageErrorBoundary pageName="About" onGoHome={() => navigatePublic('landing')}>
            <AboutView
              onNavigatePage={navigatePublic}
              onGetStarted={() => setPublicScreen('signin')}
              onSignIn={() => setPublicScreen('signin')}
              onOpenLegal={(page) => {
                setLegalReturnScreen('about');
                setPublicScreen(page);
              }}
            />
          </PageErrorBoundary>
        );
      }
      if (publicScreen === 'contact') {
        return (
          <PageErrorBoundary pageName="Contact" onGoHome={() => navigatePublic('landing')}>
            <ContactView
              onNavigatePage={navigatePublic}
              onGetStarted={() => setPublicScreen('signin')}
              onSignIn={() => setPublicScreen('signin')}
              onOpenLegal={(page) => {
                setLegalReturnScreen('contact');
                setPublicScreen(page);
              }}
              showToast={showToast}
            />
          </PageErrorBoundary>
        );
      }
      return (
        <PageErrorBoundary pageName="Landing" onGoHome={() => navigatePublic('landing')}>
          <LandingView
            onNavigatePage={navigatePublic}
            scrollTarget={landingSectionTarget}
            onConsumeScrollTarget={() => setLandingSectionTarget(null)}
            onGetStarted={() => setPublicScreen('signin')}
            onSignIn={() => setPublicScreen('signin')}
            onOpenLegal={(page) => {
              setLegalReturnScreen('landing');
              setPublicScreen(page);
            }}
          />
        </PageErrorBoundary>
      );
    }

    if (!user.emailVerified) {
      return <VerifyEmailGate showToast={showToast} />;
    }

    if (isSuspendedAccount) {
      return (
        <SuspendedAccountScreen
          email={user.email}
          onSignOut={handleSignOut}
        />
      );
    }

    if (settingsLoading) {
      return <FullScreenLoader label="Syncing live store data..." />;
    }

    if (appConfig?.maintenanceMode && !user.isAdmin) {
      return (
        <MaintenanceScreen
          announcement={appConfig.announcement}
          onSignOut={handleSignOut}
        />
      );
    }

    if (user.isPrimaryAdminEmail && user.emailVerified) {
      return (
        <PageErrorBoundary pageName="Admin Portal" onGoHome={() => setActiveRoute('dashboard')}>
          <AdminPortal
            actor={user}
            settings={null}
            subTab={adminSubTab}
            appConfig={appConfig}
            onSubTab={setAdminSubTab}
            onOpenMerchantApp={() => {}}
            onSignOut={handleSignOut}
            onNotify={showToast}
            isOnline={isOnline}
            syncStatus={syncStatus}
            onRetrySync={retrySync}
          />
        </PageErrorBoundary>
      );
    }

    if (!isMobile && user.isAdmin && user.emailVerified && activeRoute === 'admin') {
      return (
        <PageErrorBoundary pageName="Admin Portal" onGoHome={() => setActiveRoute('dashboard')}>
          <AdminPortal
            actor={user}
            settings={settings}
            subTab={adminSubTab}
            appConfig={appConfig}
            onSubTab={setAdminSubTab}
            onOpenMerchantApp={() => setActiveRoute('dashboard')}
            onSignOut={handleSignOut}
            onNotify={showToast}
            isOnline={isOnline}
            syncStatus={syncStatus}
            onRetrySync={retrySync}
          />
        </PageErrorBoundary>
      );
    }

    if (settings && !settings.setupComplete && !user.isAdmin) {
      return (
        <SetupWizard
          onDone={() => setActiveRoute('dashboard')}
          showToast={showToast}
        />
      );
    }

    return (
      <AppShell
        user={user}
        settings={settings}
        activeRoute={activeRoute}
        adminSubTab={adminSubTab}
        announcement={appConfig?.announcement}
        maintenanceMode={Boolean(appConfig?.maintenanceMode)}
        isOnline={isOnline}
        syncStatus={syncStatus}
        onRetrySync={retrySync}
        drawerOpen={drawerOpen}
        onDrawerOpenChange={setDrawerOpen}
        onNavigate={setActiveRoute}
        onAdminSubTab={setAdminSubTab}
        onSignOut={handleSignOut}
        isMobile={isMobile}
      >
        <PageErrorBoundary
          key={activeRoute}
          pageName={activeRoute}
          onGoHome={() => setActiveRoute('dashboard')}
        >
          {activeRoute === 'dashboard' && (
            <DashboardView
              onNavigate={setActiveRoute}
              onOpenMoreDrawer={() => setDrawerOpen(true)}
              onStartPosForClient={handleStartPosForClient}
              onOpenProductModal={handleOpenProductModal}
              onOpenInventorySearch={handleOpenInventorySearch}
              showToast={showToast}
            />
          )}
          {activeRoute === 'pos' && (
            <PosView
              initialClientId={posClientId}
              onConsumeInitialClient={() => setPosClientId('')}
              onGoToProducts={() => setActiveRoute('products')}
              showToast={showToast}
            />
          )}
          {activeRoute === 'invoices' && (
            <InvoicesView
              mode="invoices"
              onNewSale={() => setActiveRoute('pos')}
              showToast={showToast}
            />
          )}
          {activeRoute === 'sales_history' && (
            <InvoicesView
              mode="history"
              onNewSale={() => setActiveRoute('pos')}
              showToast={showToast}
            />
          )}
          {activeRoute === 'products' && (
            <InventoryView
              initialSearch={inventorySearchSeed}
              onConsumeInitialSearch={() => setInventorySearchSeed('')}
              autoOpenCreate={inventoryOpenCreate}
              onConsumeAutoOpenCreate={() => setInventoryOpenCreate(false)}
              showToast={showToast}
            />
          )}
          {activeRoute === 'purchases' && <PurchasesView onNotify={showToast} />}
          {activeRoute === 'warehouses' && <WarehousesView onNotify={showToast} />}
          {activeRoute === 'suppliers' && <SuppliersView onNotify={showToast} />}
          {activeRoute === 'clients' && <ClientsView onNotify={showToast} />}
          {activeRoute === 'branches' && <BranchesView onNotify={showToast} />}
          {activeRoute === 'staff' && <StaffView onNotify={showToast} />}
          {activeRoute === 'payroll' && <PayrollView onNotify={showToast} />}
          {activeRoute === 'expenses' && <ExpensesView onNotify={showToast} />}
          {activeRoute === 'reports' && <ReportsView onNotify={showToast} />}
          {activeRoute === 'settings' && (
            <SettingsView onNotify={showToast} onNavigate={setActiveRoute} />
          )}
          {activeRoute === 'contact' && (
            <SupportView onNotify={showToast} onNavigate={setActiveRoute} />
          )}
          {activeRoute === 'privacy' && (
            <PrivacyPolicy
              onBack={() => setActiveRoute('dashboard')}
              onSelectTab={(tab) => setActiveRoute(tab)}
            />
          )}
          {activeRoute === 'terms' && (
            <TermsOfService
              onBack={() => setActiveRoute('dashboard')}
              onSelectTab={(tab) => setActiveRoute(tab)}
            />
          )}
          {activeRoute === 'legal' && (
            <LegalNotice
              onBack={() => setActiveRoute('dashboard')}
              onSelectTab={(tab) => setActiveRoute(tab)}
            />
          )}
        </PageErrorBoundary>
      </AppShell>
    );
  };

  return (
    <>
      {renderContent()}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

function AppWithWorkspace() {
  const { user, profile } = useAuth();
  const isMobile = useIsMobile();
  const [selectedRoute, setSelectedRoute] = useState<PageRoute | null>(null);
  const isPrimaryAdminOnly = Boolean(user?.isPrimaryAdminEmail && user?.emailVerified);
  const isSuspendedAccount = Boolean(
    profile?.isSuspended && !user?.isAdmin && !isPrimaryAdminOnly
  );
  const activeRoute = resolveEffectiveAppRoute({
    selectedRoute,
    isMobile,
    isPrimaryAdmin: isPrimaryAdminOnly,
    isAdmin: Boolean(user?.isAdmin && user?.emailVerified),
  });
  const pauseCollections = Boolean(
    isPrimaryAdminOnly ||
      isSuspendedAccount ||
      (!isMobile && user?.isAdmin && user?.emailVerified && activeRoute === 'admin')
  );
  const handleSetRoute = useCallback(
    (route: PageRoute | null) => {
      if (isPrimaryAdminOnly && route !== null) {
        setSelectedRoute('admin');
        return;
      }
      if (isMobile && route !== null && !isMobileAllowedRoute(route)) {
        setSelectedRoute('dashboard');
        return;
      }
      setSelectedRoute(route);
    },
    [isPrimaryAdminOnly, isMobile]
  );

  return (
    <WorkspaceProvider pauseCollections={pauseCollections}>
      <AppRouter activeRoute={activeRoute} setActiveRoute={handleSetRoute} isMobile={isMobile} />
    </WorkspaceProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppWithWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
