import 'dotenv/config';
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { eq, inArray } from 'drizzle-orm';
import { createApp } from '../src/server/app.ts';
import { db } from '../src/db/index.ts';
import { businesses, users } from '../src/db/schema.ts';
import {
  calculateInvoiceTotals,
  doTimeSlotsOverlap,
  isValidGstin,
  isValidIndianMobile,
  normalizeIndianMobile,
} from '../src/server/utils/domain.ts';

const app = createApp();
const runId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

// Track created tenant IDs for clean teardown
const createdBusinessIds: number[] = [];
const createdUserEmails: string[] = [];

describe('BizSaathi Domain Unit Tests', () => {
  it('validates and normalizes Indian mobile numbers and rejects invalid numbers', () => {
    expect(isValidIndianMobile('9845123401')).toBe(true);
    expect(isValidIndianMobile('+91 98451 23401')).toBe(true);
    expect(normalizeIndianMobile('+91 98451-23401')).toBe('9845123401');
    expect(isValidIndianMobile('1234567890')).toBe(false);
    expect(isValidIndianMobile('98451')).toBe(false);
  });

  it('validates Indian 15-character GSTIN format accurately', () => {
    expect(isValidGstin('29ABCDE1234F1Z5')).toBe(true);
    expect(isValidGstin('INVALID-GSTIN')).toBe(false);
  });

  it('detects overlapping time slots while allowing adjacent slots', () => {
    expect(doTimeSlotsOverlap('10:00', '11:00', '10:30', '11:30')).toBe(true);
    expect(doTimeSlotsOverlap('10:00', '11:00', '10:00', '10:30')).toBe(true);
    expect(doTimeSlotsOverlap('10:00', '10:45', '10:45', '11:30')).toBe(false);
    expect(doTimeSlotsOverlap('11:00', '12:00', '09:00', '10:00')).toBe(false);
  });

  it('calculates invoice subtotals, flat/percent discounts, tax, and payment statuses deterministically', () => {
    const res1 = calculateInvoiceTotals({
      items: [
        { quantity: 2, unitPrice: 500 },
        { quantity: 1, unitPrice: 300 },
      ],
      discountType: 'PERCENT',
      discountValue: 10,
      taxRate: 18,
      amountPaid: 500,
    });
    expect(res1.subtotal).toBe(1300);
    expect(res1.discountAmount).toBe(130);
    expect(res1.taxableAmount).toBe(1170);
    expect(res1.taxAmount).toBe(210.6);
    expect(res1.totalAmount).toBe(1380.6);
    expect(res1.balanceDue).toBe(880.6);
    expect(res1.paymentStatus).toBe('PARTIALLY_PAID');

    const res2 = calculateInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 1000 }],
      discountType: 'FLAT',
      discountValue: 100,
      taxRate: 0,
      amountPaid: 900,
    });
    expect(res2.totalAmount).toBe(900);
    expect(res2.balanceDue).toBe(0);
    expect(res2.paymentStatus).toBe('PAID');
  });
});

