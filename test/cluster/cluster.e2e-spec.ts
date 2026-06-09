import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  MANAGING_DIRECTOR_USER,
  PLATFORM_ADMIN_USER,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';

/**
 * End-to-end tests for the Cluster CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/cluster
 *   GET    /v1/cluster
 *   GET    /v1/cluster/:id
 *   PUT    /v1/cluster/:id
 *   DELETE /v1/cluster/:id
 *
 * Permission model:
 *   Only PLATFORM_ADMINISTRATOR has MANIPULATE_CLUSTER permission.
 *   All other roles receive 403 Forbidden.
 */
describe('Cluster (e2e)', () => {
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

  // ─── Helpers ──────────────────────────────────────────────────────────────

  function makeClusterPayload(
    overrides: Partial<{ shortName: string; fullName: string }> = {},
  ) {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    return {
      shortName: `TST-${suffix}`,
      fullName: `Test Cluster ${suffix}`,
      ...overrides,
    };
  }

  async function createCluster(payload = makeClusterPayload()) {
    const res = await request(httpServer).post('/v1/cluster').send(payload);
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  // ─── Permission guard: non-admin user receives 403 ────────────────────────

  describe('Permission guard (MANAGING_DIRECTOR → 403)', () => {
    beforeEach(() => {
      activeTestUser.value = MANAGING_DIRECTOR_USER;
    });

    it('POST /v1/cluster returns 403', async () => {
      await request(httpServer)
        .post('/v1/cluster')
        .send(makeClusterPayload())
        .expect(403);
    });

    it('GET /v1/cluster returns 403', async () => {
      await request(httpServer).get('/v1/cluster').expect(403);
    });

    it('GET /v1/cluster/:id returns 403', async () => {
      await request(httpServer).get('/v1/cluster/1').expect(403);
    });

    it('PUT /v1/cluster/:id returns 403', async () => {
      await request(httpServer)
        .put('/v1/cluster/1')
        .send({ fullName: 'Updated' })
        .expect(403);
    });

    it('DELETE /v1/cluster/:id returns 403', async () => {
      await request(httpServer).delete('/v1/cluster/1').expect(403);
    });
  });

  // ─── CRUD as PLATFORM_ADMINISTRATOR ───────────────────────────────────────

  describe('CRUD (PLATFORM_ADMINISTRATOR)', () => {
    beforeEach(() => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
    });

    // POST /v1/cluster
    describe('POST /v1/cluster', () => {
      it('creates a cluster and returns its id', async () => {
        const payload = makeClusterPayload();
        const res = await request(httpServer)
          .post('/v1/cluster')
          .send(payload)
          .expect(201);

        expect(typeof res.body.id).toBe('number');
      });

      it('returns 400 when shortName is missing', async () => {
        const { shortName: _, ...noShortName } = makeClusterPayload();
        await request(httpServer)
          .post('/v1/cluster')
          .send(noShortName)
          .expect(400);
      });

      it('returns 400 when fullName is missing', async () => {
        const { fullName: _, ...noFullName } = makeClusterPayload();
        await request(httpServer)
          .post('/v1/cluster')
          .send(noFullName)
          .expect(400);
      });

      it('returns 400 when shortName is already taken', async () => {
        const payload = makeClusterPayload();
        await createCluster(payload);

        // Same shortName — should conflict
        const res = await request(httpServer).post('/v1/cluster').send(payload);
        expect(res.status).toBe(400);
      });
    });

    // GET /v1/cluster
    describe('GET /v1/cluster', () => {
      it('returns an empty result set when no clusters exist', async () => {
        const res = await request(httpServer).get('/v1/cluster').expect(200);

        expect(res.body).toMatchObject({
          rows: [],
          count: 0,
          multipleRootClusters: false,
        });
      });

      it('returns created clusters', async () => {
        await createCluster();
        await createCluster();

        const res = await request(httpServer).get('/v1/cluster').expect(200);

        expect(res.body.count).toBe(2);
        expect(res.body.rows).toHaveLength(2);
        expect(res.body.multipleRootClusters).toBe(true);
      });

      it('exposes presidential cluster fields on list rows', async () => {
        await createCluster();

        const res = await request(httpServer).get('/v1/cluster').expect(200);

        expect(res.body.rows[0]).toMatchObject({
          reportingToClusterId: null,
          reportingTo: null,
          isPresidentialCluster: true,
        });
      });
    });

    // GET /v1/cluster/:id
    describe('GET /v1/cluster/:id', () => {
      it('returns the cluster for a valid id', async () => {
        const { id } = await createCluster();

        const res = await request(httpServer)
          .get(`/v1/cluster/${id}`)
          .expect(200);

        expect(res.body.id).toBe(id);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).get('/v1/cluster/99999').expect(404);
      });
    });

    // PUT /v1/cluster/:id
    describe('PUT /v1/cluster/:id', () => {
      it('updates the fullName of a cluster', async () => {
        const { id } = await createCluster();
        const newFullName = 'Updated Full Name';

        await request(httpServer)
          .put(`/v1/cluster/${id}`)
          .send({ fullName: newFullName })
          .expect(200);

        const res = await request(httpServer)
          .get(`/v1/cluster/${id}`)
          .expect(200);
        expect(res.body.fullName).toBe(newFullName);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer)
          .put('/v1/cluster/99999')
          .send({ fullName: 'Ghost' })
          .expect(404);
      });
    });

    // DELETE /v1/cluster/:id
    describe('DELETE /v1/cluster/:id', () => {
      it('deletes an existing cluster', async () => {
        const { id } = await createCluster();

        await request(httpServer).delete(`/v1/cluster/${id}`).expect(200);

        // Cluster should no longer be findable
        await request(httpServer).get(`/v1/cluster/${id}`).expect(404);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).delete('/v1/cluster/99999').expect(404);
      });

      it('returns 400 when cluster has a reporting child cluster', async () => {
        const parent = await createCluster();
        await request(httpServer)
          .post('/v1/cluster')
          .send({
            ...makeClusterPayload(),
            reportsToAnotherCluster: true,
            reportingToClusterId: parent.id,
          })
          .expect(201);

        const res = await request(httpServer)
          .delete(`/v1/cluster/${parent.id}`)
          .expect(400);

        expect(res.body.message).toBe(
          'Cluster with linked clusters, subsidiaries, divisions, departments, or users cannot be deleted.',
        );
      });
    });

    describe('Cluster hierarchy', () => {
      it('GET reporting-to-options excludes self and descendants', async () => {
        const c = await createCluster();
        const bRes = await request(httpServer)
          .post('/v1/cluster')
          .send({
            ...makeClusterPayload(),
            reportsToAnotherCluster: true,
            reportingToClusterId: c.id,
          })
          .expect(201);
        const aRes = await request(httpServer)
          .post('/v1/cluster')
          .send({
            ...makeClusterPayload(),
            reportsToAnotherCluster: true,
            reportingToClusterId: bRes.body.id,
          })
          .expect(201);

        const options = await request(httpServer)
          .get('/v1/cluster/reporting-to-options')
          .query({ clusterId: c.id })
          .expect(200);

        const optionIds = options.body.rows.map((r: { id: number }) => r.id);
        expect(optionIds).not.toContain(c.id);
        expect(optionIds).not.toContain(bRes.body.id);
        expect(optionIds).not.toContain(aRes.body.id);
      });

      it('rejects hierarchy deeper than 5 levels', async () => {
        let parentId = (await createCluster()).id;

        for (let i = 0; i < 4; i++) {
          const res = await request(httpServer)
            .post('/v1/cluster')
            .send({
              ...makeClusterPayload(),
              reportsToAnotherCluster: true,
              reportingToClusterId: parentId,
            })
            .expect(201);
          parentId = res.body.id;
        }

        const tooDeep = await request(httpServer)
          .post('/v1/cluster')
          .send({
            ...makeClusterPayload(),
            reportsToAnotherCluster: true,
            reportingToClusterId: parentId,
          })
          .expect(400);

        expect(tooDeep.body.message).toBe(
          'This cluster cannot be selected — it would exceed the 5-level hierarchy limit.',
        );
      });

      it('GET validate-reporting-to returns isValid true for valid parent', async () => {
        const parent = await createCluster();

        const res = await request(httpServer)
          .get('/v1/cluster/validate-reporting-to')
          .query({ reportingToClusterId: parent.id })
          .expect(200);

        expect(res.body).toEqual({ isValid: true });
      });

      it('GET validate-reporting-to returns depth error before save', async () => {
        let parentId = (await createCluster()).id;

        for (let i = 0; i < 4; i++) {
          const res = await request(httpServer)
            .post('/v1/cluster')
            .send({
              ...makeClusterPayload(),
              reportsToAnotherCluster: true,
              reportingToClusterId: parentId,
            })
            .expect(201);
          parentId = res.body.id;
        }

        const validation = await request(httpServer)
          .get('/v1/cluster/validate-reporting-to')
          .query({ reportingToClusterId: parentId })
          .expect(200);

        expect(validation.body).toEqual({
          isValid: false,
          errorCode: 188,
          message:
            'This cluster cannot be selected — it would exceed the 5-level hierarchy limit.',
        });
      });

      it('GET validate-reporting-to returns circular dependency when editing', async () => {
        const c = await createCluster();
        const bRes = await request(httpServer)
          .post('/v1/cluster')
          .send({
            ...makeClusterPayload(),
            reportsToAnotherCluster: true,
            reportingToClusterId: c.id,
          })
          .expect(201);
        const aRes = await request(httpServer)
          .post('/v1/cluster')
          .send({
            ...makeClusterPayload(),
            reportsToAnotherCluster: true,
            reportingToClusterId: bRes.body.id,
          })
          .expect(201);

        const validation = await request(httpServer)
          .get('/v1/cluster/validate-reporting-to')
          .query({
            clusterId: c.id,
            reportingToClusterId: aRes.body.id,
          })
          .expect(200);

        expect(validation.body.isValid).toBe(false);
        expect(validation.body.errorCode).toBe(187);
      });
    });
  });
});
