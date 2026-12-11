import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface StaffPermissions {
  customers: boolean;
  appointments: boolean;
  services: boolean;
  products: boolean;
  billing: boolean;
  expenses: boolean;
  reports: boolean;
}

export const DEFAULT_STAFF_PERMISSIONS: StaffPermissions = {
  customers: true,
  appointments: true,
  services: true,
  products: true,
  billing: true,
  expenses: false,
  reports: false,
};

export const FULL_ADMIN_PERMISSIONS: StaffPermissions = {
  customers: true,
  appointments: true,
  services: true,
  products: true,
  billing: true,
  expenses: true,
  reports: true,
};

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone'),
  passwordHash: text('password_hash'),
  avatarUrl: text('avatar_url'),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  resetTokenHash: text('reset_token_hash'),
  resetTokenExpiresAt: timestamp('reset_token_expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_sessions_user_id').on(table.userId)],
);

export const businesses = pgTable(
  'businesses',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull().default('Salon & Barber'),
    tagline: text('tagline'),
    phone: text('phone'),
    email: text('email'),
    address: text('address'),
    city: text('city'),
    state: text('state'),
    pincode: text('pincode'),
    currency: text('currency').notNull().default('INR'),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    taxEnabled: boolean('tax_enabled').notNull().default(false),
    taxLabel: text('tax_label').notNull().default('Tax'),
    taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0.00'),
    gstin: text('gstin'),
    invoicePrefix: text('invoice_prefix').notNull().default('BZS'),
    nextInvoiceNumber: integer('next_invoice_number').notNull().default(1001),
    ownerId: integer('owner_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_businesses_owner_id').on(table.ownerId)],
);

export const businessMembers = pgTable(
  'business_members',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull().default('STAFF'), // 'ADMIN' | 'STAFF'
    jobTitle: text('job_title').notNull().default('Team Member'),
    permissions: jsonb('permissions').$type<StaffPermissions>().notNull().default(DEFAULT_STAFF_PERMISSIONS),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_business_members_business_user').on(table.businessId, table.userId),
    index('idx_business_members_user_id').on(table.userId),
  ],
);

export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    customerCode: text('customer_code').notNull(),
    fullName: text('full_name').notNull(),
    mobile: text('mobile').notNull(),
    email: text('email'),
    address: text('address'),
    notes: text('notes'),
    status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'INACTIVE'
    registeredAt: timestamp('registered_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_customers_business_code').on(table.businessId, table.customerCode),
    index('idx_customers_business_mobile').on(table.businessId, table.mobile),
  ],
);

export const services = pgTable(
  'services',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    category: text('category').notNull().default('General'),
    description: text('description'),
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(30),
    status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'INACTIVE'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_services_business_id').on(table.businessId)],
);

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    sku: text('sku').notNull(),
    category: text('category').notNull().default('Retail'),
    purchasePrice: numeric('purchase_price', { precision: 12, scale: 2 }).notNull(),
    sellingPrice: numeric('selling_price', { precision: 12, scale: 2 }).notNull(),
    stockQuantity: integer('stock_quantity').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'INACTIVE'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_products_business_sku').on(table.businessId, table.sku),
    index('idx_products_business_id').on(table.businessId),
  ],
);

export const appointments = pgTable(
  'appointments',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    bookingCode: text('booking_code').notNull(),
    customerId: integer('customer_id')
      .references(() => customers.id, { onDelete: 'cascade' })
      .notNull(),
    serviceId: integer('service_id')
      .references(() => services.id, { onDelete: 'restrict' })
      .notNull(),
    staffMemberId: integer('staff_member_id').references(() => businessMembers.id, {
      onDelete: 'set null',
    }),
    appointmentDate: text('appointment_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull(), // HH:mm
    endTime: text('end_time').notNull(), // HH:mm
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_appointments_business_code').on(table.businessId, table.bookingCode),
    index('idx_appointments_business_date_staff').on(
      table.businessId,
      table.appointmentDate,
      table.staffMemberId,
    ),
  ],
);

