import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreAdmin } from '../config/firebase.js';
import { AuthenticatedRequest, requireAdmin, requireSession } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { createNotification } from '../services/notificationService.js';
import { ItemReport, VerificationRecord } from '../types/models.js';

const router = Router();

router.use(requireSession, requireAdmin);

async function writeAuditLog(
  adminUid: string,
  action: string,
  targetId: string,
  details: string
) {
  const db = getFirestoreAdmin();
  const logId = crypto.randomUUID();
  await db.collection('adminAuditLogs').doc(logId).set({
    logId,
    adminUid,
    action,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  });
}

router.get('/stats', async (_req, res, next) => {
  try {
    const db = getFirestoreAdmin();
    const [usersSnap, lostSnap, foundSnap, matchesSnap, recoveriesSnap] =
      await Promise.all([
        db.collection('users').get(),
        db.collection('lostItems').get(),
        db.collection('foundItems').get(),
        db.collection('matches').get(),
        db.collection('recoveries').get(),
      ]);

    const completedRecoveries = recoveriesSnap.docs.filter(
      (d) => d.data().status === 'completed'
    ).length;

    const disputedMatches = matchesSnap.docs.filter(
      (d) => d.data().disputed === true
    ).length;

    res.json({
      stats: {
        totalUsers: usersSnap.size,
        totalLostReports: lostSnap.size,
        totalFoundReports: foundSnap.size,
        totalMatches: matchesSnap.size,
        completedRecoveries,
        disputedMatches,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/reports', async (_req, res, next) => {
  try {
    const db = getFirestoreAdmin();
    const [lostSnap, foundSnap] = await Promise.all([
      db.collection('lostItems').limit(100).get(),
      db.collection('foundItems').limit(100).get(),
    ]);

    const reports = [
      ...lostSnap.docs.map((d) => d.data() as ItemReport),
      ...foundSnap.docs.map((d) => d.data() as ItemReport),
    ].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    res.json({ reports });
  } catch (err) {
    next(err);
  }
});

const flagSchema = z.object({
  flagged: z.boolean(),
  flagReason: z.string().trim().max(300).optional(),
});

router.patch('/reports/:type/:reportId/flag', async (req: AuthenticatedRequest, res, next) => {
  try {
    const type = String(req.params.type);
    const reportId = String(req.params.reportId);
    const col = type === 'lost' ? 'lostItems' : type === 'found' ? 'foundItems' : null;
    if (!col) throw new HttpError(400, 'Invalid report type.');

    const parsed = flagSchema.parse(req.body);
    const db = getFirestoreAdmin();
    const docRef = db.collection(col).doc(reportId);
    const snap = await docRef.get();
    if (!snap.exists) throw new HttpError(404, 'Report not found.');

    await docRef.update({
      flagged: parsed.flagged,
      flagReason: parsed.flagReason || '',
      updatedAt: new Date().toISOString(),
    });

    await writeAuditLog(
      req.user!.uid,
      parsed.flagged ? 'FLAG_REPORT' : 'UNFLAG_REPORT',
      reportId,
      parsed.flagReason || 'No reason provided'
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/reports/:type/:reportId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const type = String(req.params.type);
    const reportId = String(req.params.reportId);
    const col = type === 'lost' ? 'lostItems' : type === 'found' ? 'foundItems' : null;
    if (!col) throw new HttpError(400, 'Invalid report type.');

    const db = getFirestoreAdmin();
    const docRef = db.collection(col).doc(reportId);
    const snap = await docRef.get();
    if (!snap.exists) throw new HttpError(404, 'Report not found.');

    const report = snap.data() as ItemReport;
    await docRef.delete();

    await writeAuditLog(
      req.user!.uid,
      'DELETE_REPORT',
      reportId,
      `Removed ${type} report "${report.itemName}" owned by ${report.userId}`
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/disputes', async (_req, res, next) => {
  try {
    const db = getFirestoreAdmin();
    const snap = await db
      .collection('verifications')
      .where('status', '==', 'disputed')
      .get();

    const disputes = snap.docs
      .map((d) => d.data() as VerificationRecord)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    res.json({ disputes });
  } catch (err) {
    next(err);
  }
});

const resolveDisputeSchema = z.object({
  resolution: z.enum(['approved', 'rejected']),
  notes: z.string().trim().max(500).optional(),
});

router.post('/disputes/:verificationId/resolve', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = resolveDisputeSchema.parse(req.body);
    const db = getFirestoreAdmin();
    const verificationId = String(req.params.verificationId);
    const docRef = db.collection('verifications').doc(verificationId);
    const snap = await docRef.get();
    if (!snap.exists) throw new HttpError(404, 'Verification not found.');

    const verification = snap.data() as VerificationRecord;
    const now = new Date().toISOString();

    await docRef.update({
      status: parsed.resolution,
      reviewerNotes: parsed.notes || `Resolved by admin as ${parsed.resolution}`,
      updatedAt: now,
    });

    await db.collection('matches').doc(verification.matchId).update({
      disputed: false,
      status: parsed.resolution === 'approved' ? 'verified' : 'rejected',
      updatedAt: now,
    });

    await createNotification({
      userId: verification.claimantId,
      title: `Dispute Resolved (${parsed.resolution})`,
      message:
        parsed.notes ||
        `An administrator reviewed the disputed verification and marked it as ${parsed.resolution}.`,
      type: 'verification',
      relatedMatchId: verification.matchId,
    });

    await writeAuditLog(
      req.user!.uid,
      'RESOLVE_DISPUTE',
      verificationId,
      `Resolution: ${parsed.resolution}`
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (_req, res, next) => {
  try {
    const db = getFirestoreAdmin();
    const snap = await db.collection('adminAuditLogs').limit(100).get();
    const logs = snap.docs
      .map((d) => d.data())
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;
