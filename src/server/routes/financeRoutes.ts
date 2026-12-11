import { Router } from 'express';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  businesses,
  customers,
  expenses,
  invoiceItems,
  invoices,
  payments,
  products,
  services,
} from '../../db/schema.ts';
import { requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';
import {
  calculateInvoiceTotals,
  DATE_YYYYMMDD_REGEX,
  getOffsetDateIST,
  getTodayIST,
  roundCurrency,
} from '../utils/domain.ts';
import { AppError, asyncHandler } from '../utils/errors.ts';

export const financeRouter = Router();

function parsePositiveInt(raw: string | string[] | undefined, label = 'ID'): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(400, `Invalid ${label}.`, 'INVALID_ID');
  }
  return parsed;
}

// ==========================================
// 1. BILLING & INVOICES
// ==========================================
const invoiceItemInputSchema = z.object({
  itemType: z.enum(['SERVICE', 'PRODUCT']),
  serviceId: z.coerce.number().int().positive().nullable().optional(),
  productId: z.coerce.number().int().positive().nullable().optional(),
  description: z.string().trim().min(1).max(200).optional(),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(1000),
  unitPrice: z.coerce.number().min(0).optional(),
});

const createInvoiceSchema = z.object({
  customerId: z.coerce.number().int().positive('Please select a customer'),
  issueDate: z
    .string()
    .regex(DATE_YYYYMMDD_REGEX, 'Issue date must be YYYY-MM-DD')
    .optional(),
  dueDate: z
    .string()
    .regex(DATE_YYYYMMDD_REGEX)
    .optional()
    .nullable(),
  discountType: z.enum(['FLAT', 'PERCENT']).optional().default('FLAT'),
  discountValue: z.coerce.number().min(0).optional().default(0),
  applyTax: z.boolean().optional(),
  taxRate: z.coerce.number().min(0).max(50).optional(),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD']).default('UPI'),
  paymentStatus: z.enum(['PAID', 'PARTIALLY_PAID', 'UNPAID']).optional(),
  amountPaid: z.coerce.number().min(0).optional(),
  notes: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
  items: z.array(invoiceItemInputSchema).min(1, 'Add at least one service or product item'),
});

const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD']),
  referenceNumber: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => v || null),
  notes: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => v || null),
});

financeRouter.get(
  '/invoices',
  requireAuth,
  requirePermission('billing'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const conditions = [eq(invoices.businessId, businessId)];
    if (['PAID', 'PARTIALLY_PAID', 'UNPAID'].includes(status)) {
      conditions.push(eq(invoices.paymentStatus, status));
    }

    const rows = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        customerId: invoices.customerId,
        customerName: customers.fullName,
        customerMobile: customers.mobile,
        customerEmail: customers.email,
        customerAddress: customers.address,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        subtotal: invoices.subtotal,
        discountType: invoices.discountType,
        discountValue: invoices.discountValue,
        discountAmount: invoices.discountAmount,
        taxRate: invoices.taxRate,
        taxAmount: invoices.taxAmount,
        totalAmount: invoices.totalAmount,
        amountPaid: invoices.amountPaid,
        balanceDue: invoices.balanceDue,
        paymentStatus: invoices.paymentStatus,
        paymentMethod: invoices.paymentMethod,
        notes: invoices.notes,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .where(and(...conditions))
      .orderBy(desc(invoices.createdAt));

    const filtered = search
      ? rows.filter(
          (r) =>
            r.invoiceNumber.toLowerCase().includes(search) ||
            r.customerName.toLowerCase().includes(search) ||
            r.customerMobile.includes(search),
        )
      : rows;

    res.json({ data: filtered });
  }),
);

