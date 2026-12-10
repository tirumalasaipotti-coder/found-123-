import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { env, isFirebaseConfigured } from '../config/env.js';
import { getAuthAdmin, getFirestoreAdmin } from '../config/firebase.js';
import { UserRole } from '../types/models.js';

export interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    role: UserRole;
  };
}

export function createSessionToken(uid: string): string {
  const sig = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(uid)
    .digest('hex');
  return `${uid}.${sig}`;
}

export function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [uid, sig] = parts;
  if (!uid || !sig) return null;

  const expected = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(uid)
    .digest('hex');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  return uid;
}

export async function requireSession(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let uid: string | null = null;

    // 1. Prefer Firebase Anonymous/User ID Token when Authorization Bearer is provided
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ') && isFirebaseConfigured()) {
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (idToken) {
        try {
          const decoded = await getAuthAdmin().verifyIdToken(idToken);
          uid = decoded.uid;
        } catch {
          res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
          return;
        }
      }
    }

    // 2. Fallback to HMAC-signed X-Session-Token
    if (!uid) {
      const rawHeader = req.headers['x-session-token'];
      const token = typeof rawHeader === 'string' ? rawHeader.trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Missing session credentials.' });
        return;
      }
      uid = verifySessionToken(token);
      if (!uid) {
        res.status(401).json({ error: 'Invalid session token.' });
        return;
      }
    }

    let role: UserRole = 'user';
    if (isFirebaseConfigured()) {
      try {
        const db = getFirestoreAdmin();
        const userSnap = await db.collection('users').doc(uid).get();
        if (userSnap.exists && userSnap.data()?.role === 'admin') {
          role = 'admin';
        }
      } catch {
        // Non-fatal if Firestore is not reachable during local/test runs
      }
    }

    req.user = { uid, role };
    next();
  } catch (err) {
    console.error('[SessionMiddleware] Verification failed:', (err as Error).message);
    res.status(401).json({ error: 'Session verification failed.' });
  }
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Session required.' });
    return;
  }

  const adminKeyHeader = req.headers['x-admin-key'];
  const validAdminKey =
    env.adminApiKey &&
    typeof adminKeyHeader === 'string' &&
    adminKeyHeader === env.adminApiKey;

  if (req.user.role !== 'admin' && !validAdminKey) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }

  next();
}
