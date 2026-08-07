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
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';

// target_type rows are seeded once by migration and preserved across tests
// (see PRESERVED_TABLES in database-cleaner.ts). Seed order (20240905053629):
// id=1 "date", 2 "currency", 3 "number", 4 "percentage", 5 "text".
const TARGET_TYPE_ID = 1;

/**
 * End-to-end tests for the Measure CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/measure
 *   GET    /v1/measure
 *   GET    /v1/measure/:id
 *   PUT    /v1/measure/:id
 *   DELETE /v1/measure/:id
 *
 * Permission model:
 *   All endpoints require EPermissionAction.MANIPULATE_MEASURE, which is
 *   granted to: platform_administrator, managing_director,
 *   division_administrator, head_of_department_or_management_unit,
 *   department_administrator, executive, delegated_authority,
 *   personal_assistant.
 *
 *   STANDARD_USER is not in this list → 403 on every endpoint.
 *   MANAGING_DIRECTOR has unconditional MANIPULATE_MEASURE → 200/201.
 *
 * DTO notes:
 *   ManipulateMeasureDto requires measureName (string) and targetTypeId (int).
 *   description is optional.
 *   create() validates targetTypeId via TargetTypeService.findById, which
 *   throws 404 when the target type does not exist.
 *   target_type rows are migration-seeded reference data preserved across
 *   test runs (see PRESERVED_TABLES in database-cleaner.ts).
 *
 * Not-found behaviour:
 *   findById() defaults to throwError=true → NotFoundException → 404.
 *   updateById() and deleteById() both call findById(id, true) → 404.
 */
