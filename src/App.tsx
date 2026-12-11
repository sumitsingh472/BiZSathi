import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Calendar,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  UserCircle,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AppointmentsView } from './components/AppointmentsView.tsx';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './components/AuthPages.tsx';
import { BillingView } from './components/BillingView.tsx';
import { ProductsView, ServicesView } from './components/CatalogViews.tsx';
import { CustomersView } from './components/CustomersView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ExpensesView } from './components/ExpensesView.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { BusinessSettingsView, ProfileView, StaffView } from './components/SettingsViews.tsx';
import { ToastContainer, type ToastMessage } from './components/ui/SharedUI.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { t } from './lib/i18n.ts';
import type { AppRoute, StaffPermissions } from './types/bizsaathi.ts';

interface NavItem {
  route: AppRoute;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  permissionKey?: keyof StaffPermissions;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { route: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { route: 'customers', labelKey: 'nav.customers', icon: Users, permissionKey: 'customers' },
  { route: 'appointments', labelKey: 'nav.appointments', icon: Calendar, permissionKey: 'appointments' },
  { route: 'services', labelKey: 'nav.services', icon: Briefcase, permissionKey: 'services' },
  { route: 'products', labelKey: 'nav.products', icon: Package, permissionKey: 'products' },
  { route: 'billing', labelKey: 'nav.billing', icon: Receipt, permissionKey: 'billing' },
  { route: 'expenses', labelKey: 'nav.expenses', icon: Wallet, permissionKey: 'expenses' },
  { route: 'reports', labelKey: 'nav.reports', icon: BarChart3, permissionKey: 'reports' },
  { route: 'staff', labelKey: 'nav.staff', icon: ShieldCheck },
  { route: 'settings', labelKey: 'nav.settings', icon: Settings },
  { route: 'profile', labelKey: 'nav.profile', icon: UserCircle },
];

const PUBLIC_ROUTES: AppRoute[] = ['landing', 'login', 'register', 'forgot-password'];

function BizSaathiAppShell() {
  const { user, business, membership, loading, language, setLanguage, logout } = useAuth();
  const [route, setRoute] = useState<AppRoute>('landing');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Automatically direct signed-in users into dashboard if sitting on auth pages
  useEffect(() => {
    if (!loading && user && (route === 'login' || route === 'register' || route === 'forgot-password')) {
      setRoute('dashboard');
    }
    if (!loading && !user && !PUBLIC_ROUTES.includes(route)) {
      setRoute('login');
    }
  }, [loading, user, route]);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleLogout = async () => {
    await logout();
    pushToast('success', 'Signed out cleanly.');
    navigate('landing');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="text-lg font-bold tracking-tight text-indigo-700">BizSaathi</p>
          <p className="text-sm text-slate-500">Loading workspace...</p>
        </div>
      </div>
    );
  }

  // Public views
  if (route === 'landing') {
    return (
      <>
        <LandingPage onNavigate={navigate} isAuthenticated={Boolean(user)} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }
  if (route === 'login') {
    return (
      <>
        <LoginPage onNavigate={navigate} onToast={pushToast} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }
  if (route === 'register') {
    return (
      <>
        <RegisterPage onNavigate={navigate} onToast={pushToast} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }
  if (route === 'forgot-password') {
    return (
      <>
        <ForgotPasswordPage onNavigate={navigate} onToast={pushToast} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Authenticated SaaS Shell
  const hasPermission = (item: NavItem) => {
    if (membership?.role === 'ADMIN') return true;
    if (item.adminOnly) return false;
    if (!item.permissionKey) return true;
    return Boolean(membership?.permissions?.[item.permissionKey]);
  };

  const visibleNav = NAV_ITEMS.filter(hasPermission);
  const currentNav = NAV_ITEMS.find((n) => n.route === route);

  const renderWorkspaceView = () => {
    if (currentNav && !hasPermission(currentNav)) {
      return (
        <div className="rounded-xl border border-slate-200 bg-white p-8 max-w-lg">
          <h2 className="text-lg font-semibold text-slate-900">Access Restricted</h2>
          <p className="mt-2 text-sm text-slate-600">
            Your Staff role does not include permission for this module. Please ask your business
            administrator to enable it in Staff Management.
          </p>
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="mt-4 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white"
          >
            Return to Dashboard
          </button>
        </div>
      );
    }

    switch (route) {
      case 'dashboard':
        return <DashboardView onNavigate={navigate} onToast={pushToast} />;
      case 'customers':
        return <CustomersView onToast={pushToast} />;
      case 'appointments':
        return <AppointmentsView onToast={pushToast} />;
      case 'services':
        return <ServicesView onToast={pushToast} />;
      case 'products':
        return <ProductsView onToast={pushToast} />;
      case 'billing':
        return <BillingView onToast={pushToast} />;
      case 'expenses':
        return <ExpensesView onToast={pushToast} />;
      case 'reports':
        return <ReportsView onToast={pushToast} />;
      case 'staff':
        return <StaffView onToast={pushToast} />;
      case 'settings':
        return <BusinessSettingsView onToast={pushToast} />;
      case 'profile':
        return <ProfileView onToast={pushToast} />;
      default:
        return <DashboardView onNavigate={navigate} onToast={pushToast} />;
    }
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200">
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="text-lg font-bold tracking-tight text-indigo-700 whitespace-nowrap cursor-pointer"
        >
          BizSaathi
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-5 py-3.5 border-b border-slate-100">
        <p className="text-sm font-semibold text-slate-900 truncate">{business?.name || 'Workspace'}</p>
        <p className="text-xs text-slate-500 truncate">
          {business?.category || 'Small Business'} · {membership?.role}
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => navigate(item.route)}
              className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-indigo-50 text-indigo-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-indigo-700' : 'text-slate-400'}`} />
              <span className="truncate">{t(language, item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-1">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t(language, 'nav.logout')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full shadow-xl z-10">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-md p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span className="font-medium text-slate-800">{business?.name}</span>
              <span className="mx-2">/</span>
              <span>{currentNav ? t(language, currentNav.labelKey) : 'Workspace'}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="inline-flex items-center rounded-md bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`rounded px-2 py-1 font-medium cursor-pointer ${
                  language === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                className={`rounded px-2 py-1 font-medium cursor-pointer ${
                  language === 'hi' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                हिं
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('profile')}
              className="text-right hidden sm:block cursor-pointer hover:opacity-80"
            >
              <p className="text-sm font-medium text-slate-900 leading-none">{user?.fullName}</p>
              <p className="text-xs text-slate-500 mt-1">{membership?.role}</p>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {renderWorkspaceView()}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BizSaathiAppShell />
    </AuthProvider>
  );
}
