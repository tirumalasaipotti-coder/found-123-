import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreAdmin } from '../config/firebase.js';
import { AuthenticatedRequest, requireSession } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { verificationLimiter } from '../middleware/rateLimiter.js';
import { generateVerificationQuestions } from '../services/geminiService.js';
import { createNotification } from '../services/notificationService.js';
import {
  ItemReport,
  MatchRecord,
  RecoveryRecord,
  VerificationRecord,
} from '../types/models.js';

const router = Router();

const submitVerificationSchema = z.object({
  matchId: z.string().min(1),
  questions: z.array(z.string().min(3)).min(1).max(5),
  privateAnswers: z.array(z.string().trim().min(1).max(1000)).min(1).max(5),
  supportingEvidence: z.string().trim().max(1000).optional(),
});

const decisionSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'disputed']),
  reviewerNotes: z.string().trim().max(800).optional(),
});

router.get('/questions/:matchId', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const db = getFirestoreAdmin();
    const matchSnap = await db.collection('matches').doc(String(req.params.matchId)).get();
    if (!matchSnap.exists) throw new HttpError(404, 'Match not found.');

    const match = matchSnap.data() as MatchRecord;
    if (match.lostUserId !== req.user!.uid && req.user!.role !== 'admin') {
      throw new HttpError(403, 'Only the lost-item owner can request verification.');
    }

    const [lostSnap, foundSnap] = await Promise.all([
      db.collection('lostItems').doc(match.lostReportId).get(),
      db.collection('foundItems').doc(match.foundReportId).get(),
    ]);

    if (!lostSnap.exists || !foundSnap.exists) {
      throw new HttpError(404, 'Associated item reports not found.');
    }

    const questions = await generateVerificationQuestions(
      lostSnap.data() as ItemReport,
      foundSnap.data() as ItemReport
    );

    res.json({ questions });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireSession,
  verificationLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = submitVerificationSchema.parse(req.body);
      const uid = req.user!.uid;
      const db = getFirestoreAdmin();

      const matchSnap = await db.collection('matches').doc(parsed.matchId).get();
      if (!matchSnap.exists) throw new HttpError(404, 'Match not found.');

      const match = matchSnap.data() as MatchRecord;
      if (match.lostUserId !== uid) {
        throw new HttpError(403, 'Only the lost-item owner can submit verification.');
      }

      const existingSnap = await db
        .collection('verifications')
        .where('matchId', '==', parsed.matchId)
        .where('claimantId', '==', uid)
        .get();

      const attempts = existingSnap.docs.reduce(
        (max, doc) => Math.max(max, (doc.data() as VerificationRecord).attemptCount || 1),
        0
      );

      if (attempts >= 3) {
        throw new HttpError(
          429,
          'Maximum verification attempts (3) reached for this match. An administrator can review disputed cases.'
        );
      }

      const pendingExists = existingSnap.docs.some(
        (d) => (d.data() as VerificationRecord).status === 'pending_review'
      );
      if (pendingExists) {
        throw new HttpError(409, 'A verification request is already pending review.');
      }

      const verificationId = crypto.randomUUID();
      const now = new Date().toISOString();
      const record: VerificationRecord = {
        verificationId,
        matchId: parsed.matchId,
        lostReportId: match.lostReportId,
        foundReportId: match.foundReportId,
        claimantId: uid,
        finderId: match.foundUserId,
        questions: parsed.questions,
        privateAnswers: parsed.privateAnswers,
        supportingEvidence: parsed.supportingEvidence,
        attemptCount: attempts + 1,
        status: 'pending_review',
        createdAt: now,
        updatedAt: now,
      };

      await db.collection('verifications').doc(verificationId).set(record);

      await Promise.all([
        db.collection('matches').doc(match.matchId).update({
          status: 'verification_requested',
          updatedAt: now,
        }),
        db.collection('lostItems').doc(match.lostReportId).update({
          status: 'Verification Pending',
          updatedAt: now,
        }),
        db.collection('foundItems').doc(match.foundReportId).update({
          status: 'Verification Pending',
          updatedAt: now,
        }),
      ]);

      await createNotification({
        userId: match.foundUserId,
        title: 'Ownership Verification Requested',
        message:
          'A claimant has submitted private ownership verification answers for a potential match. Please review their response.',
        type: 'verification',
        relatedReportId: match.foundReportId,
        relatedMatchId: match.matchId,
      });

      res.status(201).json({ verification: record });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/match/:matchId', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const isAdmin = req.user!.role === 'admin';
    const db = getFirestoreAdmin();

    const snap = await db
      .collection('verifications')
      .where('matchId', '==', req.params.matchId)
      .get();

    const records = snap.docs
      .map((d) => d.data() as VerificationRecord)
      .filter(
        (v) => v.claimantId === uid || v.finderId === uid || isAdmin
      )
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    res.json({ verifications: records });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:verificationId/decision',
  requireSession,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = decisionSchema.parse(req.body);
      const uid = req.user!.uid;
      const isAdmin = req.user!.role === 'admin';
      const db = getFirestoreAdmin();

      const docRef = db.collection('verifications').doc(String(req.params.verificationId));
      const snap = await docRef.get();
      if (!snap.exists) throw new HttpError(404, 'Verification record not found.');

      const verification = snap.data() as VerificationRecord;
      if (verification.finderId !== uid && !isAdmin) {
        throw new HttpError(403, 'Only the finder or an administrator can review this verification.');
      }

      if (verification.status !== 'pending_review' && !isAdmin) {
        throw new HttpError(409, 'This verification has already been reviewed.');
      }

      const now = new Date().toISOString();
      await docRef.update({
        status: parsed.decision,
        reviewerNotes: parsed.reviewerNotes || '',
        updatedAt: now,
      });

      if (parsed.decision === 'approved') {
        await db.collection('matches').doc(verification.matchId).update({
          status: 'verified',
          updatedAt: now,
        });

        const recoveryId = crypto.randomUUID();
        const recovery: RecoveryRecord = {
          recoveryId,
          matchId: verification.matchId,
          lostReportId: verification.lostReportId,
          foundReportId: verification.foundReportId,
          claimantId: verification.claimantId,
          finderId: verification.finderId,
          finderConfirmed: false,
          claimantConfirmed: false,
          status: 'scheduled',
          createdAt: now,
        };
        await db.collection('recoveries').doc(recoveryId).set(recovery);

        await Promise.all([
          createNotification({
            userId: verification.claimantId,
            title: 'Ownership Verified — Arrange Recovery',
            message:
              'Your ownership verification was approved! Please coordinate a safe public handover location.',
            type: 'recovery',
            relatedMatchId: verification.matchId,
          }),
          createNotification({
            userId: verification.finderId,
            title: 'Recovery Workflow Started',
            message:
              'You approved the ownership verification. Coordinate a safe public handover location with the owner.',
            type: 'recovery',
            relatedMatchId: verification.matchId,
          }),
        ]);

        res.json({ status: 'approved', recovery });
        return;
      }

      if (parsed.decision === 'disputed') {
        await db.collection('matches').doc(verification.matchId).update({
          disputed: true,
          disputeReason: parsed.reviewerNotes || 'Disputed during verification review',
          updatedAt: now,
        });
      } else {
        await db.collection('matches').doc(verification.matchId).update({
          status: 'rejected',
          updatedAt: now,
        });
      }

      await createNotification({
        userId: verification.claimantId,
        title:
          parsed.decision === 'disputed'
            ? 'Verification Marked for Admin Review'
            : 'Verification Not Approved',
        message:
          parsed.decision === 'disputed'
            ? 'Your verification has been escalated for administrator review.'
            : 'The finder could not confirm ownership from the provided details.',
        type: 'verification',
        relatedMatchId: verification.matchId,
      });

      res.json({ status: parsed.decision });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
