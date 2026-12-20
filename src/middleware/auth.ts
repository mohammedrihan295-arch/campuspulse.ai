import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type UserRole = 'STUDENT' | 'FACULTY' | 'ADMIN';

export interface DbUserRecord {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  role: string;
  approvalStatus: string;
  requestedRole: string | null;
  departmentId: string | null;
  semester: number;
  section: string;
  rollNumber: string;
  employeeId: string;
  phone: string;
  bio: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUserRecord;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existing.length > 0) {
      req.dbUser = existing[0];
      next();
      return;
    }

    // Determine initial role strictly on the server (never from client input).
    // If ADMIN_EMAIL env matches or no admin exists yet, grant initial ADMIN access.
    const adminEmailEnv = (process.env['ADMIN_EMAIL'] || '').trim().toLowerCase();
    const userEmail = (decoded.email || '').trim().toLowerCase();
    const adminCountResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'ADMIN'));
    const adminCount = adminCountResult[0]?.count ?? 0;

    const isInitialAdmin =
      (adminEmailEnv && userEmail === adminEmailEnv) || adminCount === 0;

    const displayName =
      decoded.name || (decoded.email ? decoded.email.split('@')[0] : 'Campus User');

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: decoded.email || '',
        fullName: displayName,
        avatarUrl: decoded.picture || '',
        role: isInitialAdmin ? 'ADMIN' : 'STUDENT',
        approvalStatus: 'APPROVED',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: decoded.email || '',
          updatedAt: new Date(),
        },
      })
      .returning();

    req.dbUser = inserted[0];
    next();
  } catch (error) {
    console.error('Authentication check failed:', error);
    res.status(401).json({ error: 'Invalid or expired sign-in session.' });
  }
};

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const role = req.dbUser.role as UserRole;
    if (!allowedRoles.includes(role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
};
