# BizSaathi — Small Business Management SaaS

**Tagline:** Manage Your Business. Grow Your Future.  
**Target Market:** Indian small businesses (Salons & Barber Shops, Repair Shops, Cafes & Restaurants, Coaching Centres, Local Service Providers, Small Retail)  
**Currency & Timezone:** INR (`₹`) · `Asia/Kolkata` (IST) · English with Hindi (`हिं`) i18n architecture

---

## 1. Architecture & Stack Note

This AI Studio workspace runs a full-stack **Node.js + TypeScript** runtime backed by **Cloud SQL for PostgreSQL** and **Firebase Authentication** (in place of Java/Spring Boot & MySQL, which are not installed in this container):

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Chart.js (`react-chartjs-2`), jsPDF + jspdf-autotable |
| Backend API | Node.js, Express 4, TypeScript (`tsx`), Zod validation, BCrypt (`bcryptjs`), scoped CORS |
| Database & ORM | Cloud SQL for PostgreSQL 16 + Drizzle ORM (`drizzle-orm`, `drizzle-kit`, `pg`) |
| Authentication | Dual-mode server-verified Auth: Email/Password (BCrypt + PostgreSQL `sessions` Bearer tokens) & Google Sign-In (`firebase` + `firebase-admin` `verifyIdToken`) |
| Automated Tests | Vitest + Supertest (Unit + End-to-End PostgreSQL Integration Suite) |

---

## 2. Implemented Features (15 Complete Views)

1. **Landing Page** — Editorial showcase tailored for Indian small businesses with transparent INR plans.
2. **Login Page** — Email/Password sign-in and Google Sign-In popup.
3. **Registration Page** — Creates owner account, isolated business workspace, ADMIN membership, and optional sample salon dataset.
4. **Forgot / Reset Password Page** — 2-step SHA-256 token reset flow with 30-minute expiry.
5. **Business Dashboard** — Real-time PostgreSQL KPIs (Total Revenue, Today's Revenue, Total Customers, Today's Appointments, Pending Payments, Monthly Expenses, Net Profit Estimate with formula), Chart.js 6-month comparison, recent transactions, upcoming appointments, low-stock alerts, and quick actions.
6. **Customer Management** — Full CRUD, Indian 10-digit mobile validation, search & status filter, confirmation dialog, and Customer History drawer (past appointments + invoices + spend).
7. **Appointment Management** — List, Daily Schedule, and Monthly Calendar views, live staff slot availability grid (`GET /api/appointments/slots`), and server-enforced overlap prevention (`409 STAFF_SLOT_OVERLAP`).
8. **Services Management** — Full CRUD, categories, INR pricing, duration, and Active/Inactive status.
9. **Product Management** — Full CRUD, unique business SKU tracking, Purchase vs Selling prices, stock counts, automatic stock deduction on billing, and Low Stock alert filter.
10. **Billing & Invoices** — Multi-item service & product billing, flat or percentage discount, optional configurable tax rate, Cash/UPI/Card payment recording, Paid / Partially Paid / Unpaid lifecycle, payment history, and client-ready **Downloadable PDF Invoices**.
11. **Expenses Management** — Full CRUD, date range & category filters, monthly summary, and Estimated Net Profit calculation (`Collected Revenue − Recorded Expenses`).
12. **Reports & Analytics** — Date-filtered Daily, Weekly, Monthly, and Yearly revenue, Total Expenses, Estimated Profit, plus 4 Chart.js charts (Revenue/Expenses/Profit, Payment Status, Best-Selling Services, Customer Growth).
13. **Staff Management (ADMIN)** — Create/edit/deactivate/remove team accounts with granular server-enforced per-module permissions.
14. **Business Settings (ADMIN)** — Business details, invoice prefix, optional tax toggle/rate/label, and validated 15-character GSTIN field.
15. **User Profile** — Edit personal profile, switch English / Hindi (`EN / हिं`) navigation, and change password.

---

## 3. Normalized Relational Schema (`src/db/schema.ts`)

All 12 PostgreSQL tables enforce foreign keys, unique constraints, indexes, timestamps, and strict `business_id` tenant scoping:

- `users`
- `sessions`
- `businesses`
- `business_members`
- `customers`
- `services`
- `products`
- `appointments`
- `invoices`
- `invoice_items`
- `payments`
- `expenses`

---

## 4. Environment Configuration

Copy `.env.example` and configure the structured PostgreSQL variables (injected automatically in AI Studio Cloud SQL):

```env
APP_URL="http://localhost:3000"
SQL_HOST="/app/cloudsql/<project>:<region>:<instance>"
SQL_USER="<app_user>"
SQL_PASSWORD="<app_password>"
SQL_DB_NAME="cloud_sql_development_database"
SQL_ADMIN_USER="<admin_user>"
SQL_ADMIN_PASSWORD="<admin_password>"
```

Never commit real secrets or passwords.

---

## 5. Commands

```bash
# Install dependencies
npm install

# Start full-stack server (Express API + Vite frontend on port 3000)
npm run dev

# Run TypeScript check
npm run lint

# Run unit + PostgreSQL API integration tests
npm test

# Production build & start
npm run build
npm start
```

---

## 6. REST API Summary

All protected endpoints require `Authorization: Bearer <token>` and enforce `business_id` isolation plus role/permission checks on the server.

| Module | Endpoints |
| --- | --- |
| Auth & Profile | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/me`, `PUT /api/auth/profile`, `PUT /api/auth/change-password` |
| Dashboard | `GET /api/dashboard` |
| Customers | `GET /api/customers`, `GET /api/customers/:id`, `POST /api/customers`, `PUT /api/customers/:id`, `DELETE /api/customers/:id` |
| Services | `GET /api/services`, `POST /api/services`, `PUT /api/services/:id`, `DELETE /api/services/:id` |
| Products | `GET /api/products`, `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id` |
| Appointments | `GET /api/appointments`, `GET /api/appointments/slots`, `POST /api/appointments`, `PUT /api/appointments/:id`, `PATCH /api/appointments/:id/status` |
| Billing & Payments | `GET /api/invoices`, `GET /api/invoices/:id`, `POST /api/invoices`, `POST /api/invoices/:id/payments`, `DELETE /api/invoices/:id` |
| Expenses | `GET /api/expenses`, `POST /api/expenses`, `PUT /api/expenses/:id`, `DELETE /api/expenses/:id` |
| Reports | `GET /api/reports?from=YYYY-MM-DD&to=YYYY-MM-DD` |
| Staff & Settings (Admin) | `GET/POST/PUT/DELETE /api/staff`, `GET/PUT /api/business/settings`, `POST /api/dev/seed` |

---

## 7. Security Safeguards

- BCrypt password hashing (`bcryptjs`, 10 salt rounds); hashes are never serialized in API responses.
- Bearer session tokens stored hashed (SHA-256) in PostgreSQL and kept in client JS memory (never `localStorage`).
- Firebase ID tokens cryptographically verified via `firebase-admin` `verifyIdToken()`.
- Strict server-side `business_id` filtering and cross-entity ownership checks prevent cross-tenant access.
- Server-side `requireAdmin` and `requirePermission` middleware enforce RBAC independently of UI visibility.
- All database access uses parameterized Drizzle ORM queries and Zod request validation.