describe('Measure (e2e)', () => {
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

  // ─── Helpers ────────────────────────────────────────────────────────────────

  function makeMeasurePayload(
    overrides: Partial<{ measureName: string; description: string }> = {},
  ) {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    return {
      measureName: `Measure ${suffix}`,
      targetTypeId: TARGET_TYPE_ID,
      ...overrides,
    };
  }

  /** Creates a measure as the currently active user and returns its id. */
  async function createMeasure(
    overrides: Partial<{ measureName: string }> = {},
  ): Promise<{ id: number }> {
    const res = await request(httpServer)
      .post('/v1/measure')
      .send(makeMeasurePayload(overrides));
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  // ─── Permission guard ────────────────────────────────────────────────────────

  describe('Permission guard', () => {
    describe('STANDARD_USER → 403 on all endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
      });

      it('POST /v1/measure returns 403', async () => {
        await request(httpServer)
          .post('/v1/measure')
          .send(makeMeasurePayload())
          .expect(403);
      });

      it('GET /v1/measure returns 403', async () => {
        await request(httpServer).get('/v1/measure').expect(403);
      });

      it('GET /v1/measure/:id returns 403', async () => {
        await request(httpServer).get('/v1/measure/1').expect(403);
      });

      it('PUT /v1/measure/:id returns 403', async () => {
        await request(httpServer)
          .put('/v1/measure/1')
          .send(makeMeasurePayload())
          .expect(403);
      });

      it('DELETE /v1/measure/:id returns 403', async () => {
        await request(httpServer).delete('/v1/measure/1').expect(403);
      });
    });

    // MANAGING_DIRECTOR has unconditional MANIPULATE_MEASURE — full access.
    describe('MANAGING_DIRECTOR → 200/201 on all endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;
      });

      it('GET /v1/measure returns 200', async () => {
        await request(httpServer)
          .get('/v1/measure')
          .expect(200)
          .expect((res) => {
            expect(res.body).toMatchObject({
              rows: expect.any(Array),
              count: expect.any(Number),
            });
          });
      });

      it('POST /v1/measure returns 201', async () => {
        const res = await request(httpServer)
          .post('/v1/measure')
          .send(makeMeasurePayload())
          .expect(201);

        expect(typeof res.body.id).toBe('number');
      });
    });
  });

  // ─── CRUD (PLATFORM_ADMINISTRATOR) ──────────────────────────────────────────

  describe('CRUD (PLATFORM_ADMINISTRATOR)', () => {
    // POST /v1/measure
    describe('POST /v1/measure', () => {
      it('creates a measure and returns an id', async () => {
        const res = await request(httpServer)
          .post('/v1/measure')
          .send(makeMeasurePayload())
          .expect(201);

        expect(typeof res.body.id).toBe('number');
      });

      it('creates a measure with an optional description', async () => {
        const res = await request(httpServer)
          .post('/v1/measure')
          .send(
            makeMeasurePayload({ description: 'A test description' } as any),
          )
          .expect(201);

        expect(typeof res.body.id).toBe('number');
      });

      it('returns 400 when measureName is missing', async () => {
        const { measureName: _, ...payload } = makeMeasurePayload();

        await request(httpServer).post('/v1/measure').send(payload).expect(400);
      });

      it('returns 400 when targetTypeId is missing', async () => {
        const { targetTypeId: _, ...payload } = makeMeasurePayload();

        await request(httpServer).post('/v1/measure').send(payload).expect(400);
      });

      it('returns 404 when targetTypeId does not exist', async () => {
        await request(httpServer)
          .post('/v1/measure')
          .send({ ...makeMeasurePayload(), targetTypeId: 99999 })
          .expect(404);
      });

      it('returns 400 when measureName is already taken', async () => {
        const payload = makeMeasurePayload();
        await createMeasure({ measureName: payload.measureName });

        await request(httpServer).post('/v1/measure').send(payload).expect(400);
      });
    });

    // GET /v1/measure
    describe('GET /v1/measure', () => {
      it('returns an empty result set when no measures exist', async () => {
        const res = await request(httpServer).get('/v1/measure').expect(200);

        expect(res.body).toMatchObject({ rows: [], count: 0 });
      });

      it('returns all created measures', async () => {
        await createMeasure();
        await createMeasure();

        const res = await request(httpServer).get('/v1/measure').expect(200);

        expect(res.body.count).toBe(2);
        expect(res.body.rows).toHaveLength(2);
      });
    });

    // GET /v1/measure?search=  (AOP-6893)
    describe('GET /v1/measure — search', () => {
      it('searches measures by name (case-insensitive substring)', async () => {
        await createMeasure({ measureName: 'Revenue Growth' });
        await createMeasure({ measureName: 'Cost Reduction' });

        // partial + different case than the stored name
        const res = await request(httpServer)
          .get('/v1/measure')
          .query({ search: 'REVEN' })
          .expect(200);

        expect(res.body.count).toBe(1);
        expect(res.body.rows).toHaveLength(1);
        expect(res.body.rows[0].measureName).toBe('Revenue Growth');
      });

      it('searches measures by target type', async () => {
        // Neither name contains "dat"; both share target type id=1 ("date"),
        // so only the target-type branch of the search can produce a match.
        await createMeasure({ measureName: 'Alpha One' });
        await createMeasure({ measureName: 'Beta Two' });

        const res = await request(httpServer)
          .get('/v1/measure')
          .query({ search: 'dat' })
          .expect(200);

        expect(res.body.count).toBe(2);
        expect(res.body.rows).toHaveLength(2);
      });

      it('measure search count reflects matches', async () => {
        await createMeasure({ measureName: 'Growth Alpha' });
        await createMeasure({ measureName: 'Growth Beta' });
        await createMeasure({ measureName: 'Unrelated Gamma' });

        const res = await request(httpServer)
          .get('/v1/measure')
          .query({ search: 'growth' })
          .expect(200);

        // dynamic counter: matches only, not the full list of 3
        expect(res.body.count).toBe(2);
        expect(res.body.rows).toHaveLength(2);
      });

      it('rejects measure search under 2 characters', async () => {
        await request(httpServer)
          .get('/v1/measure')
          .query({ search: 'a' })
          .expect(400);
      });

      // AC #4 — search runs across the ENTIRE list, not just the current page.
      // The sole match is created last so it sorts (by measureId) onto a later
      // page; with limit=5 an implementation that only filtered the current
      // page would return 0. The whole-table WHERE must still find it.
      it('search reaches matches beyond the first page (whole list)', async () => {
        for (let i = 1; i <= 11; i++) {
          await createMeasure({ measureName: `Filler Measure ${i}` });
        }
        await createMeasure({ measureName: 'Distinctive Zephyr Measure' });

        const res = await request(httpServer)
          .get('/v1/measure')
          .query({ search: 'zephyr', limit: 5 })
          .expect(200);

        expect(res.body.count).toBe(1);
        expect(res.body.rows).toHaveLength(1);
        expect(res.body.rows[0].measureName).toBe('Distinctive Zephyr Measure');
      });
    });

    // GET /v1/measure/:id
    describe('GET /v1/measure/:id', () => {
      it('returns the measure for a valid id', async () => {
        const { id } = await createMeasure();

        const res = await request(httpServer)
          .get(`/v1/measure/${id}`)
          .expect(200);

        expect(res.body.id).toBe(id);
        expect(res.body.targetTypeId).toBe(TARGET_TYPE_ID);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).get('/v1/measure/99999').expect(404);
      });
    });

    // PUT /v1/measure/:id
    describe('PUT /v1/measure/:id', () => {
      it('updates the measureName', async () => {
        const { id } = await createMeasure();
        const updatedName = 'Updated Measure Name';

        await request(httpServer)
          .put(`/v1/measure/${id}`)
          .send({ measureName: updatedName, targetTypeId: TARGET_TYPE_ID })
          .expect(200);

        const res = await request(httpServer)
          .get(`/v1/measure/${id}`)
          .expect(200);
        expect(res.body.measureName).toBe(updatedName);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer)
          .put('/v1/measure/99999')
          .send(makeMeasurePayload())
          .expect(404);
      });
    });

    // DELETE /v1/measure/:id
    describe('DELETE /v1/measure/:id', () => {
      it('deletes an existing measure', async () => {
        const { id } = await createMeasure();

        await request(httpServer).delete(`/v1/measure/${id}`).expect(200);

        await request(httpServer).get(`/v1/measure/${id}`).expect(404);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).delete('/v1/measure/99999').expect(404);
      });
    });
  });
});
