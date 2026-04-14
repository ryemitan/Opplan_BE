import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import { PLATFORM_ADMIN_USER } from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';

/**
 * End-to-end tests for the FAQ CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   GET    /v1/faq
 *   GET    /v1/faq/:id
 *   POST   /v1/faq
 *   PUT    /v1/faq/:id
 *   DELETE /v1/faq/:id
 *   PUT    /v1/faq/:id/visibility
 *   PUT    /v1/faq/:id/move/:direction
 */
describe('FAQ (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
  });

  afterAll(async () => {
    await cleanTestDatabase(app);
    await app.close();
  });

  beforeEach(async () => {
    activeTestUser.value = PLATFORM_ADMIN_USER;
    await seedTestUsers(app);
  });

  // Clean between each test so state doesn't bleed across cases
  afterEach(async () => {
    await cleanTestDatabase(app);
  });

  // ─── Helpers ──────────────────────────────────────────────────────────────

  function makeFaqPayload(
    overrides: Partial<{
      title: string;
      description: string;
      isShown: boolean;
    }> = {},
  ) {
    return {
      title: faker.lorem.sentence({ min: 3, max: 10 }).slice(0, 290),
      description: faker.lorem.paragraph().slice(0, 890),
      isShown: true,
      ...overrides,
    };
  }

  async function createFaq(payload = makeFaqPayload()) {
    const res = await request(httpServer).post('/v1/faq').send(payload);
    expect(res.status).toBe(201);
    return res.body as {
      id: number;
      title: string;
      description: string;
      isShown: boolean;
      position: number;
    };
  }

  // ─── GET /v1/faq ──────────────────────────────────────────────────────────

  describe('GET /v1/faq', () => {
    it('returns an empty array when no FAQs exist', async () => {
      const res = await request(httpServer).get('/v1/faq');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(0);
    });

    it('returns only visible FAQs by default', async () => {
      await createFaq(makeFaqPayload({ isShown: true }));
      await createFaq(makeFaqPayload({ isShown: false }));

      const res = await request(httpServer).get('/v1/faq');
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].isShown).toBe(true);
    });

    it('returns hidden FAQs when showHidden=true', async () => {
      await createFaq(makeFaqPayload({ isShown: true }));
      await createFaq(makeFaqPayload({ isShown: false }));

      const res = await request(httpServer).get('/v1/faq?showHidden=true');
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
    });
  });

  // ─── POST /v1/faq ─────────────────────────────────────────────────────────

  describe('POST /v1/faq', () => {
    it('creates a FAQ and returns it', async () => {
      const payload = makeFaqPayload();
      const res = await request(httpServer).post('/v1/faq').send(payload);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        title: payload.title,
        description: payload.description,
        isShown: true,
      });
      expect(typeof res.body.id).toBe('number');
      expect(res.body.position).toBe(1);
    });

    it('assigns sequential positions to multiple FAQs', async () => {
      const faq1 = await createFaq();
      const faq2 = await createFaq();
      const faq3 = await createFaq();

      expect(faq1.position).toBe(1);
      expect(faq2.position).toBe(2);
      expect(faq3.position).toBe(3);
    });

    it('returns 400 when title exceeds 300 chars', async () => {
      const payload = makeFaqPayload({ title: 'a'.repeat(301) });
      const res = await request(httpServer).post('/v1/faq').send(payload);
      expect(res.status).toBe(400);
    });

    it('returns 400 when description exceeds 900 chars', async () => {
      const payload = makeFaqPayload({ description: 'a'.repeat(901) });
      const res = await request(httpServer).post('/v1/faq').send(payload);
      expect(res.status).toBe(400);
    });

    it('returns 400 when title is missing', async () => {
      const { title: _, ...noTitle } = makeFaqPayload();
      const res = await request(httpServer).post('/v1/faq').send(noTitle);
      expect(res.status).toBe(400);
    });

    it('returns 400 when description is missing', async () => {
      const { description: _, ...noDesc } = makeFaqPayload();
      const res = await request(httpServer).post('/v1/faq').send(noDesc);
      expect(res.status).toBe(400);
    });
  });

  // ─── GET /v1/faq/:id ──────────────────────────────────────────────────────

  describe('GET /v1/faq/:id', () => {
    it('returns the FAQ for a valid id', async () => {
      const faq = await createFaq();
      const res = await request(httpServer).get(`/v1/faq/${faq.id}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(faq.id);
      expect(res.body.title).toBe(faq.title);
    });

    it('returns 400 for a non-existent id', async () => {
      const res = await request(httpServer).get('/v1/faq/99999');
      expect(res.status).toBe(400);
    });
  });

  // ─── PUT /v1/faq/:id ──────────────────────────────────────────────────────

  describe('PUT /v1/faq/:id', () => {
    it('updates title and description', async () => {
      const faq = await createFaq();
      const updated = {
        title: faker.lorem.sentence({ min: 3, max: 8 }).slice(0, 280),
        description: faker.lorem.paragraph().slice(0, 880),
      };

      const res = await request(httpServer)
        .put(`/v1/faq/${faq.id}`)
        .send(updated);
      expect(res.status).toBe(200);

      const fetched = await request(httpServer).get(`/v1/faq/${faq.id}`);
      expect(fetched.body.title).toBe(updated.title);
      expect(fetched.body.description).toBe(updated.description);
    });

    it('returns 400 for a non-existent id', async () => {
      const res = await request(httpServer)
        .put('/v1/faq/99999')
        .send({ title: 'New title' });
      expect(res.status).toBe(400);
    });
  });

  // ─── DELETE /v1/faq/:id ───────────────────────────────────────────────────

  describe('DELETE /v1/faq/:id', () => {
    it('deletes the FAQ and re-indexes remaining positions', async () => {
      const faq1 = await createFaq();
      const faq2 = await createFaq();
      const faq3 = await createFaq();

      await request(httpServer).delete(`/v1/faq/${faq2.id}`).expect(200);

      const remaining = await request(httpServer)
        .get('/v1/faq?showHidden=true')
        .expect(200);

      expect(remaining.body).toHaveLength(2);
      // Positions should be contiguous after re-indexing
      const positions = remaining.body
        .map((f: any) => f.position)
        .sort((a: number, b: number) => a - b);
      expect(positions).toEqual([1, 2]);
    });
  });

  // ─── PUT /v1/faq/:id/visibility ───────────────────────────────────────────

  describe('PUT /v1/faq/:id/visibility', () => {
    it('toggles isShown from true to false', async () => {
      const faq = await createFaq(makeFaqPayload({ isShown: true }));

      await request(httpServer).put(`/v1/faq/${faq.id}/visibility`).expect(200);

      const fetched = await request(httpServer).get(`/v1/faq/${faq.id}`);
      expect(fetched.body.isShown).toBe(false);
    });

    it('toggles isShown from false to true', async () => {
      const faq = await createFaq(makeFaqPayload({ isShown: false }));

      await request(httpServer).put(`/v1/faq/${faq.id}/visibility`).expect(200);

      const fetched = await request(httpServer).get(`/v1/faq/${faq.id}`);
      expect(fetched.body.isShown).toBe(true);
    });
  });

  // ─── PUT /v1/faq/:id/move/:direction ──────────────────────────────────────

  describe('PUT /v1/faq/:id/move/:direction', () => {
    it('moves a FAQ up', async () => {
      const faq1 = await createFaq();
      const faq2 = await createFaq();

      // Move faq2 (position 2) up → should become position 1
      await request(httpServer).put(`/v1/faq/${faq2.id}/move/up`).expect(200);

      const all = await request(httpServer).get('/v1/faq?showHidden=true');
      const sorted = all.body.sort((a: any, b: any) => a.position - b.position);
      expect(sorted[0].id).toBe(faq2.id);
      expect(sorted[1].id).toBe(faq1.id);
    });

    it('moves a FAQ down', async () => {
      const faq1 = await createFaq();
      const faq2 = await createFaq();

      // Move faq1 (position 1) down → should become position 2
      await request(httpServer).put(`/v1/faq/${faq1.id}/move/down`).expect(200);

      const all = await request(httpServer).get('/v1/faq?showHidden=true');
      const sorted = all.body.sort((a: any, b: any) => a.position - b.position);
      expect(sorted[0].id).toBe(faq2.id);
      expect(sorted[1].id).toBe(faq1.id);
    });

    it('does nothing when moving the first FAQ up', async () => {
      const faq = await createFaq();
      const res = await request(httpServer).put(`/v1/faq/${faq.id}/move/up`);
      expect(res.status).toBe(200);

      const fetched = await request(httpServer).get(`/v1/faq/${faq.id}`);
      expect(fetched.body.position).toBe(1);
    });
  });
});