financeRouter.get(
  '/invoices/:id',
  requireAuth,
  requirePermission('billing'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const invoiceId = parsePositiveInt(req.params.id, 'invoice ID');

    const [invoice] = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        customerId: invoices.customerId,
        customerName: customers.fullName,
        customerMobile: customers.mobile,
        customerEmail: customers.email,
        customerAddress: customers.address,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        subtotal: invoices.subtotal,
        discountType: invoices.discountType,
        discountValue: invoices.discountValue,
        discountAmount: invoices.discountAmount,
        taxRate: invoices.taxRate,
        taxAmount: invoices.taxAmount,
        totalAmount: invoices.totalAmount,
        amountPaid: invoices.amountPaid,
        balanceDue: invoices.balanceDue,
        paymentStatus: invoices.paymentStatus,
        paymentMethod: invoices.paymentMethod,
        notes: invoices.notes,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .where(and(eq(invoices.id, invoiceId), eq(invoices.businessId, businessId)))
      .limit(1);

    if (!invoice) throw new AppError(404, 'Invoice not found.', 'NOT_FOUND');

    const [items, paymentHistory, [business]] = await Promise.all([
      db
        .select()
        .from(invoiceItems)
        .where(and(eq(invoiceItems.invoiceId, invoiceId), eq(invoiceItems.businessId, businessId))),
      db
        .select()
        .from(payments)
        .where(and(eq(payments.invoiceId, invoiceId), eq(payments.businessId, businessId)))
        .orderBy(desc(payments.paidAt)),
      db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1),
    ]);

    res.json({
      invoice,
      items,
      payments: paymentHistory,
      business,
    });
  }),
);

financeRouter.post(
  '/invoices',
  requireAuth,
  requirePermission('billing'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const data = createInvoiceSchema.parse(req.body);

    const [[customer], [business]] = await Promise.all([
      db
        .select()
        .from(customers)
        .where(and(eq(customers.id, data.customerId), eq(customers.businessId, businessId)))
        .limit(1),
      db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1),
    ]);

    if (!customer) throw new AppError(404, 'Selected customer not found in your business.', 'NOT_FOUND');
    if (!business) throw new AppError(404, 'Business not found.', 'NOT_FOUND');

    // Resolve and validate every line item against this tenant's catalog
    const resolvedItems: Array<{
      itemType: 'SERVICE' | 'PRODUCT';
      serviceId: number | null;
      productId: number | null;
      description: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }> = [];

    const stockDeductions: Array<{ productId: number; newQty: number }> = [];

    for (const item of data.items) {
      if (item.itemType === 'SERVICE') {
        let description = item.description || '';
        let unitPrice = item.unitPrice ?? 0;
        let serviceId: number | null = null;

        if (item.serviceId) {
          const [svc] = await db
            .select()
            .from(services)
            .where(and(eq(services.id, item.serviceId), eq(services.businessId, businessId)))
            .limit(1);
          if (!svc) throw new AppError(404, 'Referenced service not found in your catalog.', 'NOT_FOUND');
          serviceId = svc.id;
          description = description || svc.name;
          unitPrice = item.unitPrice !== undefined ? item.unitPrice : Number(svc.price);
        } else if (!description) {
          throw new AppError(400, 'Service item requires a service selection or description.', 'INVALID_ITEM');
        }

        const lineTotal = roundCurrency(item.quantity * unitPrice);
        resolvedItems.push({
          itemType: 'SERVICE',
          serviceId,
          productId: null,
          description,
          quantity: item.quantity,
          unitPrice: roundCurrency(unitPrice),
          lineTotal,
        });
      } else {
        let description = item.description || '';
        let unitPrice = item.unitPrice ?? 0;
        let productId: number | null = null;

        if (item.productId) {
          const [prod] = await db
            .select()
            .from(products)
            .where(and(eq(products.id, item.productId), eq(products.businessId, businessId)))
            .limit(1);
          if (!prod) throw new AppError(404, 'Referenced product not found in your inventory.', 'NOT_FOUND');
          if (prod.stockQuantity < item.quantity) {
            throw new AppError(
              400,
              `Insufficient stock for ${prod.name} (available: ${prod.stockQuantity}, requested: ${item.quantity}).`,
              'INSUFFICIENT_STOCK',
            );
          }
          productId = prod.id;
          description = description || prod.name;
          unitPrice = item.unitPrice !== undefined ? item.unitPrice : Number(prod.sellingPrice);
          stockDeductions.push({ productId: prod.id, newQty: prod.stockQuantity - item.quantity });
        } else if (!description) {
          throw new AppError(400, 'Product item requires a product selection or description.', 'INVALID_ITEM');
        }

        const lineTotal = roundCurrency(item.quantity * unitPrice);
        resolvedItems.push({
          itemType: 'PRODUCT',
          serviceId: null,
          productId,
          description,
          quantity: item.quantity,
          unitPrice: roundCurrency(unitPrice),
          lineTotal,
        });
      }
    }

    const effectiveTaxRate =
      data.applyTax === false
        ? 0
        : data.taxRate !== undefined
          ? data.taxRate
          : business.taxEnabled
            ? Number(business.taxRate)
            : 0;

    // First compute total to interpret paymentStatus shortcuts (PAID vs UNPAID vs explicit amountPaid)
    const preTotals = calculateInvoiceTotals({
      items: resolvedItems.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice })),
      discountType: data.discountType,
      discountValue: data.discountValue,
      taxRate: effectiveTaxRate,
      amountPaid: 0,
    });

    let initialPaid = data.amountPaid ?? 0;
    if (data.amountPaid === undefined) {
      if (data.paymentStatus === 'PAID') {
        initialPaid = preTotals.totalAmount;
      } else if (data.paymentStatus === 'UNPAID') {
        initialPaid = 0;
      }
    }

    const totals = calculateInvoiceTotals({
      items: resolvedItems.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice })),
      discountType: data.discountType,
      discountValue: data.discountValue,
      taxRate: effectiveTaxRate,
      amountPaid: initialPaid,
    });

    const seqNum = business.nextInvoiceNumber;
    const invoiceNumber = `${business.invoicePrefix}-${seqNum}`;
    const issueDate = data.issueDate || getTodayIST();

    // Update nextInvoiceNumber
    await db
      .update(businesses)
      .set({ nextInvoiceNumber: seqNum + 1, updatedAt: new Date() })
      .where(eq(businesses.id, businessId));

    // Deduct stock quantities
    for (const deduction of stockDeductions) {
      await db
        .update(products)
        .set({ stockQuantity: deduction.newQty, updatedAt: new Date() })
        .where(and(eq(products.id, deduction.productId), eq(products.businessId, businessId)));
    }

    const [createdInvoice] = await db
      .insert(invoices)
      .values({
        businessId,
        invoiceNumber,
        customerId: customer.id,
        issueDate,
        dueDate: data.dueDate ?? issueDate,
        subtotal: totals.subtotal.toFixed(2),
        discountType: data.discountType,
        discountValue: roundCurrency(data.discountValue).toFixed(2),
        discountAmount: totals.discountAmount.toFixed(2),
        taxRate: roundCurrency(effectiveTaxRate).toFixed(2),
        taxAmount: totals.taxAmount.toFixed(2),
        totalAmount: totals.totalAmount.toFixed(2),
        amountPaid: totals.amountPaid.toFixed(2),
        balanceDue: totals.balanceDue.toFixed(2),
        paymentStatus: totals.paymentStatus,
        paymentMethod: data.paymentMethod,
        notes: data.notes,
        createdByUserId: req.auth!.userId,
      })
      .returning();

    const createdItems = await db
      .insert(invoiceItems)
      .values(
        resolvedItems.map((li) => ({
          invoiceId: createdInvoice.id,
          businessId,
          itemType: li.itemType,
          serviceId: li.serviceId,
          productId: li.productId,
          description: li.description,
          quantity: li.quantity,
          unitPrice: li.unitPrice.toFixed(2),
          lineTotal: li.lineTotal.toFixed(2),
        })),
      )
      .returning();

    if (totals.amountPaid > 0) {
      await db.insert(payments).values({
        businessId,
        invoiceId: createdInvoice.id,
        amount: totals.amountPaid.toFixed(2),
        paymentMethod: data.paymentMethod,
        referenceNumber: `${data.paymentMethod}-${seqNum}`,
        notes: 'Initial payment recorded with invoice.',
        recordedByUserId: req.auth!.userId,
      });
    }

    res.status(201).json({
      data: createdInvoice,
      items: createdItems,
    });
  }),
);

