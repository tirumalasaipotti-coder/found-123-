import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreAdmin } from '../config/firebase.js';
import { AuthenticatedRequest, requireSession } from '../middleware/auth.js';
import { UserProfile } from '../types/models.js';

const router = Router();

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().max(25).optional().default(''),
});

router.get('/me', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();
    const docRef = db.collection('users').doc(uid);
    const snap = await docRef.get();

    if (!snap.exists) {
      const profile: UserProfile = {
        uid,
        name: 'Guest User',
        email: '',
        phone: '',
        role: 'user',
        createdAt: new Date().toISOString(),
      };
      await docRef.set(profile);
      res.json({ profile });
      return;
    }

    res.json({ profile: snap.data() as UserProfile });
  } catch (err) {
    next(err);
  }
});

router.post('/profile', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = profileSchema.parse(req.body);
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();
    const docRef = db.collection('users').doc(uid);
    const snap = await docRef.get();
    const now = new Date().toISOString();

    if (!snap.exists) {
      const profile: UserProfile = {
        uid,
        name: parsed.name,
        email: parsed.email || '',
        phone: parsed.phone,
        role: 'user',
        createdAt: now,
        updatedAt: now,
      };
      await docRef.set(profile);
      res.status(201).json({ profile });
      return;
    }

    // Never allow updating role from client profile endpoint
    await docRef.update({
      name: parsed.name,
      email: parsed.email || '',
      phone: parsed.phone,
      updatedAt: now,
    });
    const updated = await docRef.get();
    res.json({ profile: updated.data() as UserProfile });
  } catch (err) {
    next(err);
  }
});

router.get('/dashboard', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();

    const [lostSnap, foundSnap, lostMatchesSnap, foundMatchesSnap, notifSnap] =
      await Promise.all([
        db.collection('lostItems').where('userId', '==', uid).get(),
        db.collection('foundItems').where('userId', '==', uid).get(),
        db.collection('matches').where('lostUserId', '==', uid).get(),
        db.collection('matches').where('foundUserId', '==', uid).get(),
        db
          .collection('notifications')
          .where('userId', '==', uid)
          .where('read', '==', false)
          .get(),
      ]);

    const lostReports = lostSnap.docs.map((d) => d.data());
    const foundReports = foundSnap.docs.map((d) => d.data());
    const allMatchesMap = new Map<string, FirebaseFirestore.DocumentData>();
    for (const d of [...lostMatchesSnap.docs, ...foundMatchesSnap.docs]) {
      allMatchesMap.set(d.id, d.data());
    }
    const matches = Array.from(allMatchesMap.values());

    const recoveredCount =
      lostReports.filter((r) => r.status === 'Returned').length +
      foundReports.filter((r) => r.status === 'Returned').length;

    res.json({
      stats: {
        totalLost: lostReports.length,
        totalFound: foundReports.length,
        possibleMatches: matches.filter((m) => m.status !== 'rejected').length,
        recoveredItems: recoveredCount,
        unreadNotifications: notifSnap.size,
      },
      recentReports: [...lostReports, ...foundReports]
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 6),
      recentMatches: matches
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
