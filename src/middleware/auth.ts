import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { profiles, sessions } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { hashToken } from '../lib/security.ts';

export interface AuthenticatedMember {
  id: string;
  email: string;
  fullName: string;
  mobile: string;
  avatarUrl: string | null;
  authMethod: 'google' | 'password';
}

export interface AuthRequest extends Request {
  member?: AuthenticatedMember;
}

async function resolveBearerMember(authHeader?: string): Promise<AuthenticatedMember | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  // 1. Check DB-backed session token first (fast SHA-256 lookup for password accounts)
  if (/^[a-f0-9]{64}$/i.test(token)) {
    const tokenHash = hashToken(token);
    const rows = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        fullName: profiles.fullName,
        mobile: profiles.mobile,
        avatarUrl: profiles.avatarUrl,
      })
      .from(sessions)
      .innerJoin(profiles, eq(sessions.userId, profiles.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
      .limit(1);

    if (rows.length > 0) {
      return { ...rows[0], authMethod: 'password' };
    }
    return null;
  }

  // 2. Otherwise verify Firebase ID token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) return null;

    const fullName = decoded.name?.trim() || email.split('@')[0] || 'BNI Member';
    const avatarUrl = decoded.picture || null;

    // Atomic upsert synced by email or firebaseUid
    const existingByUid = await db
      .select()
      .from(profiles)
      .where(eq(profiles.firebaseUid, decoded.uid))
      .limit(1);

    let profileRow = existingByUid[0];

    if (!profileRow) {
      const existingByEmail = await db
        .select()
        .from(profiles)
        .where(eq(profiles.email, email))
        .limit(1);

      if (existingByEmail[0]) {
        const updated = await db
          .update(profiles)
          .set({
            firebaseUid: decoded.uid,
            avatarUrl: existingByEmail[0].avatarUrl ?? avatarUrl,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, existingByEmail[0].id))
          .returning();
        profileRow = updated[0];
      } else {
        const inserted = await db
          .insert(profiles)
          .values({
            firebaseUid: decoded.uid,
            email,
            fullName,
            mobile: '',
            avatarUrl,
          })
          .onConflictDoUpdate({
            target: profiles.email,
            set: {
              firebaseUid: decoded.uid,
              updatedAt: new Date(),
            },
          })
          .returning();
        profileRow = inserted[0];
      }
    }

    if (!profileRow) return null;

    return {
      id: profileRow.id,
      email: profileRow.email,
      fullName: profileRow.fullName,
      mobile: profileRow.mobile,
      avatarUrl: profileRow.avatarUrl,
      authMethod: 'google',
    };
  } catch (error) {
    console.error('Bearer auth verification failed:', error instanceof Error ? error.message : 'Unknown error');
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const member = await resolveBearerMember(req.headers.authorization);
    if (!member) {
      res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
      return;
    }
    req.member = member;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Unable to verify session right now.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const member = await resolveBearerMember(req.headers.authorization);
    if (member) {
      req.member = member;
    }
  } catch {
    // Ignore errors for optional auth routes
  }
  next();
};