financeRouter.post(
  '/invoices/:id/payments',
  requireAuth,
  requirePermission('billing'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const invoiceId = parsePositiveInt(req.params.id, 'invoice ID');
    const data = recordPaymentSchema.parse(req.body);

    const [invoice] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.businessId, businessId)))
      .limit(1);

    if (!invoice) throw new AppError(404, 'Invoice not found.', 'NOT_FOUND');

    const currentBalance = Number(invoice.balanceDue);
    if (currentBalance <= 0.009) {
      throw new AppError(400, 'This invoice is already fully paid.', 'ALREADY_PAID');
    }

    const paymentAmount = roundCurrency(data.amount);
    if (paymentAmount > currentBalance + 0.01) {
      throw new AppError(
        400,
        `Payment amount (₹${paymentAmount}) exceeds remaining balance (₹${currentBalance}).`,
        'OVERPAYMENT',
      );
    }

    const newAmountPaid = roundCurrency(Number(invoice.amountPaid) + paymentAmount);
    const newBalanceDue = roundCurrency(Math.max(0, Number(invoice.totalAmount) - newAmountPaid));
    const newStatus =
      newBalanceDue <= 0.009 ? 'PAID' : newAmountPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID';

    const [paymentRecord] = await db
      .insert(payments)
      .values({
        businessId,
        invoiceId,
        amount: paymentAmount.toFixed(2),
        paymentMethod: data.paymentMethod,
        referenceNumber: data.referenceNumber,
        notes: data.notes,
        recordedByUserId: req.auth!.userId,
      })
      .returning();

    const [updatedInvoice] = await db
      .update(invoices)
      .set({
        amountPaid: newAmountPaid.toFixed(2),
        balanceDue: newBalanceDue.toFixed(2),
        paymentStatus: newStatus,
        paymentMethod: data.paymentMethod,
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.businessId, businessId)))
      .returning();

    res.status(201).json({
      payment: paymentRecord,
      invoice: updatedInvoice,
    });
  }),
);

