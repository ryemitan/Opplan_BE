import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import { PLATFORM_ADMIN_USER } from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';

/**
 * E2E for the OP-plan template list: GET /v1/op-plan-templates
 * Covers the case-insensitive `search` filter (AOP-6775 follow-up) — that it
 * matches partial names, is case-insensitive, feeds the paginated `count`, and
 * validates a blank term
 *
 * Routes:
 *   GET /v1/op-plan-templates  – VIEW_OP_PLAN_TEMPLATE
 */
describe('OpPlanTemplate list search (e2e)', () => {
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

  afterEach(async () => {
    await cleanTestDatabase(app);
  });

  async function createTemplate(name: string): Promise<string> {
    const res = await request(httpServer)
      .post('/v1/op-plan-templates')
      .send({ name });
    expect(res.status).toBe(201);
    return res.body.id as string;
  }

  it('filters by a case-insensitive partial name match', async () => {
    const alphaId = await createTemplate('Alpha Marketing Plan');
    const betaId = await createTemplate('Beta Finance Plan');

    const res = await request(httpServer)
      .get('/v1/op-plan-templates')
      .query({ search: 'marketing' });

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    const ids = (res.body.rows as { id: string }[]).map((r) => r.id);
    expect(ids).toEqual([alphaId]);
    expect(ids).not.toContain(betaId);
  });

  it('returns every template when no search term is provided', async () => {
    await createTemplate('Gamma Plan');
    await createTemplate('Delta Plan');

    const res = await request(httpServer).get('/v1/op-plan-templates');

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
  });

  it('rejects a blank search term with 400', async () => {
    const res = await request(httpServer)
      .get('/v1/op-plan-templates')
      .query({ search: '   ' });

    expect(res.status).toBe(400);
  });
});
