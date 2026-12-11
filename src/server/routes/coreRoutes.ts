import { Router } from 'express';
import { and, desc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  appointments,
  businessMembers,
  customers,
  expenses,
  invoices,
  payments,
  products,
  services,
  users,
} from '../../db/schema.ts';
import { requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';
import {
  DATE_YYYYMMDD_REGEX,
  doTimeSlotsOverlap,
  getOffsetDateIST,
  getTodayIST,
  isValidIndianMobile,
  minutesToTime,
  normalizeIndianMobile,
  roundCurrency,
  TIME_HHMM_REGEX,
  timeToMinutes,
} from '../utils/domain.ts';
import { AppError, asyncHandler } from '../utils/errors.ts';

export const coreRouter = Router();

function parsePositiveInt(raw: string | string[] | undefined, label = 'ID'): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(400, `Invalid ${label}.`, 'INVALID_ID');
  }
  return parsed;
}

// ==========================================
// 1. REAL-TIME BUSINESS DASHBOARD
// ==========================================
coreRouter.get(
  '/dashboard',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const today = getTodayIST();
    const currentMonthPrefix = today.slice(0, 7); // YYYY-MM

    const prevMonthDate = new Date();
    prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
    const prevMonthPrefix = getTodayIST(prevMonthDate).slice(0, 7);

    const [allInvoices, allExpenses, allCustomers, allAppointments, allProducts] = await Promise.all([
      db
        .select({
          id: invoices.id,
          invoiceNumber: invoices.invoiceNumber,
          customerId: invoices.customerId,
          issueDate: invoices.issueDate,
          totalAmount: invoices.totalAmount,
          amountPaid: invoices.amountPaid,
          balanceDue: invoices.balanceDue,
          paymentStatus: invoices.paymentStatus,
          paymentMethod: invoices.paymentMethod,
          createdAt: invoices.createdAt,
        })
        .from(invoices)
        .where(eq(invoices.businessId, businessId))
        .orderBy(desc(invoices.createdAt)),
      db
        .select({
          id: expenses.id,
          amount: expenses.amount,
          expenseDate: expenses.expenseDate,
          category: expenses.category,
        })
        .from(expenses)
        .where(eq(expenses.businessId, businessId)),
      db
        .select({
          id: customers.id,
          customerCode: customers.customerCode,
          fullName: customers.fullName,
          mobile: customers.mobile,
          email: customers.email,
          registeredAt: customers.registeredAt,
        })
        .from(customers)
        .where(eq(customers.businessId, businessId))
        .orderBy(desc(customers.registeredAt)),
      db
        .select({
          id: appointments.id,
          bookingCode: appointments.bookingCode,
          customerId: appointments.customerId,
          serviceId: appointments.serviceId,
          staffMemberId: appointments.staffMemberId,
          appointmentDate: appointments.appointmentDate,
          startTime: appointments.startTime,
          endTime: appointments.endTime,
          price: appointments.price,
          status: appointments.status,
          customerName: customers.fullName,
          customerMobile: customers.mobile,
          serviceName: services.name,
        })
        .from(appointments)
        .innerJoin(customers, eq(appointments.customerId, customers.id))
        .innerJoin(services, eq(appointments.serviceId, services.id))
        .where(eq(appointments.businessId, businessId))
        .orderBy(appointments.appointmentDate, appointments.startTime),
      db
        .select({
          id: products.id,
          name: products.name,
          sku: products.sku,
          stockQuantity: products.stockQuantity,
          lowStockThreshold: products.lowStockThreshold,
        })
        .from(products)
        .where(eq(products.businessId, businessId)),
    ]);

    const customerMap = new Map(allCustomers.map((c) => [c.id, c]));

    let totalRevenue = 0;
    let todayRevenue = 0;
    let thisMonthRevenue = 0;
    let lastMonthRevenue = 0;
    let pendingPayments = 0;

    for (const inv of allInvoices) {
      const paid = Number(inv.amountPaid);
      const due = Number(inv.balanceDue);
      totalRevenue += paid;
      pendingPayments += due;

      if (inv.issueDate === today) {
        todayRevenue += paid;
      }
      if (inv.issueDate.startsWith(currentMonthPrefix)) {
        thisMonthRevenue += paid;
      } else if (inv.issueDate.startsWith(prevMonthPrefix)) {
        lastMonthRevenue += paid;
      }
    }

    let totalExpenses = 0;
    let monthlyExpenses = 0;
    let lastMonthExpenses = 0;

    for (const exp of allExpenses) {
      const amt = Number(exp.amount);
      totalExpenses += amt;
      if (exp.expenseDate.startsWith(currentMonthPrefix)) {
        monthlyExpenses += amt;
      } else if (exp.expenseDate.startsWith(prevMonthPrefix)) {
        lastMonthExpenses += amt;
      }
    }

    const netProfitEstimate = roundCurrency(totalRevenue - totalExpenses);
    const monthlyNetProfit = roundCurrency(thisMonthRevenue - monthlyExpenses);

    const todayAppointments = allAppointments.filter(
      (a) => a.appointmentDate === today && a.status !== 'CANCELLED',
    );
    const upcomingAppointments = allAppointments
      .filter((a) => a.appointmentDate >= today && a.status !== 'CANCELLED' && a.status !== 'COMPLETED')
      .slice(0, 6);

    // 6-month revenue vs expenses series
    const monthBuckets: Array<{
      monthKey: string;
      label: string;
      revenue: number;
      expenses: number;
    }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const monthKey = getTodayIST(d).slice(0, 7);
      const label = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit' }).format(d);
      monthBuckets.push({ monthKey, label, revenue: 0, expenses: 0 });
    }
    const bucketMap = new Map(monthBuckets.map((b) => [b.monthKey, b]));
    for (const inv of allInvoices) {
      const b = bucketMap.get(inv.issueDate.slice(0, 7));
      if (b) b.revenue = roundCurrency(b.revenue + Number(inv.amountPaid));
    }
    for (const exp of allExpenses) {
      const b = bucketMap.get(exp.expenseDate.slice(0, 7));
      if (b) b.expenses = roundCurrency(b.expenses + Number(exp.amount));
    }

    const recentTransactions = allInvoices.slice(0, 6).map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerName: customerMap.get(inv.customerId)?.fullName ?? 'Walk-in Customer',
      issueDate: inv.issueDate,
      totalAmount: Number(inv.totalAmount),
      amountPaid: Number(inv.amountPaid),
      balanceDue: Number(inv.balanceDue),
      paymentStatus: inv.paymentStatus,
      paymentMethod: inv.paymentMethod,
    }));

    const lowStockProducts = allProducts.filter((p) => p.stockQuantity <= p.lowStockThreshold);

    const revenueGrowthPct =
      lastMonthRevenue > 0
        ? roundCurrency(((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100)
        : thisMonthRevenue > 0
          ? 100
          : 0;

    res.json({
      kpis: {
        totalRevenue: roundCurrency(totalRevenue),
        todayRevenue: roundCurrency(todayRevenue),
        totalCustomers: allCustomers.length,
        todayAppointmentsCount: todayAppointments.length,
        pendingPayments: roundCurrency(pendingPayments),
        monthlyExpenses: roundCurrency(monthlyExpenses),
        totalExpenses: roundCurrency(totalExpenses),
        netProfitEstimate,
        monthlyNetProfit,
        profitFormulaNote:
          'Estimated Net Profit = Recorded Collected Revenue minus Recorded Business Expenses (excludes unrecorded taxes/inventory valuation).',
      },
      monthlyComparison: {
        currentMonth: currentMonthPrefix,
        previousMonth: prevMonthPrefix,
        thisMonthRevenue: roundCurrency(thisMonthRevenue),
        lastMonthRevenue: roundCurrency(lastMonthRevenue),
        thisMonthExpenses: roundCurrency(monthlyExpenses),
        lastMonthExpenses: roundCurrency(lastMonthExpenses),
        revenueGrowthPct,
      },
      revenueChart: monthBuckets,
      recentTransactions,
      upcomingAppointments,
      recentCustomers: allCustomers.slice(0, 5),
      lowStockProducts,
    });
  }),
);

