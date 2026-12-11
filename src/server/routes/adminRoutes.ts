import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router } from 'express';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  businessMembers,
  businesses,
  DEFAULT_STAFF_PERMISSIONS,
  FULL_ADMIN_PERMISSIONS,
  users,
} from '../../db/schema.ts';
import { requireAdmin, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { seedSampleBusinessData } from '../services/seedService.ts';
import {
  isValidGstin,
  isValidIndianMobile,
  normalizeIndianMobile,
  roundCurrency,
} from '../utils/domain.ts';
import { AppError, asyncHandler } from '../utils/errors.ts';

export const adminRouter = Router();

const permissionsSchema = z.object({
  customers: z.boolean().default(true),
  appointments: z.boolean().default(true),
  services: z.boolean().default(true),
  products: z.boolean().default(true),
  billing: z.boolean().default(true),
  expenses: z.boolean().default(false),
  reports: z.boolean().default(false),
});

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  phone: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidIndianMobile(v), 'Enter a valid 10-digit Indian mobile number'),
  password: z.string().min(8, 'Temporary password must be at least 8 characters').max(100),
  role: z.enum(['ADMIN', 'STAFF']).default('STAFF'),
  jobTitle: z.string().trim().min(2).max(80).default('Staff Member'),
  permissions: permissionsSchema.optional(),
});

const updateStaffSchema = z.object({
  role: z.enum(['ADMIN', 'STAFF']).optional(),
  jobTitle: z.string().trim().min(2).max(80).optional(),
  permissions: permissionsSchema.optional(),
  isActive: z.boolean().optional(),
});

const businessSettingsSchema = z.object({
  name: z.string().trim().min(2, 'Business name is required').max(120),
  category: z.string().trim().min(2).max(60),
  tagline: z
    .string()
    .trim()
    .max(180)
    .optional()
    .nullable()
    .transform((v) => v || null),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || isValidIndianMobile(v), 'Enter a valid 10-digit Indian mobile number'),
  email: z
    .string()
    .trim()
    .email('Invalid business email')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v ? v.toLowerCase() : null)),
  address: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((v) => v || null),
  city: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => v || null),
  state: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => v || null),
  pincode: z
    .string()
    .trim()
    .max(12)
    .optional()
    .nullable()
    .transform((v) => v || null),
  invoicePrefix: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .regex(/^[A-Za-z0-9-]+$/, 'Invoice prefix can only contain letters, numbers, and hyphens')
    .transform((v) => v.toUpperCase()),
  taxEnabled: z.boolean().default(false),
  taxLabel: z.string().trim().min(1).max(30).default('Tax'),
  taxRate: z.coerce.number().min(0).max(50).default(0),
  gstin: z
    .string()
    .trim()
    .optional()
    .nullable()
    .or(z.literal(''))
    .refine((v) => !v || isValidGstin(v), 'GSTIN must be a valid 15-character Indian GSTIN (e.g. 29ABCDE1234F1Z5)')
    .transform((v) => (v ? v.toUpperCase() : null)),
});

// ==========================================
// 1. STAFF MANAGEMENT
// ==========================================
// Allow authenticated users to list team members (needed for appointment staff dropdown)
adminRouter.get(
  '/staff',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;

    const rows = await db
      .select({
        id: businessMembers.id,
        userId: businessMembers.userId,
        role: businessMembers.role,
        jobTitle: businessMembers.jobTitle,
        permissions: businessMembers.permissions,
        isActive: businessMembers.isActive,
        createdAt: businessMembers.createdAt,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
      })
      .from(businessMembers)
      .innerJoin(users, eq(businessMembers.userId, users.id))
      .where(eq(businessMembers.businessId, businessId));

    res.json({ data: rows });
  }),
);

