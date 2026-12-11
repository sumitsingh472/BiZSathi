import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  appointments,
  businessMembers,
  businesses,
  customers,
  DEFAULT_STAFF_PERMISSIONS,
  expenses,
  invoiceItems,
  invoices,
  payments,
  products,
  services,
  users,
} from '../../db/schema.ts';
import { calculateInvoiceTotals, getOffsetDateIST, getTodayIST } from '../utils/domain.ts';

/**
 * Seeds realistic Indian small-business sample records strictly into the target business workspace.
 * Never writes global/shared data across tenants.
 */
export async function seedSampleBusinessData(
  businessId: number,
  ownerUserId: number,
  adminMemberId: number,
): Promise<{ seeded: boolean; summary: string }> {
  const existingCustomers = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.businessId, businessId))
    .limit(1);

  if (existingCustomers.length > 0) {
    return { seeded: false, summary: 'Workspace already contains customer records.' };
  }

  const today = getTodayIST();
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const taxRate = biz?.taxEnabled ? Number(biz.taxRate) : 0;

  // 1. Add a sample staff member scoped to this business
  const staffSuffix = crypto.randomBytes(3).toString('hex');
  const staffEmail = `priya.staff.${businessId}.${staffSuffix}@bizsaathi.local`;
  const staffPasswordHash = await bcrypt.hash('Staff@1234', 10);

  const [staffUser] = await db
    .insert(users)
    .values({
      uid: `local_${crypto.randomUUID()}`,
      fullName: 'Priya Deshmukh',
      email: staffEmail,
      phone: '9820456712',
      passwordHash: staffPasswordHash,
      preferredLanguage: 'en',
    })
    .returning();

  const [staffMember] = await db
    .insert(businessMembers)
    .values({
      businessId,
      userId: staffUser.id,
      role: 'STAFF',
      jobTitle: 'Senior Specialist',
      permissions: { ...DEFAULT_STAFF_PERMISSIONS, reports: false, expenses: false },
      isActive: true,
    })
    .returning();

  // 2. Seed Customers
  const seededCustomers = await db
    .insert(customers)
    .values([
      {
        businessId,
        customerCode: 'CUST-1001',
        fullName: 'Aarav Sharma',
        mobile: '9845123401',
        email: 'aarav.sharma@example.in',
        address: 'Indiranagar 100ft Road, Bengaluru',
        notes: 'Prefers morning slots on weekends.',
        status: 'ACTIVE',
      },
      {
        businessId,
        customerCode: 'CUST-1002',
        fullName: 'Meera Nair',
        mobile: '9876543210',
        email: 'meera.nair@example.in',
        address: 'Koramangala 4th Block, Bengaluru',
        notes: 'Regular monthly member; prefers UPI billing.',
        status: 'ACTIVE',
      },
      {
        businessId,
        customerCode: 'CUST-1003',
        fullName: 'Rohan Kulkarni',
        mobile: '9820112233',
        email: 'rohan.k@example.in',
        address: 'HSR Layout Sector 2, Bengaluru',
        notes: 'Referred by Aarav Sharma.',
        status: 'ACTIVE',
      },
      {
        businessId,
        customerCode: 'CUST-1004',
        fullName: 'Ananya Verma',
        mobile: '9910445566',
        email: 'ananya.verma@example.in',
        address: 'Jayanagar 3rd Block, Bengaluru',
        notes: 'Sensitive skin products only.',
        status: 'ACTIVE',
      },
      {
        businessId,
        customerCode: 'CUST-1005',
        fullName: 'Vikramjit Gill',
        mobile: '9811778899',
        email: 'vikram.gill@example.in',
        address: 'Whitefield Main Road, Bengaluru',
        notes: 'Corporate group booking lead.',
        status: 'ACTIVE',
      },
    ])
    .returning();

  // 3. Seed Services
  const seededServices = await db
    .insert(services)
    .values([
      {
        businessId,
        name: 'Signature Haircut & Styling',
        category: 'Hair Care',
        description: 'Consultation, wash, tailored cut, and blow-dry finish.',
        price: '750.00',
        durationMinutes: 45,
        status: 'ACTIVE',
      },
      {
        businessId,
        name: 'Ayurvedic Scalp Therapy',
        category: 'Wellness',
        description: 'Warm herbal oil infusion massage with steam therapy.',
        price: '1200.00',
        durationMinutes: 60,
        status: 'ACTIVE',
      },
      {
        businessId,
        name: 'Express Glow Facial',
        category: 'Skin Care',
        description: 'Deep cleansing, botanical exfoliation, and hydrating mask.',
        price: '1650.00',
        durationMinutes: 60,
        status: 'ACTIVE',
      },
      {
        businessId,
        name: 'Classic Beard Grooming',
        category: 'Grooming',
        description: 'Precision trim, hot towel shave finish, and conditioning balm.',
        price: '450.00',
        durationMinutes: 30,
        status: 'ACTIVE',
      },
      {
        businessId,
        name: 'Keratin Smooth Treatment',
        category: 'Hair Care',
        description: 'Frizz-control keratin smoothing session with post-care serum.',
        price: '3800.00',
        durationMinutes: 120,
        status: 'ACTIVE',
      },
    ])
    .returning();

  // 4. Seed Products (with intentional low-stock items for alert testing)
  const seededProducts = await db
    .insert(products)
    .values([
      {
        businessId,
        name: 'Argan Botanical Hair Serum (100ml)',
        sku: 'SKU-SER-101',
        category: 'Hair Care',
        purchasePrice: '340.00',
        sellingPrice: '650.00',
        stockQuantity: 18,
        lowStockThreshold: 5,
        status: 'ACTIVE',
      },
      {
        businessId,
        name: 'Sulfate-Free Keratin Shampoo (250ml)',
        sku: 'SKU-SHP-102',
        category: 'Hair Care',
        purchasePrice: '420.00',
        sellingPrice: '890.00',
        stockQuantity: 3,
        lowStockThreshold: 6,
        status: 'ACTIVE',
      },
      {
        businessId,
        name: 'Cold-Pressed Beard Oil (50ml)',
        sku: 'SKU-BRD-103',
        category: 'Grooming',
        purchasePrice: '210.00',
        sellingPrice: '480.00',
        stockQuantity: 14,
        lowStockThreshold: 5,
        status: 'ACTIVE',
      },
      {
        businessId,
        name: 'Vitamin C Daily Cleanser (150ml)',
        sku: 'SKU-SKN-104',
        category: 'Skin Care',
        purchasePrice: '280.00',
        sellingPrice: '595.00',
        stockQuantity: 2,
        lowStockThreshold: 5,
        status: 'ACTIVE',
      },
    ])
    .returning();

  // 5. Seed Appointments (Today + Tomorrow + Past Completed)
  await db.insert(appointments).values([
    {
      businessId,
      bookingCode: 'BKG-1001',
      customerId: seededCustomers[0].id,
      serviceId: seededServices[0].id,
      staffMemberId: staffMember.id,
      appointmentDate: today,
      startTime: '10:00',
      endTime: '10:45',
      price: seededServices[0].price,
      status: 'CONFIRMED',
      notes: 'Requested matte finish styling.',
    },
    {
      businessId,
      bookingCode: 'BKG-1002',
      customerId: seededCustomers[1].id,
      serviceId: seededServices[2].id,
      staffMemberId: adminMemberId,
      appointmentDate: today,
      startTime: '11:30',
      endTime: '12:30',
      price: seededServices[2].price,
      status: 'CONFIRMED',
      notes: 'First session of monthly skin plan.',
    },
    {
      businessId,
      bookingCode: 'BKG-1003',
      customerId: seededCustomers[2].id,
      serviceId: seededServices[3].id,
      staffMemberId: staffMember.id,
      appointmentDate: today,
      startTime: '14:00',
      endTime: '14:30',
      price: seededServices[3].price,
      status: 'PENDING',
      notes: 'Walk-in confirmed by phone.',
    },
    {
      businessId,
      bookingCode: 'BKG-1004',
      customerId: seededCustomers[3].id,
      serviceId: seededServices[1].id,
      staffMemberId: staffMember.id,
      appointmentDate: getOffsetDateIST(1),
      startTime: '10:30',
      endTime: '11:30',
      price: seededServices[1].price,
      status: 'CONFIRMED',
      notes: 'Warm coconut-brahmi oil requested.',
    },
    {
      businessId,
      bookingCode: 'BKG-1005',
      customerId: seededCustomers[4].id,
      serviceId: seededServices[4].id,
      staffMemberId: adminMemberId,
      appointmentDate: getOffsetDateIST(-2),
      startTime: '15:00',
      endTime: '17:00',
      price: seededServices[4].price,
      status: 'COMPLETED',
      notes: 'Completed and billed.',
    },
  ]);

  // 6. Seed Invoices & Payments across recent weeks for real analytics charts
  const sampleInvoiceSpecs = [
    {
      number: `${biz?.invoicePrefix || 'BZS'}-1001`,
      customerId: seededCustomers[0].id,
      issueDate: today,
      method: 'UPI' as const,
      discountType: 'FLAT' as const,
      discountValue: 50,
      items: [
        { type: 'SERVICE' as const, service: seededServices[0], qty: 1 },
        { type: 'PRODUCT' as const, product: seededProducts[0], qty: 1 },
      ],
      payRatio: 1,
    },
    {
      number: `${biz?.invoicePrefix || 'BZS'}-1002`,
      customerId: seededCustomers[1].id,
      issueDate: getOffsetDateIST(-1),
      method: 'CARD' as const,
      discountType: 'PERCENT' as const,
      discountValue: 5,
      items: [
        { type: 'SERVICE' as const, service: seededServices[2], qty: 1 },
        { type: 'SERVICE' as const, service: seededServices[1], qty: 1 },
      ],
      payRatio: 1,
    },
    {
      number: `${biz?.invoicePrefix || 'BZS'}-1003`,
      customerId: seededCustomers[4].id,
      issueDate: getOffsetDateIST(-2),
      method: 'UPI' as const,
      discountType: 'FLAT' as const,
      discountValue: 200,
      items: [
        { type: 'SERVICE' as const, service: seededServices[4], qty: 1 },
        { type: 'PRODUCT' as const, product: seededProducts[1], qty: 1 },
      ],
      payRatio: 0.6, // Partially paid
    },
    {
      number: `${biz?.invoicePrefix || 'BZS'}-1004`,
      customerId: seededCustomers[2].id,
      issueDate: getOffsetDateIST(-8),
      method: 'CASH' as const,
      discountType: 'FLAT' as const,
      discountValue: 0,
      items: [
        { type: 'SERVICE' as const, service: seededServices[3], qty: 2 },
        { type: 'PRODUCT' as const, product: seededProducts[2], qty: 1 },
      ],
      payRatio: 1,
    },
    {
      number: `${biz?.invoicePrefix || 'BZS'}-1005`,
      customerId: seededCustomers[3].id,
      issueDate: getOffsetDateIST(-18),
      method: 'UPI' as const,
      discountType: 'FLAT' as const,
      discountValue: 100,
      items: [{ type: 'SERVICE' as const, service: seededServices[2], qty: 1 }],
      payRatio: 0, // Unpaid pending balance
    },
    {
      number: `${biz?.invoicePrefix || 'BZS'}-1006`,
      customerId: seededCustomers[1].id,
      issueDate: getOffsetDateIST(-35),
      method: 'CARD' as const,
      discountType: 'FLAT' as const,
      discountValue: 0,
      items: [
        { type: 'SERVICE' as const, service: seededServices[4], qty: 1 },
        { type: 'SERVICE' as const, service: seededServices[0], qty: 1 },
      ],
      payRatio: 1,
    },
  ];

  for (const spec of sampleInvoiceSpecs) {
    const lineItems = spec.items.map((entry) => {
      if (entry.type === 'SERVICE' && entry.service) {
        const unitPrice = Number(entry.service.price);
        return {
          itemType: 'SERVICE',
          serviceId: entry.service.id,
          productId: null as number | null,
          description: entry.service.name,
          quantity: entry.qty,
          unitPrice,
          lineTotal: unitPrice * entry.qty,
        };
      }
      const prod = entry.product!;
      const unitPrice = Number(prod.sellingPrice);
      return {
        itemType: 'PRODUCT',
        serviceId: null as number | null,
        productId: prod.id,
        description: prod.name,
        quantity: entry.qty,
        unitPrice,
        lineTotal: unitPrice * entry.qty,
      };
    });

    const preCalc = calculateInvoiceTotals({
      items: lineItems.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice })),
      discountType: spec.discountType,
      discountValue: spec.discountValue,
      taxRate,
      amountPaid: 0,
    });

    const paidAmount = Math.round(preCalc.totalAmount * spec.payRatio * 100) / 100;
    const finalCalc = calculateInvoiceTotals({
      items: lineItems.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice })),
      discountType: spec.discountType,
      discountValue: spec.discountValue,
      taxRate,
      amountPaid: paidAmount,
    });

    const [createdInv] = await db
      .insert(invoices)
      .values({
        businessId,
        invoiceNumber: spec.number,
        customerId: spec.customerId,
        issueDate: spec.issueDate,
        dueDate: spec.issueDate,
        subtotal: finalCalc.subtotal.toFixed(2),
        discountType: spec.discountType,
        discountValue: spec.discountValue.toFixed(2),
        discountAmount: finalCalc.discountAmount.toFixed(2),
        taxRate: taxRate.toFixed(2),
        taxAmount: finalCalc.taxAmount.toFixed(2),
        totalAmount: finalCalc.totalAmount.toFixed(2),
        amountPaid: finalCalc.amountPaid.toFixed(2),
        balanceDue: finalCalc.balanceDue.toFixed(2),
        paymentStatus: finalCalc.paymentStatus,
        paymentMethod: spec.method,
        createdByUserId: ownerUserId,
      })
      .returning();

    await db.insert(invoiceItems).values(
      lineItems.map((li) => ({
        invoiceId: createdInv.id,
        businessId,
        itemType: li.itemType,
        serviceId: li.serviceId,
        productId: li.productId,
        description: li.description,
        quantity: li.quantity,
        unitPrice: li.unitPrice.toFixed(2),
        lineTotal: li.lineTotal.toFixed(2),
      })),
    );

    if (finalCalc.amountPaid > 0) {
      await db.insert(payments).values({
        businessId,
        invoiceId: createdInv.id,
        amount: finalCalc.amountPaid.toFixed(2),
        paymentMethod: spec.method,
        referenceNumber: `${spec.method}-${createdInv.id}092`,
        notes: 'Recorded during invoice settlement.',
        recordedByUserId: ownerUserId,
      });
    }
  }

  await db
    .update(businesses)
    .set({ nextInvoiceNumber: 1007, updatedAt: new Date() })
    .where(eq(businesses.id, businessId));

  // 7. Seed Expenses
  await db.insert(expenses).values([
    {
      businessId,
      name: 'Studio Commercial Rent',
      category: 'Rent',
      amount: '18500.00',
      expenseDate: getOffsetDateIST(-4),
      paymentMethod: 'UPI',
      description: 'Monthly commercial premises lease payment.',
      recordedByUserId: ownerUserId,
    },
    {
      businessId,
      name: 'BESCOM Electricity & Water Bill',
      category: 'Utilities',
      amount: '3420.00',
      expenseDate: getOffsetDateIST(-3),
      paymentMethod: 'UPI',
      description: 'Monthly power & water utility settlement.',
      recordedByUserId: ownerUserId,
    },
    {
      businessId,
      name: 'Organic Hair & Skincare Consumables',
      category: 'Supplies',
      amount: '4850.00',
      expenseDate: getOffsetDateIST(-1),
      paymentMethod: 'CARD',
      description: 'Backbar shampoo, towels, and botanical treatment packs.',
      recordedByUserId: ownerUserId,
    },
    {
      businessId,
      name: 'Local Instagram & Google Ads Boost',
      category: 'Marketing',
      amount: '2200.00',
      expenseDate: getOffsetDateIST(-10),
      paymentMethod: 'CARD',
      description: 'Neighborhood weekend appointment campaign.',
      recordedByUserId: ownerUserId,
    },
    {
      businessId,
      name: 'Previous Month Consumables Restock',
      category: 'Supplies',
      amount: '3900.00',
      expenseDate: getOffsetDateIST(-34),
      paymentMethod: 'CASH',
      description: 'Disposables and salon consumables.',
      recordedByUserId: ownerUserId,
    },
  ]);

  return {
    seeded: true,
    summary: 'Loaded 5 customers, 5 services, 4 products, 5 appointments, 6 invoices, and 5 expenses.',
  };
}