// ==========================================
// 2. CUSTOMER MANAGEMENT (CRUD + HISTORY)
// ==========================================
const customerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  mobile: z
    .string()
    .trim()
    .refine(isValidIndianMobile, 'Enter a valid 10-digit Indian mobile number (starting with 6-9)'),
  email: z
    .string()
    .trim()
    .email('Invalid email format')
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v.toLowerCase() : null)),
  address: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => v || null),
  notes: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

coreRouter.get(
  '/customers',
  requireAuth,
  requirePermission('customers'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const conditions = [eq(customers.businessId, businessId)];
    if (status === 'ACTIVE' || status === 'INACTIVE') {
      conditions.push(eq(customers.status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(customers.fullName, pattern),
          ilike(customers.mobile, pattern),
          ilike(customers.email, pattern),
          ilike(customers.customerCode, pattern),
        )!,
      );
    }

    const whereClause = and(...conditions);

    const [rows, countResult] = await Promise.all([
      db
        .select()
        .from(customers)
        .where(whereClause)
        .orderBy(desc(customers.registeredAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(customers)
        .where(whereClause),
    ]);

    res.json({
      data: rows,
      pagination: {
        page,
        limit,
        total: countResult[0]?.count ?? 0,
        totalPages: Math.ceil((countResult[0]?.count ?? 0) / limit),
      },
    });
  }),
);

coreRouter.get(
  '/customers/:id',
  requireAuth,
  requirePermission('customers'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const customerId = parsePositiveInt(req.params.id, 'customer ID');

    const [customer] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.businessId, businessId)))
      .limit(1);

    if (!customer) {
      throw new AppError(404, 'Customer not found.', 'NOT_FOUND');
    }

    const [bookingHistory, invoiceHistory] = await Promise.all([
      db
        .select({
          id: appointments.id,
          bookingCode: appointments.bookingCode,
          appointmentDate: appointments.appointmentDate,
          startTime: appointments.startTime,
          endTime: appointments.endTime,
          price: appointments.price,
          status: appointments.status,
          serviceName: services.name,
        })
        .from(appointments)
        .innerJoin(services, eq(appointments.serviceId, services.id))
        .where(and(eq(appointments.customerId, customerId), eq(appointments.businessId, businessId)))
        .orderBy(desc(appointments.appointmentDate)),
      db
        .select()
        .from(invoices)
        .where(and(eq(invoices.customerId, customerId), eq(invoices.businessId, businessId)))
        .orderBy(desc(invoices.issueDate)),
    ]);

    const totalSpent = roundCurrency(
      invoiceHistory.reduce((sum, inv) => sum + Number(inv.amountPaid), 0),
    );
    const totalDue = roundCurrency(
      invoiceHistory.reduce((sum, inv) => sum + Number(inv.balanceDue), 0),
    );

    res.json({
      customer,
      stats: {
        totalAppointments: bookingHistory.length,
        totalInvoices: invoiceHistory.length,
        totalSpent,
        totalDue,
      },
      appointments: bookingHistory,
      invoices: invoiceHistory,
    });
  }),
);