adminRouter.post(
  '/staff',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const data = createStaffSchema.parse(req.body);

    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, data.email))
      .limit(1);

    if (existingUser.length > 0) {
      throw new AppError(
        409,
        'An account with this email already exists. Use a unique email for the staff member.',
        'EMAIL_EXISTS',
      );
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const normalizedPhone = data.phone ? normalizeIndianMobile(data.phone) : null;

    const [createdUser] = await db
      .insert(users)
      .values({
        uid: `local_${crypto.randomUUID()}`,
        fullName: data.fullName,
        email: data.email,
        phone: normalizedPhone,
        passwordHash,
        preferredLanguage: 'en',
      })
      .returning();

    const resolvedPermissions =
      data.role === 'ADMIN'
        ? FULL_ADMIN_PERMISSIONS
        : { ...DEFAULT_STAFF_PERMISSIONS, ...(data.permissions || {}) };

    const [createdMember] = await db
      .insert(businessMembers)
      .values({
        businessId,
        userId: createdUser.id,
        role: data.role,
        jobTitle: data.jobTitle,
        permissions: resolvedPermissions,
        isActive: true,
      })
      .returning();

    res.status(201).json({
      data: {
        id: createdMember.id,
        userId: createdUser.id,
        fullName: createdUser.fullName,
        email: createdUser.email,
        phone: createdUser.phone,
        role: createdMember.role,
        jobTitle: createdMember.jobTitle,
        permissions: createdMember.permissions,
        isActive: createdMember.isActive,
      },
    });
  }),
);

adminRouter.put(
  '/staff/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      throw new AppError(400, 'Invalid staff member ID.', 'INVALID_ID');
    }
    const data = updateStaffSchema.parse(req.body);

    const [existing] = await db
      .select()
      .from(businessMembers)
      .where(and(eq(businessMembers.id, memberId), eq(businessMembers.businessId, businessId)))
      .limit(1);

    if (!existing) throw new AppError(404, 'Staff member not found.', 'NOT_FOUND');

    // Prevent owner/admin from locking themselves out
    if (existing.id === req.auth!.membershipId && (data.isActive === false || data.role === 'STAFF')) {
      throw new AppError(
        400,
        'You cannot deactivate your own account or downgrade your own admin role.',
        'SELF_LOCKOUT_PREVENTED',
      );
    }

    const nextRole = data.role ?? existing.role;
    const nextPermissions =
      nextRole === 'ADMIN'
        ? FULL_ADMIN_PERMISSIONS
        : data.permissions
          ? { ...DEFAULT_STAFF_PERMISSIONS, ...data.permissions }
          : existing.permissions;

    const [updated] = await db
      .update(businessMembers)
      .set({
        role: nextRole,
        jobTitle: data.jobTitle ?? existing.jobTitle,
        permissions: nextPermissions,
        isActive: data.isActive ?? existing.isActive,
        updatedAt: new Date(),
      })
      .where(and(eq(businessMembers.id, memberId), eq(businessMembers.businessId, businessId)))
      .returning();

    res.json({ data: updated });
  }),
);

adminRouter.delete(
  '/staff/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const businessId = req.auth!.businessId;
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      throw new AppError(400, 'Invalid staff member ID.', 'INVALID_ID');
    }

    if (memberId === req.auth!.membershipId) {
      throw new AppError(400, 'You cannot remove your own admin membership.', 'SELF_DELETE_PREVENTED');
    }

    const [deleted] = await db
      .delete(businessMembers)
      .where(and(eq(businessMembers.id, memberId), eq(businessMembers.businessId, businessId)))
      .returning({ id: businessMembers.id });

    if (!deleted) throw new AppError(404, 'Staff member not found.', 'NOT_FOUND');

    res.json({ success: true, id: deleted.id });
  }),
);

// ==========================================
// 2. BUSINESS SETTINGS
// ==========================================
adminRouter.get(
  '/business/settings',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [biz] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, req.auth!.businessId))
      .limit(1);

    if (!biz) throw new AppError(404, 'Business not found.', 'NOT_FOUND');
    res.json({ data: biz });
  }),
);

adminRouter.put(
  '/business/settings',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const data = businessSettingsSchema.parse(req.body);

    const [updated] = await db
      .update(businesses)
      .set({
        name: data.name,
        category: data.category,
        tagline: data.tagline,
        phone: data.phone ? normalizeIndianMobile(data.phone) : null,
        email: data.email,
        address: data.address,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        invoicePrefix: data.invoicePrefix,
        taxEnabled: data.taxEnabled,
        taxLabel: data.taxLabel,
        taxRate: roundCurrency(data.taxEnabled ? data.taxRate : 0).toFixed(2),
        gstin: data.gstin,
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, req.auth!.businessId))
      .returning();

    res.json({ data: updated });
  }),
);

// ==========================================
// 3. DEVELOPMENT SAMPLE DATA SEEDER (OPT-IN)
// ==========================================
adminRouter.post(
  '/dev/seed',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const result = await seedSampleBusinessData(
      req.auth!.businessId,
      req.auth!.userId,
      req.auth!.membershipId,
    );
    res.json(result);
  }),
);
