import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';

describe('API Security, Session & Health Endpoints', () => {
  const app = createApp();

  it('GET /api/health returns 200 ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.services).toBeDefined();
  });

  it('POST /api/session issues a valid signed session token', async () => {
    const res = await request(app).post('/api/session');
    expect(res.status).toBe(201);
    expect(res.body.uid).toMatch(/^user-/);
    expect(res.body.token).toContain('.');

    // Reusing the same token returns the same uid
    const reuse = await request(app)
      .post('/api/session')
      .set('X-Session-Token', res.body.token);
    expect(reuse.status).toBe(200);
    expect(reuse.body.uid).toBe(res.body.uid);
  });

  it('blocks requests missing or tampering with X-Session-Token', async () => {
    const endpoints = [
      { method: 'get' as const, path: '/api/users/me' },
      { method: 'get' as const, path: '/api/reports' },
      { method: 'post' as const, path: '/api/reports' },
      { method: 'post' as const, path: '/api/uploads' },
      { method: 'get' as const, path: '/api/matches' },
      { method: 'post' as const, path: '/api/ai/identify' },
      { method: 'post' as const, path: '/api/verifications' },
      { method: 'get' as const, path: '/api/notifications' },
      { method: 'get' as const, path: '/api/recoveries' },
      { method: 'get' as const, path: '/api/admin/stats' },
    ];

    for (const ep of endpoints) {
      const missing = await request(app)[ep.method](ep.path);
      expect(missing.status).toBe(401);

      const tampered = await request(app)
        [ep.method](ep.path)
        .set('X-Session-Token', 'user-123.tamperedsig');
      expect(tampered.status).toBe(401);
    }
  });

  it('blocks non-admin session from admin endpoints with 403', async () => {
    const session = await request(app).post('/api/session');
    const res = await request(app)
      .get('/api/admin/stats')
      .set('X-Session-Token', session.body.token);
    expect(res.status).toBe(403);
  });

  it('submits a found-item report, retrieves it, and enforces ownership on delete', async () => {
    const ownerSession = await request(app).post('/api/session');
    const otherSession = await request(app).post('/api/session');

    const createRes = await request(app)
      .post('/api/reports')
      .set('X-Session-Token', ownerSession.body.token)
      .send({
        type: 'found',
        itemName: 'Silver Car Keys',
        category: 'Keys',
        description: 'Found silver car key fob near north entrance',
        characteristics: 'Blue lanyard attached',
        privateDetails: 'Toyota logo on back',
        date: '2026-12-10',
        time: '10:30',
        location: 'North Entrance',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.report.itemName).toBe('Silver Car Keys');
    const reportId = createRes.body.report.reportId;

    // Owner retrieves it in /mine
    const mineRes = await request(app)
      .get('/api/reports/mine')
      .set('X-Session-Token', ownerSession.body.token);
    expect(mineRes.status).toBe(200);
    expect(mineRes.body.foundItems.some((r: { reportId: string }) => r.reportId === reportId)).toBe(true);

    // Other user cannot see privateDetails in public search
    const searchRes = await request(app)
      .get('/api/reports')
      .set('X-Session-Token', otherSession.body.token);
    expect(searchRes.status).toBe(200);
    const publicItem = searchRes.body.items.find((r: { reportId: string }) => r.reportId === reportId);
    expect(publicItem).toBeDefined();
    expect(publicItem.privateDetails).toBeUndefined();

    // Other user cannot delete owner's report
    const forbiddenDel = await request(app)
      .delete(`/api/reports/found/${reportId}`)
      .set('X-Session-Token', otherSession.body.token);
    expect(forbiddenDel.status).toBe(403);
  });
});
