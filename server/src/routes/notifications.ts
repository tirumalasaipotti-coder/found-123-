import { Router } from 'express';
import { getFirestoreAdmin } from '../config/firebase.js';
import { AuthenticatedRequest, requireSession } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';

const router = Router();

router.get('/', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();
    const snap = await db
      .collection('notifications')
      .where('userId', '==', uid)
      .limit(50)
      .get();

    const notifications = snap.docs
      .map((d) => d.data())
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

router.patch('/:notificationId/read', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const notificationId = String(req.params.notificationId);
    const db = getFirestoreAdmin();
    const docRef = db.collection('notifications').doc(notificationId);
    const snap = await docRef.get();

    if (!snap.exists) {
      throw new HttpError(404, 'Notification not found.');
    }
    if (snap.data()?.userId !== req.user!.uid) {
      throw new HttpError(403, 'Not authorized to update this notification.');
    }

    await docRef.update({ read: true });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();
    const snap = await db
      .collection('notifications')
      .where('userId', '==', uid)
      .where('read', '==', false)
      .get();

    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.update(doc.ref, { read: true });
    }
    await batch.commit();
    res.json({ updated: snap.size });
  } catch (err) {
    next(err);
  }
});

export default router;
