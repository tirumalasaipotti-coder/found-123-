import { Router } from 'express';
import { getFirestoreAdmin } from '../config/firebase.js';
import { AuthenticatedRequest, requireSession } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { runMatchingForReport } from '../services/matchingService.js';
import { ItemReport, MatchRecord } from '../types/models.js';
import { sanitizeReport } from './reports.js';

const router = Router();

async function hydrateMatch(
  match: MatchRecord,
  viewerUid: string,
  isAdmin: boolean
) {
  const db = getFirestoreAdmin();
  const [lostSnap, foundSnap] = await Promise.all([
    db.collection('lostItems').doc(match.lostReportId).get(),
    db.collection('foundItems').doc(match.foundReportId).get(),
  ]);

  const lostReport = lostSnap.exists
    ? sanitizeReport(lostSnap.data() as ItemReport, viewerUid, isAdmin)
    : null;
  const foundReport = foundSnap.exists
    ? sanitizeReport(foundSnap.data() as ItemReport, viewerUid, isAdmin)
    : null;

  return {
    ...match,
    lostReport,
    foundReport,
  };
}

router.get('/', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const isAdmin = req.user!.role === 'admin';
    const db = getFirestoreAdmin();

    const [lostMatchesSnap, foundMatchesSnap] = await Promise.all([
      db.collection('matches').where('lostUserId', '==', uid).get(),
      db.collection('matches').where('foundUserId', '==', uid).get(),
    ]);

    const uniqueMap = new Map<string, MatchRecord>();
    for (const doc of [...lostMatchesSnap.docs, ...foundMatchesSnap.docs]) {
      uniqueMap.set(doc.id, doc.data() as MatchRecord);
    }

    const sorted = Array.from(uniqueMap.values()).sort((a, b) =>
      b.matchScore !== a.matchScore
        ? b.matchScore - a.matchScore
        : (b.createdAt || '').localeCompare(a.createdAt || '')
    );

    const hydrated = await Promise.all(
      sorted.map((m) => hydrateMatch(m, uid, isAdmin))
    );

    res.json({ matches: hydrated });
  } catch (err) {
    next(err);
  }
});

router.get('/:matchId', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const isAdmin = req.user!.role === 'admin';
    const db = getFirestoreAdmin();
    const matchId = String(req.params.matchId);
    const snap = await db.collection('matches').doc(matchId).get();

    if (!snap.exists) {
      throw new HttpError(404, 'Match not found.');
    }

    const match = snap.data() as MatchRecord;
    if (match.lostUserId !== uid && match.foundUserId !== uid && !isAdmin) {
      throw new HttpError(403, 'Not authorized to view this match.');
    }

    const hydrated = await hydrateMatch(match, uid, isAdmin);
    res.json({ match: hydrated });
  } catch (err) {
    next(err);
  }
});

router.post('/run/:type/:reportId', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const type = String(req.params.type);
    const reportId = String(req.params.reportId);
    const col = type === 'lost' ? 'lostItems' : type === 'found' ? 'foundItems' : null;
    if (!col) throw new HttpError(400, 'Invalid report type.');

    const db = getFirestoreAdmin();
    const snap = await db.collection(col).doc(reportId).get();
    if (!snap.exists) throw new HttpError(404, 'Report not found.');

    const report = snap.data() as ItemReport;
    if (report.userId !== req.user!.uid && req.user!.role !== 'admin') {
      throw new HttpError(403, 'Not authorized to run matching for this report.');
    }

    const newMatches = await runMatchingForReport(report);
    res.json({ matchesFound: newMatches.length, matches: newMatches });
  } catch (err) {
    next(err);
  }
});

export default router;
