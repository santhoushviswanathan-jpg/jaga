import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  MedicineBatch,
  StockStatus,
  Supplier,
} from '../types/meditrack.ts';
import {
  AlertBanner,
  ExpiryStatusIndicator,
  StockStatusIndicator,
  TableSkeleton,
} from './UiPrimitives.tsx';

type SearchResultRow = MedicineBatch & {
  minStockLevel: number;
  availableMedicineStock: number;
  stockStatus: StockStatus;
};

const INITIAL_FILTERS = {
  medicineName: '',
  batchNumber: '',
  category: '',
  supplierId: '',
  expiryStatus: '',
  stockStatus: '',
  purchaseDateFrom: '',
  purchaseDateTo: '',
  expiryDateFrom: '',
  expiryDateTo: '',
};

export function SearchView({ suppliers }: { suppliers: Supplier[] }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<string[]>([]);
  const [results, setResults] = useState<SearchResultRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runSearch = async (targetPage = 1, activeFilters = filters) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(targetPage));
      qs.set('pageSize', String(pageSize));
      Object.entries(activeFilters).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });

      const res = await authFetch(`/api/search?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed.');
      setResults(data.results);
      setTotal(data.total);
      setPage(data.page);
      setCategories(data.categories);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch(1, filters);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(1, filters);
  };

  const handleReset = () => {
    setFilters(INITIAL_FILTERS);
    runSearch(1, INITIAL_FILTERS);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      {errorMsg && (
        <AlertBanner
          type="error"
          message={errorMsg}
          onDismiss={() => setErrorMsg(null)}
        />
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Medicine Name
            </label>
            <input
              type="text"
              value={filters.medicineName}
              onChange={(e) => setFilters({ ...filters, medicineName: e.target.value })}
              placeholder="e.g. Amoxicillin"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Batch Number
            </label>
            <input
              type="text"
              value={filters.batchNumber}
              onChange={(e) => setFilters({ ...filters, batchNumber: e.target.value })}
              placeholder="e.g. AMX-2604B"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Category
            </label>
            <select
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Supplier
            </label>
            <select
              value={filters.supplierId}
              onChange={(e) => setFilters({ ...filters, supplierId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              <option value="">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.supplierId} value={s.supplierId}>
                  {s.supplierName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Expiry Status
            </label>
            <select
              value={filters.expiryStatus}
              onChange={(e) => setFilters({ ...filters, expiryStatus: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              <option value="">All Expiry Statuses</option>
              <option value="Expired">Expired</option>
              <option value="Near Expiry">Near Expiry</option>
              <option value="Normal">Normal</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Stock Status
            </label>
            <select
              value={filters.stockStatus}
              onChange={(e) => setFilters({ ...filters, stockStatus: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              <option value="">All Stock Statuses</option>
              <option value="In Stock">In Stock</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Out of Stock">Out of Stock</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Purchase Date Range
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                aria-label="Purchase date from"
                value={filters.purchaseDateFrom}
                onChange={(e) => setFilters({ ...filters, purchaseDateFrom: e.target.value })}
                className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              <input
                type="date"
                aria-label="Purchase date to"
                value={filters.purchaseDateTo}
                onChange={(e) => setFilters({ ...filters, purchaseDateTo: e.target.value })}
                className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Expiry Date Range
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                aria-label="Expiry date from"
                value={filters.expiryDateFrom}
                onChange={(e) => setFilters({ ...filters, expiryDateFrom: e.target.value })}
                className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              <input
                type="date"
                aria-label="Expiry date to"
                value={filters.expiryDateTo}
                onChange={(e) => setFilters({ ...filters, expiryDateTo: e.target.value })}
                className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {total} matching batch record(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Apply Filters</span>
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : results.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No inventory records match your criteria</p>
          <p className="mt-1 text-xs text-slate-500">
            Adjust or reset the filters above to broaden your search.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Batch No.</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Batch Qty</th>
                  <th className="py-3 px-4">Purchase</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4">Expiry Status</th>
                  <th className="py-3 px-4">Stock Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {results.map((r) => (
                  <tr key={r.batchId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{r.medicineName}</div>
                      <div className="text-xs text-slate-500">
                        <span className="font-mono">{r.medicineCode}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{r.category}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {r.batchNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{r.supplierName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {r.quantity.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {r.purchaseDate}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {r.expiryDate}
                    </td>
                    <td className="py-3 px-4">
                      <ExpiryStatusIndicator status={r.expiryStatus} daysRemaining={r.daysRemaining} />
                    </td>
                    <td className="py-3 px-4">
                      <StockStatusIndicator status={r.stockStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => runSearch(page - 1, filters)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => runSearch(page + 1, filters)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
