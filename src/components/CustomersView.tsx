import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  formatBookingStatus,
  formatDateIN,
  formatINR,
  formatPaymentStatus,
  formatTime12h,
} from '../lib/format.ts';
import type { CustomerRecord } from '../types/bizsaathi.ts';
import { ConfirmDialog, EmptyState, Modal, StatusText, TableSkeleton } from './ui/SharedUI.tsx';

interface CustomerDetailPayload {
  customer: CustomerRecord;
  stats: {
    totalAppointments: number;
    totalInvoices: number;
    totalSpent: number;
    totalDue: number;
  };
  appointments: Array<{
    id: number;
    bookingCode: string;
    appointmentDate: string;
    startTime: string;
    serviceName: string;
    price: string;
    status: string;
  }>;
  invoices: Array<{
    id: number;
    invoiceNumber: string;
    issueDate: string;
    totalAmount: string;
    amountPaid: string;
    balanceDue: string;
    paymentStatus: string;
  }>;
}

export function CustomersView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    mobile: '',
    email: '',
    address: '',
    notes: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });

  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<CustomerDetailPayload | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<CustomerRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      const res = await apiRequest<{ data: CustomerRecord[] }>(`/api/customers?${params.toString()}`);
      setCustomers(res.data);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load customers.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, onToast]);

  useEffect(() => {
    const timer = setTimeout(fetchCustomers, 200);
    return () => clearTimeout(timer);
  }, [fetchCustomers]);

  const openCreate = () => {
    setEditing(null);
    setForm({ fullName: '', mobile: '', email: '', address: '', notes: '', status: 'ACTIVE' });
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRecord) => {
    setEditing(c);
    setForm({
      fullName: c.fullName,
      mobile: c.mobile,
      email: c.email || '',
      address: c.address || '',
      notes: c.notes || '',
      status: c.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/customers/${editing.id}`, { method: 'PUT', body: form });
        onToast('success', 'Customer updated successfully.');
      } else {
        await apiRequest('/api/customers', { method: 'POST', body: form });
        onToast('success', 'Customer added successfully.');
      }
      setModalOpen(false);
      await fetchCustomers();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleViewDetail = async (id: number) => {
    setDetailLoading(true);
    setDetailData(null);
    try {
      const data = await apiRequest<CustomerDetailPayload>(`/api/customers/${id}`);
      setDetailData(data);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load customer history.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/customers/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', `${deleteTarget.fullName} removed.`);
      setDeleteTarget(null);
      await fetchCustomers();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not delete customer.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customers</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage client contact records, notes, bookings, and invoice history.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, mobile, email, or customer ID..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
          {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'ALL' ? 'All' : st === 'ACTIVE' ? 'Active' : 'Inactive'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : customers.length === 0 ? (
        <EmptyState
          title="No customers found"
          description="Add your first customer to start booking appointments and issuing INR invoices."
          actionLabel="Add First Customer"
          onAction={openCreate}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Email & Address</th>
                <th className="py-3 px-4">Registered</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-slate-900">{c.fullName}</p>
                    <p className="text-xs font-mono text-slate-500">{c.customerCode}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    +91 {c.mobile}
                  </td>
                  <td className="py-3.5 px-4 max-w-xs">
                    <p className="text-slate-700 truncate">{c.email || '—'}</p>
                    <p className="text-xs text-slate-500 truncate">{c.address || 'No address'}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {formatDateIN(c.registeredAt)}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusText status={c.status} label={c.status === 'ACTIVE' ? 'Active' : 'Inactive'} />
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleViewDetail(c.id)}
                        title="View History"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        title="Edit Customer"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        title="Delete Customer"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Customer' : 'Add New Customer'}
        subtitle="Indian 10-digit mobile numbers starting with 6–9 are validated automatically."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Aarav Sharma"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number *</label>
              <input
                type="tel"
                required
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="9845123401"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="customer@example.in"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as 'ACTIVE' | 'INACTIVE' })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Indiranagar, Bengaluru"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Preferences, allergies, or billing instructions..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Customer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Detail & Purchase/Booking History Modal */}
      <Modal
        open={detailLoading || detailData !== null}
        title={detailData ? detailData.customer.fullName : 'Loading Customer History...'}
        subtitle={
          detailData
            ? `${detailData.customer.customerCode} · +91 ${detailData.customer.mobile}`
            : undefined
        }
        onClose={() => {
          setDetailData(null);
          setDetailLoading(false);
        }}
        maxWidth="max-w-2xl"
      >
        {detailLoading || !detailData ? (
          <div className="py-8 text-center text-sm text-slate-500">Fetching booking and billing records...</div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Appointments</p>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums">
                  {detailData.stats.totalAppointments}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Invoices</p>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums">
                  {detailData.stats.totalInvoices}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Total Paid</p>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700">
                  {formatINR(detailData.stats.totalSpent)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Balance Due</p>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-700">
                  {formatINR(detailData.stats.totalDue)}
                </p>
              </div>
            </div>

            {detailData.customer.notes && (
              <div className="text-sm text-slate-600 bg-slate-50 rounded-lg p-3 border border-slate-200">
                <span className="font-medium text-slate-800">Notes: </span>
                {detailData.customer.notes}
              </div>
            )}

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Invoice History</h3>
              {detailData.invoices.length === 0 ? (
                <p className="text-xs text-slate-500">No invoices recorded for this customer.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {detailData.invoices.map((inv) => (
                    <div key={inv.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                      <div>
                        <span className="font-mono font-medium text-slate-900">{inv.invoiceNumber}</span>
                        <span className="text-xs text-slate-500 ml-2">{formatDateIN(inv.issueDate)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums">{formatINR(inv.totalAmount)}</span>
                        <StatusText
                          status={inv.paymentStatus}
                          label={formatPaymentStatus(inv.paymentStatus)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Appointment History</h3>
              {detailData.appointments.length === 0 ? (
                <p className="text-xs text-slate-500">No appointments booked for this customer.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {detailData.appointments.map((apt) => (
                    <div key={apt.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-slate-900">{apt.serviceName}</p>
                        <p className="text-xs font-mono text-slate-500">
                          {apt.bookingCode} · {formatDateIN(apt.appointmentDate)} · {formatTime12h(apt.startTime)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums">{formatINR(apt.price)}</span>
                        <StatusText status={apt.status} label={formatBookingStatus(apt.status)} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete customer?"
        message={`Remove ${deleteTarget?.fullName} from your customer directory? Customers with existing invoices cannot be deleted to preserve billing records.`}
        confirmLabel="Delete Customer"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
