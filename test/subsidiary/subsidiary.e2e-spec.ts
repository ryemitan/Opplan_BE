import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  PLATFORM_ADMIN_USER,
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { SUBSIDIARY_ERROR_VOCABULARY } from '@common/error-vocabularies/subsidiary.error.vocabulary';

/**
 * End-to-end tests for `GET /v1/subsidiary/:id` (AOP-6876).
 *
 * Regression: the Subsidiary controller previously had no by-id GET route
 * (only the list `GET /v1/subsidiary`), while Division and Department both
 * expose `GET /:id`. The FE preview flow fetches the selected entity by id, so
 * a Subsidiary preview 404'd with a router "Cannot GET /v1/subsidiary/:id".
 *
 * Route: GET /v1/subsidiary/:id — VIEW permission (SubsidiaryPermissionEntity).
 *   PLATFORM_ADMINISTRATOR can read; STANDARD_USER (no VIEW) → 403.
 *
 * Subsidiary creation requires an existing cluster (clusterId FK).
 */
describe('Subsidiary — GET /:id (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

  // Syntactically valid, guaranteed-absent id for the 404 path.
  const MISSING_ID = 999999;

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

  // ─── Helpers ────────────────────────────────────────────────────────────

  function suffix() {
    return Math.random().toString(36).slice(2, 7).toUpperCase();
  }

  async function createCluster(): Promise<{ id: number }> {
    const s = suffix();
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: `CL-${s}`, fullName: `Cluster ${s}` });
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  async function createSubsidiary(clusterId: number): Promise<{ id: number }> {
    const s = suffix();
    const res = await request(httpServer)
      .post('/v1/subsidiary')
      .send({
        shortName: `SB-${s}`,
        fullName: `Subsidiary ${s}`,
        clusterId,
        canHasAnOpPlan: true,
      });
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  // ─── Tests ──────────────────────────────────────────────────────────────

  it('returns 200 with the subsidiary for an existing id', async () => {
    const cluster = await createCluster();
    const subsidiary = await createSubsidiary(cluster.id);

    const res = await request(httpServer)
      .get(`/v1/subsidiary/${subsidiary.id}`)
      .expect(200);

    expect(res.body.id).toBe(subsidiary.id);
    expect(res.body.clusterId).toBe(cluster.id);
  });

  it('resolves the same id sent as a trailing-slash + redundant query (the FE URL shape)', async () => {
    const cluster = await createCluster();
    const subsidiary = await createSubsidiary(cluster.id);

    // Express is non-strict: `/:id/` matches and the redundant `?id=` query is
    // ignored — proving the route fix alone resolves the reported URL.
    const res = await request(httpServer)
      .get(`/v1/subsidiary/${subsidiary.id}/?id=${subsidiary.id}`)
      .expect(200);

    expect(res.body.id).toBe(subsidiary.id);
  });

  it('returns 404 SUBSIDIARY_NOT_FOUND for a non-existent id', async () => {
    const res = await request(httpServer)
      .get(`/v1/subsidiary/${MISSING_ID}`)
      .expect(404);

    expect(res.body.error_code).toBe(
      SUBSIDIARY_ERROR_VOCABULARY.SUBSIDIARY_NOT_FOUND.error_code,
    );
  });

  it('forbids a STANDARD_USER without VIEW permission (403)', async () => {
    const cluster = await createCluster();
    const subsidiary = await createSubsidiary(cluster.id);

    activeTestUser.value = STANDARD_USER_FIXTURE;

    await request(httpServer)
      .get(`/v1/subsidiary/${subsidiary.id}`)
      .expect(403);
  });
});
