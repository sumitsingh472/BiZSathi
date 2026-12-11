import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, CheckCircle2, Clock, List, Pencil, Plus, Search, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  formatBookingStatus,
  formatDateIN,
  formatINR,
  formatTime12h,
  getTodayISTString,
} from '../lib/format.ts';
import type {
  AppointmentRecord,
  CustomerRecord,
  ServiceRecord,
  StaffMemberRecord,
} from '../types/bizsaathi.ts';
import { ConfirmDialog, EmptyState, Modal, StatusText, TableSkeleton } from './ui/SharedUI.tsx';

interface SlotOption {
  startTime: string;
  endTime: string;
  available: boolean;
}

export function AppointmentsView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [staff, setStaff] = useState<StaffMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'list' | 'daily' | 'monthly'>('list');
  const [selectedDate, setSelectedDate] = useState(getTodayISTString());
  const [selectedMonth, setSelectedMonth] = useState(getTodayISTString().slice(0, 7));
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AppointmentRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [availableSlots, setAvailableSlots] = useState<SlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const [form, setForm] = useState({
    customerId: '',
    serviceId: '',
    staffMemberId: '',
    appointmentDate: getTodayISTString(),
    startTime: '10:00',
    endTime: '10:45',
    price: '',
    status: 'CONFIRMED' as 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED',
    notes: '',
  });

  const [cancelTarget, setCancelTarget] = useState<AppointmentRecord | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadLookups = useCallback(async () => {
    try {
      const [custRes, svcRes, staffRes] = await Promise.all([
        apiRequest<{ data: CustomerRecord[] }>('/api/customers?limit=100'),
        apiRequest<{ data: ServiceRecord[] }>('/api/services?status=ACTIVE'),
        apiRequest<{ data: StaffMemberRecord[] }>('/api/staff'),
      ]);
      setCustomers(custRes.data);
      setServices(svcRes.data);
      setStaff(staffRes.data.filter((s) => s.isActive));
    } catch {
      // Handled silently if user lacks secondary permission
    }
  }, []);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (viewMode === 'daily') params.set('date', selectedDate);
      if (viewMode === 'monthly') params.set('month', selectedMonth);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<{ data: AppointmentRecord[] }>(
        `/api/appointments?${params.toString()}`,
      );
      setAppointments(res.data);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load appointments.');
    } finally {
      setLoading(false);
    }
  }, [viewMode, selectedDate, selectedMonth, statusFilter, search, onToast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    const t = setTimeout(loadAppointments, 150);
    return () => clearTimeout(t);
  }, [loadAppointments]);

  // Fetch available slots whenever date/staff/service changes inside modal
  useEffect(() => {
    if (!modalOpen || !form.appointmentDate || !form.staffMemberId) {
      setAvailableSlots([]);
      return;
    }
    const chosenService = services.find((s) => String(s.id) === form.serviceId);
    const dur = chosenService?.durationMinutes ?? 30;
    let active = true;
    setSlotsLoading(true);
    apiRequest<{ slots: SlotOption[] }>(
      `/api/appointments/slots?date=${form.appointmentDate}&staffMemberId=${form.staffMemberId}&durationMinutes=${dur}`,
    )
      .then((res) => {
        if (active) setAvailableSlots(res.slots);
      })
      .catch(() => {
        if (active) setAvailableSlots([]);
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, form.appointmentDate, form.staffMemberId, form.serviceId, services]);

  const openCreate = (presetDate?: string) => {
    setEditing(null);
    const firstSvc = services[0];
    const firstStaff = staff[0];
    setForm({
      customerId: customers[0] ? String(customers[0].id) : '',
      serviceId: firstSvc ? String(firstSvc.id) : '',
      staffMemberId: firstStaff ? String(firstStaff.id) : '',
      appointmentDate: presetDate || selectedDate || getTodayISTString(),
      startTime: '10:00',
      endTime: firstSvc ? computeEndTime('10:00', firstSvc.durationMinutes) : '10:30',
      price: firstSvc ? String(Number(firstSvc.price)) : '',
      status: 'CONFIRMED',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (apt: AppointmentRecord) => {
    setEditing(apt);
    setForm({
      customerId: String(apt.customerId),
      serviceId: String(apt.serviceId),
      staffMemberId: apt.staffMemberId ? String(apt.staffMemberId) : '',
      appointmentDate: apt.appointmentDate,
      startTime: apt.startTime,
      endTime: apt.endTime,
      price: String(Number(apt.price)),
      status: apt.status,
      notes: apt.notes || '',
    });
    setModalOpen(true);
  };

  const handleServiceChange = (newServiceId: string) => {
    const svc = services.find((s) => String(s.id) === newServiceId);
    setForm((prev) => ({
      ...prev,
      serviceId: newServiceId,
      price: svc ? String(Number(svc.price)) : prev.price,
      endTime: svc ? computeEndTime(prev.startTime, svc.durationMinutes) : prev.endTime,
    }));
  };

  const handleStartTimeChange = (newStart: string) => {
    const svc = services.find((s) => String(s.id) === form.serviceId);
    setForm((prev) => ({
      ...prev,
      startTime: newStart,
      endTime: svc ? computeEndTime(newStart, svc.durationMinutes) : prev.endTime,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        customerId: Number(form.customerId),
        serviceId: Number(form.serviceId),
        staffMemberId: form.staffMemberId ? Number(form.staffMemberId) : null,
        appointmentDate: form.appointmentDate,
        startTime: form.startTime,
        endTime: form.endTime,
        price: form.price !== '' ? Number(form.price) : undefined,
        status: form.status,
        notes: form.notes,
      };
      if (editing) {
        await apiRequest(`/api/appointments/${editing.id}`, { method: 'PUT', body: payload });
        onToast('success', 'Appointment updated.');
      } else {
        await apiRequest('/api/appointments', { method: 'POST', body: payload });
        onToast('success', 'Appointment booked successfully.');
      }
      setModalOpen(false);
      await loadAppointments();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save booking.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: number, status: 'CONFIRMED' | 'COMPLETED' | 'CANCELLED') => {
    try {
      await apiRequest(`/api/appointments/${id}/status`, { method: 'PATCH', body: { status } });
      onToast('success', `Booking marked as ${formatBookingStatus(status)}.`);
      await loadAppointments();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/appointments/${cancelTarget.id}/status`, {
        method: 'PATCH',
        body: { status: 'CANCELLED' },
      });
      onToast('success', `Booking ${cancelTarget.bookingCode} cancelled.`);
      setCancelTarget(null);
      await loadAppointments();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not cancel booking.');
    } finally {
      setCancelling(false);
    }
  };

  // Monthly calendar matrix calculation
  const monthDays = useMemo(() => {
    const [yearStr, monthStr] = selectedMonth.split('-');
    const year = Number(yearStr);
    const monthIdx = Number(monthStr) - 1;
    const firstDayOfWeek = new Date(year, monthIdx, 1).getDay();
    const totalDays = new Date(year, monthIdx + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null; items: AppointmentRecord[] }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ dateStr: null, dayNum: null, items: [] });
    }
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${yearStr}-${monthStr}-${String(d).padStart(2, '0')}`;
      cells.push({
        dateStr,
        dayNum: d,
        items: appointments.filter((a) => a.appointmentDate === dateStr),
      });
    }
    return cells;
  }, [selectedMonth, appointments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Appointments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Schedule staff bookings with automatic server-side overlap validation (IST).
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreate()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          New Booking
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            All Bookings
          </button>
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              viewMode === 'daily' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Daily Schedule
          </button>
          <button
            type="button"
            onClick={() => setViewMode('monthly')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              viewMode === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            Monthly Calendar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'daily' && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
            />
          )}
          {viewMode === 'monthly' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
            />
          )}
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, staff, service..."
              className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {/* View Content */}
      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : viewMode === 'monthly' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {monthDays.map((cell, idx) => (
              <div key={idx} className="min-h-[104px] p-2 bg-white">
                {cell.dayNum !== null && (
                  <>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-mono font-semibold text-slate-700">
                        {cell.dayNum}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCreate(cell.dateStr || undefined)}
                        className="text-[11px] text-indigo-700 hover:underline cursor-pointer"
                      >
                        + Book
                      </button>
                    </div>
                    <div className="space-y-1">
                      {cell.items.slice(0, 3).map((apt) => (
                        <button
                          key={apt.id}
                          type="button"
                          onClick={() => openEdit(apt)}
                          className={`w-full text-left rounded px-1.5 py-1 text-[11px] truncate border cursor-pointer ${
                            apt.status === 'CANCELLED'
                              ? 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                              : 'bg-indigo-50/70 border-indigo-100 text-slate-800 hover:bg-indigo-100/70'
                          }`}
                        >
                          <span className="font-mono">{apt.startTime}</span> {apt.customerName}
                        </button>
                      ))}
                      {cell.items.length > 3 && (
                        <p className="text-[11px] text-slate-500 pl-1">
                          +{cell.items.length - 3} more
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : appointments.length === 0 ? (
        <EmptyState
          title="No appointments found"
          description="Create a booking to schedule a customer with an available staff member."
          actionLabel="Create Booking"
          onAction={() => openCreate()}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Booking</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Service & Staff</th>
                <th className="py-3 px-4">Date & Time (IST)</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {appointments.map((apt) => (
                <tr key={apt.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{apt.bookingCode}</td>
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-slate-900">{apt.customerName}</p>
                    <p className="text-xs font-mono text-slate-500">+91 {apt.customerMobile}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="text-slate-900">{apt.serviceName}</p>
                    <p className="text-xs text-slate-500">Staff: {apt.staffName}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                    <div>{formatDateIN(apt.appointmentDate)}</div>
                    <div className="text-slate-500">
                      {formatTime12h(apt.startTime)} – {formatTime12h(apt.endTime)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                    {formatINR(apt.price)}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusText status={apt.status} label={formatBookingStatus(apt.status)} />
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {apt.status !== 'COMPLETED' && apt.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(apt.id, 'COMPLETED')}
                          title="Mark Completed"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(apt)}
                        title="Edit Booking"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {apt.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(apt)}
                          title="Cancel Booking"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Booking Modal with Real-Time Staff Slot Picker */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Appointment' : 'Book Appointment'}
        subtitle="Overlapping bookings for the same staff member are blocked automatically."
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-xl"
      >
        {customers.length === 0 || services.length === 0 ? (
          <p className="text-sm text-slate-600">
            Please create at least one customer and one active service before booking an appointment.
          </p>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
                <select
                  required
                  value={form.customerId}
                  onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.mobile})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Service *</label>
                <select
                  required
                  value={form.serviceId}
                  onChange={(e) => handleServiceChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select service</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.durationMinutes}m · ₹{Number(s.price)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Staff Member</label>
                <select
                  value={form.staffMemberId}
                  onChange={(e) => setForm({ ...form, staffMemberId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {staff.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.jobTitle})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date (IST) *</label>
                <input
                  type="date"
                  required
                  value={form.appointmentDate}
                  onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {/* Available Time Slots Grid */}
            {form.staffMemberId && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Staff Slot Availability ({form.appointmentDate})
                </label>
                {slotsLoading ? (
                  <p className="text-xs text-slate-500">Checking staff availability...</p>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-32 overflow-y-auto p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                    {availableSlots.map((slot) => {
                      const isSelected = form.startTime === slot.startTime;
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          disabled={!slot.available && !isSelected}
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              startTime: slot.startTime,
                              endTime: slot.endTime,
                            }))
                          }
                          className={`rounded px-2 py-1 text-xs font-mono transition-colors ${
                            isSelected
                              ? 'bg-indigo-700 text-white font-semibold'
                              : slot.available
                                ? 'bg-white border border-slate-200 text-slate-700 hover:border-indigo-400 cursor-pointer'
                                : 'bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                          }`}
                        >
                          {slot.startTime}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Time *</label>
                <input
                  type="time"
                  required
                  value={form.startTime}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Time *</label>
                <input
                  type="time"
                  required
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Price (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value as 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED',
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="PENDING">Pending</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional booking notes"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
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
                {saving ? 'Saving...' : editing ? 'Update Booking' : 'Confirm Booking'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={cancelTarget !== null}
        title="Cancel appointment?"
        message={`Cancel booking ${cancelTarget?.bookingCode} for ${cancelTarget?.customerName}? The staff time slot will immediately reopen.`}
        confirmLabel="Cancel Booking"
        busy={cancelling}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}

function computeEndTime(startHHMM: string, durationMinutes: number): string {
  if (!startHHMM.includes(':')) return startHHMM;
  const [h, m] = startHHMM.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + durationMinutes);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