coreRouter.post(
  '/customers',
  requireAuth,
  requirePermission('customers'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const data = customerSchema.parse(req.body);
    const normalizedMobile = normalizeIndianMobile(data.mobile);

    const existingCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(customers)
      .where(eq(customers.businessId, businessId));

    const nextNum = 1001 + (existingCount[0]?.count ?? 0);
    const customerCode = `CUST-${nextNum}-${Math.floor(10 + Math.random() * 89)}`;

    const [created] = await db
      .insert(customers)
      .values({
        businessId,
        customerCode,
        fullName: data.fullName,
        mobile: normalizedMobile,
        email: data.email,
        address: data.address,
        notes: data.notes,
        status: data.status,
      })
      .returning();

    res.status(201).json({ data: created });
  }),
);

coreRouter.put(
  '/customers/:id',
  requireAuth,
  requirePermission('customers'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const customerId = parsePositiveInt(req.params.id, 'customer ID');
    const data = customerSchema.parse(req.body);
    const normalizedMobile = normalizeIndianMobile(data.mobile);

    const [updated] = await db
      .update(customers)
      .set({
        fullName: data.fullName,
        mobile: normalizedMobile,
        email: data.email,
        address: data.address,
        notes: data.notes,
        status: data.status,
        updatedAt: new Date(),
      })
      .where(and(eq(customers.id, customerId), eq(customers.businessId, businessId)))
      .returning();

    if (!updated) {
      throw new AppError(404, 'Customer not found.', 'NOT_FOUND');
    }

    res.json({ data: updated });
  }),
);

