import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  businessMembers,
  businesses,
  DEFAULT_STAFF_PERMISSIONS,
  FULL_ADMIN_PERMISSIONS,
  sessions,
  users,
  type StaffPermissions,
} from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { AppError } from '../utils/errors.ts';

export interface AuthContext {
  userId: number;
  uid: string;
  email: string;
  fullName: string;
  businessId: number;
  membershipId: number;
  role: 'ADMIN' | 'STAFF';
  permissions: StaffPermissions;
  authProvider: 'session' | 'firebase';
}

export interface AuthRequest extends Request {
  auth?: AuthContext;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createSessionToken(userId: number): Promise<string> {
  const rawToken = `bzs_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await db.insert(sessions).values({
    tokenHash,
    userId,
    expiresAt,
  });

  return rawToken;
}

export async function revokeSessionToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

async function resolveUserContext(
  userId: number,
  authProvider: 'session' | 'firebase',
): Promise<AuthContext | null> {
  const [userRow] = await db
    .select({
      id: users.id,
      uid: users.uid,
      email: users.email,
      fullName: users.fullName,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!userRow) return null;

  const memberships = await db
    .select({
      id: businessMembers.id,
      businessId: businessMembers.businessId,
      role: businessMembers.role,
      permissions: businessMembers.permissions,
      isActive: businessMembers.isActive,
    })
    .from(businessMembers)
    .where(and(eq(businessMembers.userId, userRow.id), eq(businessMembers.isActive, true)))
    .limit(1);

  const membership = memberships[0];
  if (!membership) return null;

  const role = membership.role === 'ADMIN' ? 'ADMIN' : 'STAFF';
  const permissions: StaffPermissions =
    role === 'ADMIN'
      ? FULL_ADMIN_PERMISSIONS
      : { ...DEFAULT_STAFF_PERMISSIONS, ...(membership.permissions || {}) };

  return {
    userId: userRow.id,
    uid: userRow.uid,
    email: userRow.email,
    fullName: userRow.fullName,
    businessId: membership.businessId,
    membershipId: membership.id,
    role,
    permissions,
    authProvider,
  };
}

export async function syncFirebaseUserAndBusiness(decoded: {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
}) {
  const email = (decoded.email || `${decoded.uid}@users.bizsaathi.local`).toLowerCase();
  const displayName = decoded.name?.trim() || email.split('@')[0] || 'Business Owner';

  // Atomic upsert by Firebase UID or existing email
  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  let userRow = existingByEmail[0];
  if (userRow) {
    const [updated] = await db
      .update(users)
      .set({
        uid: decoded.uid,
        avatarUrl: decoded.picture ?? userRow.avatarUrl,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userRow.id))
      .returning();
    userRow = updated;
  } else {
    const [inserted] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        fullName: displayName,
        avatarUrl: decoded.picture ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();
    userRow = inserted;
  }

  // Ensure user belongs to at least one business workspace
  const existingMembership = await db
    .select()
    .from(businessMembers)
    .where(and(eq(businessMembers.userId, userRow.id), eq(businessMembers.isActive, true)))
    .limit(1);

  if (existingMembership.length === 0) {
    const [biz] = await db
      .insert(businesses)
      .values({
        name: `${displayName}'s Studio`,
        category: 'Salon & Barber',
        email,
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        ownerId: userRow.id,
      })
      .returning();

    await db.insert(businessMembers).values({
      businessId: biz.id,
      userId: userRow.id,
      role: 'ADMIN',
      jobTitle: 'Owner',
      permissions: FULL_ADMIN_PERMISSIONS,
      isActive: true,
    });
  }

  return userRow;
}

export const requireAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new AppError(401, 'Authentication required. Please sign in.', 'UNAUTHORIZED'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError(401, 'Authentication token is empty.', 'UNAUTHORIZED'));
      return;
    }

    // 1. Check BizSaathi DB-backed session token
    if (token.startsWith('bzs_')) {
      const tokenHash = hashToken(token);
      const [sessionRow] = await db
        .select()
        .from(sessions)
        .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
        .limit(1);

      if (!sessionRow) {
        next(new AppError(401, 'Session expired or invalid. Please sign in again.', 'UNAUTHORIZED'));
        return;
      }

      const context = await resolveUserContext(sessionRow.userId, 'session');
      if (!context) {
        next(new AppError(403, 'Your account does not have an active business workspace.', 'FORBIDDEN'));
        return;
      }

      req.auth = context;
      next();
      return;
    }

    // 2. Cryptographically verify Firebase Auth ID Token
    const decoded = await adminAuth.verifyIdToken(token);
    const userRow = await syncFirebaseUserAndBusiness(decoded);
    const context = await resolveUserContext(userRow.id, 'firebase');
    if (!context) {
      next(new AppError(403, 'Account is deactivated or lacks workspace membership.', 'FORBIDDEN'));
      return;
    }

    req.auth = context;
    next();
  } catch (error) {
    console.error('Authentication check failed:', error);
    next(new AppError(401, 'Invalid or expired authentication token.', 'UNAUTHORIZED'));
  }
};

export const requireAdmin = (req: AuthRequest, _res: Response, next: NextFunction): void => {
  if (!req.auth) {
    next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
    return;
  }
  if (req.auth.role !== 'ADMIN') {
    next(
      new AppError(
        403,
        'Admin privileges are required to perform this action.',
        'ADMIN_REQUIRED',
      ),
    );
    return;
  }
  next();
};

export const requirePermission =
  (permissionKey: keyof StaffPermissions) =>
  (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
      return;
    }
    if (req.auth.role === 'ADMIN' || req.auth.permissions[permissionKey]) {
      next();
      return;
    }
    next(
      new AppError(
        403,
        `You do not have permission to access ${permissionKey}. Contact your business administrator.`,
        'PERMISSION_DENIED',
      ),
    );
  };