export const invoices = pgTable(
  'invoices',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    invoiceNumber: text('invoice_number').notNull(),
    customerId: integer('customer_id')
      .references(() => customers.id, { onDelete: 'restrict' })
      .notNull(),
    issueDate: text('issue_date').notNull(), // YYYY-MM-DD
    dueDate: text('due_date'),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    discountType: text('discount_type').notNull().default('FLAT'), // 'FLAT' | 'PERCENT'
    discountValue: numeric('discount_value', { precision: 12, scale: 2 }).notNull().default('0.00'),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0.00'),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
    amountPaid: numeric('amount_paid', { precision: 12, scale: 2 }).notNull().default('0.00'),
    balanceDue: numeric('balance_due', { precision: 12, scale: 2 }).notNull().default('0.00'),
    paymentStatus: text('payment_status').notNull().default('UNPAID'), // 'PAID' | 'PARTIALLY_PAID' | 'UNPAID'
    paymentMethod: text('payment_method').notNull().default('UPI'), // 'CASH' | 'UPI' | 'CARD'
    notes: text('notes'),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_invoices_business_number').on(table.businessId, table.invoiceNumber),
    index('idx_invoices_business_date').on(table.businessId, table.issueDate),
    index('idx_invoices_customer_id').on(table.customerId),
  ],
);

export const invoiceItems = pgTable(
  'invoice_items',
  {
    id: serial('id').primaryKey(),
    invoiceId: integer('invoice_id')
      .references(() => invoices.id, { onDelete: 'cascade' })
      .notNull(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    itemType: text('item_type').notNull(), // 'SERVICE' | 'PRODUCT'
    serviceId: integer('service_id').references(() => services.id, { onDelete: 'set null' }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    description: text('description').notNull(),
    quantity: integer('quantity').notNull().default(1),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
    lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_invoice_items_invoice_id').on(table.invoiceId)],
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    invoiceId: integer('invoice_id')
      .references(() => invoices.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull(), // 'CASH' | 'UPI' | 'CARD'
    referenceNumber: text('reference_number'),
    paidAt: timestamp('paid_at').defaultNow().notNull(),
    notes: text('notes'),
    recordedByUserId: integer('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_payments_business_id').on(table.businessId),
    index('idx_payments_invoice_id').on(table.invoiceId),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    expenseDate: text('expense_date').notNull(), // YYYY-MM-DD
    paymentMethod: text('payment_method').notNull().default('UPI'), // 'CASH' | 'UPI' | 'CARD'
    description: text('description'),
    recordedByUserId: integer('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_expenses_business_date').on(table.businessId, table.expenseDate)],
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(businessMembers),
  ownedBusinesses: many(businesses),
  sessions: many(sessions),
}));

export const businessesRelations = relations(businesses, ({ one, many }) => ({
  owner: one(users, { fields: [businesses.ownerId], references: [users.id] }),
  members: many(businessMembers),
  customers: many(customers),
  services: many(services),
  products: many(products),
  appointments: many(appointments),
  invoices: many(invoices),
  payments: many(payments),
  expenses: many(expenses),
}));

export const businessMembersRelations = relations(businessMembers, ({ one, many }) => ({
  business: one(businesses, {
    fields: [businessMembers.businessId],
    references: [businesses.id],
  }),
  user: one(users, {
    fields: [businessMembers.userId],
    references: [users.id],
  }),
  appointments: many(appointments),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  business: one(businesses, { fields: [customers.businessId], references: [businesses.id] }),
  appointments: many(appointments),
  invoices: many(invoices),
}));

export const servicesRelations = relations(services, ({ one }) => ({
  business: one(businesses, { fields: [services.businessId], references: [businesses.id] }),
}));

export const productsRelations = relations(products, ({ one }) => ({
  business: one(businesses, { fields: [products.businessId], references: [businesses.id] }),
}));

export const appointmentsRelations = relations(appointments, ({ one }) => ({
  business: one(businesses, { fields: [appointments.businessId], references: [businesses.id] }),
  customer: one(customers, { fields: [appointments.customerId], references: [customers.id] }),
  service: one(services, { fields: [appointments.serviceId], references: [services.id] }),
  staffMember: one(businessMembers, {
    fields: [appointments.staffMemberId],
    references: [businessMembers.id],
  }),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  business: one(businesses, { fields: [invoices.businessId], references: [businesses.id] }),
  customer: one(customers, { fields: [invoices.customerId], references: [customers.id] }),
  items: many(invoiceItems),
  payments: many(payments),
}));

export const invoiceItemsRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, { fields: [invoiceItems.invoiceId], references: [invoices.id] }),
  service: one(services, { fields: [invoiceItems.serviceId], references: [services.id] }),
  product: one(products, { fields: [invoiceItems.productId], references: [products.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  business: one(businesses, { fields: [payments.businessId], references: [businesses.id] }),
  invoice: one(invoices, { fields: [payments.invoiceId], references: [invoices.id] }),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  business: one(businesses, { fields: [expenses.businessId], references: [businesses.id] }),
}));
