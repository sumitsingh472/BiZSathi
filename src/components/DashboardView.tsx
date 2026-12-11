import React, { useCallback, useEffect, useState } from 'react';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  AlertTriangle,
  CalendarPlus,
  Database,
  FilePlus2,
  RefreshCw,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatBookingStatus,
  formatDateIN,
  formatINR,
  formatPaymentStatus,
  formatTime12h,
} from '../lib/format.ts';
import { t } from '../lib/i18n.ts';
import type { AppRoute, DashboardData } from '../types/bizsaathi.ts';
import { StatusText } from './ui/SharedUI.tsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export function DashboardView({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const { language, membership } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest<DashboardData>('/api/dashboard');
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSeedSample = async () => {
    setSeeding(true);
    try {
      const res = await apiRequest<{ seeded: boolean; summary: string }>('/api/dev/seed', {
        method: 'POST',
      });
      onToast('success', res.summary);
      await loadDashboard();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not load sample data.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="h-28 rounded-xl border border-slate-200 bg-white p-5 animate-pulse">
              <div className="h-3 w-24 bg-slate-100 rounded" />
              <div className="mt-4 h-7 w-32 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
        <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6">
        <p className="text-sm text-red-700">{error || 'Unable to load dashboard.'}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-4 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800"
        >
          Retry
        </button>
      </div>
    );
  }

  const isWorkspaceEmpty =
    data.kpis.totalCustomers === 0 &&
    data.recentTransactions.length === 0 &&
    data.upcomingAppointments.length === 0;

  const chartData = {
    labels: data.revenueChart.map((m) => m.label),
    datasets: [
      {
        label: 'Collected Revenue (₹)',
        data: data.revenueChart.map((m) => m.revenue),
        backgroundColor: '#4338CA',
        borderRadius: 6,
      },
      {
        label: 'Recorded Expenses (₹)',
        data: data.revenueChart.map((m) => m.expenses),
        backgroundColor: '#CBD5E1',
        borderRadius: 6,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
        align: 'end' as const,
        labels: { boxWidth: 10, font: { family: 'DM Sans', size: 12 } },
      },
    },
    scales: {
      x: { grid: { display: false } },
      y: {
        beginAtZero: true,
        grid: { color: '#F1F5F9' },
        ticks: {
          callback: (val: string | number) => `₹${Number(val).toLocaleString('en-IN')}`,
        },
      },
    },
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t(language, 'dashboard.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t(language, 'dashboard.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4" />
            New Invoice
          </button>
          <button
            type="button"
            onClick={() => onNavigate('appointments')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <CalendarPlus className="h-4 w-4" />
            Book Slot
          </button>
          <button
            type="button"
            onClick={() => onNavigate('customers')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Add Customer
          </button>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Wallet className="h-4 w-4" />
            Log Expense
          </button>
          <button
            type="button"
            onClick={loadDashboard}
            aria-label="Refresh dashboard"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Opt-in Sample Data Banner ONLY when workspace is genuinely empty */}
      {isWorkspaceEmpty && membership?.role === 'ADMIN' && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Your workspace has no records yet</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Start adding your own customers and invoices, or load realistic Indian salon sample
              data into PostgreSQL to explore charts and PDF invoices immediately.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedSample}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            <Database className="h-4 w-4" />
            {seeding ? 'Loading Sample Data...' : 'Load Sample Business Data'}
          </button>
        </div>
      )}

      {/* 7 Real-Time KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'kpi.totalRevenue')}</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.kpis.totalRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            This month: <span className="font-mono text-slate-700">{formatINR(data.monthlyComparison.thisMonthRevenue)}</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'kpi.todayRevenue')}</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.kpis.todayRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Collected today (IST)</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'kpi.totalCustomers')}</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {data.kpis.totalCustomers}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Registered in workspace</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'kpi.todayAppointments')}</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {data.kpis.todayAppointmentsCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Active scheduled today</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'kpi.pendingPayments')}</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {formatINR(data.kpis.pendingPayments)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Unpaid & partial invoice balances</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'kpi.monthlyExpenses')}</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.kpis.monthlyExpenses)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Last month: <span className="font-mono">{formatINR(data.monthlyComparison.lastMonthExpenses)}</span>
          </p>
        </div>

        <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{t(language, 'kpi.netProfit')}</p>
              <p
                className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
                  data.kpis.netProfitEstimate >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {formatINR(data.kpis.netProfitEstimate)}
              </p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>Collected: <span className="font-mono text-slate-800">{formatINR(data.kpis.totalRevenue)}</span></div>
              <div className="mt-0.5">Expenses: <span className="font-mono text-slate-800">{formatINR(data.kpis.totalExpenses)}</span></div>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">{data.kpis.profitFormulaNote}</p>
        </div>
      </div>

      {/* Revenue Chart + Monthly Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">6-Month Revenue vs Expenses</h2>
              <p className="text-xs text-slate-500">Aggregated directly from invoices and expenses</p>
            </div>
          </div>
          <div className="h-64">
            <Bar data={chartData} options={chartOptions} />
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Monthly Comparison</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {data.monthlyComparison.currentMonth} vs {data.monthlyComparison.previousMonth}
            </p>

            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-sm text-slate-600">Current Month Revenue</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatINR(data.monthlyComparison.thisMonthRevenue)}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-sm text-slate-600">Previous Month Revenue</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {formatINR(data.monthlyComparison.lastMonthRevenue)}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-sm text-slate-600">Month-over-Month Change</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    data.monthlyComparison.revenueGrowthPct >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {data.monthlyComparison.revenueGrowthPct >= 0 ? '+' : ''}
                  {data.monthlyComparison.revenueGrowthPct}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Current Month Net</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatINR(data.kpis.monthlyNetProfit)}
                </span>
              </div>
            </div>
          </div>

          {data.lowStockProducts.length > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Low Stock Alerts ({data.lowStockProducts.length})
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('products')}
                  className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
                >
                  Manage Stock
                </button>
              </div>
              <ul className="mt-2 space-y-1.5">
                {data.lowStockProducts.slice(0, 3).map((p) => (
                  <li key={p.id} className="flex items-center justify-between text-xs text-slate-600">
                    <span className="truncate pr-2">{p.name}</span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700 shrink-0">
                      {p.stockQuantity} left
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Recent Transactions, Upcoming Appointments, Recent Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Transactions */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => onNavigate('billing')}
              className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          {data.recentTransactions.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No invoices created yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentTransactions.map((tx) => (
                <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{tx.customerName}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      {tx.invoiceNumber} · {formatDateIN(tx.issueDate)} · {tx.paymentMethod}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                      {formatINR(tx.totalAmount)}
                    </p>
                    <StatusText
                      status={tx.paymentStatus}
                      label={formatPaymentStatus(tx.paymentStatus)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Appointments */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Upcoming Appointments</h2>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
            >
              Calendar
            </button>
          </div>
          {data.upcomingAppointments.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No upcoming appointments scheduled.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.upcomingAppointments.map((apt) => (
                <div key={apt.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{apt.customerName}</p>
                    <p className="text-xs text-slate-500 truncate">{apt.serviceName}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono tabular-nums text-slate-800">
                      {formatDateIN(apt.appointmentDate)} · {formatTime12h(apt.startTime)}
                    </p>
                    <StatusText status={apt.status} label={formatBookingStatus(apt.status)} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Customers */}
        <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Customers</h2>
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
            >
              Directory
            </button>
          </div>
          {data.recentCustomers.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No customers registered yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentCustomers.map((c) => (
                <div key={c.id} className="px-5 py-3">
                  <p className="text-sm font-medium text-slate-900 truncate">{c.fullName}</p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    +91 {c.mobile} · {formatDateIN(c.registeredAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