coreRouter.delete(
  '/customers/:id',
  requireAuth,
  requirePermission('customers'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const customerId = parsePositiveInt(req.params.id, 'customer ID');

    // Check if customer has invoices (protect financial history integrity)
    const linkedInvoices = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(and(eq(invoices.customerId, customerId), eq(invoices.businessId, businessId)))
      .limit(1);

    if (linkedInvoices.length > 0) {
      throw new AppError(
        409,
        'Cannot delete customer with existing invoices. Mark the customer Inactive instead.',
        'CUSTOMER_HAS_INVOICES',
      );
    }

    const [deleted] = await db
      .delete(customers)
      .where(and(eq(customers.id, customerId), eq(customers.businessId, businessId)))
      .returning({ id: customers.id });

    if (!deleted) {
      throw new AppError(404, 'Customer not found.', 'NOT_FOUND');
    }

    res.json({ success: true, id: deleted.id });
  }),
);

// ==========================================
// 3. SERVICES MANAGEMENT
// ==========================================
const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Service name is required').max(120),
  category: z.string().trim().min(1).max(60).default('General'),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
  price: z.coerce.number().min(0, 'Price must be non-negative').max(10000000),
  durationMinutes: z.coerce.number().int().min(5, 'Duration must be at least 5 minutes').max(720),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

coreRouter.get(
  '/services',
  requireAuth,
  requirePermission('services'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';

    const conditions = [eq(services.businessId, businessId)];
    if (status === 'ACTIVE' || status === 'INACTIVE') {
      conditions.push(eq(services.status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(or(ilike(services.name, pattern), ilike(services.category, pattern))!);
    }

    const rows = await db
      .select()
      .from(services)
      .where(and(...conditions))
      .orderBy(desc(services.createdAt));

    res.json({ data: rows });
  }),
);

coreRouter.post(
  '/services',
  requireAuth,
  requirePermission('services'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const data = serviceSchema.parse(req.body);

    const [created] = await db
      .insert(services)
      .values({
        businessId,
        name: data.name,
        category: data.category,
        description: data.description,
        price: roundCurrency(data.price).toFixed(2),
        durationMinutes: data.durationMinutes,
        status: data.status,
      })
      .returning();

    res.status(201).json({ data: created });
  }),
);

coreRouter.put(
  '/services/:id',
  requireAuth,
  requirePermission('services'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const serviceId = parsePositiveInt(req.params.id, 'service ID');
    const data = serviceSchema.parse(req.body);

    const [updated] = await db
      .update(services)
      .set({
        name: data.name,
        category: data.category,
        description: data.description,
        price: roundCurrency(data.price).toFixed(2),
        durationMinutes: data.durationMinutes,
        status: data.status,
        updatedAt: new Date(),
      })
      .where(and(eq(services.id, serviceId), eq(services.businessId, businessId)))
      .returning();

    if (!updated) {
      throw new AppError(404, 'Service not found.', 'NOT_FOUND');
    }

    res.json({ data: updated });
  }),
);