describe('BizSaathi End-to-End API & Multi-Tenant PostgreSQL Tests', () => {
  const bizAEmail = `owner_a_${runId}@bizsaathi.test`;
  const bizBEmail = `owner_b_${runId}@bizsaathi.test`;
  const staffAEmail = `staff_a_${runId}@bizsaathi.test`;
  const password = 'TestPassword@123';

  let tokenA = '';
  let tokenB = '';
  let staffTokenA = '';
  let staffMemberIdA = 0;
  let customerIdA = 0;
  let serviceIdA = 0;
  let productIdA = 0;
  let appointmentIdA = 0;
  let invoiceIdA = 0;

  afterAll(async () => {
    // Clean up only records created during this test run
    if (createdBusinessIds.length > 0) {
      await db.delete(businesses).where(inArray(businesses.id, createdBusinessIds));
    }
    if (createdUserEmails.length > 0) {
      await db.delete(users).where(inArray(users.email, createdUserEmails));
    }
  });

  it('registers Business A and Business B with BCrypt hashing and hides password hashes', async () => {
    const resA = await request(app).post('/api/auth/register').send({
      fullName: 'Kavita Owner',
      email: bizAEmail,
      phone: '9845011111',
      password,
      businessName: 'Prakriti Studio Test',
      businessCategory: 'Salon & Barber',
      city: 'Bengaluru',
      includeSampleData: false,
    });

    expect(resA.status).toBe(201);
    expect(resA.body.token).toMatch(/^bzs_/);
    expect(resA.body.user.email).toBe(bizAEmail);
    expect(resA.body.user.passwordHash).toBeUndefined();
    expect(resA.body.membership.role).toBe('ADMIN');
    tokenA = resA.body.token;
    createdBusinessIds.push(resA.body.business.id);
    createdUserEmails.push(bizAEmail);

    const resB = await request(app).post('/api/auth/register').send({
      fullName: 'Vikram Owner',
      email: bizBEmail,
      phone: '9845022222',
      password,
      businessName: 'Repair Hub Test',
      businessCategory: 'Repair Shop',
      includeSampleData: false,
    });

    expect(resB.status).toBe(201);
    tokenB = resB.body.token;
    createdBusinessIds.push(resB.body.business.id);
    createdUserEmails.push(bizBEmail);
  });

  it('authenticates valid credentials on login and rejects invalid passwords', async () => {
    const badLogin = await request(app).post('/api/auth/login').send({
      email: bizAEmail,
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: bizAEmail,
      password,
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.token).toMatch(/^bzs_/);
    tokenA = goodLogin.body.token;
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(401);
  });

  it('enforces server-side RBAC role and granular staff permissions', async () => {
    // Admin creates a STAFF user with customers/appointments enabled, but reports/expenses disabled
    const staffRes = await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        fullName: 'Riya Front Desk',
        email: staffAEmail,
        phone: '9845033333',
        password,
        role: 'STAFF',
        jobTitle: 'Receptionist',
        permissions: {
          customers: true,
          appointments: true,
          services: true,
          products: false,
          billing: true,
          expenses: false,
          reports: false,
        },
      });
    expect(staffRes.status).toBe(201);
    staffMemberIdA = staffRes.body.data.id;
    createdUserEmails.push(staffAEmail);

    // Log in as Staff
    const staffLogin = await request(app).post('/api/auth/login').send({
      email: staffAEmail,
      password,
    });
    expect(staffLogin.status).toBe(200);
    expect(staffLogin.body.membership.role).toBe('STAFF');
    staffTokenA = staffLogin.body.token;

    // Staff CANNOT update admin business settings
    const settingsAttempt = await request(app)
      .put('/api/business/settings')
      .set('Authorization', `Bearer ${staffTokenA}`)
      .send({
        name: 'Hijacked Name',
        category: 'Salon & Barber',
        invoicePrefix: 'HJK',
      });
    expect(settingsAttempt.status).toBe(403);

    // Staff CANNOT access reports (permission disabled)
    const reportsAttempt = await request(app)
      .get('/api/reports')
      .set('Authorization', `Bearer ${staffTokenA}`);
    expect(reportsAttempt.status).toBe(403);

    // Staff CAN access customers (permission enabled)
    const customersAllowed = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${staffTokenA}`);
    expect(customersAllowed.status).toBe(200);
  });

  it('performs full Customer CRUD and rejects invalid mobile numbers', async () => {
    // Invalid mobile rejected
    const badMobile = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ fullName: 'Invalid Phone', mobile: '12345' });
    expect(badMobile.status).toBe(400);

    // Create customer
    const createRes = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        fullName: 'Aarav Integration',
        mobile: '9876500001',
        email: 'aarav.int@example.in',
        address: 'Indiranagar, Bengaluru',
      });
    expect(createRes.status).toBe(201);
    customerIdA = createRes.body.data.id;

    // Update customer
    const updateRes = await request(app)
      .put(`/api/customers/${customerIdA}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        fullName: 'Aarav Integration Updated',
        mobile: '9876500001',
        email: 'aarav.int@example.in',
        notes: 'VIP client',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.fullName).toBe('Aarav Integration Updated');

    // Create & delete a disposable customer
    const tempCust = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ fullName: 'Temp Delete', mobile: '9876500002' });
    expect(tempCust.status).toBe(201);

    const delRes = await request(app)
      .delete(`/api/customers/${tempCust.body.data.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delRes.status).toBe(200);
  });

  it('creates services/products and enforces appointment overlap prevention for the same staff member', async () => {
    const svcRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Signature Cut',
        category: 'Hair',
        price: 800,
        durationMinutes: 60,
      });
    expect(svcRes.status).toBe(201);
    serviceIdA = svcRes.body.data.id;

    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Botanical Serum',
        sku: `SER-${runId.slice(-6)}`,
        purchasePrice: 300,
        sellingPrice: 600,
        stockQuantity: 10,
        lowStockThreshold: 3,
      });
    expect(prodRes.status).toBe(201);
    productIdA = prodRes.body.data.id;

    // Book 10:00-11:00
    const apt1 = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        customerId: customerIdA,
        serviceId: serviceIdA,
        staffMemberId: staffMemberIdA,
        appointmentDate: '2026-12-20',
        startTime: '10:00',
        endTime: '11:00',
      });
    expect(apt1.status).toBe(201);
    appointmentIdA = apt1.body.data.id;

    // Attempt overlapping 10:30-11:30 for SAME staff -> MUST FAIL 409
    const overlap = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        customerId: customerIdA,
        serviceId: serviceIdA,
        staffMemberId: staffMemberIdA,
        appointmentDate: '2026-12-20',
        startTime: '10:30',
        endTime: '11:30',
      });
    expect(overlap.status).toBe(409);
    expect(overlap.body.code).toBe('STAFF_SLOT_OVERLAP');

    // Adjacent 11:00-12:00 for SAME staff -> MUST SUCCEED
    const adjacent = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        customerId: customerIdA,
        serviceId: serviceIdA,
        staffMemberId: staffMemberIdA,
        appointmentDate: '2026-12-20',
        startTime: '11:00',
        endTime: '12:00',
      });
    expect(adjacent.status).toBe(201);
  });

  it('computes invoice totals accurately, deducts stock, and settles partial/full payments', async () => {
    // 1x Service (800) + 2x Product (600 each = 1200) => Subtotal 2000
    // Discount 10% (200) => Taxable 1800
    // Tax 18% (324) => Total 2124
    // Initial payment 1000 => Balance 1124, PARTIALLY_PAID
    const invRes = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        customerId: customerIdA,
        discountType: 'PERCENT',
        discountValue: 10,
        applyTax: true,
        taxRate: 18,
        paymentMethod: 'UPI',
        paymentStatus: 'PARTIALLY_PAID',
        amountPaid: 1000,
        items: [
          { itemType: 'SERVICE', serviceId: serviceIdA, quantity: 1 },
          { itemType: 'PRODUCT', productId: productIdA, quantity: 2 },
        ],
      });

    expect(invRes.status).toBe(201);
    invoiceIdA = invRes.body.data.id;
    expect(Number(invRes.body.data.subtotal)).toBe(2000);
    expect(Number(invRes.body.data.discountAmount)).toBe(200);
    expect(Number(invRes.body.data.taxAmount)).toBe(324);
    expect(Number(invRes.body.data.totalAmount)).toBe(2124);
    expect(Number(invRes.body.data.balanceDue)).toBe(1124);
    expect(invRes.body.data.paymentStatus).toBe('PARTIALLY_PAID');

    // Verify stock was decremented from 10 to 8
    const prodList = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${tokenA}`);
    const prod = prodList.body.data.find((p: { id: number }) => p.id === productIdA);
    expect(prod.stockQuantity).toBe(8);

    // Reject overpayment
    const overpay = await request(app)
      .post(`/api/invoices/${invoiceIdA}/payments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amount: 5000, paymentMethod: 'CASH' });
    expect(overpay.status).toBe(400);

    // Pay remaining 1124 -> PAID
    const settle = await request(app)
      .post(`/api/invoices/${invoiceIdA}/payments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amount: 1124, paymentMethod: 'CARD', referenceNumber: 'CARD-991' });
    expect(settle.status).toBe(201);
    expect(settle.body.invoice.paymentStatus).toBe('PAID');
    expect(Number(settle.body.invoice.balanceDue)).toBe(0);
  });

  it('strictly isolates data between Business A and Business B', async () => {
    // Business B tries to read Business A's customer -> 404
    const readCross = await request(app)
      .get(`/api/customers/${customerIdA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(readCross.status).toBe(404);

    // Business B tries to read Business A's invoice -> 404
    const invCross = await request(app)
      .get(`/api/invoices/${invoiceIdA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(invCross.status).toBe(404);

    // Business B tries to cancel Business A's appointment -> 404
    const aptCross = await request(app)
      .patch(`/api/appointments/${appointmentIdA}/status`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ status: 'CANCELLED' });
    expect(aptCross.status).toBe(404);

    // Business B dashboard shows 0 revenue & 0 customers (no leakage from Business A)
    const dashB = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(dashB.status).toBe(200);
    expect(dashB.body.kpis.totalRevenue).toBe(0);
    expect(dashB.body.kpis.totalCustomers).toBe(0);
  });

  it('rejects invalid business settings (malformed GSTIN) and invalid IDs', async () => {
    const badGstin = await request(app)
      .put('/api/business/settings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Prakriti Studio Test',
        category: 'Salon & Barber',
        invoicePrefix: 'PRK',
        gstin: 'BADGST123',
      });
    expect(badGstin.status).toBe(400);

    const badId = await request(app)
      .get('/api/customers/not-a-number')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(badId.status).toBe(400);
  });
});

void eq;