financeRouter.delete(
  '/invoices/:id',
  requireAuth,
  requirePermission('billing'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const invoiceId = parsePositiveInt(req.params.id, 'invoice ID');

    const [deleted] = await db
      .delete(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.businessId, businessId)))
      .returning({ id: invoices.id });

    if (!deleted) throw new AppError(404, 'Invoice not found.', 'NOT_FOUND');

    res.json({ success: true, id: deleted.id });
  }),
);

// ==========================================
// 2. EXPENSE MANAGEMENT
// ==========================================
const expenseSchema = z.object({
  name: z.string().trim().min(2, 'Expense name is required').max(140),
  category: z.string().trim().min(2, 'Category is required').max(60),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  expenseDate: z.string().regex(DATE_YYYYMMDD_REGEX, 'Date must be in YYYY-MM-DD format'),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD']).default('UPI'),
  description: z
    .string()
    .trim()
    .max(400)
    .optional()
    .transform((v) => v || null),
});

financeRouter.get(
  '/expenses',
  requireAuth,
  requirePermission('expenses'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const from = typeof req.query.from === 'string' && DATE_YYYYMMDD_REGEX.test(req.query.from) ? req.query.from : '';
    const to = typeof req.query.to === 'string' && DATE_YYYYMMDD_REGEX.test(req.query.to) ? req.query.to : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    const conditions = [eq(expenses.businessId, businessId)];
    if (from) conditions.push(gte(expenses.expenseDate, from));
    if (to) conditions.push(lte(expenses.expenseDate, to));
    if (category && category !== 'ALL') conditions.push(eq(expenses.category, category));

    const [rows, revenueRows] = await Promise.all([
      db
        .select()
        .from(expenses)
        .where(and(...conditions))
        .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt)),
      db
        .select({
          amountPaid: invoices.amountPaid,
          issueDate: invoices.issueDate,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.businessId, businessId),
            ...(from ? [gte(invoices.issueDate, from)] : []),
            ...(to ? [lte(invoices.issueDate, to)] : []),
          ),
        ),
    ]);

    const totalExpenses = roundCurrency(rows.reduce((sum, e) => sum + Number(e.amount), 0));
    const totalRevenue = roundCurrency(revenueRows.reduce((sum, r) => sum + Number(r.amountPaid), 0));
    const estimatedNetProfit = roundCurrency(totalRevenue - totalExpenses);

    const currentMonth = getTodayIST().slice(0, 7);
    const thisMonthTotal = roundCurrency(
      rows
        .filter((e) => e.expenseDate.startsWith(currentMonth))
        .reduce((sum, e) => sum + Number(e.amount), 0),
    );

    const byCategoryMap = new Map<string, number>();
    for (const r of rows) {
      byCategoryMap.set(r.category, roundCurrency((byCategoryMap.get(r.category) ?? 0) + Number(r.amount)));
    }

    res.json({
      data: rows,
      summary: {
        totalExpenses,
        thisMonthTotal,
        matchingRevenue: totalRevenue,
        estimatedNetProfit,
        profitFormula: 'Estimated Net Profit = Collected Invoice Revenue − Recorded Expenses (for the selected period).',
        byCategory: Array.from(byCategoryMap.entries()).map(([cat, total]) => ({
          category: cat,
          total,
        })),
      },
    });
  }),
);