coreRouter.delete(
  '/services/:id',
  requireAuth,
  requirePermission('services'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const serviceId = parsePositiveInt(req.params.id, 'service ID');

    const [deleted] = await db
      .delete(services)
      .where(and(eq(services.id, serviceId), eq(services.businessId, businessId)))
      .returning({ id: services.id });

    if (!deleted) {
      throw new AppError(404, 'Service not found.', 'NOT_FOUND');
    }

    res.json({ success: true, id: deleted.id });
  }),
);

// ==========================================
// 4. PRODUCTS MANAGEMENT
// ==========================================
const productSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(140),
  sku: z.string().trim().min(2, 'SKU is required').max(50).toUpperCase(),
  category: z.string().trim().min(1).max(60).default('Retail'),
  purchasePrice: z.coerce.number().min(0, 'Purchase price must be non-negative'),
  sellingPrice: z.coerce.number().min(0, 'Selling price must be non-negative'),
  stockQuantity: z.coerce.number().int().min(0, 'Stock quantity cannot be negative'),
  lowStockThreshold: z.coerce.number().int().min(0).default(5),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

coreRouter.get(
  '/products',
  requireAuth,
  requirePermission('products'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const lowStockOnly = req.query.lowStock === 'true';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';

    const conditions = [eq(products.businessId, businessId)];
    if (status === 'ACTIVE' || status === 'INACTIVE') {
      conditions.push(eq(products.status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.sku, pattern),
          ilike(products.category, pattern),
        )!,
      );
    }

    let rows = await db
      .select()
      .from(products)
      .where(and(...conditions))
      .orderBy(desc(products.createdAt));

    if (lowStockOnly) {
      rows = rows.filter((p) => p.stockQuantity <= p.lowStockThreshold);
    }

    res.json({
      data: rows.map((p) => ({
        ...p,
        isLowStock: p.stockQuantity <= p.lowStockThreshold,
      })),
    });
  }),
);

coreRouter.post(
  '/products',
  requireAuth,
  requirePermission('products'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const data = productSchema.parse(req.body);

    const [created] = await db
      .insert(products)
      .values({
        businessId,
        name: data.name,
        sku: data.sku,
        category: data.category,
        purchasePrice: roundCurrency(data.purchasePrice).toFixed(2),
        sellingPrice: roundCurrency(data.sellingPrice).toFixed(2),
        stockQuantity: data.stockQuantity,
        lowStockThreshold: data.lowStockThreshold,
        status: data.status,
      })
      .returning();

    res.status(201).json({
      data: { ...created, isLowStock: created.stockQuantity <= created.lowStockThreshold },
    });
  }),
);

coreRouter.put(
  '/products/:id',
  requireAuth,
  requirePermission('products'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const productId = parsePositiveInt(req.params.id, 'product ID');
    const data = productSchema.parse(req.body);

    const [updated] = await db
      .update(products)
      .set({
        name: data.name,
        sku: data.sku,
        category: data.category,
        purchasePrice: roundCurrency(data.purchasePrice).toFixed(2),
        sellingPrice: roundCurrency(data.sellingPrice).toFixed(2),
        stockQuantity: data.stockQuantity,
        lowStockThreshold: data.lowStockThreshold,
        status: data.status,
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, productId), eq(products.businessId, businessId)))
      .returning();

    if (!updated) {
      throw new AppError(404, 'Product not found.', 'NOT_FOUND');
    }

    res.json({
      data: { ...updated, isLowStock: updated.stockQuantity <= updated.lowStockThreshold },
    });
  }),
);

coreRouter.delete(
  '/products/:id',
  requireAuth,
  requirePermission('products'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const productId = parsePositiveInt(req.params.id, 'product ID');

    const [deleted] = await db
      .delete(products)
      .where(and(eq(products.id, productId), eq(products.businessId, businessId)))
      .returning({ id: products.id });

    if (!deleted) {
      throw new AppError(404, 'Product not found.', 'NOT_FOUND');
    }

    res.json({ success: true, id: deleted.id });
  }),
);

