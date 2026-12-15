import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { MedicineBatch, UserRole } from '../types/meditrack.ts';
import {
  AlertBanner,
  ExpiryStatusIndicator,
  TableSkeleton,
} from './UiPrimitives.tsx';

export function ExpiryView({
  userRole,
  onGlobalRefresh,
}: {
  userRole: UserRole;
  onGlobalRefresh: () => Promise<void>;
}) {
  const [warningDays, setWarningDays] = useState<number>(30);
  const [inputDays, setInputDays] = useState<string>('30');
  const [expiredBatches, setExpiredBatches] = useState<MedicineBatch[]>([]);
  const [nearExpiryBatches, setNearExpiryBatches] = useState<MedicineBatch[]>([]);
  const [normalBatches, setNormalBatches] = useState<MedicineBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSetting, setSavingSetting] = useState(false);
  const [activeBucket, setActiveBucket] = useState<'expired' | 'near' | 'normal'>('expired');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const loadExpiryData = async (overrideDays?: number) => {
    setLoading(true);
    try {
      const url = overrideDays
        ? `/api/expiry?warningDays=${overrideDays}`
        : '/api/expiry';
      const res = await authFetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load expiry data.');
      setWarningDays(data.warningDays);
      setInputDays(String(data.warningDays));
      setExpiredBatches(data.expiredBatches);
      setNearExpiryBatches(data.nearExpiryBatches);
      setNormalBatches(data.normalBatches);
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to load expiry monitor.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpiryData();
  }, []);

  const handleSaveWarningDays = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(inputDays, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
      setFeedback({ type: 'error', message: 'Warning window must be between 1 and 365 days.' });
      return;
    }

    if (userRole !== 'Admin') {
      await loadExpiryData(parsed);
      return;
    }

    setSavingSetting(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/settings/expiry-warning', {
        method: 'PUT',
        body: JSON.stringify({ warningDays: parsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update threshold.');
      await loadExpiryData();
      await onGlobalRefresh();
      setFeedback({
        type: 'success',
        message: `Updated default near-expiry warning window to ${data.warningDays} days.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to save warning window.',
      });
    } finally {
      setSavingSetting(false);
    }
  };

  const renderBatchRows = (rows: MedicineBatch[], emptyText: string) => {
    if (rows.length === 0) {
      return (
        <div className="p-10 text-center text-xs text-slate-500">
          {emptyText}
        </div>
      );
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Medicine</th>
              <th className="py-3 px-4">Batch Number</th>
              <th className="py-3 px-4">Supplier</th>
              <th className="py-3 px-4 text-right">Quantity</th>
              <th className="py-3 px-4">Expiry Date</th>
              <th className="py-3 px-4">Expiry Status</th>
              <th className="py-3 px-4">Issuance Eligibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {rows.map((b) => (
              <tr key={b.batchId} className="hover:bg-slate-50/70">
                <td className="py-3 px-4">
                  <div className="font-medium text-slate-900">{b.medicineName}</div>
                  <div className="text-xs text-slate-500 font-mono">{b.medicineCode}</div>
                </td>
                <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                  {b.batchNumber}
                </td>
                <td className="py-3 px-4 text-xs text-slate-700">{b.supplierName}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                  {b.quantity.toLocaleString()}
                </td>
                <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                  {b.expiryDate}
                </td>
                <td className="py-3 px-4">
                  <ExpiryStatusIndicator status={b.expiryStatus} daysRemaining={b.daysRemaining} />
                </td>
                <td className="py-3 px-4 text-xs">
                  {b.expiryStatus === 'Expired' ? (
                    <span className="text-red-700 font-medium">
                      Blocked (Excluded from usable stock)
                    </span>
                  ) : b.expiryStatus === 'Near Expiry' ? (
                    <span className="text-amber-700 font-medium">
                      Prioritize FEFO issuance
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-medium">
                      Eligible for sale / issuance
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <AlertBanner
          type={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Warning window controls & summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Dynamic Expiry Evaluation (Active Window: {warningDays} Days)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Expired batches are automatically quarantined and excluded from available stock totals and outbound sales.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveWarningDays} className="flex items-center gap-2 shrink-0">
          <label htmlFor="warning-days-input" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Warning days:
          </label>
          <input
            id="warning-days-input"
            type="number"
            min={1}
            max={365}
            value={inputDays}
            onChange={(e) => setInputDays(e.target.value)}
            className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />
          <button
            type="submit"
            disabled={savingSetting}
            className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {userRole === 'Admin' ? (savingSetting ? 'Saving...' : 'Save Threshold') : 'Preview'}
          </button>
          <button
            type="button"
            onClick={() => loadExpiryData()}
            className="p-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-600 cursor-pointer"
            title="Refresh expiry check"
            aria-label="Refresh expiry check"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Segmented status tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveBucket('expired')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeBucket === 'expired'
                ? 'bg-white text-red-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Expired ({expiredBatches.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveBucket('near')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeBucket === 'near'
                ? 'bg-white text-amber-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Near Expiry ({nearExpiryBatches.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveBucket('normal')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeBucket === 'normal'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Normal / Safe ({normalBatches.length})
          </button>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {activeBucket === 'expired' &&
            renderBatchRows(expiredBatches, 'No expired medicine batches found.')}
          {activeBucket === 'near' &&
            renderBatchRows(
              nearExpiryBatches,
              `No batches expiring within the next ${warningDays} days.`,
            )}
          {activeBucket === 'normal' &&
            renderBatchRows(normalBatches, 'No normal-shelf-life batches found.')}
        </div>
      )}
    </div>
  );
}
