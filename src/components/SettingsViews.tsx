import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Shield, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { StaffMemberRecord, StaffPermissions } from '../types/bizsaathi.ts';
import { ConfirmDialog, Modal, StatusText, TableSkeleton } from './ui/SharedUI.tsx';

const PERMISSION_KEYS: Array<{ key: keyof StaffPermissions; label: string }> = [
  { key: 'customers', label: 'Customers' },
  { key: 'appointments', label: 'Appointments' },
  { key: 'services', label: 'Services' },
  { key: 'products', label: 'Products' },
  { key: 'billing', label: 'Billing & Invoices' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'reports', label: 'Reports & Analytics' },
];

export function StaffView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const { membership } = useAuth();
  const isAdmin = membership?.role === 'ADMIN';
  const [staff, setStaff] = useState<StaffMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMemberRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'STAFF' as 'ADMIN' | 'STAFF',
    jobTitle: 'Team Member',
    isActive: true,
    permissions: {
      customers: true,
      appointments: true,
      services: true,
      products: true,
      billing: true,
      expenses: false,
      reports: false,
    } as StaffPermissions,
  });

  const [deleteTarget, setDeleteTarget] = useState<StaffMemberRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ data: StaffMemberRecord[] }>('/api/staff');
      setStaff(res.data);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load staff.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      role: 'STAFF',
      jobTitle: 'Stylist / Executive',
      isActive: true,
      permissions: {
        customers: true,
        appointments: true,
        services: true,
        products: true,
        billing: true,
        expenses: false,
        reports: false,
      },
    });
    setModalOpen(true);
  };

  const openEdit = (member: StaffMemberRecord) => {
    setEditing(member);
    setForm({
      fullName: member.fullName,
      email: member.email,
      phone: member.phone || '',
      password: '',
      role: member.role,
      jobTitle: member.jobTitle,
      isActive: member.isActive,
      permissions: { ...member.permissions },
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/staff/${editing.id}`, {
          method: 'PUT',
          body: {
            role: form.role,
            jobTitle: form.jobTitle,
            isActive: form.isActive,
            permissions: form.permissions,
          },
        });
        onToast('success', 'Staff permissions updated.');
      } else {
        await apiRequest('/api/staff', {
          method: 'POST',
          body: {
            fullName: form.fullName,
            email: form.email,
            phone: form.phone || undefined,
            password: form.password,
            role: form.role,
            jobTitle: form.jobTitle,
            permissions: form.permissions,
          },
        });
        onToast('success', 'Staff member added and login created.');
      }
      setModalOpen(false);
      await loadStaff();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save staff member.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/staff/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', `${deleteTarget.fullName} removed from workspace.`);
      setDeleteTarget(null);
      await loadStaff();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not remove staff member.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Staff Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Assign Admin or Staff roles with server-enforced module permissions.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Staff Member
          </button>
        )}
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex items-start gap-3">
          <Shield className="h-5 w-5 text-indigo-700 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-600">
            <p className="font-semibold text-slate-900">Staff Role Active</p>
            <p className="mt-0.5">
              You are signed in as a Staff member. Only business Administrators can add staff or
              change role permissions.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Team Member</th>
                <th className="py-3 px-4">Role & Title</th>
                <th className="py-3 px-4">Enabled Permissions</th>
                <th className="py-3 px-4">Status</th>
                {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {staff.map((m) => {
                const enabledLabels =
                  m.role === 'ADMIN'
                    ? 'Full Admin Access'
                    : PERMISSION_KEYS.filter((p) => m.permissions?.[p.key])
                        .map((p) => p.label)
                        .join(' · ') || 'No modules enabled';
                return (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{m.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {m.email}
                        {m.phone ? ` · +91 ${m.phone}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{m.role}</p>
                      <p className="text-xs text-slate-500">{m.jobTitle}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-sm">{enabledLabels}</td>
                    <td className="py-3.5 px-4">
                      <StatusText status={m.isActive ? 'ACTIVE' : 'INACTIVE'} label={m.isActive ? 'Active' : 'Inactive'} />
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {m.id !== membership?.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.fullName}` : 'Add Staff Member'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mobile</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="9845011223"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Login Email *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Password (min 8) *</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as 'ADMIN' | 'STAFF' })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="STAFF">STAFF (Restricted Permissions)</option>
                <option value="ADMIN">ADMIN (Full Access)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Job Title</label>
              <input
                type="text"
                required
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {editing && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="rounded border-slate-300 text-indigo-700"
              />
              Account Active
            </label>
          )}

          {form.role === 'STAFF' && (
            <div className="border-t border-slate-200 pt-3">
              <p className="text-xs font-semibold text-slate-800 mb-2">
                Permitted Workspace Modules (Enforced on Server)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {PERMISSION_KEYS.map((perm) => (
                  <label key={perm.key} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(form.permissions[perm.key])}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          permissions: { ...form.permissions, [perm.key]: e.target.checked },
                        })
                      }
                      className="rounded border-slate-300 text-indigo-700"
                    />
                    {perm.label}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Staff' : 'Create Staff Account'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Remove staff member?"
        message={`Revoke workspace access for ${deleteTarget?.fullName}?`}
        confirmLabel="Remove Staff"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function BusinessSettingsView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const { business, membership, refreshWorkspace } = useAuth();
  const isAdmin = membership?.role === 'ADMIN';
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: business?.name || '',
    category: business?.category || 'Salon & Barber',
    tagline: business?.tagline || '',
    phone: business?.phone || '',
    email: business?.email || '',
    address: business?.address || '',
    city: business?.city || '',
    state: business?.state || '',
    pincode: business?.pincode || '',
    invoicePrefix: business?.invoicePrefix || 'BZS',
    taxEnabled: Boolean(business?.taxEnabled),
    taxLabel: business?.taxLabel || 'Tax',
    taxRate: business ? String(Number(business.taxRate)) : '0',
    gstin: business?.gstin || '',
  });

  useEffect(() => {
    if (business) {
      setForm({
        name: business.name,
        category: business.category,
        tagline: business.tagline || '',
        phone: business.phone || '',
        email: business.email || '',
        address: business.address || '',
        city: business.city || '',
        state: business.state || '',
        pincode: business.pincode || '',
        invoicePrefix: business.invoicePrefix,
        taxEnabled: business.taxEnabled,
        taxLabel: business.taxLabel,
        taxRate: String(Number(business.taxRate)),
        gstin: business.gstin || '',
      });
    }
  }, [business]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/business/settings', {
        method: 'PUT',
        body: {
          ...form,
          taxRate: Number(form.taxRate) || 0,
        },
      });
      await refreshWorkspace();
      onToast('success', 'Business settings updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Business Settings</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure business details displayed on PDF invoices, invoice numbering, and optional tax rates.
        </p>
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Business settings are read-only for Staff accounts. Only Administrators may update these fields.
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Name *</label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Category</label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Phone</label>
            <input
              type="tel"
              disabled={!isAdmin}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="9845012345"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Email</label>
            <input
              type="email"
              disabled={!isAdmin}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Street Address</label>
          <input
            type="text"
            disabled={!isAdmin}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">PIN Code</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="border-t border-slate-200 pt-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Invoicing & Optional Tax Configuration</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Prefix</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={form.invoicePrefix}
                onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                GSTIN (Optional — 15-char validated format)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                placeholder="e.g. 29ABCDE1234F1Z5"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase disabled:bg-slate-50"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={form.taxEnabled}
              onChange={(e) => setForm({ ...form, taxEnabled: e.target.checked })}
              className="rounded border-slate-300 text-indigo-700"
            />
            Apply default tax percentage on new invoices
          </label>

          {form.taxEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tax Label</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={form.taxLabel}
                  onChange={(e) => setForm({ ...form, taxLabel: e.target.value })}
                  placeholder="Tax / GST"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tax Rate (%)</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  step="0.01"
                  disabled={!isAdmin}
                  value={form.taxRate}
                  onChange={(e) => setForm({ ...form, taxRate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-50"
                />
              </div>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Currency is fixed to INR (₹) and scheduling timezone to Asia/Kolkata (IST). Tax
            calculations reflect the rate configured above; verify statutory filing requirements
            with your chartered accountant.
          </p>
        </div>

        {isAdmin && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Business Settings'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

export function ProfileView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const { user, membership, refreshWorkspace, setLanguage } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'hi'>(
    user?.preferredLanguage === 'hi' ? 'hi' : 'en',
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone || '');
      setPreferredLanguage(user.preferredLanguage === 'hi' ? 'hi' : 'en');
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: { fullName, phone: phone || null, preferredLanguage },
      });
      setLanguage(preferredLanguage);
      await refreshWorkspace();
      onToast('success', 'Profile updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      onToast('success', 'Password changed successfully.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">User Profile</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage your personal details, interface language, and account password.
        </p>
      </div>

      <form onSubmit={handleSaveProfile} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <p className="text-sm font-semibold text-slate-900">{user?.email}</p>
            <p className="text-xs text-slate-500">
              Role: {membership?.role} · {membership?.jobTitle}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9845012345"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Preferred Language (Hindi Architecture Ready)
          </label>
          <select
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'hi')}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm max-w-xs"
          >
            <option value="en">English (India)</option>
            <option value="hi">हिन्दी (Hindi Navigation & Dashboard)</option>
          </select>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      <form onSubmit={handleChangePassword} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Password (min 8)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            {savingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
