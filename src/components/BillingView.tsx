import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Eye, IndianRupee, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatDateIN,
  formatINR,
  formatPaymentStatus,
  getTodayISTString,
} from '../lib/format.ts';
import { downloadInvoicePdf } from '../lib/pdfInvoice.ts';
import type {
  BusinessProfile,
  CustomerRecord,
  InvoiceItemRecord,
  InvoiceRecord,
  PaymentRecord,
  ProductRecord,
  ServiceRecord,
} from '../types/bizsaathi.ts';
import { ConfirmDialog, EmptyState, Modal, StatusText, TableSkeleton } from './ui/SharedUI.tsx';

interface DraftLine {
  key: string;
  itemType: 'SERVICE' | 'PRODUCT';
  refId: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

interface InvoiceDetailPayload {
  invoice: InvoiceRecord;
  items: InvoiceItemRecord[];
  payments: PaymentRecord[];
  business: BusinessProfile;
}

export function BillingView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const { business } = useAuth();
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Create invoice modal
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [issueDate, setIssueDate] = useState(getTodayISTString());
  const [discountType, setDiscountType] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const [discountValue, setDiscountValue] = useState('0');
  const [applyTax, setApplyTax] = useState(Boolean(business?.taxEnabled));
  const [taxRate, setTaxRate] = useState(business?.taxEnabled ? String(Number(business.taxRate)) : '0');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD'>('UPI');
  const [paymentMode, setPaymentMode] = useState<'PAID' | 'PARTIALLY_PAID' | 'UNPAID'>('PAID');
  const [partialAmount, setPartialAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);