financeRouter.post(
  '/expenses',
  requireAuth,
  requirePermission('expenses'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const data = expenseSchema.parse(req.body);

    const [created] = await db
      .insert(expenses)
      .values({
        businessId,
        name: data.name,
        category: data.category,
        amount: roundCurrency(data.amount).toFixed(2),
        expenseDate: data.expenseDate,
        paymentMethod: data.paymentMethod,
        description: data.description,
        recordedByUserId: req.auth!.userId,
      })
      .returning();

    res.status(201).json({ data: created });
  }),
);

financeRouter.put(
  '/expenses/:id',
  requireAuth,
  requirePermission('expenses'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const expenseId = parsePositiveInt(req.params.id, 'expense ID');
    const data = expenseSchema.parse(req.body);

    const [updated] = await db
      .update(expenses)
      .set({
        name: data.name,
        category: data.category,
        amount: roundCurrency(data.amount).toFixed(2),
        expenseDate: data.expenseDate,
        paymentMethod: data.paymentMethod,
        description: data.description,
        updatedAt: new Date(),
      })
      .where(and(eq(expenses.id, expenseId), eq(expenses.businessId, businessId)))
      .returning();

    if (!updated) throw new AppError(404, 'Expense not found.', 'NOT_FOUND');

    res.json({ data: updated });
  }),
);

financeRouter.delete(
  '/expenses/:id',
  requireAuth,
  requirePermission('expenses'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const expenseId = parsePositiveInt(req.params.id, 'expense ID');

    const [deleted] = await db
      .delete(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.businessId, businessId)))
      .returning({ id: expenses.id });

    if (!deleted) throw new AppError(404, 'Expense not found.', 'NOT_FOUND');

    res.json({ success: true, id: deleted.id });
  }),
);