// ==========================================
// 5. APPOINTMENT MANAGEMENT & OVERLAP PREVENTION
// ==========================================
const appointmentSchema = z.object({
  customerId: z.coerce.number().int().positive('Please select a customer'),
  serviceId: z.coerce.number().int().positive('Please select a service'),
  staffMemberId: z.coerce.number().int().positive().nullable().optional(),
  appointmentDate: z
    .string()
    .regex(DATE_YYYYMMDD_REGEX, 'Date must be in YYYY-MM-DD format'),
  startTime: z.string().regex(TIME_HHMM_REGEX, 'Start time must be in HH:mm format'),
  endTime: z
    .string()
    .regex(TIME_HHMM_REGEX, 'End time must be in HH:mm format')
    .optional(),
  price: z.coerce.number().min(0).optional(),
  status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']).optional().default('CONFIRMED'),
  notes: z
    .string()
    .trim()
    .max(400)
    .optional()
    .transform((v) => v || null),
});

const appointmentStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']),
});

async function assertNoStaffOverlap(
  businessId: number,
  staffMemberId: number,
  appointmentDate: string,
  startTime: string,
  endTime: string,
  excludeAppointmentId?: number,
) {
  const existing = await db
    .select({
      id: appointments.id,
      bookingCode: appointments.bookingCode,
      startTime: appointments.startTime,
      endTime: appointments.endTime,
    })
    .from(appointments)
    .where(
      and(
        eq(appointments.businessId, businessId),
        eq(appointments.staffMemberId, staffMemberId),
        eq(appointments.appointmentDate, appointmentDate),
        ne(appointments.status, 'CANCELLED'),
        ...(excludeAppointmentId ? [ne(appointments.id, excludeAppointmentId)] : []),
      ),
    );

  const conflict = existing.find((slot) =>
    doTimeSlotsOverlap(startTime, endTime, slot.startTime, slot.endTime),
  );

  if (conflict) {
    throw new AppError(
      409,
      `Selected staff member already has booking ${conflict.bookingCode} (${conflict.startTime}–${conflict.endTime}) on ${appointmentDate}. Please choose a different time or staff member.`,
      'STAFF_SLOT_OVERLAP',
    );
  }
}

coreRouter.get(
  '/appointments/slots',
  requireAuth,
  requirePermission('appointments'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const date = typeof req.query.date === 'string' ? req.query.date : getTodayIST();
    if (!DATE_YYYYMMDD_REGEX.test(date)) {
      throw new AppError(400, 'Invalid date format (expected YYYY-MM-DD).', 'INVALID_DATE');
    }
    const staffMemberId = req.query.staffMemberId ? Number(req.query.staffMemberId) : null;
    const durationMinutes = Math.min(240, Math.max(15, Number(req.query.durationMinutes) || 30));

    const booked = staffMemberId
      ? await db
          .select({
            startTime: appointments.startTime,
            endTime: appointments.endTime,
            bookingCode: appointments.bookingCode,
          })
          .from(appointments)
          .where(
            and(
              eq(appointments.businessId, businessId),
              eq(appointments.staffMemberId, staffMemberId),
              eq(appointments.appointmentDate, date),
              ne(appointments.status, 'CANCELLED'),
            ),
          )
      : [];

    const slots: Array<{ startTime: string; endTime: string; available: boolean }> = [];
    // Standard business operating window 09:00 to 20:00 in 30-min increments
    for (let startMin = 9 * 60; startMin + durationMinutes <= 20 * 60; startMin += 30) {
      const startTime = minutesToTime(startMin);
      const endTime = minutesToTime(startMin + durationMinutes);
      const overlaps = booked.some((b) =>
        doTimeSlotsOverlap(startTime, endTime, b.startTime, b.endTime),
      );
      slots.push({ startTime, endTime, available: !overlaps });
    }

    res.json({ date, durationMinutes, staffMemberId, slots });
  }),
);

