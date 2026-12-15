import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { Medicine, MedicineBatch, Supplier } from '../types/meditrack.ts';
import {
  AlertBanner,
  ExpiryStatusIndicator,
  Modal,
  TableSkeleton,
} from './UiPrimitives.tsx';

export function BatchesView({
  batches,
  medicines,
  suppliers,
  loading,
  onRefresh,
}: {
  batches: MedicineBatch[];
  medicines: Medicine[];
  suppliers: Supplier[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MedicineBatch | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState({
    medicineId: '',
    supplierId: '',
    batchNumber: '',
    quantity: '100',
    purchaseDate: todayStr,
    expiryDate: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) =>
        b.batchNumber.toLowerCase().includes(q) ||
        b.medicineName.toLowerCase().includes(q) ||
        b.medicineCode.toLowerCase().includes(q) ||
        b.supplierName.toLowerCase().includes(q),
    );
  }, [batches, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      medicineId: medicines[0] ? String(medicines[0].medicineId) : '',
      supplierId: suppliers[0] ? String(suppliers[0].supplierId) : '',
      batchNumber: '',
      quantity: '50',
      purchaseDate: todayStr,
      expiryDate: '',
    });
    setModalOpen(true);
  };

  const openEdit = (batch: MedicineBatch) => {
    setEditing(batch);
    setForm({
      medicineId: String(batch.medicineId),
      supplierId: String(batch.supplierId),
      batchNumber: batch.batchNumber,
      quantity: String(batch.quantity),
      purchaseDate: batch.purchaseDate,
      expiryDate: batch.expiryDate,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const quantity = Number.parseInt(form.quantity, 10);
    if (!Number.isInteger(quantity) || quantity < 0) {
      setFeedback({ type: 'error', message: 'Batch quantity cannot be negative.' });
      return;
    }
    if (!form.purchaseDate || !form.expiryDate || form.expiryDate <= form.purchaseDate) {
      setFeedback({ type: 'error', message: 'Expiry date must be later than purchase date.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const url = editing ? `/api/batches/${editing.batchId}` : '/api/batches';
      const method = editing ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          medicineId: Number(form.medicineId),
          supplierId: Number(form.supplierId),
          batchNumber: form.batchNumber.trim().toUpperCase(),
          quantity,
          purchaseDate: form.purchaseDate,
          expiryDate: form.expiryDate,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to save batch.');
      }
      setModalOpen(false);
      await onRefresh();
      setFeedback({
        type: 'success',
        message: editing
          ? `Updated batch ${form.batchNumber.trim().toUpperCase()}.`
          : `Added batch ${form.batchNumber.trim().toUpperCase()}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to save batch.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (batch: MedicineBatch) => {
    setFeedback(null);
    try {
      const res = await authFetch(`/api/batches/${batch.batchId}`, {
        method: 'DELETE',
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to delete batch.');
      }
      await onRefresh();
      setFeedback({
        type: 'success',
        message: `Deleted batch ${batch.batchNumber}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to delete batch.',
      });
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
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search batch number, medicine, supplier..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />
        </div>

        <button
          type="button"
          onClick={openCreate}
          disabled={medicines.length === 0 || suppliers.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Add Batch</span>
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No medicine batches found</p>
          <p className="mt-1 text-xs text-slate-500">
            Register a new supplier batch for an existing medicine.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Batch No.</th>
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Quantity</th>
                  <th className="py-3 px-4">Purchase Date</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4">Expiry Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((b) => (
                  <tr key={b.batchId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {b.batchNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{b.medicineName}</div>
                      <div className="text-xs text-slate-500 mt-0.5 font-mono">
                        {b.medicineCode} · {b.category}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{b.supplierName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {b.quantity.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {b.purchaseDate}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {b.expiryDate}
                    </td>
                    <td className="py-3 px-4">
                      <ExpiryStatusIndicator status={b.expiryStatus} daysRemaining={b.daysRemaining} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(b)}
                          className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          title="Edit batch"
                          aria-label={`Edit batch ${b.batchNumber}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(b)}
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          title="Delete eligible batch"
                          aria-label={`Delete batch ${b.batchNumber}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Medicine Batch' : 'Add New Batch'}
        subtitle="Each batch is linked to one medicine and one supplier with unique batch numbers per medicine."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Medicine *
            </label>
            <select
              required
              value={form.medicineId}
              onChange={(e) => setForm({ ...form, medicineId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              {medicines.map((m) => (
                <option key={m.medicineId} value={m.medicineId}>
                  {m.medicineName} ({m.medicineCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Supplier *
            </label>
            <select
              required
              value={form.supplierId}
              onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              {suppliers.map((s) => (
                <option key={s.supplierId} value={s.supplierId}>
                  {s.supplierName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Batch Number *
              </label>
              <input
                type="text"
                required
                value={form.batchNumber}
                onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                placeholder="e.g. AMX-2612A"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quantity *
              </label>
              <input
                type="number"
                min={0}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Purchase Date *
              </label>
              <input
                type="date"
                required
                value={form.purchaseDate}
                onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expiry Date *
              </label>
              <input
                type="date"
                required
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'Saving...' : editing ? 'Save Batch' : 'Create Batch'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