// ==========================================
// 3. REPORTS & ANALYTICS (100% DATABASE BACKED)
// ==========================================
financeRouter.get(
  '/reports',
  requireAuth,
  requirePermission('reports'),
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const today = getTodayIST();
    const from =
      typeof req.query.from === 'string' && DATE_YYYYMMDD_REGEX.test(req.query.from)
        ? req.query.from
        : getOffsetDateIST(-365);
    const to =
      typeof req.query.to === 'string' && DATE_YYYYMMDD_REGEX.test(req.query.to)
        ? req.query.to
        : today;

    const [allInvoices, allItems, allExpenses, allCustomers] = await Promise.all([
      db
        .select()
        .from(invoices)
        .where(
          and(
            eq(invoices.businessId, businessId),
            gte(invoices.issueDate, from),
            lte(invoices.issueDate, to),
          ),
        ),
      db
        .select({
          description: invoiceItems.description,
          itemType: invoiceItems.itemType,
          quantity: invoiceItems.quantity,
          lineTotal: invoiceItems.lineTotal,
          issueDate: invoices.issueDate,
        })
        .from(invoiceItems)
        .innerJoin(invoices, eq(invoiceItems.invoiceId, invoices.id))
        .where(
          and(
            eq(invoiceItems.businessId, businessId),
            gte(invoices.issueDate, from),
            lte(invoices.issueDate, to),
          ),
        ),
      db
        .select()
        .from(expenses)
        .where(
          and(
            eq(expenses.businessId, businessId),
            gte(expenses.expenseDate, from),
            lte(expenses.expenseDate, to),
          ),
        ),
      db
        .select({
          id: customers.id,
          registeredAt: customers.registeredAt,
        })
        .from(customers)
        .where(eq(customers.businessId, businessId)),
    ]);

    const weekAgo = getOffsetDateIST(-6);
    const monthPrefix = today.slice(0, 7);
    const yearPrefix = today.slice(0, 4);

    let dailyRevenue = 0;
    let weeklyRevenue = 0;
    let monthlyRevenue = 0;
    let yearlyRevenue = 0;
    let rangeRevenue = 0;

    const paymentStatusCounts = {
      PAID: { count: 0, amount: 0 },
      PARTIALLY_PAID: { count: 0, amount: 0 },
      UNPAID: { count: 0, amount: 0 },
    };

    const paymentMethodTotals = { CASH: 0, UPI: 0, CARD: 0 };

    for (const inv of allInvoices) {
      const paid = Number(inv.amountPaid);
      const total = Number(inv.totalAmount);
      rangeRevenue += paid;
      if (inv.issueDate === today) dailyRevenue += paid;
      if (inv.issueDate >= weekAgo && inv.issueDate <= today) weeklyRevenue += paid;
      if (inv.issueDate.startsWith(monthPrefix)) monthlyRevenue += paid;
      if (inv.issueDate.startsWith(yearPrefix)) yearlyRevenue += paid;

      if (inv.paymentStatus === 'PAID') {
        paymentStatusCounts.PAID.count += 1;
        paymentStatusCounts.PAID.amount = roundCurrency(paymentStatusCounts.PAID.amount + total);
      } else if (inv.paymentStatus === 'PARTIALLY_PAID') {
        paymentStatusCounts.PARTIALLY_PAID.count += 1;
        paymentStatusCounts.PARTIALLY_PAID.amount = roundCurrency(
          paymentStatusCounts.PARTIALLY_PAID.amount + Number(inv.balanceDue),
        );
      } else {
        paymentStatusCounts.UNPAID.count += 1;
        paymentStatusCounts.UNPAID.amount = roundCurrency(
          paymentStatusCounts.UNPAID.amount + Number(inv.balanceDue),
        );
      }

      if (inv.paymentMethod === 'CASH' || inv.paymentMethod === 'UPI' || inv.paymentMethod === 'CARD') {
        paymentMethodTotals[inv.paymentMethod] = roundCurrency(
          paymentMethodTotals[inv.paymentMethod] + paid,
        );
      }
    }

    const totalExpenses = roundCurrency(
      allExpenses.reduce((sum, exp) => sum + Number(exp.amount), 0),
    );
    const estimatedProfit = roundCurrency(rangeRevenue - totalExpenses);

    // Best-selling services & items
    const serviceMap = new Map<string, { name: string; count: number; revenue: number }>();
    for (const item of allItems) {
      if (item.itemType === 'SERVICE') {
        const prev = serviceMap.get(item.description) || {
          name: item.description,
          count: 0,
          revenue: 0,
        };
        prev.count += item.quantity;
        prev.revenue = roundCurrency(prev.revenue + Number(item.lineTotal));
        serviceMap.set(item.description, prev);
      }
    }
    const bestSellingServices = Array.from(serviceMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    // Monthly revenue/expenses/customer growth series (last 6 months)
    const monthlySeries: Array<{
      monthKey: string;
      label: string;
      revenue: number;
      expenses: number;
      profit: number;
      newCustomers: number;
    }> = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const monthKey = getTodayIST(d).slice(0, 7);
      const label = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit' }).format(d);
      monthlySeries.push({ monthKey, label, revenue: 0, expenses: 0, profit: 0, newCustomers: 0 });
    }
    const mMap = new Map(monthlySeries.map((m) => [m.monthKey, m]));

    for (const inv of allInvoices) {
      const b = mMap.get(inv.issueDate.slice(0, 7));
      if (b) b.revenue = roundCurrency(b.revenue + Number(inv.amountPaid));
    }
    for (const exp of allExpenses) {
      const b = mMap.get(exp.expenseDate.slice(0, 7));
      if (b) b.expenses = roundCurrency(b.expenses + Number(exp.amount));
    }
    for (const cust of allCustomers) {
      const regMonth = getTodayIST(new Date(cust.registeredAt)).slice(0, 7);
      const b = mMap.get(regMonth);
      if (b) b.newCustomers += 1;
    }
    for (const b of monthlySeries) {
      b.profit = roundCurrency(b.revenue - b.expenses);
    }

    // Expense breakdown by category
    const expenseCatMap = new Map<string, number>();
    for (const exp of allExpenses) {
      expenseCatMap.set(
        exp.category,
        roundCurrency((expenseCatMap.get(exp.category) ?? 0) + Number(exp.amount)),
      );
    }

    res.json({
      range: { from, to },
      summary: {
        dailyRevenue: roundCurrency(dailyRevenue),
        weeklyRevenue: roundCurrency(weeklyRevenue),
        monthlyRevenue: roundCurrency(monthlyRevenue),
        yearlyRevenue: roundCurrency(yearlyRevenue),
        rangeRevenue: roundCurrency(rangeRevenue),
        totalExpenses,
        estimatedProfit,
        totalCustomers: allCustomers.length,
        totalInvoices: allInvoices.length,
        profitFormula:
          'Estimated Profit = Collected Invoice Revenue minus Recorded Expenses within the active date range.',
      },
      monthlySeries,
      bestSellingServices,
      paymentStatus: paymentStatusCounts,
      paymentMethods: paymentMethodTotals,
      expenseCategories: Array.from(expenseCatMap.entries()).map(([category, amount]) => ({
        category,
        amount,
      })),
    });
  }),
);

void sql;
