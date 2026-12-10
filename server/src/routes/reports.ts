import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreAdmin } from '../config/firebase.js';
import { AuthenticatedRequest, requireSession } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { runMatchingForReport } from '../services/matchingService.js';
import { ITEM_CATEGORIES, ITEM_STATUSES, ItemReport } from '../types/models.js';

const router = Router();

const createReportSchema = z.object({
  type: z.enum(['lost', 'found']),
  itemName: z.string().trim().min(2).max(120),
  category: z.enum(ITEM_CATEGORIES),
  description: z.string().trim().min(5).max(1500),
  imageUrl: z.string().trim().url().or(z.literal('')).default(''),
  characteristics: z.string().trim().max(800).default(''),
  privateDetails: z.string().trim().max(800).optional(),
  color: z.string().trim().max(60).optional(),
  brand: z.string().trim().max(80).optional(),
  date: z.string().trim().min(4).max(30),
  time: z.string().trim().max(30).default(''),
  location: z.string().trim().min(2).max(200),
  coordinates: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
  contactPreference: z
    .object({
      method: z.enum(['in_app', 'email', 'phone']).default('in_app'),
      allowShareAfterVerification: z.boolean().default(true),
    })
    .default({ method: 'in_app', allowShareAfterVerification: true }),
});

const updateReportSchema = z.object({
  itemName: z.string().trim().min(2).max(120).optional(),
  category: z.enum(ITEM_CATEGORIES).optional(),
  description: z.string().trim().min(5).max(1500).optional(),
  characteristics: z.string().trim().max(800).optional(),
  privateDetails: z.string().trim().max(800).optional(),
  location: z.string().trim().min(2).max(200).optional(),
  status: z.enum(ITEM_STATUSES).optional(),
});

export function sanitizeReport(
  report: ItemReport,
  viewerUid: string,
  isAdmin = false
): ItemReport {
  if (report.userId === viewerUid || isAdmin) {
    return report;
  }
  const { privateDetails: _hidden, ...publicReport } = report;
  return publicReport;
}

function getCollectionName(type: string): 'lostItems' | 'foundItems' {
  if (type === 'lost') return 'lostItems';
  if (type === 'found') return 'foundItems';
  throw new HttpError(400, 'Invalid report type. Must be "lost" or "found".');
}

router.post('/', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = createReportSchema.parse(req.body);
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();
    const reportId = crypto.randomUUID();
    const now = new Date().toISOString();

    const report: ItemReport = {
      reportId,
      type: parsed.type,
      userId: uid,
      itemName: parsed.itemName,
      category: parsed.category,
      description: parsed.description,
      imageUrl: parsed.imageUrl,
      characteristics: parsed.characteristics,
      privateDetails: parsed.privateDetails,
      color: parsed.color,
      brand: parsed.brand,
      date: parsed.date,
      time: parsed.time,
      location: parsed.location,
      coordinates: parsed.coordinates ?? null,
      contactPreference: parsed.contactPreference,
      status: 'Available',
      createdAt: now,
      updatedAt: now,
    };

    const collection = getCollectionName(parsed.type);
    await db.collection(collection).doc(reportId).set(report);

    let matches: unknown[] = [];
    try {
      matches = await runMatchingForReport(report);
    } catch (matchErr) {
      console.warn('[Reports] Matching run failed non-fatally:', (matchErr as Error).message);
    }

    res.status(201).json({ report, matchesFound: matches.length, matches });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const typeParam = (req.query.type as string) || 'all';
    const category = (req.query.category as string) || '';
    const status = (req.query.status as string) || '';
    const queryText = ((req.query.query as string) || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

    const db = getFirestoreAdmin();
    const collections: Array<'lostItems' | 'foundItems'> =
      typeParam === 'lost'
        ? ['lostItems']
        : typeParam === 'found'
          ? ['foundItems']
          : ['lostItems', 'foundItems'];

    const snapshots = await Promise.all(
      collections.map((col) => db.collection(col).limit(100).get())
    );

    const viewerUid = req.user!.uid;
    const isAdmin = req.user!.role === 'admin';

    let items: ItemReport[] = snapshots
      .flatMap((snap) => snap.docs.map((d) => d.data() as ItemReport))
      .map((item) => sanitizeReport(item, viewerUid, isAdmin));

    if (category && category !== 'All') {
      items = items.filter((item) => item.category === category);
    }
    if (status && status !== 'All') {
      items = items.filter((item) => item.status === status);
    }
    if (queryText) {
      items = items.filter((item) =>
        `${item.itemName} ${item.description} ${item.characteristics} ${item.location} ${item.category}`
          .toLowerCase()
          .includes(queryText)
      );
    }

    items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const total = items.length;
    const start = (page - 1) * limit;
    const paginated = items.slice(start, start + limit);

    res.json({
      items: paginated,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/mine', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const uid = req.user!.uid;
    const db = getFirestoreAdmin();

    const [lostSnap, foundSnap] = await Promise.all([
      db.collection('lostItems').where('userId', '==', uid).get(),
      db.collection('foundItems').where('userId', '==', uid).get(),
    ]);

    const lostItems = lostSnap.docs
      .map((d) => d.data() as ItemReport)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const foundItems = foundSnap.docs
      .map((d) => d.data() as ItemReport)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    res.json({ lostItems, foundItems });
  } catch (err) {
    next(err);
  }
});

router.get('/:type/:reportId', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const collection = getCollectionName(String(req.params.type));
    const db = getFirestoreAdmin();
    const snap = await db.collection(collection).doc(String(req.params.reportId)).get();

    if (!snap.exists) {
      throw new HttpError(404, 'Report not found.');
    }

    const report = sanitizeReport(
      snap.data() as ItemReport,
      req.user!.uid,
      req.user!.role === 'admin'
    );
    res.json({ report });
  } catch (err) {
    next(err);
  }
});

router.patch('/:type/:reportId', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const collection = getCollectionName(String(req.params.type));
    const parsed = updateReportSchema.parse(req.body);
    const db = getFirestoreAdmin();
    const docRef = db.collection(collection).doc(String(req.params.reportId));
    const snap = await docRef.get();

    if (!snap.exists) {
      throw new HttpError(404, 'Report not found.');
    }

    const existing = snap.data() as ItemReport;
    if (existing.userId !== req.user!.uid && req.user!.role !== 'admin') {
      throw new HttpError(403, 'You can only edit your own reports.');
    }

    await docRef.update({
      ...parsed,
      updatedAt: new Date().toISOString(),
    });

    const updated = await docRef.get();
    res.json({ report: updated.data() as ItemReport });
  } catch (err) {
    next(err);
  }
});

router.delete('/:type/:reportId', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const collection = getCollectionName(String(req.params.type));
    const db = getFirestoreAdmin();
    const docRef = db.collection(collection).doc(String(req.params.reportId));
    const snap = await docRef.get();

    if (!snap.exists) {
      throw new HttpError(404, 'Report not found.');
    }

    const existing = snap.data() as ItemReport;
    if (existing.userId !== req.user!.uid && req.user!.role !== 'admin') {
      throw new HttpError(403, 'You can only withdraw your own reports.');
    }

    await docRef.delete();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
