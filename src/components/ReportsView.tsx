import React, { useCallback, useEffect, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { apiRequest } from '../lib/api.ts';
import { formatINR, getTodayISTString } from '../lib/format.ts';
import type { ReportsData } from '../types/bizsaathi.ts';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Tooltip,
  Legend,
);

function getDaysAgoIST(days: number): string {
  const d = new Date(Date.now() - days * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function ReportsView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const [fromDate, setFromDate] = useState(getDaysAgoIST(180));
  const [toDate, setToDate] = useState(getTodayISTString());
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<ReportsData>(
        `/api/reports?from=${fromDate}&to=${toDate}`,
      );
      setData(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, onToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
          <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
        </div>
      </div>
    );
  }

  const revExpProfitData = {
    labels: data.monthlySeries.map((m) => m.label),
    datasets: [
      {
        label: 'Revenue (₹)',
        data: data.monthlySeries.map((m) => m.revenue),
        backgroundColor: '#4338CA',
        borderRadius: 5,
      },
      {
        label: 'Expenses (₹)',
        data: data.monthlySeries.map((m) => m.expenses),
        backgroundColor: '#CBD5E1',
        borderRadius: 5,
      },
      {
        label: 'Estimated Profit (₹)',
        data: data.monthlySeries.map((m) => m.profit),
        backgroundColor: '#059669',
        borderRadius: 5,
      },
    ],
  };

  const customerGrowthData = {
    labels: data.monthlySeries.map((m) => m.label),
    datasets: [
      {
        label: 'New Customers',
        data: data.monthlySeries.map((m) => m.newCustomers),
        borderColor: '#4338CA',
        backgroundColor: 'rgba(67, 56, 202, 0.12)',
        tension: 0.3,
        fill: true,
      },
    ],
  };

  const paymentStatusData = {
    labels: ['Paid', 'Partially Paid', 'Unpaid'],
    datasets: [
      {
        data: [
          data.paymentStatus.PAID.count,
          data.paymentStatus.PARTIALLY_PAID.count,
          data.paymentStatus.UNPAID.count,
        ],
        backgroundColor: ['#059669', '#D97706', '#DC2626'],
        borderWidth: 0,
      },
    ],
  };

  const bestServicesData = {
    labels: data.bestSellingServices.map((s) => s.name),
    datasets: [
      {
        label: 'Service Revenue (₹)',
        data: data.bestSellingServices.map((s) => s.revenue),
        backgroundColor: '#4F46E5',
        borderRadius: 5,
      },
    ],
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reports & Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live database performance across revenue periods, top services, customer growth, and collections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
          />
          <button
            type="button"
            onClick={() => {
              setFromDate(getDaysAgoIST(30));
              setToDate(getTodayISTString());
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            30D
          </button>
          <button
            type="button"
            onClick={() => {
              setFromDate(getDaysAgoIST(180));
              setToDate(getTodayISTString());
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            6M
          </button>
        </div>
      </div>

      {/* Period Revenue Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Daily Revenue (Today)</p>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.summary.dailyRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Weekly Revenue (7 Days)</p>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.summary.weeklyRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Revenue</p>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.summary.monthlyRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Yearly Revenue</p>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.summary.yearlyRevenue)}
          </p>
        </div>
      </div>

      {/* Profit & Methods Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Selected Period Revenue</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.summary.rangeRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            UPI: <span className="font-mono">{formatINR(data.paymentMethods.UPI)}</span> · Cash:{' '}
            <span className="font-mono">{formatINR(data.paymentMethods.CASH)}</span> · Card:{' '}
            <span className="font-mono">{formatINR(data.paymentMethods.CARD)}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Selected Period Expenses</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(data.summary.totalExpenses)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {data.expenseCategories.length} expense categories
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Estimated Profit</p>
          <p
            className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
              data.summary.estimatedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatINR(data.summary.estimatedProfit)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">{data.summary.profitFormula}</p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Monthly Revenue, Expenses & Profit</h2>
          <div className="mt-4 h-64">
            <Bar
              data={revExpProfitData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  x: { grid: { display: false } },
                  y: {
                    grid: { color: '#F1F5F9' },
                    ticks: {
                      callback: (v) => `₹${Number(v).toLocaleString('en-IN')}`,
                    },
                  },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Invoice Payment Status</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {data.summary.totalInvoices} invoices in selected range
          </p>
          <div className="mt-4 h-52 flex items-center justify-center">
            {data.summary.totalInvoices === 0 ? (
              <p className="text-sm text-slate-500">No invoices in this date range.</p>
            ) : (
              <Doughnut
                data={paymentStatusData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: '62%',
                  plugins: { legend: { position: 'bottom' } },
                }}
              />
            )}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Best-Selling Services</h2>
          <div className="mt-4 h-64">
            {data.bestSellingServices.length === 0 ? (
              <p className="text-sm text-slate-500 pt-10 text-center">
                No service invoices recorded in this range yet.
              </p>
            ) : (
              <Bar
                data={bestServicesData}
                options={{
                  indexAxis: 'y',
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: {
                      grid: { color: '#F1F5F9' },
                      ticks: { callback: (v) => `₹${Number(v).toLocaleString('en-IN')}` },
                    },
                    y: { grid: { display: false } },
                  },
                }}
              />
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Customer Growth</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Total customers: <span className="font-mono font-semibold">{data.summary.totalCustomers}</span>
          </p>
          <div className="mt-4 h-64">
            <Line
              data={customerGrowthData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  x: { grid: { display: false } },
                  y: { beginAtZero: true, ticks: { stepSize: 1 } },
                },
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
