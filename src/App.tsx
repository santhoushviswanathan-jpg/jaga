import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  AlertTriangle,
  Boxes,
  Clock,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Search,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import type {
  AppUser,
  DashboardData,
  Medicine,
  MedicineBatch,
  Supplier,
} from './types/meditrack.ts';
import { LoginView } from './components/LoginView.tsx';
import { DashboardView, type NavTab } from './components/DashboardView.tsx';
import { MedicinesView } from './components/MedicinesView.tsx';
import { BatchesView } from './components/BatchesView.tsx';
import { ExpiryView } from './components/ExpiryView.tsx';
import { StockView } from './components/StockView.tsx';
import { SuppliersView } from './components/SuppliersView.tsx';
import { SearchView } from './components/SearchView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { StaffView } from './components/StaffView.tsx';
import { AlertBanner } from './components/UiPrimitives.tsx';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'medicines', label: 'Medicines', icon: Pill },
  { id: 'batches', label: 'Batch Management', icon: Boxes },
  { id: 'expiry', label: 'Expiry Monitoring', icon: Clock },
  { id: 'stock', label: 'Stock Management', icon: AlertTriangle },
  { id: 'suppliers', label: 'Suppliers', icon: Truck },
  { id: 'search', label: 'Search & Filter', icon: Search },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'staff', label: 'Staff & Access', icon: Users, adminOnly: true },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [batches, setBatches] = useState<MedicineBatch[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const loadCoreData = useCallback(async () => {
    setLoadingData(true);
    setGlobalError(null);
    try {
      const [dashRes, medRes, batchRes, supRes] = await Promise.all([
        authFetch('/api/dashboard'),
        authFetch('/api/medicines'),
        authFetch('/api/batches'),
        authFetch('/api/suppliers'),
      ]);

      const [dashJson, medJson, batchJson, supJson] = await Promise.all([
        dashRes.json(),
        medRes.json(),
        batchRes.json(),
        supRes.json(),
      ]);

      if (!dashRes.ok) throw new Error(dashJson.error || 'Failed to load dashboard.');
      if (!medRes.ok) throw new Error(medJson.error || 'Failed to load medicines.');
      if (!batchRes.ok) throw new Error(batchJson.error || 'Failed to load batches.');
      if (!supRes.ok) throw new Error(supJson.error || 'Failed to load suppliers.');

      setDashboardData(dashJson);
      setMedicines(medJson.medicines);
      setBatches(batchJson.batches);
      setSuppliers(supJson.suppliers);
    } catch (error) {
      setGlobalError(
        error instanceof Error ? error.message : 'Failed to load pharmacy inventory data.',
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const res = await authFetch('/api/me');
        const payload = await res.json();
        if (!res.ok) {
          setAuthError(payload.error || 'Unable to verify account access.');
          await logOut();
          setCurrentUser(null);
          setAuthReady(true);
          return;
        }
        setAuthError(null);
        setCurrentUser(payload.user);
        setAuthReady(true);
        await loadCoreData();
      } catch (error) {
        setAuthError(
          error instanceof Error ? error.message : 'Unable to establish session.',
        );
        setCurrentUser(null);
        setAuthReady(true);
      }
    });
    return () => unsubscribe();
  }, [loadCoreData]);

  const handleLogout = async () => {
    await logOut();
    setCurrentUser(null);
    setDashboardData(null);
    setActiveTab('dashboard');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">Loading MediTrack...</div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginView
        authError={authError}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.adminOnly || currentUser.role === 'Admin',
  );
  const currentNavItem = visibleNav.find((i) => i.id === activeTab) ?? visibleNav[0];

  const handleSelectNav = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 shrink-0">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-teal-600 shrink-0"
          >
            <rect x="2" y="2" width="20" height="20" rx="5" stroke="currentColor" strokeWidth="2" />
            <path d="M12 7v10M7 12h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            MediTrack
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-teal-700' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 bg-slate-50/50">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              {currentUser.fullName}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {currentUser.role} · {currentUser.email}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-slate-900">MediTrack</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-50 text-teal-800 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {currentUser.fullName}
              </div>
              <div className="text-xs text-slate-500 truncate">{currentUser.role}</div>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-slate-200 bg-white text-xs font-semibold rounded-lg text-slate-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">MediTrack</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {currentNavItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
              {currentUser.role} · {currentUser.fullName}
            </span>
            {activeTab !== 'reports' && (
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Inventory Reports
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto space-y-5">
          {globalError && (
            <AlertBanner
              type="error"
              message={globalError}
              onDismiss={() => setGlobalError(null)}
            />
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              data={dashboardData}
              loading={loadingData}
              onNavigate={handleSelectNav}
            />
          )}

          {activeTab === 'medicines' && (
            <MedicinesView
              medicines={medicines}
              loading={loadingData}
              userRole={currentUser.role}
              onRefresh={loadCoreData}
            />
          )}

          {activeTab === 'batches' && (
            <BatchesView
              batches={batches}
              medicines={medicines}
              suppliers={suppliers}
              loading={loadingData}
              onRefresh={loadCoreData}
            />
          )}

          {activeTab === 'expiry' && (
            <ExpiryView
              userRole={currentUser.role}
              onGlobalRefresh={loadCoreData}
            />
          )}

          {activeTab === 'stock' && (
            <StockView
              userRole={currentUser.role}
              onGlobalRefresh={loadCoreData}
            />
          )}

          {activeTab === 'suppliers' && (
            <SuppliersView
              suppliers={suppliers}
              loading={loadingData}
              onRefresh={loadCoreData}
            />
          )}

          {activeTab === 'search' && <SearchView suppliers={suppliers} />}

          {activeTab === 'reports' && <ReportsView />}

          {activeTab === 'staff' && currentUser.role === 'Admin' && (
            <StaffView currentUser={currentUser} />
          )}
        </main>
      </div>
    </div>
  );
}
