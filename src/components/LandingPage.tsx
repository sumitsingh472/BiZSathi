import React, { useState } from 'react';
import { ArrowRight, Calendar, Check, IndianRupee, Receipt, Users } from 'lucide-react';
import type { AppRoute } from '../types/bizsaathi.ts';

const HERO_IMG = '/src/assets/images/hero_bizsaathi_studio_1796995410825.jpg';
const CAFE_IMG = '/src/assets/images/bizsaathi_cafe_retail_1796995410589.jpg';
const REPAIR_IMG = '/src/assets/images/bizsaathi_service_workshop_1796995411104.jpg';

function SafeEditorialImage({
  src,
  alt,
  fallbackTitle,
  className = '',
}: {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-8 ${className}`}
      >
        <span className="text-sm font-medium text-slate-700">{fallbackTitle}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function LandingPage({
  onNavigate,
  isAuthenticated,
}: {
  onNavigate: (route: AppRoute) => void;
  isAuthenticated: boolean;
}) {
  const primaryAction = () => onNavigate(isAuthenticated ? 'dashboard' : 'register');

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            BizSaathi
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#industries" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Industries
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#pricing" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Workspace' : 'Sign In'}
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={primaryAction}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Start Free Workspace'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-indigo-700 mb-4">
              Built for Indian small businesses · INR Billing · IST Scheduling
            </p>
            <h1
              className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] max-w-xl"
              style={{ textWrap: 'balance' }}
            >
              Manage Your Business. Grow Your Future.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              Run customer records, staff appointment slots, services, retail inventory, UPI and card
              invoicing, daily expenses, and real-time profit analytics from one unified workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={primaryAction}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                {isAuthenticated ? 'Go to Dashboard' : 'Create Business Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Sign In to Existing Account
                </button>
              )}
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
              <span>Multi-tenant isolated PostgreSQL data</span>
              <span aria-hidden="true">·</span>
              <span>Downloadable PDF Invoices</span>
              <span aria-hidden="true">·</span>
              <span>Role-based Admin & Staff permissions</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              <SafeEditorialImage
                src={HERO_IMG}
                alt="Indian boutique salon owner managing appointments and billing on a reception tablet"
                fallbackTitle="BizSaathi Studio Reception Desk"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width Operational Metrics Strip */}
        <div className="mt-14 pt-10 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">15 Modules</p>
            <p className="mt-1 text-sm text-slate-500">End-to-end daily operations in one login</p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">0 Conflicts</p>
            <p className="mt-1 text-sm text-slate-500">Server-checked staff slot overlap prevention</p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">Cash · UPI · Card</p>
            <p className="mt-1 text-sm text-slate-500">Split partial settlements & instant PDF bills</p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">IST & ₹ INR</p>
            <p className="mt-1 text-sm text-slate-500">Designed for Asia/Kolkata & Hindi readiness</p>
          </div>
        </div>
      </section>

      {/* Capabilities Section — Asymmetric Editorial Bento */}
      <section id="capabilities" className="bg-[#F8FAFC] border-y border-slate-200 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-indigo-700">Core Capabilities</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Every register, calendar, and ledger connected to one live database.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">01. Billing, Payments & PDF Invoices</p>
                <h3 className="mt-2 text-2xl font-semibold text-slate-900">
                  Combine services and retail products into one accurate INR invoice
                </h3>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                  Select any customer, attach salon services or physical SKU items, apply flat or
                  percentage discounts, include optional configured tax rates, deduct product stock
                  automatically, record partial or full Cash/UPI/Card payments, and download a clean
                  PDF receipt immediately.
                </p>
              </div>
              <div className="mt-8 pt-6 border-t border-slate-100 grid grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">Unique Seq.</span>
                  <p className="text-xs text-slate-500 mt-0.5">Custom business prefix</p>
                </div>
                <div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">Auto Stock</span>
                  <p className="text-xs text-slate-500 mt-0.5">Inventory deducted on bill</p>
                </div>
                <div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">PDF Export</span>
                  <p className="text-xs text-slate-500 mt-0.5">Client-ready A4 invoice</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">02. Staff Slot Scheduling</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900">
                  Daily & monthly calendar with zero double-bookings
                </h3>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                  Assign bookings to specific team members and let BizSaathi inspect existing time
                  windows on the server before confirming. Track Pending, Confirmed, Completed, and
                  Cancelled visits cleanly.
                </p>
              </div>
              <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Live open-slot availability picker</span>
                <span className="font-mono text-indigo-700 font-medium">Asia/Kolkata</span>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-8">
              <p className="text-xs font-medium text-slate-500">03. Customer Profiles & History</p>
              <h3 className="mt-2 text-xl font-semibold text-slate-900">
                Complete visit and purchase ledger per customer
              </h3>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                Validate 10-digit Indian mobile numbers on entry, inspect every past appointment and
                invoice for any walk-in or repeat client, and track pending balances at a glance.
              </p>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-8">
              <p className="text-xs font-medium text-slate-500">04. Expenses, Profit & Role Access</p>
              <h3 className="mt-2 text-xl font-semibold text-slate-900">
                Know your estimated net profit every evening — without sharing admin settings
              </h3>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                Log rent, electricity, consumables, salaries, and marketing costs by payment method.
                Grant front-desk staff permission to manage bookings and invoices while reserving
                business settings, staff management, and financial reports strictly for Admins.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Industries Section with Grounded Imagery */}
      <section id="industries" className="py-16 lg:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-indigo-700">Built for Local Indian Enterprises</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Tailored for service counters, studios, workshops, and neighborhood retail.
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 overflow-hidden bg-white flex flex-col">
            <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
              <SafeEditorialImage
                src={CAFE_IMG}
                alt="Modern Indian specialty cafe and neighborhood retail counter"
                fallbackTitle="Cafes & Small Retail Counters"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1">
              <p className="text-xs text-slate-500">Salons · Cafes · Boutiques · Small Retail</p>
              <h3 className="mt-1.5 text-lg font-semibold text-slate-900">
                Fast counter billing with low-stock inventory alerts
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Keep retail products alongside menu services, spot SKUs dropping below reorder
                thresholds, and settle UPI or card receipts in seconds.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 overflow-hidden bg-white flex flex-col">
            <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
              <SafeEditorialImage
                src={REPAIR_IMG}
                alt="Clean modern Indian electronics and gadget repair service workshop"
                fallbackTitle="Repair Shops & Coaching Centres"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1">
              <p className="text-xs text-slate-500">Repair Shops · Coaching Centres · Local Services</p>
              <h3 className="mt-1.5 text-lg font-semibold text-slate-900">
                Assign technicians, track job status, and collect partial balances
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Take an advance UPI deposit when a job or coaching batch begins, track remaining
                balance due, and close the invoice on delivery.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section id="workflow" className="bg-[#F8FAFC] border-y border-slate-200 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            How teams run a full workday in BizSaathi
          </h2>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-4 gap-8">
            {[
              {
                icon: Users,
                step: '01. Register Client',
                body: 'Add customer mobile and preferences with automatic duplicate-safe client IDs.',
              },
              {
                icon: Calendar,
                step: '02. Book Staff Slot',
                body: 'Pick an open time slot for your stylist, technician, or tutor without overlaps.',
              },
              {
                icon: Receipt,
                step: '03. Bill & Collect',
                body: 'Generate an INR invoice for services plus retail items and download the PDF.',
              },
              {
                icon: IndianRupee,
                step: '04. Review Profit',
                body: 'Compare daily, weekly, and monthly revenue against recorded shop expenses.',
              },
            ].map((item) => (
              <div key={item.step} className="space-y-3">
                <div className="h-9 w-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-indigo-700">
                  <item.icon className="h-4 w-4" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">{item.step}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Transparent Pricing */}
      <section id="pricing" className="py-16 lg:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-indigo-700">Simple Pricing</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Transparent INR plans built for growing Indian outlets.
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl">
          <div className="rounded-xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">For single-outlet owners</p>
              <h3 className="mt-1 text-xl font-bold text-slate-900">Starter</h3>
              <p className="mt-4 text-3xl font-bold font-mono tabular-nums text-slate-900">
                ₹0 <span className="text-sm font-sans font-normal text-slate-500">/ month</span>
              </p>
              <ul className="mt-6 space-y-3 text-sm text-slate-600">
                {[
                  'Full Customer CRM & Visit History',
                  'Appointment Calendar with Overlap Protection',
                  'Services, Products & Low Stock Alerts',
                  'Unlimited INR Invoices & PDF Downloads',
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-indigo-700 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={primaryAction}
              className="mt-8 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Launch Free Workspace
            </button>
          </div>

          <div className="rounded-xl border border-indigo-200 bg-slate-50/70 p-8 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-indigo-700">For scaling teams & multi-staff shops</p>
              <h3 className="mt-1 text-xl font-bold text-slate-900">Growth</h3>
              <p className="mt-4 text-3xl font-bold font-mono tabular-nums text-slate-900">
                ₹999 <span className="text-sm font-sans font-normal text-slate-500">/ month</span>
              </p>
              <ul className="mt-6 space-y-3 text-sm text-slate-600">
                {[
                  'Everything in Starter plus unlimited staff logins',
                  'Granular Admin & Staff module permission matrix',
                  'Expense ledger & Estimated Net Profit analytics',
                  'Configurable Tax Rate & validated GSTIN support',
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-indigo-700 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={primaryAction}
              className="mt-8 w-full rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 transition-colors cursor-pointer"
            >
              Get Started Now
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-slate-500">
          <div>
            <span className="font-semibold text-slate-900">BizSaathi</span>
            <span className="mx-2">·</span>
            <span>Manage Your Business. Grow Your Future.</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Create Account
            </button>
            <span>India (INR · IST)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
