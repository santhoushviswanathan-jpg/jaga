import React, { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { AppUser } from '../types/meditrack.ts';
import { AlertBanner, Modal, TableSkeleton } from './UiPrimitives.tsx';

export function StaffView({ currentUser }: { currentUser: AppUser }) {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    role: 'Staff' as 'Admin' | 'Staff',
  });

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/users');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load staff accounts.');
      setUsers(data.users);
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to load staff accounts.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add user.');
      setModalOpen(false);
      setForm({ fullName: '', email: '', role: 'Staff' });
      await loadUsers();
      setFeedback({
        type: 'success',
        message: `Pre-authorized ${data.user.fullName} (${data.user.role}).`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to add staff account.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatchUser = async (
    user: AppUser,
    patch: { role?: 'Admin' | 'Staff'; status?: 'Active' | 'Inactive' },
  ) => {
    setFeedback(null);
    try {
      const res = await authFetch(`/api/users/${user.userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update account.');
      await loadUsers();
      setFeedback({
        type: 'success',
        message: `Updated access for ${user.fullName}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to update account.',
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
        <div>
          <p className="text-xs text-slate-600">
            Manage pharmacy staff and administrator accounts. Deactivated accounts are blocked from signing in or calling API routes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Add Staff Account</span>
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => {
                  const isSelf = u.userId === currentUser.userId;
                  return (
                    <tr key={u.userId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {u.fullName}
                        {isSelf && (
                          <span className="ml-2 text-xs text-slate-400 font-normal">(You)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{u.email}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-800">{u.role}</td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={u.status === 'Active' ? 'text-emerald-700' : 'text-red-700'}>
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">
                        {u.createdAt.slice(0, 10)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() =>
                            handlePatchUser(u, {
                              role: u.role === 'Admin' ? 'Staff' : 'Admin',
                            })
                          }
                          className="text-xs font-semibold text-teal-700 hover:text-teal-800 disabled:text-slate-300 cursor-pointer"
                        >
                          {u.role === 'Admin' ? 'Set Staff' : 'Promote Admin'}
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() =>
                            handlePatchUser(u, {
                              status: u.status === 'Active' ? 'Inactive' : 'Active',
                            })
                          }
                          className={`text-xs font-semibold disabled:text-slate-300 cursor-pointer ${
                            u.status === 'Active'
                              ? 'text-red-700 hover:text-red-800'
                              : 'text-emerald-700 hover:text-emerald-800'
                          }`}
                        >
                          {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Staff or Admin Account"
        subtitle="Pre-authorize a team member by Google email address."
      >
        <form onSubmit={handleAddUser} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="e.g. Dr. Kavya Rao"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Google Email Address *
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="staff@clinic.example.com"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Role *
            </label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as 'Admin' | 'Staff' })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              <option value="Staff">Staff</option>
              <option value="Admin">Admin</option>
            </select>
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
              {submitting ? 'Saving...' : 'Authorize Account'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
