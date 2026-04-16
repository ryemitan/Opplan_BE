import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  HEAD_OF_DEPARTMENT_USER,
  PLATFORM_ADMIN_USER,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';

/**
 * End-to-end tests for the Unit CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/unit
 *   GET    /v1/unit
 *   GET    /v1/unit/:id
 *   PUT    /v1/unit/:id
 *   DELETE /v1/unit/:id
 *   GET    /v1/unit/entity-type/:id?entityType=<Department|Division>
 *
 * Permission model:
 *   ALL endpoints require MANIPULATE_UNIT, which is granted exclusively to
 *   PLATFORM_ADMINISTRATOR. There is no VIEW_UNIT — every non-admin role
 *   receives 403 on every endpoint.
 *
 * DTO notes:
 *   CreateUnitDto (and UpdateUnitDto which extends it) requires shortName,
 *   fullName, association (Division | Department), and associationId (FK).
 *   PUT is therefore a full replacement — all fields are required every time.
 *   POST returns void (no id in the body); createUnit() fetches the list to
 *   retrieve the id of the newly created record.
 *
 *   The associationId FK is validated by the service: if association is
 *   'department' or 'division', that entity must exist in the DB.
 *   Each test that creates a unit first creates a department via the API.
 */
describe('Unit (e2e)', () => {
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

  function makeUnitPayload(
    associationId: number,
    overrides: Partial<{ shortName: string; fullName: string }> = {},
  ) {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    return {
      shortName: `UN ${suffix}`,
      fullName: `Unit ${suffix}`,
      association: 'department',
      associationId,
      ...overrides,
    };
  }

  /**
   * Creates a minimal department (no FK deps) as PLATFORM_ADMIN and returns
   * its id. Used to satisfy the associationId FK required by unit creation.
   */
  async function createDepartment(): Promise<{ id: number }> {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    const res = await request(httpServer)
      .post('/v1/department')
      .send({ shortName: `DP-${suffix}`, fullName: `Department ${suffix}` })
      .expect(201);
    return res.body as { id: number };
  }

  /**
   * Creates a unit via POST (which returns void) and then reads it back
   * from the list to obtain its id. The test DB is clean except for what
   * each test seeds, so the list will contain only this unit.
   */
  async function createUnit(
    associationId: number,
    overrides: Partial<{ shortName: string; fullName: string }> = {},
  ): Promise<{ id: number; shortName: string; fullName: string }> {
    const payload = makeUnitPayload(associationId, overrides);
    await request(httpServer).post('/v1/unit').send(payload).expect(201);

    const list = await request(httpServer).get('/v1/unit').expect(200);
    const created = list.body.rows.find(
      (u: any) => u.shortName === payload.shortName,
    );
    expect(created).toBeDefined();
    return created;
  }

  // ─── Permission guard ─────────────────────────────────────────────────────

  describe('Permission guard', () => {
    /**
     * HEAD_OF_DEPARTMENT has VIEW_DEPARTMENT but no MANIPULATE_UNIT.
     * All unit endpoints are admin-only — every non-admin role gets 403.
     */
    describe('HEAD_OF_DEPARTMENT → 403 on all endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = HEAD_OF_DEPARTMENT_USER;
      });

      it('POST /v1/unit returns 403', async () => {
        await request(httpServer)
          .post('/v1/unit')
          .send({
            shortName: 'X',
            fullName: 'X',
            association: 'department',
            associationId: 1,
          })
          .expect(403);
      });

      it('GET /v1/unit returns 403', async () => {
        await request(httpServer).get('/v1/unit').expect(403);
      });

      it('GET /v1/unit/:id returns 403', async () => {
        await request(httpServer).get('/v1/unit/1').expect(403);
      });

      it('PUT /v1/unit/:id returns 403', async () => {
        await request(httpServer)
          .put('/v1/unit/1')
          .send({
            shortName: 'X',
            fullName: 'X',
            association: 'department',
            associationId: 1,
          })
          .expect(403);
      });

      it('DELETE /v1/unit/:id returns 403', async () => {
        await request(httpServer).delete('/v1/unit/1').expect(403);
      });

      it('GET /v1/unit/entity-type/:id returns 403', async () => {
        await request(httpServer)
          .get('/v1/unit/entity-type/1?entityType=Department')
          .expect(403);
      });
    });
  });

  // ─── CRUD (PLATFORM_ADMINISTRATOR) ────────────────────────────────────────

  describe('CRUD (PLATFORM_ADMINISTRATOR)', () => {
    // POST /v1/unit
    describe('POST /v1/unit', () => {
      it('creates a unit linked to a department', async () => {
        const dept = await createDepartment();

        await request(httpServer)
          .post('/v1/unit')
          .send(makeUnitPayload(dept.id))
          .expect(201);

        const list = await request(httpServer).get('/v1/unit').expect(200);
        expect(list.body.count).toBe(1);
      });

      it('returns 400 when shortName is missing', async () => {
        const dept = await createDepartment();
        const { shortName: _, ...payload } = makeUnitPayload(dept.id);

        await request(httpServer).post('/v1/unit').send(payload).expect(400);
      });

      it('returns 400 when fullName is missing', async () => {
        const dept = await createDepartment();
        const { fullName: _, ...payload } = makeUnitPayload(dept.id);

        await request(httpServer).post('/v1/unit').send(payload).expect(400);
      });

      it('returns 400 when association is missing', async () => {
        const dept = await createDepartment();
        const { association: _, ...payload } = makeUnitPayload(dept.id);

        await request(httpServer).post('/v1/unit').send(payload).expect(400);
      });

      it('returns 400 when associationId is missing', async () => {
        const { associationId: _, ...payload } = makeUnitPayload(1);

        await request(httpServer).post('/v1/unit').send(payload).expect(400);
      });

      it('returns 400 when shortName is already taken', async () => {
        const dept = await createDepartment();
        const payload = makeUnitPayload(dept.id);

        await request(httpServer).post('/v1/unit').send(payload).expect(201);

        const res = await request(httpServer).post('/v1/unit').send(payload);
        expect(res.status).toBe(400);
      });
    });

    // GET /v1/unit
    describe('GET /v1/unit', () => {
      it('returns an empty result set when no units exist', async () => {
        const res = await request(httpServer).get('/v1/unit').expect(200);

        expect(res.body).toMatchObject({ rows: [], count: 0 });
      });

      it('returns all created units', async () => {
        const dept = await createDepartment();
        await createUnit(dept.id);
        await createUnit(dept.id);

        const res = await request(httpServer).get('/v1/unit').expect(200);

        expect(res.body.count).toBe(2);
        expect(res.body.rows).toHaveLength(2);
      });
    });

    // GET /v1/unit/:id
    describe('GET /v1/unit/:id', () => {
      it('returns the unit for a valid id', async () => {
        const dept = await createDepartment();
        const unit = await createUnit(dept.id);

        const res = await request(httpServer)
          .get(`/v1/unit/${unit.id}`)
          .expect(200);

        expect(res.body.id).toBe(unit.id);
        expect(res.body.shortName).toBe(unit.shortName);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).get('/v1/unit/99999').expect(404);
      });
    });

    // PUT /v1/unit/:id
    describe('PUT /v1/unit/:id', () => {
      it('replaces all unit fields', async () => {
        const dept = await createDepartment();
        const unit = await createUnit(dept.id);

        const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
        const updatedPayload = {
          shortName: `UN ${suffix} UPD`,
          fullName: `Updated Unit ${suffix}`,
          association: 'department',
          associationId: dept.id,
        };

        await request(httpServer)
          .put(`/v1/unit/${unit.id}`)
          .send(updatedPayload)
          .expect(200);

        const res = await request(httpServer)
          .get(`/v1/unit/${unit.id}`)
          .expect(200);
        expect(res.body.fullName).toBe(updatedPayload.fullName);
        expect(res.body.shortName).toBe(updatedPayload.shortName);
      });

      it('returns 404 for a non-existent id', async () => {
        const dept = await createDepartment();

        await request(httpServer)
          .put('/v1/unit/99999')
          .send(makeUnitPayload(dept.id))
          .expect(404);
      });

      it('returns 400 when association is missing', async () => {
        const dept = await createDepartment();
        const unit = await createUnit(dept.id);
        const { association: _, ...payload } = makeUnitPayload(dept.id);

        await request(httpServer)
          .put(`/v1/unit/${unit.id}`)
          .send(payload)
          .expect(400);
      });
    });

    // DELETE /v1/unit/:id
    describe('DELETE /v1/unit/:id', () => {
      it('deletes an existing unit', async () => {
        const dept = await createDepartment();
        const unit = await createUnit(dept.id);

        await request(httpServer).delete(`/v1/unit/${unit.id}`).expect(200);

        await request(httpServer).get(`/v1/unit/${unit.id}`).expect(404);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).delete('/v1/unit/99999').expect(404);
      });
    });

    // GET /v1/unit/entity-type/:id
    describe('GET /v1/unit/entity-type/:id', () => {
      it('returns units linked to a specific department', async () => {
        const dept = await createDepartment();
        await createUnit(dept.id);

        const res = await request(httpServer)
          .get(`/v1/unit/entity-type/${dept.id}?entityType=Department`)
          .expect(200);

        expect(res.body.count).toBe(1);
        expect(res.body.rows).toHaveLength(1);
      });

      it('returns empty when the department has no units', async () => {
        const dept = await createDepartment();

        const res = await request(httpServer)
          .get(`/v1/unit/entity-type/${dept.id}?entityType=Department`)
          .expect(200);

        expect(res.body).toMatchObject({ rows: [], count: 0 });
      });

      it('returns 400 when entityType is missing', async () => {
        await request(httpServer).get('/v1/unit/entity-type/1').expect(400);
      });
    });
  });
});
