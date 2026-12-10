import { describe, expect, it } from 'vitest';
import {
  computeCategoryScore,
  computeDateScore,
  computeLocationScore,
  getMatchLabel,
  passesPreFilter,
  scoreReportPair,
} from '../services/matchingService.js';
import { ItemReport } from '../types/models.js';

const baseLost: ItemReport = {
  reportId: 'lost-1',
  type: 'lost',
  userId: 'user-a',
  itemName: 'Black Leather Wallet',
  category: 'Wallets',
  description: 'Bifold black leather wallet with silver zipper',
  imageUrl: 'https://example.com/wallet.jpg',
  characteristics: 'Small scratch on front corner',
  color: 'Black',
  brand: 'Fossil',
  date: '2026-12-01',
  time: '14:00',
  location: 'Central Library 2nd Floor',
  coordinates: { lat: 37.422, lng: -122.084 },
  contactPreference: { method: 'in_app', allowShareAfterVerification: true },
  status: 'Available',
  createdAt: '2026-12-01T15:00:00Z',
};

const baseFound: ItemReport = {
  ...baseLost,
  reportId: 'found-1',
  type: 'found',
  userId: 'user-b',
  date: '2026-12-02',
  location: 'Central Library Entrance',
  coordinates: { lat: 37.4225, lng: -122.0845 },
};

describe('Matching Engine', () => {
  it('scores identical categories as 100 and related electronics as 55', () => {
    expect(computeCategoryScore('Wallets', 'Wallets')).toBe(100);
    expect(computeCategoryScore('Mobile Phones', 'Electronics')).toBe(55);
    expect(computeCategoryScore('Wallets', 'Books')).toBe(0);
  });

  it('scores close dates higher than distant dates', () => {
    expect(computeDateScore('2026-12-01', '2026-12-02')).toBe(100);
    expect(computeDateScore('2026-12-01', '2026-12-20')).toBe(30);
  });

  it('computes high location score for nearby coordinates', () => {
    expect(computeLocationScore(baseLost, baseFound)).toBe(100);
  });

  it('filters out same-user reports and unrelated categories', () => {
    expect(passesPreFilter(baseLost, baseFound)).toBe(true);
    expect(passesPreFilter(baseLost, { ...baseFound, userId: 'user-a' })).toBe(false);
    expect(passesPreFilter(baseLost, { ...baseFound, category: 'Books' })).toBe(false);
  });

  it('computes a high match score for matching lost and found items', async () => {
    const result = await scoreReportPair(baseLost, baseFound, false);
    expect(result.matchScore).toBeGreaterThanOrEqual(70);
    expect(['High Potential Match', 'Possible Match']).toContain(result.label);
  });

  it('assigns clear match labels', () => {
    expect(getMatchLabel(82)).toBe('High Potential Match');
    expect(getMatchLabel(55)).toBe('Possible Match');
    expect(getMatchLabel(30)).toBe('Low Similarity');
  });
});
