import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreAdmin } from '../config/firebase.js';
import { AuthenticatedRequest, requireSession } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { createNotification } from '../services/notificationService.js';
import { RecoveryRecord } from '../types/models.js';

const router = Router();

const scheduleSchema = z.object({
  handoverLocation: z.string().trim().min(3).max(200),
  handoverNotes: z.string().trim().max(500).optional(),
});

router.get('/', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();

    const [asClaimant, asFinder] = await Promise.all([
      db.collection('recoveries').where('claimantId', '==', uid).get(),
      db.collection('recoveries').where('finderId', '==', uid).get(),
    ]);

    const unique = new Map<string, RecoveryRecord>();
    for (const doc of [...asClaimant.docs, ...asFinder.docs]) {
      unique.set(doc.id, doc.data() as RecoveryRecord);
    }

    const recoveries = Array.from(unique.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );

    res.json({ recoveries });
  } catch (err) {
    next(err);
  }
});

router.patch('/:recoveryId/schedule', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = scheduleSchema.parse(req.body);
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();
    const recoveryId = String(req.params.recoveryId);
    const docRef = db.collection('recoveries').doc(recoveryId);
    const snap = await docRef.get();

    if (!snap.exists) throw new HttpError(404, 'Recovery record not found.');
    const recovery = snap.data() as RecoveryRecord;

    if (recovery.claimantId !== uid && recovery.finderId !== uid) {
      throw new HttpError(403, 'Not authorized to update this recovery.');
    }

    await docRef.update({
      handoverLocation: parsed.handoverLocation,
      handoverNotes: parsed.handoverNotes || '',
      status: 'in_progress',
    });

    const otherUser = uid === recovery.claimantId ? recovery.finderId : recovery.claimantId;
    await createNotification({
      userId: otherUser,
      title: 'Safe Handover Location Updated',
      message: `Suggested public handover location: ${parsed.handoverLocation}`,
      type: 'recovery',
      relatedMatchId: recovery.matchId,
    });

    const updated = await docRef.get();
    res.json({ recovery: updated.data() as RecoveryRecord });
  } catch (err) {
    next(err);
  }
});

router.post('/:recoveryId/confirm', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();
    const recoveryId = String(req.params.recoveryId);
    const docRef = db.collection('recoveries').doc(recoveryId);
    const snap = await docRef.get();

    if (!snap.exists) throw new HttpError(404, 'Recovery record not found.');
    const recovery = snap.data() as RecoveryRecord;

    if (recovery.claimantId !== uid && recovery.finderId !== uid) {
      throw new HttpError(403, 'Not authorized to confirm this recovery.');
    }

    const isFinder = recovery.finderId === uid;
    const finderConfirmed = isFinder ? true : recovery.finderConfirmed;
    const claimantConfirmed = !isFinder ? true : recovery.claimantConfirmed;
    const bothConfirmed = finderConfirmed && claimantConfirmed;
    const now = new Date().toISOString();

    await docRef.update({
      finderConfirmed,
      claimantConfirmed,
      status: bothConfirmed ? 'completed' : 'in_progress',
      ...(bothConfirmed ? { completedAt: now } : {}),
    });

    if (bothConfirmed) {
      await Promise.all([
        db.collection('matches').doc(recovery.matchId).update({
          status: 'recovered',
          updatedAt: now,
        }),
        db.collection('lostItems').doc(recovery.lostReportId).update({
          status: 'Returned',
          updatedAt: now,
        }),
        db.collection('foundItems').doc(recovery.foundReportId).update({
          status: 'Returned',
          updatedAt: now,
        }),
        createNotification({
          userId: recovery.claimantId,
          title: 'Item Successfully Returned!',
          message: 'Both parties confirmed the handover. This item is now marked as Returned.',
          type: 'recovery',
          relatedMatchId: recovery.matchId,
        }),
        createNotification({
          userId: recovery.finderId,
          title: 'Item Successfully Returned!',
          message: 'Thank you for helping return the item! The recovery is complete.',
          type: 'recovery',
          relatedMatchId: recovery.matchId,
        }),
      ]);
    }

    const updated = await docRef.get();
    res.json({ recovery: updated.data() as RecoveryRecord });
  } catch (err) {
    next(err);
  }
});

export default router;
