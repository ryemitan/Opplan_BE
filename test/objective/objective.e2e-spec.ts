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
import { EAssessmentLevelIdObjective } from '../../src/common/enums/assessment-level.enum';

/**
 * End-to-end tests for the Objective CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/objective
 *   GET    /v1/objective
 *   GET    /v1/objective/:id
 *   PUT    /v1/objective/:id
 *   DELETE /v1/objective/:id
 *   GET    /v1/objective/by-tier/:tierId
 *   GET    /v1/objective/entities/:tierId
 *
 * Permission model:
 *   All endpoints require the user to be in `rolesWithAccessToObjective`
 *   (platform_administrator, managing_director, division_administrator,
 *   head_of_department_or_management_unit, department_administrator,
 *   executive, delegated_authority, personal_assistant).
 *   STANDARD_USER is not in this list → 403 on every endpoint.
 *
 *   For CREATE/UPDATE/DELETE, PLATFORM_ADMINISTRATOR has unconditional
 *   access. MANAGING_DIRECTOR has conditional access tied to roleAssignments
 *   (divisionIds). With no roleAssignments those conditions never match → 403.
 *
 *   For VIEW (GET, GET/:id), the CASL guard grants access to all roles with
 *   access to the entity. However GET/:id also runs a service-level
 *   checkAccessToObjective() call that throws 403 for non-admin users whose
 *   roleAssignments do not cover the requested objective.
 *
 *   GET /entities/:tierId uses EPermissionAction.CREATE, so MANAGING_DIRECTOR
 *   with no roleAssignments → 403 (guard).
 *
 * PUT notes:
 *   UpdateObjectiveDto extends CreateObjectiveDto — tierId is always required.
 *   For a non-existent id, updateObjective() throws BadRequestException → 400,
 *   not 404 (contrast with DELETE which uses findOne → NotFoundException → 404).
 *
 * assessment_level notes:
 *   objective.tierId has a FK to the assessment_level table (ids 5-7 for
 *   objective tiers). These rows are seeded by migration and are listed in
 *   PRESERVED_TABLES in database-cleaner.ts — they survive cleanTestDatabase().
 */