coreRouter.get(
  '/appointments',
  requireAuth,
  requirePermission('appointments'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const conditions = [eq(appointments.businessId, businessId)];
    if (date && DATE_YYYYMMDD_REGEX.test(date)) {
      conditions.push(eq(appointments.appointmentDate, date));
    }
    if (status && ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      conditions.push(eq(appointments.status, status));
    }

    const rows = await db
      .select({
        id: appointments.id,
        bookingCode: appointments.bookingCode,
        customerId: appointments.customerId,
        serviceId: appointments.serviceId,
        staffMemberId: appointments.staffMemberId,
        appointmentDate: appointments.appointmentDate,
        startTime: appointments.startTime,
        endTime: appointments.endTime,
        price: appointments.price,
        status: appointments.status,
        notes: appointments.notes,
        createdAt: appointments.createdAt,
        customerName: customers.fullName,
        customerMobile: customers.mobile,
        serviceName: services.name,
        serviceDuration: services.durationMinutes,
      })
      .from(appointments)
      .innerJoin(customers, eq(appointments.customerId, customers.id))
      .innerJoin(services, eq(appointments.serviceId, services.id))
      .where(and(...conditions))
      .orderBy(desc(appointments.appointmentDate), appointments.startTime);

    // Fetch staff names for this business
    const staffRows = await db
      .select({
        memberId: businessMembers.id,
        fullName: users.fullName,
        jobTitle: businessMembers.jobTitle,
      })
      .from(businessMembers)
      .innerJoin(users, eq(businessMembers.userId, users.id))
      .where(eq(businessMembers.businessId, businessId));

    const staffMap = new Map(staffRows.map((s) => [s.memberId, s]));

    let enriched = rows.map((r) => ({
      ...r,
      staffName: r.staffMemberId ? staffMap.get(r.staffMemberId)?.fullName ?? 'Unassigned' : 'Unassigned',
    }));

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      enriched = enriched.filter((r) => r.appointmentDate.startsWith(month));
    }

    if (search) {
      enriched = enriched.filter(
        (r) =>
          r.customerName.toLowerCase().includes(search) ||
          r.serviceName.toLowerCase().includes(search) ||
          r.bookingCode.toLowerCase().includes(search) ||
          r.staffName.toLowerCase().includes(search),
      );
    }

    res.json({ data: enriched });
  }),
);

