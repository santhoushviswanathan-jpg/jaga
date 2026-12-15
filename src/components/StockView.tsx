import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Pencil } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  Medicine,
  MedicineBatch,
  StockTransaction,
  TransactionType,
  UserRole,
} from '../types/meditrack.ts';
import {
  AlertBanner,
  Modal,
  StockStatusIndicator,
  TableSkeleton,
} from './UiPrimitives.tsx';

export function StockView({
  userRole,
  onGlobalRefresh,
}: {
  userRole: UserRole;
  onGlobalRefresh: () => Promise<void>;
}) {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [batches, setBatches] = useState<MedicineBatch[]>([]);
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'levels' | 'history'>('levels');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  // Stock Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txBatchId, setTxBatchId] = useState<string>('');
  const [txType, setTxType] = useState<TransactionType>('OUT');
  const [txQty, setTxQty] = useState<string>('10');
  const [txRemarks, setTxRemarks] = useState<string>('');
  const [txSubmitting, setTxSubmitting] = useState(false);

  // Min Stock Level Modal (Admin only)
  const [minModalMed, setMinModalMed] = useState<Medicine | null>(null);
  const [minInput, setMinInput] = useState<string>('20');
  const [minSaving, setMinSaving] = useState(false);

  const loadStockData = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/stock');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load stock data.');
      setMedicines(data.medicines);
      setBatches(data.batches);
      setTransactions(data.transactions);
      if (data.batches.length > 0 && !txBatchId) {
        const firstEligible = data.batches.find((b: MedicineBatch) => b.expiryStatus !== 'Expired') ?? data.batches[0];
        setTxBatchId(String(firstEligible.batchId));
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to load stock records.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStockData();
  }, []);

  const selectedBatch = batches.find((b) => String(b.batchId) === txBatchId) ?? null;

  const openTransactionForMedicine = (medicineId: number) => {
    const eligible = batches.find(
      (b) => b.medicineId === medicineId && b.expiryStatus !== 'Expired',
    ) ?? batches.find((b) => b.medicineId === medicineId);
    if (eligible) {
      setTxBatchId(String(eligible.batchId));
      setTxType(eligible.expiryStatus === 'Expired' ? 'ADJUST' : 'OUT');
    }
    setTxQty('10');
    setTxRemarks('');
    setTxModalOpen(true);
  };

  const handleTransactionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number.parseInt(txQty, 10);
    if (!Number.isInteger(qty) || (txType !== 'ADJUST' && qty <= 0) || (txType === 'ADJUST' && qty < 0)) {
      setFeedback({ type: 'error', message: 'Please enter a valid stock quantity.' });
      return;
    }

    setTxSubmitting(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/stock/transactions', {
        method: 'POST',
        body: JSON.stringify({
          batchId: Number(txBatchId),
          transactionType: txType,
          quantity: qty,
          remarks: txRemarks.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transaction failed.');
      setTxModalOpen(false);
      await loadStockData();
      await onGlobalRefresh();
      setFeedback({
        type: 'success',
        message: `Stock transaction recorded. Updated batch balance: ${data.batchQuantity} units.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to record stock transaction.',
      });
    } finally {
      setTxSubmitting(false);
    }
  };

  const handleSaveMinLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!minModalMed) return;
    const parsed = Number.parseInt(minInput, 10);
    if (!Number.isInteger(parsed) || parsed < 0) {
      setFeedback({ type: 'error', message: 'Minimum stock level must be 0 or greater.' });
      return;
    }
    setMinSaving(true);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/medicines/${minModalMed.medicineId}`, {
        method: 'PUT',
        body: JSON.stringify({
          medicineCode: minModalMed.medicineCode,
          medicineName: minModalMed.medicineName,
          category: minModalMed.category,
          manufacturer: minModalMed.manufacturer,
          description: minModalMed.description,
          minStockLevel: parsed,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update minimum stock level.');
      setMinModalMed(null);
      await loadStockData();
      await onGlobalRefresh();
      setFeedback({
        type: 'success',
        message: `Updated minimum stock threshold for ${minModalMed.medicineName} to ${parsed} units.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to save minimum level.',
      });
    } finally {
      setMinSaving(false);
    }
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

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('levels')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'levels'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Medicine Stock Levels ({medicines.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'history'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Movement History ({transactions.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setTxRemarks('');
            setTxModalOpen(true);
          }}
          disabled={batches.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Record Stock Transaction</span>
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : activeTab === 'levels' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Usable Stock</th>
                  <th className="py-3 px-4 text-right">Expired (Excluded)</th>
                  <th className="py-3 px-4 text-right">Min Stock Level</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {medicines.map((m) => (
                  <tr key={m.medicineId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{m.medicineName}</div>
                      <div className="text-xs text-slate-500 font-mono">{m.medicineCode}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{m.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {m.availableStock.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-red-700">
                      {m.expiredStock > 0 ? m.expiredStock.toLocaleString() : '0'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                      <span>{m.minStockLevel.toLocaleString()}</span>
                      {userRole === 'Admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMinModalMed(m);
                            setMinInput(String(m.minStockLevel));
                          }}
                          className="ml-2 p-1 text-slate-400 hover:text-teal-700 rounded inline-flex align-middle cursor-pointer"
                          title="Configure minimum stock level"
                          aria-label={`Configure minimum stock level for ${m.medicineName}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StockStatusIndicator status={m.stockStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openTransactionForMedicine(m.medicineId)}
                        disabled={m.batchCount === 0}
                        className="text-xs font-semibold text-teal-700 hover:text-teal-800 disabled:text-slate-400 cursor-pointer"
                      >
                        Update Stock
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Batch No.</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Quantity</th>
                  <th className="py-3 px-4">Recorded By</th>
                  <th className="py-3 px-4">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {transactions.map((tx) => (
                  <tr key={tx.transactionId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {tx.transactionDate.replace('T', ' ').slice(0, 16)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{tx.medicineName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">{tx.batchNumber}</td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          tx.transactionType === 'IN'
                            ? 'text-emerald-700'
                            : tx.transactionType === 'OUT'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }
                      >
                        {tx.transactionType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {tx.quantity.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{tx.userName}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{tx.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title="Record Stock Transaction"
        subtitle="Updates batch balance and appends to stock_transactions atomically."
      >
        <form onSubmit={handleTransactionSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Medicine Batch *
            </label>
            <select
              required
              value={txBatchId}
              onChange={(e) => setTxBatchId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              {batches.map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  {b.medicineName} — {b.batchNumber} (Qty: {b.quantity}, {b.expiryStatus})
                </option>
              ))}
            </select>
            {selectedBatch && (
              <p className="mt-1.5 text-xs text-slate-500">
                Current balance: <span className="font-mono font-semibold">{selectedBatch.quantity}</span> units · Expiry:{' '}
                <span className="font-mono">{selectedBatch.expiryDate}</span> ({selectedBatch.expiryStatus})
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Transaction Type *
              </label>
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as TransactionType)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              >
                <option value="OUT">OUT (Issue / Dispense)</option>
                <option value="IN">IN (Restock / Receipt)</option>
                <option value="ADJUST">ADJUST (Set New Balance)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {txType === 'ADJUST' ? 'New Batch Balance *' : 'Quantity *'}
              </label>
              <input
                type="number"
                min={txType === 'ADJUST' ? 0 : 1}
                required
                value={txQty}
                onChange={(e) => setTxQty(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>

          {selectedBatch?.expiryStatus === 'Expired' && txType === 'OUT' && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              Expired batches cannot be issued or sold. Use ADJUST (set to 0) for quarantine disposal.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Remarks
            </label>
            <input
              type="text"
              value={txRemarks}
              onChange={(e) => setTxRemarks(e.target.value)}
              placeholder="e.g. Outpatient dispensary issue or supplier restock"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={txSubmitting}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {txSubmitting ? 'Recording...' : 'Confirm Transaction'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin Minimum Stock Level Modal */}
      <Modal
        open={Boolean(minModalMed)}
        onClose={() => setMinModalMed(null)}
        title="Configure Minimum Stock Level"
        subtitle={minModalMed ? `${minModalMed.medicineName} (${minModalMed.medicineCode})` : undefined}
      >
        <form onSubmit={handleSaveMinLevel} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Minimum Threshold (Units) *
            </label>
            <input
              type="number"
              min={0}
              required
              value={minInput}
              onChange={(e) => setMinInput(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setMinModalMed(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={minSaving}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {minSaving ? 'Saving...' : 'Save Threshold'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
