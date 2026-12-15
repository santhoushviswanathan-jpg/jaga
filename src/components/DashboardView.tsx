import React from 'react';
import {
  ArrowUpRight,
  PackageCheck,
} from 'lucide-react';
import type { DashboardData } from '../types/meditrack.ts';
import {
  ExpiryStatusIndicator,
  StockStatusIndicator,
  TableSkeleton,
} from './UiPrimitives.tsx';

export type NavTab =
  | 'dashboard'
  | 'medicines'
  | 'batches'
  | 'expiry'
  | 'stock'
  | 'suppliers'
  | 'search'
  | 'reports'
  | 'staff';

export function DashboardView({
  data,
  loading,
  onNavigate,
}: {
  data: DashboardData | null;
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
}) {
  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <TableSkeleton rows={5} cols={4} />
      </div>
    );
  }

  const { summary } = data;
  const maxCategoryStock = Math.max(
    1,
    ...data.categoryBreakdown.map((c) => c.availableStock),
  );

  const kpis: Array<{
    label: string;
    value: number;
    tone: 'neutral' | 'red' | 'amber' | 'teal';
    target: NavTab;
    subtext: string;
  }> = [
    {
      label: 'Total Medicines',
      value: summary.totalMedicines,
      tone: 'neutral',
      target: 'medicines',
      subtext: 'Catalog SKUs',
    },
    {
      label: 'Total Batches',
      value: summary.totalBatches,
      tone: 'neutral',
      target: 'batches',
      subtext: 'Tracked lots',
    },
    {
      label: 'Usable Stock',
      value: summary.totalAvailableStock,
      tone: 'teal',
      target: 'stock',
      subtext: 'Excludes expired',
    },
    {
      label: 'Expired Batches',
      value: summary.expiredBatchCount,
      tone: summary.expiredBatchCount > 0 ? 'red' : 'neutral',
      target: 'expiry',
      subtext: 'Quarantined',
    },
    {
      label: 'Near Expiry',
      value: summary.nearExpiryBatchCount,
      tone: summary.nearExpiryBatchCount > 0 ? 'amber' : 'neutral',
      target: 'expiry',
      subtext: `Within ${data.warningDays}d`,
    },
    {
      label: 'Low / Out of Stock',
      value: summary.lowStockMedicineCount,
      tone: summary.lowStockMedicineCount > 0 ? 'amber' : 'neutral',
      target: 'stock',
      subtext: `${summary.outOfStockMedicineCount} out of stock`,
    },
  ];

  const valueColor = (tone: string) => {
    if (tone === 'red') return 'text-red-700';
    if (tone === 'amber') return 'text-amber-700';
    if (tone === 'teal') return 'text-teal-700';
    return 'text-slate-900';
  };

  return (
    <div className="space-y-6">
      {/* 6-metric KPI grid */}
      <section aria-label="Inventory Summary Metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.target)}
            className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 truncate">
                {kpi.label}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-teal-600 transition-colors shrink-0" aria-hidden="true" />
            </div>
            <div className={`mt-2 text-2xl font-bold font-mono tabular-nums ${valueColor(kpi.tone)}`}>
              {kpi.value.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">{kpi.subtext}</div>
          </button>
        ))}
      </section>

      {/* Primary Alerts Row: Near Expiry / Expired + Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Expiry &amp; Near-Expiry Alerts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Batches expired or within {data.warningDays}-day warning window
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expiry')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              View monitor
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {[...data.expiredAlerts, ...data.nearExpiryAlerts].slice(0, 6).length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                <PackageCheck className="w-5 h-5 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
                No expired or near-expiry batches with remaining stock.
              </div>
            ) : (
              [...data.expiredAlerts, ...data.nearExpiryAlerts].slice(0, 6).map((b) => (
                <div key={b.batchId} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {b.medicineName}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5 font-mono">
                      <span>{b.batchNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>Exp {b.expiryDate}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <ExpiryStatusIndicator status={b.expiryStatus} daysRemaining={b.daysRemaining} />
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-600">
                      {b.quantity.toLocaleString()} units
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Low-Stock &amp; Out-of-Stock Alerts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Usable non-expired stock compared against minimum threshold
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('stock')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage stock
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.lowStockAlerts.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                <PackageCheck className="w-5 h-5 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
                All medicines meet their minimum stock levels.
              </div>
            ) : (
              data.lowStockAlerts.slice(0, 6).map((m) => (
                <div key={m.medicineId} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {m.medicineName}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{m.medicineCode}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>Min {m.minStockLevel.toLocaleString()} units</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StockStatusIndicator status={m.stockStatus} />
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-700">
                      {m.availableStock.toLocaleString()} usable
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Category Distribution + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Usable Stock by Category
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Active non-expired units across therapeutic categories
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-3.5">
            {data.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No category stock recorded yet.</p>
            ) : (
              data.categoryBreakdown.map((cat) => {
                const pct = Math.max(4, Math.round((cat.availableStock / maxCategoryStock) * 100));
                return (
                  <div key={cat.category}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800">{cat.category}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {cat.availableStock.toLocaleString()} units ({cat.medicineCount} SKUs)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Recent Inventory Updates &amp; Medicines
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest stock movements and recently added catalog items
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('medicines')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              All medicines
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentTransactions.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                No stock transactions logged yet.
              </div>
            ) : (
              data.recentTransactions.slice(0, 5).map((tx) => (
                <div key={tx.transactionId} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {tx.medicineName}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{tx.batchNumber}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{tx.userName}</span>
                      {tx.remarks ? (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="truncate">{tx.remarks}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-semibold font-mono tabular-nums ${
                        tx.transactionType === 'IN'
                          ? 'text-emerald-700'
                          : tx.transactionType === 'OUT'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {tx.transactionType === 'IN' ? '+' : tx.transactionType === 'OUT' ? '-' : '±'}
                      {tx.quantity} ({tx.transactionType})
                    </span>
                    <div className="mt-0.5 text-xs font-mono text-slate-400">
                      {tx.transactionDate.slice(0, 10)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          {data.recentMedicines.length > 0 && (
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="font-semibold text-slate-700">Latest catalog additions:</span>
              {data.recentMedicines.slice(0, 3).map((m, idx) => (
                <span key={m.medicineId} className="truncate max-w-[200px]">
                  {idx > 0 && <span className="mr-2 text-slate-300" aria-hidden="true">·</span>}
                  {m.medicineName}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
