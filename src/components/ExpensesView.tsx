import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { formatDateIN, formatINR, getTodayISTString } from '../lib/format.ts';
import type { ExpenseRecord } from '../types/bizsaathi.ts';
import { ConfirmDialog, EmptyState, Modal, TableSkeleton } from './ui/SharedUI.tsx';

const EXPENSE_CATEGORIES = [
  'Rent',
  'Utilities',
  'Supplies',
  'Salaries',
  'Marketing',
  'Maintenance',
  'Equipment',
  'Other',
];

interface ExpenseResponse {
  data: ExpenseRecord[];
  summary: {
    totalExpenses: number;
    thisMonthTotal: number;
    matchingRevenue: number;
    estimatedNetProfit: number;
    profitFormula: string;
    byCategory: Array<{ category: string; total: number }>;
  };
}

export function ExpensesView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [summary, setSummary] = useState<ExpenseResponse['summary'] | null>(null);
  const [loading, setLoading] = useState(true);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'Supplies',
    amount: '',
    expenseDate: getTodayISTString(),
    paymentMethod: 'UPI' as 'CASH' | 'UPI' | 'CARD',
    description: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      const res = await apiRequest<ExpenseResponse>(`/api/expenses?${params.toString()}`);
      setExpenses(res.data);
      setSummary(res.summary);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load expenses.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, categoryFilter, onToast]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      category: 'Supplies',
      amount: '',
      expenseDate: getTodayISTString(),
      paymentMethod: 'UPI',
      description: '',
    });
    setModalOpen(true);
  };

  const openEdit = (e: ExpenseRecord) => {
    setEditing(e);
    setForm({
      name: e.name,
      category: e.category,
      amount: String(Number(e.amount)),
      expenseDate: e.expenseDate,
      paymentMethod: e.paymentMethod,
      description: e.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, amount: Number(form.amount) };
      if (editing) {
        await apiRequest(`/api/expenses/${editing.id}`, { method: 'PUT', body: payload });
        onToast('success', 'Expense updated.');
      } else {
        await apiRequest('/api/expenses', { method: 'POST', body: payload });
        onToast('success', 'Expense recorded.');
      }
      setModalOpen(false);
      await loadExpenses();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/expenses/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'Expense deleted.');
      setDeleteTarget(null);
      await loadExpenses();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not delete expense.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Expenses & Net Profit</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track shop rent, utilities, supplies, and salaries alongside estimated net profit.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Expense
        </button>
      </div>

      {/* Summary Strip */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Filtered Expenses</p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatINR(summary.totalExpenses)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">This Month Expenses</p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatINR(summary.thisMonthTotal)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Matching Revenue</p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatINR(summary.matchingRevenue)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Estimated Net Profit</p>
            <p
              className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
                summary.estimatedNetProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {formatINR(summary.estimatedNetProfit)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{summary.profitFormula}</p>
          </div>
        </div>
      )}

      {/* Date & Category Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm">
          <label className="text-xs text-slate-500">From</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
          />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <label className="text-xs text-slate-500">To</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="ALL">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {(fromDate || toDate || categoryFilter !== 'ALL') && (
          <button
            type="button"
            onClick={() => {
              setFromDate('');
              setToDate('');
              setCategoryFilter('ALL');
            }}
            className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : expenses.length === 0 ? (
        <EmptyState
          title="No expenses recorded"
          description="Log operating costs like rent, utilities, and consumables to compute your real net profit."
          actionLabel="Record First Expense"
          onAction={openCreate}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Expense Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Date (IST)</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Amount (₹)</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {expenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-slate-900">{exp.name}</p>
                    {exp.description && (
                      <p className="text-xs text-slate-500 max-w-md truncate">{exp.description}</p>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">{exp.category}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {formatDateIN(exp.expenseDate)}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">{exp.paymentMethod}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(exp.amount)}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(exp)}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(exp)}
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

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Expense' : 'Record Expense'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expense Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Monthly Shop Rent"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                required
                value={form.expenseDate}
                onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) =>
                  setForm({ ...form, paymentMethod: e.target.value as 'CASH' | 'UPI' | 'CARD' })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete expense?"
        message={`Delete "${deleteTarget?.name}" (${deleteTarget ? formatINR(deleteTarget.amount) : ''})?`}
        confirmLabel="Delete Expense"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
