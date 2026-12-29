import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calendar,
  ExternalLink,
  Factory,
  Fingerprint,
  Globe,
  Hammer,
  Landmark,
  Languages,
  LayoutDashboard,
  Lock,
  Megaphone,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { BagFactoryModule } from './components/BagFactoryModule';
import { BiometricGate } from './components/BiometricGate';
import { CarpenterModule } from './components/CarpenterModule';
import { CmsManagerModule } from './components/CmsManagerModule';
import { GroupDashboard } from './components/GroupDashboard';
import { MarketingCrmModule } from './components/MarketingCrmModule';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { PublicMarketingSite } from './components/PublicMarketingSite';
import {
  GlobalSearchModal,
  QuickActionModal,
  type QuickActionMode,
} from './components/QuickActionModals';
import { RealEstateModule } from './components/RealEstateModule';
import { ReportsModule } from './components/ReportsModule';
import { SecurityAdminModule } from './components/SecurityAdminModule';
import { SettingsModule } from './components/SettingsModule';
import { SharedFinanceHrModule } from './components/SharedFinanceHrModule';
import { WaterCursorHalo } from './components/WaterCursorHalo';
import type {
  AppModule,
  CarpenterStage,
  CncMachine,
  CustomerRecord,
  EmployeeRecord,
  GroupDatabase,
  LeadStage,
  PlotStatus,
  PublicSitePayload,
  UserAccount,
  UserRole,
} from './types/erp';
import { ApiError, apiRequest } from './utils/api';
import { TRANSLATIONS, type Lang } from './utils/i18n';
import { hasPermission, ROLE_LABELS } from './utils/rbac';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [effectiveRole, setEffectiveRole] = useState<UserRole>('owner');
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [db, setDb] = useState<GroupDatabase | null>(null);
  const [publicSite, setPublicSite] = useState<PublicSitePayload | null>(null);
  const [unauthView, setUnauthView] = useState<'website' | 'login'>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('portal') === 'login') return 'login';
    }
    return 'website';
  });
  const [previewPublicSite, setPreviewPublicSite] = useState(false);

  const [activeModule, setActiveModule] = useState<AppModule>(() => {
    if (typeof window !== 'undefined') {
      const unit = new URLSearchParams(window.location.search).get('unit');
      if (unit === 'carpenter' || unit === 'carp' || unit === 'cnc') return 'carpenter';
      if (unit === 'real_estate') return 'real_estate';
      if (unit === 'bag_factory') return 'bag_factory';
      if (unit === 'marketing') return 'marketing';
    }
    return 'dashboard';
  });
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [lang, setLang] = useState<Lang>('en');
  const [hijri, setHijri] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickActionOpen, setQuickActionOpen] = useState(false);
  const [quickActionInitial, setQuickActionInitial] = useState<QuickActionMode>('menu');
  const [toast, setToast] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    if (db?.settings?.brandName) {
      document.title = `${db.settings.brandName} — Executive ERP`;
    } else if (publicSite?.brandName) {
      document.title = `${publicSite.brandName} — ${publicSite.brandTagline}`;
    }
  }, [db?.settings?.brandName, publicSite?.brandName, publicSite?.brandTagline]);

  const loadPublicSite = useCallback(async () => {
    try {
      const siteData = await apiRequest<PublicSitePayload>('/api/public/site');
      setPublicSite(siteData);
    } catch {
      // ignore initial offline failure
    }
  }, []);

  useEffect(() => {
    loadPublicSite();
  }, [loadPublicSite]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const refreshData = useCallback(
    async (overrideToken?: string, overridePreview?: UserRole | null) => {
      const activeToken = overrideToken ?? token;
      if (!activeToken) return;
      const roleHeader = overridePreview !== undefined ? overridePreview : previewRole;
      try {
        const res = await apiRequest<{
          db: GroupDatabase;
          currentUser: UserAccount;
          effectiveRole: UserRole;
        }>('/api/bootstrap', {
          token: activeToken,
          previewRole: roleHeader,
        });
        setDb(res.db);
        setCurrentUser(res.currentUser);
        setEffectiveRole(res.effectiveRole);
        loadPublicSite();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setToken(null);
          setDb(null);
          setCurrentUser(null);
          setPreviewRole(null);
          setUnauthView('login');
          showToast('Session expired — please sign in again');
          return;
        }
        throw err;
      }
    },
    [token, previewRole, loadPublicSite, showToast]
  );

  const handleAuthenticated = async (newToken: string, user: UserAccount) => {
    setToken(newToken);
    setCurrentUser(user);
    setEffectiveRole(user.role);
    setPreviewRole(null);
    setPreviewPublicSite(false);
    await refreshData(newToken, null);
  };

  const handlePreviewRoleChange = async (role: UserRole | null) => {
    setPreviewRole(role);
    await refreshData(undefined, role);
    if (role && !hasPermission(role, activeModule, 'view')) {
      setActiveModule('dashboard');
    }
  };

  const handleLockScreen = async () => {
    if (token) {
      await apiRequest('/api/auth/logout', { method: 'POST', token }).catch(() => undefined);
    }
    setToken(null);
    setDb(null);
    setCurrentUser(null);
    setPreviewRole(null);
    setPreviewPublicSite(false);
    setUnauthView('website');
    loadPublicSite();
  };

  if (!token || !db || !currentUser) {
    if (unauthView === 'login') {
      return (
        <>
          <WaterCursorHalo />
          <BiometricGate
            onAuthenticated={handleAuthenticated}
            onBackToSite={() => setUnauthView('website')}
            brandName={publicSite?.brandName || 'Markaz Group OS'}
            brandTagline={publicSite?.brandTagline || 'Multi-Business Executive Command · Biometric Vault'}
            logoDataUrl={publicSite?.logoDataUrl}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
          />
          <OfflineIndicator label={t.offlineBanner} />
        </>
      );
    }
    return (
      <>
        <WaterCursorHalo />
        <PublicMarketingSite
          site={publicSite}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onOpenPortalLogin={() => setUnauthView('login')}
        />
        <OfflineIndicator label={t.offlineBanner} />
      </>
    );
  }

  if (previewPublicSite) {
    return (
      <>
        <WaterCursorHalo />
        <PublicMarketingSite
          site={publicSite}
          isAuthenticatedSession
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onOpenPortalLogin={() => setPreviewPublicSite(false)}
          onReturnToErp={() => setPreviewPublicSite(false)}
        />
        <OfflineIndicator label={t.offlineBanner} />
      </>
    );
  }

  const navItems: {
    id: AppModule;
    label: string;
    group: 'Executive' | 'Business Divisions' | 'Finance & Team' | 'Site & System';
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: t.dashboard, group: 'Executive', Icon: LayoutDashboard },
    { id: 'real_estate', label: t.realEstate, group: 'Business Divisions', Icon: Building2 },
    { id: 'marketing', label: t.marketing, group: 'Business Divisions', Icon: Megaphone },
    { id: 'bag_factory', label: t.bagFactory, group: 'Business Divisions', Icon: Factory },
    { id: 'carpenter', label: t.carpenter, group: 'Business Divisions', Icon: Hammer },
    { id: 'accounting', label: t.accounting, group: 'Finance & Team', Icon: Landmark },
    { id: 'hr', label: t.hr, group: 'Finance & Team', Icon: Users },
    { id: 'reports', label: t.reports, group: 'Finance & Team', Icon: BarChart3 },
    { id: 'cms', label: t.cms, group: 'Site & System', Icon: Globe },
    { id: 'settings', label: t.settings, group: 'Site & System', Icon: Settings },
    { id: 'admin', label: t.admin, group: 'Site & System', Icon: ShieldCheck },
  ];

  const navGroups: ('Executive' | 'Business Divisions' | 'Finance & Team' | 'Site & System')[] = [
    'Executive',
    'Business Divisions',
    'Finance & Team',
    'Site & System',
  ];

  const brandName = db.settings?.brandName || t.appTitle;
  const brandTagline = db.settings?.brandTagline || t.groupSubtitle;
  const logoDataUrl = db.settings?.logoDataUrl;

  const visibleNav = navItems.filter((item) => hasPermission(effectiveRole, item.id, 'view'));
  const isReadOnlyRole = effectiveRole === 'client' || effectiveRole === 'partner';
  const currentNavMeta = navItems.find((n) => n.id === activeModule);
  const currentNavLabel = currentNavMeta?.label || t.dashboard;
  const currentGroupLabel = currentNavMeta?.group || 'Executive';

  const navIconTone: Record<AppModule, string> = {
    dashboard: 'text-[#4F46E5]',
    real_estate: 'text-[#EA580C]',
    marketing: 'text-[#0EA5E9]',
    bag_factory: 'text-[#10B981]',
    carpenter: 'text-[#E11D48]',
    accounting: 'text-[#10B981]',
    hr: 'text-[#4F46E5]',
    reports: 'text-[#0EA5E9]',
    cms: 'text-[#EA580C]',
    settings: 'text-[#475569] dark:text-[#94A3B8]',
    admin: 'text-[#E11D48]',
  };

  return (
    <div className="app-shell relative min-h-screen flex bg-[#F1F5F9] dark:bg-[#070B1E] text-[#0F172A] dark:text-white font-normal overflow-x-hidden">
      <WaterCursorHalo />
      {/* Signature Royal Indigo Top Header Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[270px] bg-gradient-to-br from-[#4F46E5] via-[#4338CA] to-[#312E81] dark:from-[#101736] dark:via-[#0F1633] dark:to-[#070B1E] no-print"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[270px] bg-[radial-gradient(720px_220px_at_85%_-10%,rgba(165,180,252,0.45),transparent_70%)] dark:bg-[radial-gradient(720px_220px_at_85%_-10%,rgba(99,102,241,0.22),transparent_70%)] no-print"
      />

      {/* Argon Floating White Sidenav (Desktop) */}
      <aside
        className={`relative z-20 hidden lg:flex shrink-0 flex-col bg-white/95 backdrop-blur-xl dark:bg-[#101736]/95 text-[#0F172A] dark:text-white lg:my-4 lg:ms-4 rounded-2xl border border-white/70 shadow-[0_20px_44px_-20px_rgba(15,23,42,0.45)] dark:border-white/10 dark:shadow-[0_20px_44px_-20px_rgba(0,0,0,0.65)] transition-all duration-200 no-print ${
          sidebarCollapsed ? 'w-[78px]' : 'w-64'
        }`}
      >
        <div className="h-[68px] px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={`${brandName} logo`}
                className="h-8 w-8 rounded-lg bg-white p-0.5 object-contain shrink-0 border border-[#E2E8F0]"
              />
            ) : (
              <div className="h-8 w-8 rounded-lg bg-[#4F46E5] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Fingerprint className="h-4 w-4" aria-hidden="true" />
              </div>
            )}
            {!sidebarCollapsed && (
              <span className="text-base font-bold tracking-tight text-[#0F172A] dark:text-white truncate">
                {brandName}
              </span>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="crystal-btn p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-white/10 transition-colors"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        <hr className="h-px border-0 mx-4 bg-gradient-to-r from-transparent via-black/25 to-transparent dark:via-white/25" />

        <nav aria-label="Primary modules" className="flex-1 px-2.5 py-4 space-y-4 overflow-y-auto">
          {navGroups.map((group) => {
            const groupItems = visibleNav.filter((item) => item.group === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group} className="space-y-1">
                {!sidebarCollapsed && (
                  <p className="px-3.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#475569]/75 dark:text-white/60">
                    {group}
                  </p>
                )}
                {groupItems.map(({ id, label, Icon }) => {
                  const active = activeModule === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveModule(id)}
                      title={sidebarCollapsed ? label : undefined}
                      className={`crystal-btn w-full flex items-center ${
                        sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                      } rounded-lg py-2 text-sm font-bold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-[#4F46E5] to-[#4338CA] text-white shadow-[0_10px_20px_-10px_rgba(79,70,229,0.9)] dark:from-[#6366F1] dark:to-[#4F46E5] dark:text-white'
                          : 'text-[#475569] dark:text-white/75 hover:bg-[#EEF2FF] dark:hover:bg-white/10 hover:text-[#3730A3] dark:hover:text-white'
                      }`}
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg shrink-0">
                        <Icon className={`h-4 w-4 ${active ? 'text-white' : navIconTone[id]}`} />
                      </span>
                      {!sidebarCollapsed && <span className="truncate">{label}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <hr className="h-px border-0 mx-4 bg-gradient-to-r from-transparent via-black/15 to-transparent dark:via-white/20" />

        <div className="p-3 space-y-2">
          {!sidebarCollapsed && <PWAInstallButton />}
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="crystal-btn w-full flex items-center justify-center rounded-lg border border-[#E2E8F0] dark:border-white/15 py-2 text-[#475569] dark:text-white/80 hover:bg-[#F1F5F9] dark:hover:bg-white/10"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              loadPublicSite();
              setPreviewPublicSite(true);
            }}
            title={sidebarCollapsed ? t.publicSite : undefined}
            className="crystal-btn w-full flex items-center justify-center gap-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white/10 dark:hover:bg-white/20 px-3 py-2 text-xs font-bold text-white transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            {!sidebarCollapsed && <span>{t.publicSite}</span>}
          </button>
          <button
            type="button"
            onClick={handleLockScreen}
            title={sidebarCollapsed ? t.lockScreen : undefined}
            className="crystal-btn w-full flex items-center justify-center gap-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3 py-2 text-xs font-bold text-white transition-colors"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            {!sidebarCollapsed && <span>{t.lockScreen}</span>}
          </button>
        </div>
      </aside>

      {/* Argon Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#070B1E]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#101736] text-[#0F172A] dark:text-white h-full flex flex-col shadow-2xl z-10">
            <div className="p-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt={`${brandName} logo`}
                    className="h-7 w-7 rounded-lg bg-white p-0.5 object-contain shrink-0 border border-[#E2E8F0]"
                  />
                ) : (
                  <div className="h-7 w-7 rounded-lg bg-[#4F46E5] text-white flex items-center justify-center shrink-0">
                    <Fingerprint className="h-3.5 w-3.5" />
                  </div>
                )}
                <span className="text-sm font-bold text-[#0F172A] dark:text-white truncate">{brandName}</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <hr className="h-px border-0 mx-4 bg-gradient-to-r from-transparent via-black/20 to-transparent dark:via-white/25" />
            <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
              {navGroups.map((group) => {
                const groupItems = visibleNav.filter((item) => item.group === group);
                if (groupItems.length === 0) return null;
                return (
                  <div key={group} className="space-y-1">
                    <p className="px-3 pt-1 text-[11px] font-bold uppercase tracking-wider text-[#475569]/75 dark:text-white/60">
                      {group}
                    </p>
                    {groupItems.map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setActiveModule(id);
                          setMobileMenuOpen(false);
                        }}
                        className={`crystal-btn w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-bold ${
                          activeModule === id
                            ? 'bg-[#4F46E5]/13 text-[#0F172A] dark:bg-[#4F46E5]/25 dark:text-white'
                            : 'text-[#475569] dark:text-white/80 hover:bg-[#F1F5F9] dark:hover:bg-white/10'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${navIconTone[id]}`} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E2E8F0] dark:border-white/10 space-y-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => {
                  loadPublicSite();
                  setMobileMenuOpen(false);
                  setPreviewPublicSite(true);
                }}
                className="crystal-btn w-full flex items-center justify-center gap-2 rounded-lg bg-[#0F172A] dark:bg-white/10 py-2 text-xs font-bold text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t.publicSite}</span>
              </button>
              <button
                type="button"
                onClick={handleLockScreen}
                className="crystal-btn w-full flex items-center justify-center gap-2 rounded-lg bg-[#4F46E5] py-2 text-xs font-bold text-white"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{t.lockScreen}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {/* Argon Transparent Top Navbar over #4F46E5 Banner */}
        <header className="px-3 sm:px-6 pt-4 pb-2 text-white no-print">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="crystal-btn lg:hidden p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Toggle desktop sidebar"
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="crystal-btn hidden lg:inline-flex p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs font-normal text-white/80">
                  <button
                    type="button"
                    onClick={() => setActiveModule('dashboard')}
                    className="font-bold text-white/90 hover:text-white hover:underline"
                  >
                    Pages
                  </button>
                  <span aria-hidden="true">/</span>
                  <span>{currentGroupLabel}</span>
                  <span aria-hidden="true">/</span>
                  <strong className="font-bold text-white">{currentNavLabel}</strong>
                </nav>
                <h1 className="text-sm sm:text-lg font-bold text-white truncate leading-tight">
                  {currentNavLabel}
                  {previewRole ? ` · Previewing ${ROLE_LABELS[previewRole].en}` : ''}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Global search"
                className="crystal-btn inline-flex items-center gap-2 rounded-lg bg-white dark:bg-[#101736] border border-transparent dark:border-white/15 p-2 sm:px-3 sm:py-2 text-xs font-bold text-[#0F172A] dark:text-white shadow-xs hover:bg-white/95 whitespace-nowrap shrink-0"
              >
                <Search className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]" />
                <span className="hidden md:inline text-[#475569] dark:text-[#94A3B8]">{t.searchPlaceholder}</span>
              </button>

              {!isReadOnlyRole && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickActionInitial('menu');
                    setQuickActionOpen(true);
                  }}
                  className="crystal-btn inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-white hover:bg-white/90 dark:bg-[#4F46E5] dark:hover:bg-[#4338CA] px-2.5 sm:px-3.5 py-2 text-xs font-bold text-[#4F46E5] dark:text-white shadow-xs whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="sm:hidden">New</span>
                  <span className="hidden sm:inline">{t.quickActions}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setHijri((h) => !h)}
                aria-label="Toggle Hijri calendar dates"
                className={`crystal-btn inline-flex items-center gap-1 rounded-lg border p-2 sm:px-2.5 sm:py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                  hijri
                    ? 'border-white bg-white text-[#4F46E5] dark:bg-[#4F46E5] dark:text-white dark:border-white/30'
                    : 'border-white/25 bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{hijri ? 'Hijri On' : 'Hijri'}</span>
              </button>

              <button
                type="button"
                onClick={() => setLang((l) => (l === 'en' ? 'ur' : 'en'))}
                aria-label="Switch language between English and Urdu"
                className="crystal-btn inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/15 px-2 sm:px-2.5 py-2 text-xs font-bold text-white hover:bg-white/25 whitespace-nowrap shrink-0"
              >
                <Languages className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'اردو' : 'EN'}</span>
              </button>

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                className="crystal-btn p-2 rounded-lg border border-white/25 bg-white/15 text-white hover:bg-white/25 shrink-0"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="max-w-7xl mx-auto mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-white/85">
            <span className="hidden sm:inline truncate">{brandTagline}</span>
            <span>
              <strong className="font-bold text-white">{currentUser.name}</strong> · {ROLE_LABELS[effectiveRole][lang]}
            </span>
          </div>
        </header>

        {/* AppContent Viewport */}
        <main className="flex-1 p-4 sm:p-6 pt-3 sm:pt-4 max-w-7xl w-full mx-auto">
          {!hasPermission(effectiveRole, activeModule, 'view') ? (
            <div className="crystal-card rounded-xl p-8 text-center text-sm font-bold text-slate-700 dark:text-slate-300">
              {t.noAccess}
            </div>
          ) : activeModule === 'dashboard' ? (
            <GroupDashboard
              db={db}
              lang={lang}
              hijri={hijri}
              role={effectiveRole}
              unitFilter={unitFilter}
              onUnitFilterChange={setUnitFilter}
              onNavigateModule={setActiveModule}
              onDecideApproval={async (id, decision) => {
                await apiRequest(`/api/approvals/${id}/decide`, {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { decision },
                });
                await refreshData();
                showToast(`Approval request marked ${decision}`);
              }}
              onToggleTask={async (id, completed) => {
                await apiRequest(`/api/tasks/${id}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { completed },
                });
                await refreshData();
              }}
              onCreateTask={async (title, businessUnitId) => {
                await apiRequest('/api/tasks', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { title, businessUnitId },
                });
                await refreshData();
                showToast('Task added to reminder list');
              }}
              onSendDigest={
                !isReadOnlyRole
                  ? async (message) => {
                      await apiRequest('/api/messages/send', {
                        method: 'POST',
                        token,
                        previewRole,
                        body: {
                          channel: 'WhatsApp',
                          recipient: currentUser.phone || '+92-300-8451200',
                          message,
                        },
                      });
                      await refreshData();
                      showToast('Executive WhatsApp Digest dispatched & logged');
                    }
                  : undefined
              }
            />
          ) : activeModule === 'real_estate' ? (
            <RealEstateModule
              db={db}
              hijri={hijri}
              role={effectiveRole}
              onUpdatePlotStatus={async (plotId, status: PlotStatus) => {
                await apiRequest(`/api/real-estate/plots/${plotId}/status`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { status },
                });
                await refreshData();
                showToast(`Unit status updated to ${status}`);
              }}
              onAddSociety={async (payload) => {
                await apiRequest('/api/real-estate/societies', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Society "${payload.name}" registered`);
              }}
              onAddPlot={async (payload) => {
                await apiRequest('/api/real-estate/plots', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Plot unit ${payload.unitNumber} added to inventory`);
              }}
              onImportPlots={async (societyId, rows) => {
                const res = await apiRequest<{ addedCount: number }>('/api/real-estate/plots/import', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { societyId, rows },
                });
                await refreshData();
                showToast(`Imported ${res.addedCount} units from CSV`);
              }}
              onCreateBooking={async (payload) => {
                await apiRequest('/api/real-estate/bookings', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Booking confirmed & installment schedule generated');
              }}
              onAddClient={async (payload) => {
                const res = await apiRequest<{ client?: { id: string } }>('/api/customers', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: {
                    businessUnitId: 'unit-re',
                    name: payload.name,
                    phone: payload.phone,
                    cnic: payload.cnic,
                    address: payload.address,
                    nomineeName: payload.nomineeName,
                    nomineeRelation: payload.nomineeRelation,
                    notes: 'Registered from Real Estate Bookings',
                  },
                });
                await refreshData();
                showToast(`Client "${payload.name}" registered for Real Estate`);
                return res.client?.id;
              }}
              onTransferBooking={async (bookingId, payload) => {
                await apiRequest(`/api/real-estate/bookings/${bookingId}/transfer`, {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Booking transferred to ${payload.newClientName}`);
              }}
              onCancelBooking={async (bookingId) => {
                await apiRequest(`/api/real-estate/bookings/${bookingId}/cancel`, {
                  method: 'POST',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Booking cancelled and plot returned to Available');
              }}
              onSetPromiseToPay={async (bookingId, instId, promiseDate) => {
                await apiRequest(`/api/real-estate/bookings/${bookingId}/installments/${instId}/promise`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { promiseToPayDate: promiseDate },
                });
                await refreshData();
                showToast(`Promise-to-pay set for ${promiseDate}`);
              }}
              onPayCommission={async (commissionId) => {
                await apiRequest(`/api/real-estate/commissions/${commissionId}/payout`, {
                  method: 'POST',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Dealer commission payout released');
              }}
              onRecordReceipt={async (payload) => {
                await apiRequest('/api/real-estate/receipts', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Receipt posted & ledger updated');
              }}
              onSendMessage={async (recipient, message) => {
                await apiRequest('/api/messages/send', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { channel: 'WhatsApp', recipient, message },
                });
                await refreshData();
                showToast(`WhatsApp reminder queued for ${recipient}`);
              }}
            />
          ) : activeModule === 'marketing' ? (
            <MarketingCrmModule
              db={db}
              hijri={hijri}
              role={effectiveRole}
              onCreateLead={async (payload) => {
                await apiRequest('/api/crm/leads', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Lead added to CRM pipeline');
              }}
              onUpdateLeadStage={async (leadId, stage: LeadStage) => {
                await apiRequest(`/api/crm/leads/${leadId}/stage`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { stage },
                });
                await refreshData();
                showToast(`Lead stage updated to ${stage}`);
              }}
              onSendMessage={async (recipient, message) => {
                await apiRequest('/api/messages/send', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { channel: 'WhatsApp', recipient, message },
                });
                await refreshData();
                showToast(`Message template logged for ${recipient}`);
              }}
              onCreateCampaign={async (payload) => {
                await apiRequest('/api/crm/campaigns', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Campaign "${payload.name}" launched`);
              }}
              onBroadcast={async (payload) => {
                const res = await apiRequest<{ sentCount: number }>('/api/messages/broadcast', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Bulk ${payload.channel} broadcast queued (${res.sentCount} recipients)`);
                return res.sentCount;
              }}
            />
          ) : activeModule === 'bag_factory' ? (
            <BagFactoryModule
              db={db}
              hijri={hijri}
              role={effectiveRole}
              onCreateOrder={async (payload) => {
                const res = await apiRequest<{ order: { orderNo?: string } }>(
                  '/api/bag-factory/orders',
                  {
                    method: 'POST',
                    token,
                    previewRole,
                    body: payload,
                  }
                );
                await refreshData();
                showToast(`Bag order ${res.order?.orderNo || ''} created`);
              }}
              onUpdateOrder={async (orderId, payload) => {
                await apiRequest(`/api/bag-factory/orders/${orderId}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Bag order updated');
              }}
              onDeleteOrder={async (orderId) => {
                await apiRequest(`/api/bag-factory/orders/${orderId}`, {
                  method: 'DELETE',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Bag order deleted & payments reversed');
              }}
              onAddCustomer={async (payload) => {
                await apiRequest('/api/customers', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Bag customer "${payload.name}" added`);
              }}
              onUpdateCustomer={async (custId, payload) => {
                await apiRequest(`/api/customers/${custId}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Customer "${payload.name}" updated`);
              }}
              onDeleteCustomer={async (custId) => {
                await apiRequest(`/api/customers/${custId}`, {
                  method: 'DELETE',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Customer deleted');
              }}
              onRestockMaterial={async (materialId, addQty) => {
                await apiRequest('/api/inventory/restock', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { materialId, addQty },
                });
                await refreshData();
                showToast('Raw material stock updated');
              }}
              onAddRawMaterial={async (payload) => {
                await apiRequest('/api/raw-materials', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Raw material ${payload.sku} added`);
              }}
              onAddInventoryItem={async (payload) => {
                await apiRequest('/api/inventory/items', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Inventory item ${payload.sku} added`);
              }}
              onAdjustInventory={async (itemId, delta) => {
                await apiRequest(`/api/inventory/items/${itemId}/adjust`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { delta },
                });
                await refreshData();
                showToast('Inventory stock level adjusted');
              }}
              onCreatePurchaseOrder={async (payload) => {
                await apiRequest('/api/purchase-orders', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Purchase Order issued to supplier');
              }}
              onReceivePurchaseOrder={async (poId) => {
                const res = await apiRequest<{ purchaseOrder: { grnNo?: string } }>(
                  `/api/purchase-orders/${poId}/receive`,
                  {
                    method: 'PATCH',
                    token,
                    previewRole,
                  }
                );
                await refreshData();
                showToast(`GRN ${res.purchaseOrder?.grnNo || ''} received — stock & payable posted`);
              }}
            />
          ) : activeModule === 'carpenter' ? (
            <CarpenterModule
              db={db}
              hijri={hijri}
              role={effectiveRole}
              currentUserName={currentUser.name}
              onCreateOrder={async (payload) => {
                await apiRequest('/api/carpenter/orders', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Q&A CNC order & invoice generated');
              }}
              onUpdateOrder={async (orderId, payload) => {
                await apiRequest(`/api/carpenter/orders/${orderId}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('CNC order updated');
              }}
              onDeleteOrder={async (orderId) => {
                await apiRequest(`/api/carpenter/orders/${orderId}`, {
                  method: 'DELETE',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('CNC order deleted & payments reversed');
              }}
              onAddOrderPayment={async (orderId, payload) => {
                await apiRequest(`/api/carpenter/orders/${orderId}/payments`, {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Payment of PKR ${payload.amount.toLocaleString()} recorded`);
              }}
              onUpdateJobStage={async (jobId, stage: CarpenterStage) => {
                await apiRequest(`/api/carpenter/job-cards/${jobId}/stage`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { stage },
                });
                await refreshData();
                showToast(`Job stage updated to ${stage}`);
              }}
              onUpdateMachine={async (machineId, status: CncMachine['status'], reason?: string) => {
                await apiRequest(`/api/carpenter/machines/${machineId}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { status, lastDowntimeReason: reason },
                });
                await refreshData();
                showToast(`Machine status set to ${status}`);
              }}
              onStartSession={async (payload) => {
                await apiRequest('/api/carpenter/sessions/start', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Live CNC machine timer started');
              }}
              onPauseSession={async (sessionId, reason) => {
                await apiRequest(`/api/carpenter/sessions/${sessionId}/pause`, {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { reason },
                });
                await refreshData();
                showToast('CNC session paused');
              }}
              onResumeSession={async (sessionId) => {
                await apiRequest(`/api/carpenter/sessions/${sessionId}/resume`, {
                  method: 'POST',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('CNC session resumed');
              }}
              onStopSession={async (sessionId, payload) => {
                await apiRequest(`/api/carpenter/sessions/${sessionId}/stop`, {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('CNC session completed & logged');
              }}
              onCreatePartnerEntry={async (payload) => {
                await apiRequest('/api/carpenter/partner-entries', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Partnership ledger entry recorded');
              }}
              onVerifyPartnerEntry={async (entryId) => {
                await apiRequest(`/api/carpenter/partner-entries/${entryId}/verify`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Partnership entry verified');
              }}
              onAddCustomer={async (payload) => {
                const res = await apiRequest<{ customer: CustomerRecord }>('/api/customers', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`CNC customer "${payload.name}" registered`);
                return res.customer;
              }}
              onUpdateCustomer={async (custId, payload) => {
                await apiRequest(`/api/customers/${custId}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Customer "${payload.name}" updated`);
              }}
              onDeleteCustomer={async (custId) => {
                await apiRequest(`/api/customers/${custId}`, {
                  method: 'DELETE',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('CNC customer deleted');
              }}
              onAddRawMaterial={async (payload) => {
                await apiRequest('/api/raw-materials', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Material "${payload.name}" added to CNC store`);
              }}
              onRecordStockMovement={async (payload) => {
                await apiRequest('/api/inventory/movements', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Stock ${payload.movementType} recorded`);
              }}
              onAddSupplier={async (payload) => {
                await apiRequest('/api/suppliers', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Supplier "${payload.name}" added`);
              }}
              onRecordSupplierBill={async (payload) => {
                await apiRequest('/api/suppliers/bills', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Supplier purchase bill & stock receipt saved');
              }}
              onRecordSupplierPayment={async (payload) => {
                await apiRequest('/api/suppliers/payments', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Supplier payment of PKR ${payload.amount.toLocaleString()} saved`);
              }}
              onCreateMachineLog={async (payload) => {
                await apiRequest('/api/carpenter/machine-logs', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`CNC ${payload.logType} logged`);
              }}
              onCreateCarpenterExpense={async (payload) => {
                await apiRequest('/api/carpenter/expenses', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`CNC expense (${payload.category}) recorded`);
              }}
              onReverseCarpenterExpense={async (expenseId, reason) => {
                await apiRequest(`/api/carpenter/expenses/${expenseId}/reverse`, {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { reason },
                });
                await refreshData();
                showToast('Expense reversed & audit entry recorded');
              }}
            />
          ) : activeModule === 'accounting' || activeModule === 'hr' ? (
            <SharedFinanceHrModule
              mode={activeModule}
              db={db}
              hijri={hijri}
              role={effectiveRole}
              onPostJournal={async (payload) => {
                const drAcc = db.accounts.find((a) => a.id === payload.debitAccountId);
                const crAcc = db.accounts.find((a) => a.id === payload.creditAccountId);
                await apiRequest('/api/accounting/journals', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: {
                    businessUnitId: payload.businessUnitId,
                    description: payload.description,
                    reference: payload.reference,
                    isInterBusiness: payload.isInterBusiness,
                    lines: [
                      {
                        accountId: payload.debitAccountId,
                        accountName: drAcc?.name || 'Debit',
                        debit: payload.amount,
                        credit: 0,
                      },
                      {
                        accountId: payload.creditAccountId,
                        accountName: crAcc?.name || 'Credit',
                        debit: 0,
                        credit: payload.amount,
                      },
                    ],
                  },
                });
                await refreshData();
                showToast('Balanced journal entry posted');
              }}
              onReverseJournal={async (entryId) => {
                await apiRequest(`/api/accounting/journals/${entryId}/reverse`, {
                  method: 'POST',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Reversal journal entry posted');
              }}
              onCreateExpense={async (payload) => {
                const res = await apiRequest<{ expense: { status: string } }>('/api/accounting/expenses', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(
                  res.expense.status === 'Pending'
                    ? 'Expense voucher routed to Owner Approvals'
                    : 'Expense voucher approved & posted'
                );
              }}
              onCreateIncome={async (payload) => {
                await apiRequest('/api/accounting/incomes', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Income from ${payload.payer} recorded & posted`);
              }}
              onUpdateAttendance={async (empId, status: EmployeeRecord['attendanceStatusToday']) => {
                await apiRequest(`/api/hr/employees/${empId}/attendance`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { status },
                });
                await refreshData();
                showToast('Attendance updated');
              }}
              onCreateEmployee={async (payload) => {
                await apiRequest('/api/hr/employees', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Employee ${payload.name} onboarded`);
              }}
              onManageAdvance={async (empId, payload) => {
                await apiRequest(`/api/hr/employees/${empId}/advance`, {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(
                  payload.mode === 'issue'
                    ? 'Employee cash advance issued'
                    : 'Advance repayment recorded'
                );
              }}
            />
          ) : activeModule === 'reports' ? (
            <ReportsModule
              db={db}
              hijri={hijri}
              role={effectiveRole}
              onOpenQuickAdd={(m) => {
                setQuickActionInitial(m);
                setQuickActionOpen(true);
              }}
            />
          ) : activeModule === 'settings' ? (
            <SettingsModule
              db={db}
              role={effectiveRole}
              onSaveSettings={async (payload) => {
                await apiRequest('/api/settings', {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Brand & system settings saved');
              }}
              onAddCategory={async (payload) => {
                await apiRequest('/api/settings/categories', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Category "${payload.name}" added`);
              }}
              onUpdateCategory={async (catId, payload) => {
                await apiRequest(`/api/settings/categories/${catId}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Category updated');
              }}
              onDeleteCategory={async (catId) => {
                await apiRequest(`/api/settings/categories/${catId}`, {
                  method: 'DELETE',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Category removed');
              }}
            />
          ) : activeModule === 'cms' ? (
            <CmsManagerModule
              db={db}
              role={effectiveRole}
              onSaveCms={async (cmsPayload) => {
                await apiRequest('/api/cms', {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: cmsPayload,
                });
                await refreshData();
                showToast('Public website content published live');
              }}
              onUpdateInquiryStatus={async (id, status) => {
                await apiRequest(`/api/cms/inquiries/${id}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: { status },
                });
                await refreshData();
                showToast(`Inquiry marked ${status}`);
              }}
              onOpenPublicPreview={() => {
                loadPublicSite();
                setPreviewPublicSite(true);
              }}
              onNavigateModule={setActiveModule}
            />
          ) : (
            <SecurityAdminModule
              db={db}
              token={token}
              hijri={hijri}
              previewRole={previewRole}
              onPreviewRoleChange={handlePreviewRoleChange}
              onRefresh={() => refreshData()}
              onAddBusinessUnit={async (payload) => {
                await apiRequest('/api/admin/businesses', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Business unit "${payload.name}" added`);
              }}
              onUpdateBusinessUnit={async (unitId, payload) => {
                await apiRequest(`/api/admin/businesses/${unitId}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('Business unit updated');
              }}
              onDeleteBusinessUnit={async (unitId) => {
                await apiRequest(`/api/admin/businesses/${unitId}`, {
                  method: 'DELETE',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Business unit removed');
              }}
              onRevokeSession={async (sessionId) => {
                await apiRequest(`/api/admin/sessions/${sessionId}/revoke`, {
                  method: 'POST',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Device session revoked');
              }}
              onSetUserPasscode={async (userId, passcode) => {
                await apiRequest('/api/auth/set-user-passcode', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: { userId, passcode },
                });
                await refreshData();
                showToast('User sign-in passcode updated');
              }}
              onCreateUser={async (payload) => {
                await apiRequest('/api/admin/users', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast(`Account "${payload.name}" created`);
              }}
              onUpdateUser={async (userId, payload) => {
                await apiRequest(`/api/admin/users/${userId}`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                  body: payload,
                });
                await refreshData();
                showToast('User account updated');
              }}
              onDeleteUser={async (userId) => {
                await apiRequest(`/api/admin/users/${userId}`, {
                  method: 'DELETE',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('User account removed');
              }}
              onToggleUser={async (userId) => {
                await apiRequest(`/api/admin/users/${userId}/toggle`, {
                  method: 'PATCH',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('User access status updated');
              }}
              onRestoreBackup={async (backup) => {
                await apiRequest('/api/admin/restore', {
                  method: 'POST',
                  token,
                  previewRole,
                  body: backup,
                });
                await refreshData();
                showToast('Database backup restored and verified');
              }}
              onCreateBackupSnapshot={async () => {
                await apiRequest('/api/admin/backups/create', {
                  method: 'POST',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Verified server snapshot created');
              }}
              onRestoreBackupSnapshot={async (snapshotId) => {
                await apiRequest(`/api/admin/backups/${snapshotId}/restore`, {
                  method: 'POST',
                  token,
                  previewRole,
                });
                await refreshData();
                showToast('Verified server snapshot restored');
              }}
            />
          )}
        </main>

        {/* Argon Minimal AppFooter */}
        <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs font-normal text-[#475569] dark:text-[#94A3B8] no-print">
          <div>
            <strong className="font-bold text-[#0F172A] dark:text-white">{brandName}</strong> · Executive Multi-Business ERP ({db.businessUnits.length} Active Units)
          </div>
          <div className="flex items-center gap-4">
            {hasPermission(effectiveRole, 'reports', 'view') && (
              <button
                type="button"
                onClick={() => setActiveModule('reports')}
                className="font-bold text-[#4F46E5] dark:text-[#A5B4FC] hover:underline"
              >
                {t.reports}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                loadPublicSite();
                setPreviewPublicSite(true);
              }}
              className="font-bold text-[#4F46E5] dark:text-[#A5B4FC] hover:underline"
            >
              {t.publicSite}
            </button>
          </div>
        </footer>
      </div>

      <QuickActionModal
        db={db}
        open={quickActionOpen}
        initialAction={quickActionInitial}
        onClose={() => setQuickActionOpen(false)}
        onNavigate={setActiveModule}
        onSubmitExpense={async (payload) => {
          const res = await apiRequest<{ expense: { status: string } }>('/api/accounting/expenses', {
            method: 'POST',
            token,
            previewRole,
            body: payload,
          });
          await refreshData();
          showToast(
            res.expense.status === 'Pending'
              ? 'Expense voucher routed to Owner Approvals'
              : 'Expense voucher recorded & posted'
          );
        }}
        onSubmitIncome={async (payload) => {
          await apiRequest('/api/accounting/incomes', {
            method: 'POST',
            token,
            previewRole,
            body: payload,
          });
          await refreshData();
          showToast(`Income from ${payload.payer} recorded & posted`);
        }}
        onSubmitLead={async (payload) => {
          await apiRequest('/api/crm/leads', {
            method: 'POST',
            token,
            previewRole,
            body: payload,
          });
          await refreshData();
          showToast(`Lead "${payload.name}" added to CRM pipeline`);
        }}
        onSubmitCustomer={async (payload) => {
          await apiRequest('/api/customers', {
            method: 'POST',
            token,
            previewRole,
            body: payload,
          });
          await refreshData();
          showToast(`Customer "${payload.name}" registered`);
        }}
        onSubmitSupplier={async (payload) => {
          await apiRequest('/api/suppliers', {
            method: 'POST',
            token,
            previewRole,
            body: payload,
          });
          await refreshData();
          showToast(`Supplier "${payload.name}" added`);
        }}
        onSubmitInventoryItem={async (payload) => {
          await apiRequest('/api/inventory/items', {
            method: 'POST',
            token,
            previewRole,
            body: payload,
          });
          await refreshData();
          showToast(`Inventory item "${payload.sku}" added`);
        }}
        onSubmitRawMaterial={async (payload) => {
          await apiRequest('/api/raw-materials', {
            method: 'POST',
            token,
            previewRole,
            body: payload,
          });
          await refreshData();
          showToast(`Raw material "${payload.sku}" added`);
        }}
        onSubmitEmployee={async (payload) => {
          await apiRequest('/api/hr/employees', {
            method: 'POST',
            token,
            previewRole,
            body: payload,
          });
          await refreshData();
          showToast(`Employee "${payload.name}" onboarded`);
        }}
      />

      <GlobalSearchModal
        db={db}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={setActiveModule}
      />
      <OfflineIndicator label={t.offlineBanner} />

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 rounded-xl bg-[#4F46E5] px-4 py-2.5 text-xs font-bold text-white shadow-xl no-print"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