coreRouter.post(
  '/appointments',
  requireAuth,
  requirePermission('appointments'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const data = appointmentSchema.parse(req.body);

    // Verify customer & service belong to this business (strict tenant isolation)
    const [[customer], [service]] = await Promise.all([
      db
        .select()
        .from(customers)
        .where(and(eq(customers.id, data.customerId), eq(customers.businessId, businessId)))
        .limit(1),
      db
        .select()
        .from(services)
        .where(and(eq(services.id, data.serviceId), eq(services.businessId, businessId)))
        .limit(1),
    ]);

    if (!customer) throw new AppError(404, 'Selected customer does not exist in your business.', 'NOT_FOUND');
    if (!service) throw new AppError(404, 'Selected service does not exist in your business.', 'NOT_FOUND');

    const staffMemberId = data.staffMemberId ?? req.auth!.membershipId;
    if (staffMemberId) {
      const [member] = await db
        .select({ id: businessMembers.id })
        .from(businessMembers)
        .where(and(eq(businessMembers.id, staffMemberId), eq(businessMembers.businessId, businessId)))
        .limit(1);
      if (!member) {
        throw new AppError(404, 'Selected staff member does not belong to your business.', 'NOT_FOUND');
      }
    }

    const endTime =
      data.endTime || minutesToTime(timeToMinutes(data.startTime) + service.durationMinutes);

    if (timeToMinutes(endTime) <= timeToMinutes(data.startTime)) {
      throw new AppError(400, 'End time must be after start time.', 'INVALID_TIME_RANGE');
    }

    if (staffMemberId && data.status !== 'CANCELLED') {
      await assertNoStaffOverlap(
        businessId,
        staffMemberId,
        data.appointmentDate,
        data.startTime,
        endTime,
      );
    }

    const bookingCode = `BKG-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
    const finalPrice = data.price !== undefined ? roundCurrency(data.price) : Number(service.price);

    const [created] = await db
      .insert(appointments)
      .values({
        businessId,
        bookingCode,
        customerId: customer.id,
        serviceId: service.id,
        staffMemberId: staffMemberId || null,
        appointmentDate: data.appointmentDate,
        startTime: data.startTime,
        endTime,
        price: finalPrice.toFixed(2),
        status: data.status,
        notes: data.notes,
      })
      .returning();

    res.status(201).json({ data: created });
  }),
);

coreRouter.put(
  '/appointments/:id',
  requireAuth,
  requirePermission('appointments'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const appointmentId = parsePositiveInt(req.params.id, 'appointment ID');
    const data = appointmentSchema.parse(req.body);

    const [existing] = await db
      .select()
      .from(appointments)
      .where(and(eq(appointments.id, appointmentId), eq(appointments.businessId, businessId)))
      .limit(1);

    if (!existing) throw new AppError(404, 'Appointment not found.', 'NOT_FOUND');

    const [[customer], [service]] = await Promise.all([
      db
        .select()
        .from(customers)
        .where(and(eq(customers.id, data.customerId), eq(customers.businessId, businessId)))
        .limit(1),
      db
        .select()
        .from(services)
        .where(and(eq(services.id, data.serviceId), eq(services.businessId, businessId)))
        .limit(1),
    ]);

    if (!customer) throw new AppError(404, 'Customer not found in your business.', 'NOT_FOUND');
    if (!service) throw new AppError(404, 'Service not found in your business.', 'NOT_FOUND');

    const staffMemberId = data.staffMemberId ?? existing.staffMemberId;
    if (staffMemberId) {
      const [member] = await db
        .select({ id: businessMembers.id })
        .from(businessMembers)
        .where(and(eq(businessMembers.id, staffMemberId), eq(businessMembers.businessId, businessId)))
        .limit(1);
      if (!member) {
        throw new AppError(404, 'Selected staff member does not belong to your business.', 'NOT_FOUND');
      }
    }

    const endTime =
      data.endTime || minutesToTime(timeToMinutes(data.startTime) + service.durationMinutes);

    if (timeToMinutes(endTime) <= timeToMinutes(data.startTime)) {
      throw new AppError(400, 'End time must be after start time.', 'INVALID_TIME_RANGE');
    }

    if (staffMemberId && data.status !== 'CANCELLED') {
      await assertNoStaffOverlap(
        businessId,
        staffMemberId,
        data.appointmentDate,
        data.startTime,
        endTime,
        appointmentId,
      );
    }

    const finalPrice = data.price !== undefined ? roundCurrency(data.price) : Number(service.price);

    const [updated] = await db
      .update(appointments)
      .set({
        customerId: customer.id,
        serviceId: service.id,
        staffMemberId: staffMemberId || null,
        appointmentDate: data.appointmentDate,
        startTime: data.startTime,
        endTime,
        price: finalPrice.toFixed(2),
        status: data.status,
        notes: data.notes,
        updatedAt: new Date(),
      })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.businessId, businessId)))
      .returning();

    res.json({ data: updated });
  }),
);

coreRouter.patch(
  '/appointments/:id/status',
  requireAuth,
  requirePermission('appointments'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const appointmentId = parsePositiveInt(req.params.id, 'appointment ID');
    const { status } = appointmentStatusSchema.parse(req.body);

    const [existing] = await db
      .select()
      .from(appointments)
      .where(and(eq(appointments.id, appointmentId), eq(appointments.businessId, businessId)))
      .limit(1);

    if (!existing) throw new AppError(404, 'Appointment not found.', 'NOT_FOUND');

    // If re-activating a cancelled appointment, re-verify staff overlap
    if (existing.status === 'CANCELLED' && status !== 'CANCELLED' && existing.staffMemberId) {
      await assertNoStaffOverlap(
        businessId,
        existing.staffMemberId,
        existing.appointmentDate,
        existing.startTime,
        existing.endTime,
        appointmentId,
      );
    }

    const [updated] = await db
      .update(appointments)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.businessId, businessId)))
      .returning();

    res.json({ data: updated });
  }),
);

// Helper reference to prevent unused import warning
void payments;
void getOffsetDateIST;