describe('Objective (e2e)', () => {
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

  function makeTier1Payload(overrides: Partial<{ name: string }> = {}) {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    return {
      tierId: EAssessmentLevelIdObjective.TIER_1,
      name: `Objective ${suffix}`,
      ...overrides,
    };
  }

  /** Creates a Tier 1 objective as the current active user, returns its id. */
  async function createObjective(
    overrides: Partial<{ name: string }> = {},
  ): Promise<{ id: number }> {
    const res = await request(httpServer)
      .post('/v1/objective')
      .send(makeTier1Payload(overrides));
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  // ─── Permission guard ────────────────────────────────────────────────────────

  describe('Permission guard', () => {
    describe('STANDARD_USER → 403 on all endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
      });

      it('POST /v1/objective returns 403', async () => {
        await request(httpServer)
          .post('/v1/objective')
          .send(makeTier1Payload())
          .expect(403);
      });

      it('GET /v1/objective returns 403', async () => {
        await request(httpServer).get('/v1/objective').expect(403);
      });

      it('GET /v1/objective/:id returns 403', async () => {
        await request(httpServer).get('/v1/objective/1').expect(403);
      });

      it('PUT /v1/objective/:id returns 403', async () => {
        await request(httpServer)
          .put('/v1/objective/1')
          .send(makeTier1Payload())
          .expect(403);
      });

      it('DELETE /v1/objective/:id returns 403', async () => {
        await request(httpServer).delete('/v1/objective/1').expect(403);
      });

      it('GET /v1/objective/by-tier/:tierId returns 403', async () => {
        await request(httpServer)
          .get(`/v1/objective/by-tier/${EAssessmentLevelIdObjective.TIER_1}`)
          .expect(403);
      });

      it('GET /v1/objective/entities/:tierId returns 403', async () => {
        await request(httpServer)
          .get(`/v1/objective/entities/${EAssessmentLevelIdObjective.TIER_1}`)
          .expect(403);
      });
    });

    // MANAGING_DIRECTOR has VIEW permission via CASL but:
    //  - mutating endpoints (POST/PUT/DELETE) are blocked by the guard.
    //  - GET /entities/:tierId uses CREATE permission → blocked by guard.
    //  - GET /:id passes the guard but is then blocked at the service level
    //    (checkAccessToObjective throws 403 when roleAssignments are empty).
    describe('MANAGING_DIRECTOR → 403 on mutating and restricted read endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;
      });

      it('POST /v1/objective returns 403', async () => {
        await request(httpServer)
          .post('/v1/objective')
          .send(makeTier1Payload())
          .expect(403);
      });

      it('PUT /v1/objective/:id returns 403', async () => {
        await request(httpServer)
          .put('/v1/objective/1')
          .send(makeTier1Payload())
          .expect(403);
      });

      it('DELETE /v1/objective/:id returns 403', async () => {
        await request(httpServer).delete('/v1/objective/1').expect(403);
      });

      it('GET /v1/objective/entities/:tierId returns 403', async () => {
        await request(httpServer)
          .get(`/v1/objective/entities/${EAssessmentLevelIdObjective.TIER_1}`)
          .expect(403);
      });

      it('GET /v1/objective/:id returns 403 (service-level check)', async () => {
        // Create the objective as admin first, then verify MANAGING_DIRECTOR
        // cannot access it individually (checkAccessToObjective rejects it).
        activeTestUser.value = PLATFORM_ADMIN_USER;
        const { id } = await createObjective();

        activeTestUser.value = MANAGING_DIRECTOR_USER;
        await request(httpServer).get(`/v1/objective/${id}`).expect(403);
      });
    });

    describe('MANAGING_DIRECTOR → 200 on read list endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;
      });

      it('GET /v1/objective returns 200', async () => {
        await request(httpServer)
          .get('/v1/objective')
          .expect(200)
          .expect((res) => {
            expect(res.body).toMatchObject({
              rows: expect.any(Array),
              count: expect.any(Number),
            });
          });
      });

      it('GET /v1/objective/by-tier/:tierId returns 200', async () => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;
        await request(httpServer)
          .get(`/v1/objective/by-tier/${EAssessmentLevelIdObjective.TIER_1}`)
          .expect(200)
          .expect((res) => {
            expect(res.body).toMatchObject({
              rows: expect.any(Array),
              count: expect.any(Number),
            });
          });
      });
    });
  });

  // ─── CRUD (PLATFORM_ADMINISTRATOR) ──────────────────────────────────────────

  describe('CRUD (PLATFORM_ADMINISTRATOR)', () => {
    // POST /v1/objective
    describe('POST /v1/objective', () => {
      it('creates a Tier 1 objective and returns an id', async () => {
        const res = await request(httpServer)
          .post('/v1/objective')
          .send(makeTier1Payload())
          .expect(201);

        expect(typeof res.body.id).toBe('number');
      });

      it('returns 400 when name is missing', async () => {
        const { name: _, ...payload } = makeTier1Payload();

        await request(httpServer)
          .post('/v1/objective')
          .send(payload)
          .expect(400);
      });

      it('returns 400 when tierId is missing', async () => {
        const { tierId: _, ...payload } = makeTier1Payload();

        await request(httpServer)
          .post('/v1/objective')
          .send(payload)
          .expect(400);
      });

      it('returns 400 when name is already taken', async () => {
        const payload = makeTier1Payload();
        await createObjective({ name: payload.name });

        await request(httpServer)
          .post('/v1/objective')
          .send(payload)
          .expect(400);
      });
    });

    // GET /v1/objective
    describe('GET /v1/objective', () => {
      it('returns an empty result when no objectives exist', async () => {
        const res = await request(httpServer).get('/v1/objective').expect(200);

        expect(res.body).toMatchObject({ rows: [], count: 0 });
      });

      it('returns all created objectives', async () => {
        await createObjective();
        await createObjective();

        const res = await request(httpServer).get('/v1/objective').expect(200);

        expect(res.body.count).toBe(2);
        expect(res.body.rows).toHaveLength(2);
      });
    });

    // GET /v1/objective/:id
    describe('GET /v1/objective/:id', () => {
      it('returns the objective for a valid id', async () => {
        const { id } = await createObjective();

        const res = await request(httpServer)
          .get(`/v1/objective/${id}`)
          .expect(200);

        expect(res.body.id).toBe(id);
        // findOne() selects ['id','name','createdAt','updatedAt'] and joins
        // AssessmentLevel as 'tier' — there is no flat tierId in the response.
        expect(res.body.tier.id).toBe(EAssessmentLevelIdObjective.TIER_1);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).get('/v1/objective/99999').expect(404);
      });
    });

    // PUT /v1/objective/:id
    describe('PUT /v1/objective/:id', () => {
      it('updates the name of an objective', async () => {
        const { id } = await createObjective();
        const updatedName = 'Updated Objective Name';

        await request(httpServer)
          .put(`/v1/objective/${id}`)
          .send({
            tierId: EAssessmentLevelIdObjective.TIER_1,
            name: updatedName,
          })
          .expect(200);

        const res = await request(httpServer)
          .get(`/v1/objective/${id}`)
          .expect(200);
        expect(res.body.name).toBe(updatedName);
      });

      it('returns 400 for a non-existent id', async () => {
        // updateObjective() uses findById (not findOne) and throws
        // BadRequestException instead of NotFoundException when not found.
        await request(httpServer)
          .put('/v1/objective/99999')
          .send({ tierId: EAssessmentLevelIdObjective.TIER_1, name: 'Ghost' })
          .expect(400);
      });
    });

    // DELETE /v1/objective/:id
    describe('DELETE /v1/objective/:id', () => {
      it('deletes an existing objective', async () => {
        const { id } = await createObjective();

        await request(httpServer).delete(`/v1/objective/${id}`).expect(200);

        await request(httpServer).get(`/v1/objective/${id}`).expect(404);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).delete('/v1/objective/99999').expect(404);
      });
    });

    // GET /v1/objective/by-tier/:tierId
    describe('GET /v1/objective/by-tier/:tierId', () => {
      it('returns an empty result when no objectives exist', async () => {
        const res = await request(httpServer)
          .get(`/v1/objective/by-tier/${EAssessmentLevelIdObjective.TIER_1}`)
          .expect(200);

        expect(res.body).toMatchObject({ rows: [], count: 0 });
      });

      it('returns Tier 1 objectives after creating one', async () => {
        await createObjective();

        const res = await request(httpServer)
          .get(`/v1/objective/by-tier/${EAssessmentLevelIdObjective.TIER_1}`)
          .expect(200);

        expect(res.body.count).toBe(1);
        expect(res.body.rows).toHaveLength(1);
      });

      it('returns 400 for an invalid tierId', async () => {
        await request(httpServer).get('/v1/objective/by-tier/999').expect(400);
      });
    });

    // GET /v1/objective/entities/:tierId
    describe('GET /v1/objective/entities/:tierId', () => {
      it('returns empty entities for Tier 1 when no divisions/departments exist', async () => {
        const res = await request(httpServer)
          .get(`/v1/objective/entities/${EAssessmentLevelIdObjective.TIER_1}`)
          .expect(200);

        expect(res.body).toMatchObject({
          count: expect.any(Number),
          divisions: expect.any(Array),
          departments: expect.any(Array),
        });
      });

      it('returns 400 for an invalid tierId', async () => {
        await request(httpServer).get('/v1/objective/entities/999').expect(400);
      });
    });
  });
});