  // Detail & Payment recording modals
  const [detailData, setDetailData] = useState<InvoiceDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<InvoiceRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'UPI' | 'CARD'>('UPI');
  const [payRef, setPayRef] = useState('');
  const [paySaving, setPaySaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<InvoiceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLookups = useCallback(async () => {
    try {
      const [cRes, sRes, pRes] = await Promise.all([
        apiRequest<{ data: CustomerRecord[] }>('/api/customers?limit=100'),
        apiRequest<{ data: ServiceRecord[] }>('/api/services?status=ACTIVE'),
        apiRequest<{ data: ProductRecord[] }>('/api/products?status=ACTIVE'),
      ]);
      setCustomers(cRes.data);
      setServices(sRes.data);
      setProducts(pRes.data);
    } catch {
      // Ignore if secondary lookup fails
    }
  }, []);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<{ data: InvoiceRecord[] }>(`/api/invoices?${params.toString()}`);
      setInvoices(res.data);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, onToast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    const t = setTimeout(loadInvoices, 180);
    return () => clearTimeout(t);
  }, [loadInvoices]);

  const openCreateModal = () => {
    setCustomerId(customers[0] ? String(customers[0].id) : '');
    setIssueDate(getTodayISTString());
    setDiscountType('FLAT');
    setDiscountValue('0');
    setApplyTax(Boolean(business?.taxEnabled));
    setTaxRate(business?.taxEnabled ? String(Number(business.taxRate)) : '0');
    setPaymentMethod('UPI');
    setPaymentMode('PAID');
    setPartialAmount('');
    setNotes('');
    const firstSvc = services[0];
    setLines(
      firstSvc
        ? [
            {
              key: crypto.randomUUID(),
              itemType: 'SERVICE',
              refId: String(firstSvc.id),
              description: firstSvc.name,
              quantity: 1,
              unitPrice: Number(firstSvc.price),
            },
          ]
        : [
            {
              key: crypto.randomUUID(),
              itemType: 'SERVICE',
              refId: '',
              description: '',
              quantity: 1,
              unitPrice: 0,
            },
          ],
    );
    setCreateOpen(true);
  };

  const addDraftLine = (type: 'SERVICE' | 'PRODUCT') => {
    if (type === 'SERVICE' && services[0]) {
      setLines((prev) => [
        ...prev,
        {
          key: crypto.randomUUID(),
          itemType: 'SERVICE',
          refId: String(services[0].id),
          description: services[0].name,
          quantity: 1,
          unitPrice: Number(services[0].price),
        },
      ]);
    } else if (type === 'PRODUCT' && products[0]) {
      setLines((prev) => [
        ...prev,
        {
          key: crypto.randomUUID(),
          itemType: 'PRODUCT',
          refId: String(products[0].id),
          description: products[0].name,
          quantity: 1,
          unitPrice: Number(products[0].sellingPrice),
        },
      ]);
    } else {
      setLines((prev) => [
        ...prev,
        {
          key: crypto.randomUUID(),
          itemType: type,
          refId: '',
          description: '',
          quantity: 1,
          unitPrice: 0,
        },
      ]);
    }
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const removeLine = (key: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  };

  const previewTotals = useMemo(() => {
    const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
    const dv = Math.max(0, Number(discountValue) || 0);
    const discountAmount =
      discountType === 'PERCENT' ? Math.min(subtotal, (subtotal * Math.min(100, dv)) / 100) : Math.min(subtotal, dv);
    const taxable = Math.max(0, subtotal - discountAmount);
    const rate = applyTax ? Math.max(0, Number(taxRate) || 0) : 0;
    const taxAmount = (taxable * rate) / 100;
    const total = taxable + taxAmount;
    const paid =
      paymentMode === 'PAID'
        ? total
        : paymentMode === 'UNPAID'
          ? 0
          : Math.min(total, Math.max(0, Number(partialAmount) || 0));
    return {
      subtotal,
      discountAmount,
      taxAmount,
      total,
      paid,
      balance: Math.max(0, total - paid),
    };
  }, [lines, discountType, discountValue, applyTax, taxRate, paymentMode, partialAmount]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        customerId: Number(customerId),
        issueDate,
        discountType,
        discountValue: Number(discountValue) || 0,
        applyTax,
        taxRate: applyTax ? Number(taxRate) || 0 : 0,
        paymentMethod,
        paymentStatus: paymentMode,
        amountPaid:
          paymentMode === 'PARTIALLY_PAID'
            ? Number(partialAmount) || 0
            : paymentMode === 'PAID'
              ? previewTotals.total
              : 0,
        notes,
        items: lines.map((l) => ({
          itemType: l.itemType,
          serviceId: l.itemType === 'SERVICE' && l.refId ? Number(l.refId) : null,
          productId: l.itemType === 'PRODUCT' && l.refId ? Number(l.refId) : null,
          description: l.description,
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
        })),
      };

      await apiRequest('/api/invoices', { method: 'POST', body: payload });
      onToast('success', 'Invoice generated and saved.');
      setCreateOpen(false);
      await Promise.all([loadInvoices(), loadLookups()]);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to generate invoice.');
    } finally {
      setSaving(false);
    }
  };

  const fetchInvoiceDetail = async (id: number, autoDownloadPdf = false) => {
    if (!autoDownloadPdf) {
      setDetailLoading(true);
      setDetailData(null);
    }
    try {
      const data = await apiRequest<InvoiceDetailPayload>(`/api/invoices/${id}`);
      if (autoDownloadPdf) {
        downloadInvoicePdf(data);
        onToast('success', `Downloaded ${data.invoice.invoiceNumber}.pdf`);
      } else {
        setDetailData(data);
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not fetch invoice.');
    } finally {
      if (!autoDownloadPdf) setDetailLoading(false);
    }
  };

  const openPaymentModal = (inv: InvoiceRecord) => {
    setPaymentModalInvoice(inv);
    setPayAmount(String(Number(inv.balanceDue)));
    setPayMethod(inv.paymentMethod);
    setPayRef('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalInvoice) return;
    setPaySaving(true);
    try {
      await apiRequest(`/api/invoices/${paymentModalInvoice.id}/payments`, {
        method: 'POST',
        body: {
          amount: Number(payAmount),
          paymentMethod: payMethod,
          referenceNumber: payRef || undefined,
        },
      });
      onToast('success', 'Payment recorded and invoice balance updated.');
      setPaymentModalInvoice(null);
      await loadInvoices();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not record payment.');
    } finally {
      setPaySaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/invoices/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', `Invoice ${deleteTarget.invoiceNumber} deleted.`);
      setDeleteTarget(null);
      await loadInvoices();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not delete invoice.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Billing & Invoices</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create itemized INR bills, track Cash/UPI/Card collections, and export PDF invoices.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Create Invoice
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, customer name, or mobile..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
          {[
            { key: 'ALL', label: 'All' },
            { key: 'PAID', label: 'Paid' },
            { key: 'PARTIALLY_PAID', label: 'Partial' },
            { key: 'UNPAID', label: 'Unpaid' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                statusFilter === tab.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : invoices.length === 0 ? (
        <EmptyState
          title="No invoices found"
          description="Generate your first INR invoice by combining services and retail products."
          actionLabel="Create First Invoice"
          onAction={openCreateModal}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Date & Method</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {inv.invoiceNumber}
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-slate-900">{inv.customerName}</p>
                    <p className="text-xs font-mono text-slate-500">+91 {inv.customerMobile}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    <span className="font-mono">{formatDateIN(inv.issueDate)}</span> ·{' '}
                    <span>{inv.paymentMethod}</span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(inv.totalAmount)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {Number(inv.balanceDue) > 0 ? (
                      <span className="text-amber-700 font-semibold">{formatINR(inv.balanceDue)}</span>
                    ) : (
                      '₹0'
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusText
                      status={inv.paymentStatus}
                      label={formatPaymentStatus(inv.paymentStatus)}
                    />
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {Number(inv.balanceDue) > 0 && (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(inv)}
                          title="Record Payment"
                          className="rounded-md p-1.5 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          <IndianRupee className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => fetchInvoiceDetail(inv.id, false)}
                        title="View Invoice"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => fetchInvoiceDetail(inv.id, true)}
                        title="Download PDF"
                        className="rounded-md p-1.5 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(inv)}
                        title="Delete Invoice"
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

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        title="Generate New Invoice"
        subtitle="Select customer, add services or products, apply discount/tax, and record payment."
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-3xl"
      >
        {customers.length === 0 ? (
          <p className="text-sm text-slate-600">
            Please add at least one customer in Customer Management before creating an invoice.
          </p>
        ) : (
          <form onSubmit={handleCreateInvoice} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
                <select
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Choose customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} (+91 {c.mobile})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Issue Date (IST)</label>
                <input
                  type="date"
                  required
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800">Billable Items</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => addDraftLine('SERVICE')}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    + Add Service
                  </button>
                  <button
                    type="button"
                    onClick={() => addDraftLine('PRODUCT')}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    + Add Product
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {lines.map((line) => (
                  <div
                    key={line.key}
                    className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      {line.itemType === 'SERVICE' ? (
                        <select
                          value={line.refId}
                          onChange={(e) => {
                            const svc = services.find((s) => String(s.id) === e.target.value);
                            updateLine(line.key, {
                              refId: e.target.value,
                              description: svc ? svc.name : line.description,
                              unitPrice: svc ? Number(svc.price) : line.unitPrice,
                            });
                          }}
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Custom service...</option>
                          {services.map((s) => (
                            <option key={s.id} value={s.id}>
                              [Service] {s.name} (₹{Number(s.price)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={line.refId}
                          onChange={(e) => {
                            const prod = products.find((p) => String(p.id) === e.target.value);
                            updateLine(line.key, {
                              refId: e.target.value,
                              description: prod ? prod.name : line.description,
                              unitPrice: prod ? Number(prod.sellingPrice) : line.unitPrice,
                            });
                          }}
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Custom product...</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              [Product] {p.name} (Stock: {p.stockQuantity})
                            </option>
                          ))}
                        </select>
                      )}
                      {!line.refId && (
                        <input
                          type="text"
                          required
                          placeholder="Item description"
                          value={line.description}
                          onChange={(e) => updateLine(line.key, { description: e.target.value })}
                          className="mt-1.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                      )}
                    </div>

                    <div className="col-span-4 sm:col-span-2">
                      <input
                        type="number"
                        min="1"
                        required
                        value={line.quantity}
                        onChange={(e) =>
                          updateLine(line.key, { quantity: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono text-right"
                        aria-label="Quantity"
                      />
                    </div>

                    <div className="col-span-5 sm:col-span-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={line.unitPrice}
                        onChange={(e) =>
                          updateLine(line.key, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono text-right"
                        aria-label="Unit price"
                      />
                    </div>

                    <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-800">
                        {formatINR(line.quantity * line.unitPrice)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Discount, Tax & Payment Options */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-200 pt-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Discount</label>
                <div className="flex gap-1.5">
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'FLAT' | 'PERCENT')}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"
                  >
                    <option value="FLAT">₹ Flat</option>
                    <option value="PERCENT">% Pct</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 mb-1">
                  <input
                    type="checkbox"
                    checked={applyTax}
                    onChange={(e) => setApplyTax(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  Apply Configured Tax (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  step="0.01"
                  disabled={!applyTax}
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'CASH' | 'UPI' | 'CARD')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Payment Status</label>
                  <select
                    value={paymentMode}
                    onChange={(e) =>
                      setPaymentMode(e.target.value as 'PAID' | 'PARTIALLY_PAID' | 'UNPAID')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="PAID">Paid in Full</option>
                    <option value="PARTIALLY_PAID">Partially Paid</option>
                    <option value="UNPAID">Unpaid (Credit / Pay Later)</option>
                  </select>
                </div>

                {paymentMode === 'PARTIALLY_PAID' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Amount Received Now (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      max={previewTotals.total}
                      step="0.01"
                      value={partialAmount}
                      onChange={(e) => setPartialAmount(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Thank you for visiting!"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Live Summary */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatINR(previewTotals.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">- {formatINR(previewTotals.discountAmount)}</span>
                </div>
                {applyTax && (
                  <div className="flex justify-between text-slate-600">
                    <span>{business?.taxLabel || 'Tax'} ({Number(taxRate) || 0}%)</span>
                    <span className="font-mono tabular-nums">{formatINR(previewTotals.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2">
                  <span>Final Amount</span>
                  <span className="font-mono tabular-nums">{formatINR(previewTotals.total)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Paid Now / Balance Due</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(previewTotals.paid)} / {formatINR(previewTotals.balance)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 disabled:opacity-60"
              >
                {saving ? 'Generating...' : 'Generate Invoice'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Invoice Detail Modal */}
      <Modal
        open={detailLoading || detailData !== null}
        title={detailData ? `Invoice ${detailData.invoice.invoiceNumber}` : 'Loading Invoice...'}
        subtitle={
          detailData
            ? `${detailData.invoice.customerName} · Issued ${formatDateIN(detailData.invoice.issueDate)}`
            : undefined
        }
        onClose={() => {
          setDetailData(null);
          setDetailLoading(false);
        }}
        maxWidth="max-w-2xl"
      >
        {detailLoading || !detailData ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading invoice line items...</p>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <StatusText
                status={detailData.invoice.paymentStatus}
                label={formatPaymentStatus(detailData.invoice.paymentStatus)}
              />
              <button
                type="button"
                onClick={() => downloadInvoicePdf(detailData)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Item</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Rate</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailData.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-slate-900">{item.description}</span>
                        <span className="ml-2 text-xs text-slate-400">{item.itemType}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{item.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatINR(item.unitPrice)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-medium">
                        {formatINR(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <div className="w-full sm:w-72 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatINR(detailData.invoice.subtotal)}</span>
                </div>
                {Number(detailData.invoice.discountAmount) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span className="font-mono">- {formatINR(detailData.invoice.discountAmount)}</span>
                  </div>
                )}
                {Number(detailData.invoice.taxRate) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({Number(detailData.invoice.taxRate)}%)</span>
                    <span className="font-mono">{formatINR(detailData.invoice.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2">
                  <span>Total</span>
                  <span className="font-mono">{formatINR(detailData.invoice.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Amount Paid</span>
                  <span className="font-mono">{formatINR(detailData.invoice.amountPaid)}</span>
                </div>
                <div className="flex justify-between font-semibold text-amber-700">
                  <span>Balance Due</span>
                  <span className="font-mono">{formatINR(detailData.invoice.balanceDue)}</span>
                </div>
              </div>
            </div>

            {detailData.payments.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-2">Payment History</h3>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  {detailData.payments.map((p) => (
                    <div key={p.id} className="px-3 py-2 flex items-center justify-between">
                      <span>
                        {formatDateIN(p.paidAt)} · {p.paymentMethod}
                        {p.referenceNumber ? ` · Ref ${p.referenceNumber}` : ''}
                      </span>
                      <span className="font-mono font-semibold text-emerald-700">
                        {formatINR(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Record Balance Payment Modal */}
      <Modal
        open={paymentModalInvoice !== null}
        title="Record Invoice Payment"
        subtitle={
          paymentModalInvoice
            ? `${paymentModalInvoice.invoiceNumber} · Remaining balance: ${formatINR(paymentModalInvoice.balanceDue)}`
            : undefined
        }
        onClose={() => setPaymentModalInvoice(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              max={paymentModalInvoice ? Number(paymentModalInvoice.balanceDue) : undefined}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as 'CASH' | 'UPI' | 'CARD')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              UPI / Card Reference (optional)
            </label>
            <input
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder="e.g. UTR 43291049201"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPaymentModalInvoice(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={paySaving}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              {paySaving ? 'Recording...' : 'Save Payment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete invoice?"
        message={`Permanently delete invoice ${deleteTarget?.invoiceNumber} and its payment entries?`}
        confirmLabel="Delete Invoice"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
