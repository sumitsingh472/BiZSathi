import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  businessMembers,
  businesses,
  FULL_ADMIN_PERMISSIONS,
  users,
} from '../../db/schema.ts';
import {
  createSessionToken,
  hashToken,
  requireAuth,
  revokeSessionToken,
  type AuthRequest,
} from '../middleware/auth.ts';
import { seedSampleBusinessData } from '../services/seedService.ts';
import { isValidIndianMobile, normalizeIndianMobile } from '../utils/domain.ts';
import { AppError, asyncHandler } from '../utils/errors.ts';

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  phone: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidIndianMobile(v), 'Enter a valid 10-digit Indian mobile number'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  businessName: z.string().trim().min(2, 'Business name must be at least 2 characters').max(120),
  businessCategory: z.string().trim().min(2).max(60).default('Salon & Barber'),
  city: z.string().trim().max(80).optional(),
  includeSampleData: z.boolean().optional().default(false),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  token: z.string().trim().min(10, 'Invalid reset token'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(100),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || isValidIndianMobile(v), 'Enter a valid 10-digit Indian mobile number'),
  preferredLanguage: z.enum(['en', 'hi']).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(100),
});

async function buildSessionPayload(userId: number, businessId: number) {
  const [userRow] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      avatarUrl: users.avatarUrl,
      preferredLanguage: users.preferredLanguage,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const [bizRow] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1);

  const [membership] = await db
    .select({
      id: businessMembers.id,
      role: businessMembers.role,
      jobTitle: businessMembers.jobTitle,
      permissions: businessMembers.permissions,
    })
    .from(businessMembers)
    .where(eq(businessMembers.userId, userId))
    .limit(1);

  return {
    user: userRow,
    business: bizRow,
    membership,
  };
}

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const data = registerSchema.parse(req.body);

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, data.email))
      .limit(1);

    if (existing.length > 0) {
      throw new AppError(409, 'An account with this email already exists.', 'EMAIL_EXISTS');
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

    const [createdBusiness] = await db
      .insert(businesses)
      .values({
        name: data.businessName,
        category: data.businessCategory,
        phone: normalizedPhone,
        email: data.email,
        city: data.city || null,
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        ownerId: createdUser.id,
      })
      .returning();

    const [createdMember] = await db
      .insert(businessMembers)
      .values({
        businessId: createdBusiness.id,
        userId: createdUser.id,
        role: 'ADMIN',
        jobTitle: 'Owner',
        permissions: FULL_ADMIN_PERMISSIONS,
        isActive: true,
      })
      .returning();

    if (data.includeSampleData) {
      await seedSampleBusinessData(createdBusiness.id, createdUser.id, createdMember.id);
    }

    const token = await createSessionToken(createdUser.id);
    const payload = await buildSessionPayload(createdUser.id, createdBusiness.id);

    res.status(201).json({
      token,
      ...payload,
    });
  }),
);

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);

    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.email, data.email))
      .limit(1);

    if (!userRow || !userRow.passwordHash) {
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const passwordValid = await bcrypt.compare(data.password, userRow.passwordHash);
    if (!passwordValid) {
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const [membership] = await db
      .select()
      .from(businessMembers)
      .where(eq(businessMembers.userId, userRow.id))
      .limit(1);

    if (!membership || !membership.isActive) {
      throw new AppError(
        403,
        'Your staff account is inactive. Please contact your business administrator.',
        'ACCOUNT_INACTIVE',
      );
    }

    const token = await createSessionToken(userRow.id);
    const payload = await buildSessionPayload(userRow.id, membership.businessId);

    res.json({
      token,
      ...payload,
    });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer bzs_')) {
      const token = authHeader.slice('Bearer '.length).trim();
      await revokeSessionToken(token);
    }
    res.json({ success: true });
  }),
);

authRouter.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const data = forgotPasswordSchema.parse(req.body);
    const [userRow] = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, data.email))
      .limit(1);

    // Always return a generic response if user doesn't exist to prevent email enumeration in production.
    if (!userRow) {
      res.json({
        message: 'If an account matches that email, password reset instructions have been prepared.',
      });
      return;
    }

    const rawResetToken = crypto.randomBytes(20).toString('hex');
    const resetTokenHash = hashToken(rawResetToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await db
      .update(users)
      .set({
        resetTokenHash,
        resetTokenExpiresAt: expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userRow.id));

    const isProd = process.env.NODE_ENV === 'production';
    res.json({
      message: 'Password reset token generated. Valid for 30 minutes.',
      ...(!isProd ? { devResetToken: rawResetToken } : {}),
    });
  }),
);

authRouter.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const data = resetPasswordSchema.parse(req.body);
    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.email, data.email))
      .limit(1);

    if (
      !userRow ||
      !userRow.resetTokenHash ||
      !userRow.resetTokenExpiresAt ||
      userRow.resetTokenExpiresAt < new Date()
    ) {
      throw new AppError(400, 'Reset token is invalid or has expired.', 'INVALID_RESET_TOKEN');
    }

    const incomingHash = hashToken(data.token);
    if (incomingHash !== userRow.resetTokenHash) {
      throw new AppError(400, 'Reset token is invalid or has expired.', 'INVALID_RESET_TOKEN');
    }

    const newHash = await bcrypt.hash(data.newPassword, 10);
    await db
      .update(users)
      .set({
        passwordHash: newHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userRow.id));

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const payload = await buildSessionPayload(req.auth!.userId, req.auth!.businessId);
    res.json(payload);
  }),
);

authRouter.put(
  '/profile',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const data = updateProfileSchema.parse(req.body);
    const normalizedPhone = data.phone ? normalizeIndianMobile(data.phone) : null;

    const [updated] = await db
      .update(users)
      .set({
        fullName: data.fullName,
        phone: normalizedPhone,
        ...(data.preferredLanguage ? { preferredLanguage: data.preferredLanguage } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.auth!.userId))
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        preferredLanguage: users.preferredLanguage,
        createdAt: users.createdAt,
      });

    res.json({ user: updated });
  }),
);

authRouter.put(
  '/change-password',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const data = changePasswordSchema.parse(req.body);

    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.auth!.userId))
      .limit(1);

    if (!userRow) {
      throw new AppError(404, 'User not found.', 'NOT_FOUND');
    }

    if (userRow.passwordHash) {
      const ok = await bcrypt.compare(data.currentPassword, userRow.passwordHash);
      if (!ok) {
        throw new AppError(400, 'Current password is incorrect.', 'INVALID_PASSWORD');
      }
    }

    const newHash = await bcrypt.hash(data.newPassword, 10);
    await db
      .update(users)
      .set({ passwordHash: newHash, updatedAt: new Date() })
      .where(eq(users.id, userRow.id));

    res.json({ message: 'Password updated successfully.' });
  }),
);
