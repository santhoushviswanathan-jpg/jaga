import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { count, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface DbUserRecord {
  userId: number;
  uid: string | null;
  fullName: string;
  email: string;
  role: 'Admin' | 'Staff';
  status: 'Active' | 'Inactive';
  createdAt: Date;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUserRecord;
}

async function resolveOrCreateDbUser(decoded: DecodedIdToken): Promise<DbUserRecord> {
  const uid = decoded.uid;
  const rawEmail = (decoded.email ?? `${uid}@meditrack.local`).trim().toLowerCase();
  const displayName = (decoded.name ?? rawEmail.split('@')[0] ?? 'Pharmacy User').trim();

  const existingByUid = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  if (existingByUid.length > 0) {
    const row = existingByUid[0];
    return {
      ...row,
      role: row.role === 'Admin' ? 'Admin' : 'Staff',
      status: row.status === 'Inactive' ? 'Inactive' : 'Active',
    };
  }

  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, rawEmail))
    .limit(1);

  if (existingByEmail.length > 0) {
    const matched = existingByEmail[0];
    const updated = await db
      .update(users)
      .set({
        uid,
        fullName: matched.fullName || displayName,
      })
      .where(eq(users.userId, matched.userId))
      .returning();
    const row = updated[0];
    return {
      ...row,
      role: row.role === 'Admin' ? 'Admin' : 'Staff',
      status: row.status === 'Inactive' ? 'Inactive' : 'Active',
    };
  }

  const totalCountResult = await db.select({ value: count() }).from(users);
  const totalUsers = Number(totalCountResult[0]?.value ?? 0);
  const assignedRole = totalUsers === 0 ? 'Admin' : 'Staff';

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: rawEmail,
      fullName: displayName,
      role: assignedRole,
      status: 'Active',
    })
    .onConflictDoUpdate({
      target: users.email,
      set: { uid },
    })
    .returning();

  const row = inserted[0];
  return {
    ...row,
    role: row.role === 'Admin' ? 'Admin' : 'Staff',
    status: row.status === 'Inactive' ? 'Inactive' : 'Active',
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Firebase ID token verification failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
    return;
  }

  try {
    const dbUser = await resolveOrCreateDbUser(decoded);
    if (dbUser.status !== 'Active') {
      res.status(403).json({
        error: 'Account deactivated. Contact an administrator to restore access.',
      });
      return;
    }
    req.firebaseUser = decoded;
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Database user synchronization failed:', error);
    res.status(500).json({ error: 'Authentication verification failed. Please try again.' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser || req.dbUser.role !== 'Admin') {
    res.status(403).json({ error: 'Forbidden: Administrator privileges required.' });
    return;
  }
  next();
};
