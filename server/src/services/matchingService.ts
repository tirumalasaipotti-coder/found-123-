import crypto from 'node:crypto';
import { getFirestoreAdmin } from '../config/firebase.js';
import { ItemReport, MatchLabel, MatchRecord } from '../types/models.js';
import { compareReportsWithGemini } from './geminiService.js';
import { createNotification } from './notificationService.js';

const ELECTRONICS_GROUP = new Set(['Mobile Phones', 'Laptops', 'Watches', 'Electronics']);

export function tokenize(text: string | undefined): Set<string> {
  if (!text) return new Set();
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 1)
  );
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : (intersection / union) * 100;
}

export function haversineKm(
  c1: { lat: number; lng: number },
  c2: { lat: number; lng: number }
): number {
  const R = 6371;
  const dLat = ((c2.lat - c1.lat) * Math.PI) / 180;
  const dLon = ((c2.lng - c1.lng) * Math.PI) / 180;
  const lat1 = (c1.lat * Math.PI) / 180;
  const lat2 = (c2.lat * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function computeCategoryScore(catA: string, catB: string): number {
  if (catA === catB) return 100;
  if (ELECTRONICS_GROUP.has(catA) && ELECTRONICS_GROUP.has(catB)) return 55;
  return 0;
}

export function computeDateScore(lostDateStr: string, foundDateStr: string): number {
  const lostDate = new Date(lostDateStr);
  const foundDate = new Date(foundDateStr);
  if (Number.isNaN(lostDate.getTime()) || Number.isNaN(foundDate.getTime())) {
    return 50;
  }

  const diffDays = (foundDate.getTime() - lostDate.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays < -2) {
    return 10;
  }
  const absDays = Math.abs(diffDays);
  if (absDays <= 1) return 100;
  if (absDays <= 3) return 85;
  if (absDays <= 7) return 70;
  if (absDays <= 14) return 50;
  if (absDays <= 30) return 30;
  return 10;
}

export function computeLocationScore(lost: ItemReport, found: ItemReport): number {
  if (lost.coordinates && found.coordinates) {
    const km = haversineKm(lost.coordinates, found.coordinates);
    if (km <= 1) return 100;
    if (km <= 5) return 85;
    if (km <= 15) return 65;
    if (km <= 40) return 40;
    if (km <= 100) return 20;
    return 5;
  }

  const tokensA = tokenize(lost.location);
  const tokensB = tokenize(found.location);
  const overlap = jaccardSimilarity(tokensA, tokensB);
  return Math.min(100, Math.round(overlap * 1.4));
}

export function getMatchLabel(score: number): MatchLabel {
  if (score >= 75) return 'High Potential Match';
  if (score >= 45) return 'Possible Match';
  return 'Low Similarity';
}

export function passesPreFilter(lost: ItemReport, found: ItemReport): boolean {
  if (lost.userId === found.userId) return false;
  if (!['Available', 'Potential Match'].includes(lost.status)) return false;
  if (!['Available', 'Potential Match'].includes(found.status)) return false;

  if (computeCategoryScore(lost.category, found.category) === 0) {
    return false;
  }

  const lostDate = new Date(lost.date);
  const foundDate = new Date(found.date);
  if (!Number.isNaN(lostDate.getTime()) && !Number.isNaN(foundDate.getTime())) {
    const diffDays = (foundDate.getTime() - lostDate.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays < -3 || diffDays > 60) {
      return false;
    }
  }

  if (lost.coordinates && found.coordinates) {
    if (haversineKm(lost.coordinates, found.coordinates) > 150) {
      return false;
    }
  }

  return true;
}

export async function scoreReportPair(
  lost: ItemReport,
  found: ItemReport,
  useGemini = true
): Promise<{
  matchScore: number;
  label: MatchLabel;
  matchReasons: string[];
  differences: string[];
}> {
  const categoryScore = computeCategoryScore(lost.category, found.category);
  const dateScore = computeDateScore(lost.date, found.date);
  const locationScore = computeLocationScore(lost, found);

  const nameScore = jaccardSimilarity(tokenize(lost.itemName), tokenize(found.itemName));
  const colorMatch =
    lost.color && found.color && lost.color.toLowerCase() === found.color.toLowerCase()
      ? 100
      : 0;
  const brandMatch =
    lost.brand &&
    found.brand &&
    lost.brand.toLowerCase() !== 'unidentifiable' &&
    lost.brand.toLowerCase() === found.brand.toLowerCase()
      ? 100
      : 0;

  const attributeScore = Math.round(
    nameScore * 0.6 + colorMatch * 0.25 + brandMatch * 0.15
  );

  const descTokensA = tokenize(`${lost.description} ${lost.characteristics}`);
  const descTokensB = tokenize(`${found.description} ${found.characteristics}`);
  const heuristicSemantic = jaccardSimilarity(descTokensA, descTokensB);

  let semanticScore = heuristicSemantic;
  let visualScore = lost.imageUrl && found.imageUrl ? Math.max(heuristicSemantic, 45) : 30;
  const matchReasons: string[] = [];
  const differences: string[] = [];

  if (useGemini) {
    const aiResult = await compareReportsWithGemini(lost, found);
    if (aiResult) {
      semanticScore = aiResult.semanticScore;
      visualScore = aiResult.visualSimilarityScore;
      matchReasons.push(...aiResult.similarities);
      differences.push(...aiResult.differences);
    }
  }

  if (matchReasons.length === 0) {
    if (categoryScore === 100) matchReasons.push(`Same category (${lost.category})`);
    if (nameScore >= 40) matchReasons.push('Similar item name');
    if (colorMatch === 100) matchReasons.push(`Matching color (${lost.color})`);
    if (locationScore >= 50) matchReasons.push('Close geographic location');
    if (dateScore >= 70) matchReasons.push('Consistent lost and found dates');
  }

  if (differences.length === 0) {
    if (categoryScore < 100) {
      differences.push(`Different categories (${lost.category} vs ${found.category})`);
    }
    if (locationScore < 30) {
      differences.push(`Different locations (${lost.location} vs ${found.location})`);
    }
    if (lost.color && found.color && lost.color.toLowerCase() !== found.color.toLowerCase()) {
      differences.push(`Color difference (${lost.color} vs ${found.color})`);
    }
  }

  const weighted =
    visualScore * 0.25 +
    semanticScore * 0.25 +
    attributeScore * 0.20 +
    categoryScore * 0.10 +
    locationScore * 0.12 +
    dateScore * 0.08;

  const matchScore = Math.min(100, Math.max(0, Math.round(weighted)));
  return {
    matchScore,
    label: getMatchLabel(matchScore),
    matchReasons,
    differences,
  };
}

export async function runMatchingForReport(report: ItemReport): Promise<MatchRecord[]> {
  const db = getFirestoreAdmin();
  const targetCollection = report.type === 'lost' ? 'foundItems' : 'lostItems';

  const candidatesSnap = await db
    .collection(targetCollection)
    .where('status', 'in', ['Available', 'Potential Match'])
    .limit(50)
    .get();

  const createdMatches: MatchRecord[] = [];

  for (const doc of candidatesSnap.docs) {
    const candidate = doc.data() as ItemReport;
    const lost = report.type === 'lost' ? report : candidate;
    const found = report.type === 'found' ? report : candidate;

    if (!passesPreFilter(lost, found)) continue;

    // Prevent duplicate match records
    const existingSnap = await db
      .collection('matches')
      .where('lostReportId', '==', lost.reportId)
      .where('foundReportId', '==', found.reportId)
      .limit(1)
      .get();

    if (!existingSnap.empty) continue;

    const scored = await scoreReportPair(lost, found, true);
    if (scored.matchScore < 45) continue;

    const matchId = crypto.randomUUID();
    const now = new Date().toISOString();
    const matchRecord: MatchRecord = {
      matchId,
      lostReportId: lost.reportId,
      foundReportId: found.reportId,
      lostUserId: lost.userId,
      foundUserId: found.userId,
      matchScore: scored.matchScore,
      label: scored.label,
      matchReasons: scored.matchReasons,
      differences: scored.differences,
      status: 'pending',
      createdAt: now,
    };

    await db.collection('matches').doc(matchId).set(matchRecord);

    // Update statuses to Potential Match if currently Available
    if (lost.status === 'Available') {
      await db.collection('lostItems').doc(lost.reportId).update({
        status: 'Potential Match',
        updatedAt: now,
      });
    }
    if (found.status === 'Available') {
      await db.collection('foundItems').doc(found.reportId).update({
        status: 'Potential Match',
        updatedAt: now,
      });
    }

    await createNotification({
      userId: lost.userId,
      title: `${scored.label} (${scored.matchScore}%)`,
      message: `A found "${found.itemName}" in ${found.location} may match your lost "${lost.itemName}". Review and request ownership verification.`,
      type: 'match',
      relatedReportId: lost.reportId,
      relatedMatchId: matchId,
    });

    createdMatches.push(matchRecord);
  }

  return createdMatches;
}
