import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { Medicine, UserRole } from '../types/meditrack.ts';
import {
  AlertBanner,
  Modal,
  StockStatusIndicator,
  TableSkeleton,
} from './UiPrimitives.tsx';

const COMMON_CATEGORIES = [
  'Antibiotics',
  'Analgesics',
  'Antidiabetics',
  'Cardiovascular',
  'Gastrointestinal',
  'Endocrinology',
  'Antihistamines',
  'Respiratory',
  'Vitamins & Supplements',
];

export function MedicinesView({
  medicines,
  loading,
  userRole,
  onRefresh,
}: {
  medicines: Medicine[];
  loading: boolean;
  userRole: UserRole;
  onRefresh: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const [form, setForm] = useState({
    medicineCode: '',
    medicineName: '',
    category: 'Antibiotics',
    manufacturer: '',
    description: '',
    minStockLevel: '20',
  });

  const categories = useMemo(() => {
    const set = new Set<string>(COMMON_CATEGORIES);
    medicines.forEach((m) => set.add(m.category));
    return Array.from(set).sort();
  }, [medicines]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (categoryFilter && m.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        m.medicineName.toLowerCase().includes(q) ||
        m.medicineCode.toLowerCase().includes(q) ||
        m.manufacturer.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [medicines, search, categoryFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      medicineCode: '',
      medicineName: '',
      category: 'Antibiotics',
      manufacturer: '',
      description: '',
      minStockLevel: '20',
    });
    setModalOpen(true);
  };

  const openEdit = (med: Medicine) => {
    setEditing(med);
    setForm({
      medicineCode: med.medicineCode,
      medicineName: med.medicineName,
      category: med.category,
      manufacturer: med.manufacturer,
      description: med.description,
      minStockLevel: String(med.minStockLevel),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.medicineCode.trim() || !form.medicineName.trim() || !form.manufacturer.trim()) {
      setFeedback({ type: 'error', message: 'Medicine code, name, and manufacturer are required.' });
      return;
    }

    const parsedMin = Number.parseInt(form.minStockLevel, 10);
    if (!Number.isInteger(parsedMin) || parsedMin < 0) {
      setFeedback({ type: 'error', message: 'Minimum stock level must be a non-negative integer.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const url = editing ? `/api/medicines/${editing.medicineId}` : '/api/medicines';
      const method = editing ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          medicineCode: form.medicineCode.trim().toUpperCase(),
          medicineName: form.medicineName.trim(),
          category: form.category.trim(),
          manufacturer: form.manufacturer.trim(),
          description: form.description.trim(),
          minStockLevel: parsedMin,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to save medicine.');
      }
      setModalOpen(false);
      await onRefresh();
      setFeedback({
        type: 'success',
        message: editing
          ? `Updated "${form.medicineName.trim()}".`
          : `Added "${form.medicineName.trim()}" to the catalog.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to save medicine.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (med: Medicine) => {
    setFeedback(null);
    try {
      const res = await authFetch(`/api/medicines/${med.medicineId}`, {
        method: 'DELETE',
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to delete medicine.');
      }
      await onRefresh();
      setFeedback({
        type: 'success',
        message: `Removed "${med.medicineName}" from catalog.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to delete medicine.',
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
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, medicine name, manufacturer..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Add Medicine</span>
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No medicines match your filters</p>
          <p className="mt-1 text-xs text-slate-500">
            Add a new medicine to the catalog or clear the search query.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Medicine</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Medicine Details</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Batches</th>
                  <th className="py-3 px-4 text-right">Usable Stock</th>
                  <th className="py-3 px-4 text-right">Min Level</th>
                  <th className="py-3 px-4">Stock Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((med) => (
                  <tr key={med.medicineId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                      {med.medicineCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{med.medicineName}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {med.manufacturer}
                        {med.description ? (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="line-clamp-1 inline">{med.description}</span>
                          </>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {med.category}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                      {med.batchCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {med.availableStock.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                      {med.minStockLevel.toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <StockStatusIndicator status={med.stockStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(med)}
                          className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          title="Edit medicine"
                          aria-label={`Edit ${med.medicineName}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(med)}
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          title="Delete medicine"
                          aria-label={`Delete ${med.medicineName}`}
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
        title={editing ? 'Edit Medicine' : 'Add New Medicine'}
        subtitle="Medicine catalog records are stored separately from supplier batch lots."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Medicine Code *
              </label>
              <input
                type="text"
                required
                value={form.medicineCode}
                onChange={(e) => setForm({ ...form, medicineCode: e.target.value })}
                placeholder="e.g. MED-AMX500"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category *
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Medicine Name *
            </label>
            <input
              type="text"
              required
              value={form.medicineName}
              onChange={(e) => setForm({ ...form, medicineName: e.target.value })}
              placeholder="e.g. Amoxicillin 500mg Capsules"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Manufacturer *
              </label>
              <input
                type="text"
                required
                value={form.manufacturer}
                onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                placeholder="e.g. Cipla Ltd"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Minimum Stock Level
              </label>
              <input
                type="number"
                min={0}
                required
                disabled={Boolean(editing && userRole !== 'Admin')}
                value={form.minStockLevel}
                onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {editing && userRole !== 'Admin' && (
                <p className="mt-1 text-xs text-slate-400">Admin role required to edit threshold.</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Dosage form, pack size, or storage notes..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Medicine'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
