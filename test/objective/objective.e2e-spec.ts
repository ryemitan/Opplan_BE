import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { Sequelize } from 'sequelize-typescript';
import { Model as MongooseModel } from 'mongoose';
import { getModelToken as getMongoModelToken } from '@nestjs/mongoose';
import { QueryTypes } from 'sequelize';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  HEAD_OF_DEPARTMENT_USER,
  MANAGING_DIRECTOR_USER,
  PLATFORM_ADMIN_USER,
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { OBJECTIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/objective.error.vocabulary';
import { seedTestUsers } from '../fixtures/db-seed';
import {
  EAssessmentLevelIdObjective,
  EAssessmentLevelIdOP,
} from '@common/enums/assessment-level.enum';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';
import { ObjectiveTierResolver } from '@modules/assessment-level/objective-tier.resolver';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { Tier } from '@common/database/models/tier.model';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';

/**
 * End-to-end tests for the Objective CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/objective
 *   GET    /v1/objective
 *   GET    /v1/objective/:id
 *   PUT    /v1/objective/:id
 *   DELETE /v1/objective/:id
 *   POST   /v1/objective/:id/retire
 *   POST   /v1/objective/:id/reactivate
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
    // Before cleanTestDatabase: those tables are preserved, so the fixtures have
    // to be removed by hand or they leak into every later spec.
    await removeManagedTierFixtures();
    await cleanTestDatabase(app);
  });

  // ─── Helpers ────────────────────────────────────────────────────────────────

  /** Random suffix so unique-constrained fields don't collide across retries. */
  function randomSuffix() {
    return Math.random().toString(36).slice(2, 7).toUpperCase();
  }

  function makeTier1Payload(overrides: Partial<{ name: string }> = {}) {
    return {
      tierId: EAssessmentLevelIdObjective.TIER_1,
      name: `Objective ${randomSuffix()}`,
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

  /**
   * AOP-6922 (phase 3.4) — an admin-created tier, inserted directly.
   *
   * This is the one place the "create fixtures through the API" rule can't
   * apply: `POST /v1/tier` is story phase 5 and doesn't exist yet, so there is
   * no API that can express a managed tier. Inserted rows must be removed
   * explicitly — `tier` and `assessment_level` are
   * all in `PRESERVED_TABLES`, so `cleanTestDatabase` will NOT reclaim them and
   * leftovers would pollute every later spec (the tier spec asserts exactly the
   * 4 seeded tiers).
   */
  type ManagedTierFixture = { tierId: number; objectiveTierId: number };

  const managedTierFixtures: ManagedTierFixture[] = [];

  async function createManagedTier(params: {
    orgLayer: EOrganizationalLayer;
    isRetired?: boolean;
  }): Promise<ManagedTierFixture> {
    const sequelize = app.get(Sequelize);
    const name = `E2E Tier ${randomSuffix()}`;

    // Model-based rather than raw SQL: `assessment_level.type` is a Postgres
    // ENUM, which a raw parameter would need an explicit cast for.
    const tier = await sequelize.getRepository(Tier).create({
      name,
      organizationalLayer: params.orgLayer,
      isRetired: params.isRetired ?? false,
    });

    // Explicit id on purpose. `assessment_level` was seeded by migration with
    // literal ids 1-7 (`20240813112027-seed-assessment-level.ts`), and a
    // Postgres `bulkInsert` with explicit ids does NOT advance the identity
    // sequence — so `nextval` still returns 1 and letting Sequelize assign the
    // id fails on a duplicate primary key. Deriving MAX(id)+1 keeps the fixture
    // self-contained instead of mutating the shared sequence.
    const [nextIdRow] = await sequelize.query<{ nextId: number }>(
      `SELECT COALESCE(MAX(id), 0) + 1 AS "nextId" FROM assessment_level`,
      { type: QueryTypes.SELECT, raw: true },
    );
    const child = await sequelize.getRepository(AssessmentLevel).create({
      id: (nextIdRow as unknown as { nextId: number }).nextId,
      title: name,
      type: EAssessmentLevelType.OBJECTIVE,
      tierId: tier.id,
    });

    const fixture = { tierId: tier.id, objectiveTierId: child.id };
    managedTierFixtures.push(fixture);
    return fixture;
  }

  /** Removes every managed-tier fixture created during a test. */
  async function removeManagedTierFixtures(): Promise<void> {
    if (!managedTierFixtures.length) {
      return;
    }
    const sequelize = app.get(Sequelize);
    const tierIds = managedTierFixtures.map((fixture) => fixture.tierId);

    // assessment_level first: objective.tierId FKs into it (ON DELETE CASCADE),
    // and tier is its parent.
    await sequelize
      .getRepository(AssessmentLevel)
      .destroy({ where: { tierId: tierIds } });
    await sequelize.getRepository(Tier).destroy({ where: { id: tierIds } });
    managedTierFixtures.length = 0;
  }

  /** Creates a cluster via API as the currently active user. */
  async function createCluster(): Promise<{ id: number }> {
    const suffix = randomSuffix();
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: `CL-${suffix}`, fullName: `Cluster ${suffix}` });
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  /** Creates a division under `clusterId` via API. */
  async function createDivision(clusterId: number): Promise<{ id: number }> {
    const suffix = randomSuffix();
    const res = await request(httpServer)
      .post('/v1/division')
      .send({
        shortName: `DV-${suffix}`,
        fullName: `Division ${suffix}`,
        clusterId,
      });
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  /**
   * Creates a department via API. Pass `clusterId` only for a *standalone*
   * department (Tier 2 rung) or `divisionId` only for a *reporting* department
   * (Tier 2.5 rung) — the tier rules branch on exactly that distinction.
   */
  async function createDepartment(
    attachment: { clusterId: number } | { divisionId: number },
  ): Promise<{ id: number }> {
    const suffix = randomSuffix();
    const res = await request(httpServer)
      .post('/v1/department')
      .send({
        shortName: `DP-${suffix}`,
        fullName: `Department ${suffix}`,
        ...attachment,
      });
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

  /**
   * AOP-6922 (BE phase 3.1) — characterization of the legacy objective
   * hierarchy over HTTP.
   *
   * Pins the status + envelope of the tier-5/6/7 create paths and their
   * parent-eligibility rules so phase 3.3's org-level genericization can be
   * proven behaviour-preserving at the API boundary, independently of the unit
   * mocks. After the refactor these must still pass UNCHANGED.
   */
  describe('Legacy tier hierarchy (characterization)', () => {
    it('creates a Tier 2 division objective', async () => {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const parent = await createObjective();

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Division objective ${randomSuffix()}`,
          divisionId: division.id,
          parentIds: [parent.id],
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ id: expect.any(Number) });
    });

    it('creates a Tier 2 standalone department objective', async () => {
      const cluster = await createCluster();
      const department = await createDepartment({ clusterId: cluster.id });
      const parent = await createObjective();

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Standalone department objective ${randomSuffix()}`,
          departmentId: department.id,
          parentIds: [parent.id],
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ id: expect.any(Number) });
    });

    it('creates a Tier 2.5 reporting department objective', async () => {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const department = await createDepartment({ divisionId: division.id });
      const tier1 = await createObjective();

      // A Tier 2.5 objective must parent to a Tier 2 objective of its own
      // division, so the division objective is created first.
      const tier2Res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Division objective ${randomSuffix()}`,
          divisionId: division.id,
          parentIds: [tier1.id],
        });
      expect(tier2Res.status).toBe(201);

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2_5,
          name: `Reporting department objective ${randomSuffix()}`,
          departmentId: department.id,
          parentIds: [tier2Res.body.id],
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ id: expect.any(Number) });
    });

    it('returns 400 when the parent tier is invalid', async () => {
      const cluster = await createCluster();
      const divisionA = await createDivision(cluster.id);
      const divisionB = await createDivision(cluster.id);
      const tier1 = await createObjective();

      // A Tier 2 objective — an invalid parent for another Tier 2 objective,
      // which may only parent to Tier 1.
      const tier2Res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Division objective ${randomSuffix()}`,
          divisionId: divisionA.id,
          parentIds: [tier1.id],
        });
      expect(tier2Res.status).toBe(201);

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Division objective ${randomSuffix()}`,
          divisionId: divisionB.id,
          parentIds: [tier2Res.body.id],
        });

      expect(res.status).toBe(400);
    });

    it('returns 400 when a Tier 2.5 parent is outside the department division', async () => {
      const cluster = await createCluster();
      const divisionA = await createDivision(cluster.id);
      const divisionB = await createDivision(cluster.id);
      const department = await createDepartment({ divisionId: divisionA.id });
      const tier1 = await createObjective();

      // A Tier 2 objective of division B — not the department's own division.
      const foreignTier2 = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Division objective ${randomSuffix()}`,
          divisionId: divisionB.id,
          parentIds: [tier1.id],
        });
      expect(foreignTier2.status).toBe(201);

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2_5,
          name: `Reporting department objective ${randomSuffix()}`,
          departmentId: department.id,
          parentIds: [foreignTier2.body.id],
        });

      expect(res.status).toBe(400);
    });

    it('returns 400 when a Tier 2.5 department has no division', async () => {
      const cluster = await createCluster();
      const department = await createDepartment({ clusterId: cluster.id });
      const parent = await createObjective();

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2_5,
          name: `Reporting department objective ${randomSuffix()}`,
          departmentId: department.id,
          parentIds: [parent.id],
        });

      expect(res.status).toBe(400);
    });

    /**
     * AOP-6922 (BE phase 3.2) — the org-level resolver against the REAL seeded
     * reference data, not mocks.
     *
     * `assessment_level` + `tier` are preserved by
     * `cleanTestDatabase` (see PRESERVED_TABLES), so this asserts what phase 1's
     * migration actually stamped onto the four legacy tiers — the mapping every
     * phase-3.3 hierarchy decision will be derived from.
     */
    it('resolves the seeded legacy tiers to their org-level rungs', async () => {
      const resolver = app.get(ObjectiveTierResolver);

      const [tier1, tier2, tier25] = await Promise.all([
        resolver.resolve(EAssessmentLevelIdObjective.TIER_1),
        resolver.resolve(EAssessmentLevelIdObjective.TIER_2),
        resolver.resolve(EAssessmentLevelIdObjective.TIER_2_5),
      ]);

      expect(tier1).toMatchObject({
        tierId: EAssessmentLevelIdObjective.TIER_1,
        orgLayer: EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
        rung: EObjectiveRung.CLUSTER,
        isRetired: false,
      });

      expect(tier2).toMatchObject({
        tierId: EAssessmentLevelIdObjective.TIER_2,
        rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        isRetired: false,
      });
      // Tier 2's former {division, standalone_department} pair is now the single
      // L1 layer — both org levels always shared this rung.
      expect(tier2?.orgLayer).toBe(
        EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
      );

      expect(tier25).toMatchObject({
        tierId: EAssessmentLevelIdObjective.TIER_2_5,
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_L1,
        rung: EObjectiveRung.REPORTING_DEPARTMENT,
        isRetired: false,
      });

      // Tier 3 is Unit-only: an op-authoring tier with no objective child, so
      // it must not resolve as an objective tier at all.
      expect(await resolver.resolve(EAssessmentLevelIdOP.TIER_3)).toBeNull();
    });

    it('maps the seeded rungs back to their tier ids', async () => {
      const resolver = app.get(ObjectiveTierResolver);

      expect(await resolver.tierIdsAtRung(EObjectiveRung.CLUSTER)).toEqual([
        EAssessmentLevelIdObjective.TIER_1,
      ]);
      expect(
        await resolver.tierIdsAtRung(
          EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        ),
      ).toEqual([EAssessmentLevelIdObjective.TIER_2]);
      expect(
        await resolver.tierIdsAtRung(EObjectiveRung.REPORTING_DEPARTMENT),
      ).toEqual([EAssessmentLevelIdObjective.TIER_2_5]);
    });

    /**
     * AOP-6922 (phase 3.4) — the DTO no longer caps `tierId` at 5/6/7, so an
     * admin-created tier finally works end to end over HTTP. Everything below
     * this point was unreachable until the `@IsEnum` came off.
     */
    it('accepts an admin-created tier id on objective create', async () => {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const parent = await createObjective();
      const tier = await createManagedTier({
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
      });

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: tier.objectiveTierId,
          name: `Custom tier objective ${randomSuffix()}`,
          divisionId: division.id,
          parentIds: [parent.id],
        });

      expect(res.status).toBe(201);
      expect(typeof res.body.id).toBe('number');
    });

    it('returns 400 for an unknown tier id', async () => {
      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: 999999,
          name: `Unknown tier objective ${randomSuffix()}`,
        });

      expect(res.status).toBe(400);
    });

    it('returns 400 for a Unit-only tier id', async () => {
      // Deliberately invalid data: a Unit-only tier should have no objective
      // child at all. Creating one anyway is the only way to exercise the
      // resolver's rung-null filter over HTTP.
      const tier = await createManagedTier({
        orgLayer: EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
      });

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: tier.objectiveTierId,
          name: `Unit tier objective ${randomSuffix()}`,
        });

      expect(res.status).toBe(400);
    });

    it('returns 400 for a retired tier id', async () => {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const parent = await createObjective();
      const tier = await createManagedTier({
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        isRetired: true,
      });

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: tier.objectiveTierId,
          name: `Retired tier objective ${randomSuffix()}`,
          divisionId: division.id,
          parentIds: [parent.id],
        });

      expect(res.status).toBe(400);
    });

    it('returns 400 when both divisionId and departmentId are supplied', async () => {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const department = await createDepartment({ clusterId: cluster.id });
      const parent = await createObjective();

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Ambiguous objective ${randomSuffix()}`,
          divisionId: division.id,
          departmentId: department.id,
          parentIds: [parent.id],
        });

      expect(res.status).toBe(400);
      // Pins the FULL envelope, not just the substring. Moving this rule out of
      // the `IsTier2Valid` decorator into the service changed `message` from a
      // class-validator `string[]` to a plain `string` — the one FE-visible
      // shape change in phase 3, so the test has to state which shape ships.
      expect(res.body).toMatchObject({
        statusCode: 400,
        message:
          'For Tier 2 objectives, provide either divisionId OR departmentId, not both',
      });
      expect(Array.isArray(res.body.message)).toBe(false);
    });

    it('returns 400 with a plain-string message when parentIds are missing', async () => {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Parentless objective ${randomSuffix()}`,
          divisionId: division.id,
        });

      // Same envelope migration as the XOR rule above: this was a DTO
      // `@IsNotEmpty` (array message) and is now a service throw (string).
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        statusCode: 400,
        message: 'parentIds are required for Tier 2 and Tier 2.5 objectives',
      });
      expect(Array.isArray(res.body.message)).toBe(false);
    });

    /**
     * Retirement must not make objectives unreadable. A tier can only be retired
     * once every linked objective is retired, and those objectives still have to
     * show up under the list's Retired tab — so the read guard deliberately
     * accepts retired tiers while create/update reject them.
     */
    it('still reads objectives for a retired tier', async () => {
      const tier = await createManagedTier({
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        isRetired: true,
      });

      const res = await request(httpServer).get(
        `/v1/objective/by-tier/${tier.objectiveTierId}`,
      );

      expect(res.status).toBe(200);
    });

    it('returns 400 when a Tier 2 objective supplies both divisionId and departmentId', async () => {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const department = await createDepartment({ clusterId: cluster.id });
      const parent = await createObjective();

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Ambiguous objective ${randomSuffix()}`,
          divisionId: division.id,
          departmentId: department.id,
          parentIds: [parent.id],
        });

      expect(res.status).toBe(400);
    });
  });

  /**
   * Retire / reactivate permissions.
   *
   * Regression cover for the bug where HoD and MD got 403 retiring objectives of
   * their own department/division: both routes reused `EPermissionAction.UPDATE`,
   * whose CASL subject reads the target `tierId` from the request BODY. They are
   * bodyless, so every grant carrying a `tierId` condition could never match and
   * only Platform Admin got through. They now use `RETIRE_OBJECTIVE` /
   * `REACTIVATE_OBJECTIVE`, scoped by objective id alone like DELETE.
   *
   * These routes had NO e2e coverage at all, which is how the bug shipped.
   */
  describe('POST /v1/objective/:id/retire and /reactivate', () => {
    /**
     * A user fixture scoped to a real org entity. `activeTestUser` is what the
     * mocked Okta guard puts on `request.user`, and both gates — the CASL factory
     * and the service's `checkAccessToObjective` — read `user.roles[*]
     * .roleAssignments`, so overriding `roles` exercises both for real.
     */
    const scopedUser = (
      base: typeof PLATFORM_ADMIN_USER,
      role: string,
      entityType: EUserAssignment,
      entityId: number,
    ) =>
      ({
        ...base,
        roles: [
          {
            role,
            roleAssignments: [{ entityType, entityId, isMainAssignment: true }],
          },
        ],
      }) as unknown as typeof activeTestUser.value;

    const retire = (id: number) =>
      request(httpServer).post(`/v1/objective/${id}/retire`);
    const reactivate = (id: number) =>
      request(httpServer).post(`/v1/objective/${id}/reactivate`);

    /**
     * Makes `objectiveId` retire-eligible: `canRetire` requires usage in a PAST
     * (or archived) OP and none in an active one. That needs a Mongo OP document
     * for a past year plus the Postgres junction row pointing at it — the OP
     * publish walk that would create both is far more machinery than this
     * permission test needs.
     */
    async function linkToPastYearOpPlan(objectiveId: number): Promise<void> {
      const opModel = app.get<MongooseModel<OperationPlan>>(
        getMongoModelToken(OperationPlan.name),
      );
      const plan = await opModel.create({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: 1,
        year: new Date().getFullYear() - 1,
        title: `Past plan ${randomSuffix()}`,
        status: EOperationPlanStatus.APPROVED,
        sections: {},
        createdByUser: PLATFORM_ADMIN_USER.id,
      });
      await app
        .get(Sequelize)
        .getRepository(ObjectivesToOperationPlans)
        .create({ objectiveId, operationPlanId: String(plan._id) });
    }

    /** A division-rung (Tier 2) objective owned by a division. */
    async function seedDivisionObjective(): Promise<{
      divisionId: number;
      objectiveId: number;
    }> {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const parent = await createObjective();
      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Division objective ${randomSuffix()}`,
          divisionId: division.id,
          parentIds: [parent.id],
        });
      expect(res.status).toBe(201);
      return { divisionId: division.id, objectiveId: res.body.id as number };
    }

    /** A reporting-rung (Tier 2.5) objective owned by a department under a division. */
    async function seedReportingObjective(): Promise<{
      divisionId: number;
      departmentId: number;
      parentObjectiveId: number;
      objectiveId: number;
    }> {
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const department = await createDepartment({ divisionId: division.id });
      const parent = await createObjective();
      const tier2 = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2,
          name: `Division objective ${randomSuffix()}`,
          divisionId: division.id,
          parentIds: [parent.id],
        });
      expect(tier2.status).toBe(201);

      const res = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2_5,
          name: `Reporting objective ${randomSuffix()}`,
          departmentId: department.id,
          parentIds: [tier2.body.id],
        });
      expect(res.status).toBe(201);
      return {
        divisionId: division.id,
        departmentId: department.id,
        parentObjectiveId: tier2.body.id as number,
        objectiveId: res.body.id as number,
      };
    }

    it('lets a managing director retire and reactivate their own objective', async () => {
      const { divisionId, objectiveId } = await seedDivisionObjective();
      await linkToPastYearOpPlan(objectiveId);

      activeTestUser.value = scopedUser(
        MANAGING_DIRECTOR_USER,
        'managing_director',
        EUserAssignment.DIVISION,
        divisionId,
      );

      await retire(objectiveId).expect(204);
      const retired = await request(httpServer)
        .get(`/v1/objective/${objectiveId}`)
        .expect(200);
      expect(retired.body.isRetired).toBe(true);

      await reactivate(objectiveId).expect(204);
      const active = await request(httpServer)
        .get(`/v1/objective/${objectiveId}`)
        .expect(200);
      expect(active.body.isRetired).toBe(false);
    });

    it('lets a head of department retire and reactivate their own objective', async () => {
      const { departmentId, objectiveId } = await seedReportingObjective();
      await linkToPastYearOpPlan(objectiveId);

      activeTestUser.value = scopedUser(
        HEAD_OF_DEPARTMENT_USER,
        'head_of_department_or_management_unit',
        EUserAssignment.DEPARTMENT,
        departmentId,
      );

      await retire(objectiveId).expect(204);
      await reactivate(objectiveId).expect(204);
    });

    it('retires a reporting-rung objective for the managing director above it', async () => {
      // The MD holds the division, not the department — the grant has to reach
      // objectives of child departments, which is where Tier 2.5 objectives live.
      const { divisionId, objectiveId } = await seedReportingObjective();
      await linkToPastYearOpPlan(objectiveId);

      activeTestUser.value = scopedUser(
        MANAGING_DIRECTOR_USER,
        'managing_director',
        EUserAssignment.DIVISION,
        divisionId,
      );

      await retire(objectiveId).expect(204);
    });

    it('passes the guard for an in-scope objective that is not retire-eligible', async () => {
      // No OP link, so the service refuses on business grounds. The point is the
      // status: a 400 proves both the CASL guard and `checkAccessToObjective`
      // admitted the request — before the fix this was a 403 at the guard.
      const { divisionId, objectiveId } = await seedDivisionObjective();

      activeTestUser.value = scopedUser(
        MANAGING_DIRECTOR_USER,
        'managing_director',
        EUserAssignment.DIVISION,
        divisionId,
      );

      const res = await retire(objectiveId);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_RETIRE_NEVER_USED_IN_OP
          .message,
      );
    });

    it('forbids retiring an objective outside the user org scope', async () => {
      const { objectiveId } = await seedDivisionObjective();
      await linkToPastYearOpPlan(objectiveId);

      // Scoped to some other division — the fix must not have made the actions
      // unconditional.
      activeTestUser.value = scopedUser(
        MANAGING_DIRECTOR_USER,
        'managing_director',
        EUserAssignment.DIVISION,
        999999,
      );

      await retire(objectiveId).expect(403);
      await reactivate(objectiveId).expect(403);
    });

    it('still forbids retiring a cluster-rung objective', async () => {
      // Tier 1 objectives carry no division/department linkage, so they stay out
      // of reach for HoD/MD — matching the authoring scope these roles have.
      // Pinned so the fix provably did not widen permissions here.
      const cluster = await createCluster();
      const division = await createDivision(cluster.id);
      const clusterObjective = await createObjective();

      activeTestUser.value = scopedUser(
        MANAGING_DIRECTOR_USER,
        'managing_director',
        EUserAssignment.DIVISION,
        division.id,
      );

      await retire(clusterObjective.id).expect(403);
    });

    it('forbids a standard user from retiring or reactivating', async () => {
      activeTestUser.value = STANDARD_USER_FIXTURE;

      await retire(1).expect(403);
      await reactivate(1).expect(403);
    });

    /**
     * The reporting-rung UPDATE gap, fixed alongside the retire 403.
     *
     * `CREATE` covered both rungs for HoD / Department Administrator, `UPDATE`
     * only the division rung — so a Head of Department could create a Tier 2.5
     * objective through the API and then get a 403 renaming it.
     */
    it('lets a head of department update its own reporting-rung objective', async () => {
      const { departmentId, parentObjectiveId, objectiveId } =
        await seedReportingObjective();

      activeTestUser.value = scopedUser(
        HEAD_OF_DEPARTMENT_USER,
        'head_of_department_or_management_unit',
        EUserAssignment.DEPARTMENT,
        departmentId,
      );

      // `parentIds` is required in practice for a non-cluster rung: the service
      // reads `parentIds.length` unguarded, so omitting it is a 500 rather than a
      // 400. Pre-existing and unrelated to the grant — noted, not fixed here.
      const renamed = `Renamed ${randomSuffix()}`;
      await request(httpServer)
        .put(`/v1/objective/${objectiveId}`)
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2_5,
          name: renamed,
          departmentId,
          parentIds: [parentObjectiveId],
        })
        .expect(200);

      const after = await request(httpServer)
        .get(`/v1/objective/${objectiveId}`)
        .expect(200);
      expect(after.body.name).toBe(renamed);
    });

    it('still forbids a head of department updating another department objective', async () => {
      // The rung grant must not have widened the org scope.
      const { parentObjectiveId, objectiveId } = await seedReportingObjective();

      activeTestUser.value = scopedUser(
        HEAD_OF_DEPARTMENT_USER,
        'head_of_department_or_management_unit',
        EUserAssignment.DEPARTMENT,
        999999,
      );

      await request(httpServer)
        .put(`/v1/objective/${objectiveId}`)
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_2_5,
          name: `Nope ${randomSuffix()}`,
          departmentId: 999999,
          parentIds: [parentObjectiveId],
        })
        .expect(403);
    });

    it('lets a platform administrator retire and reactivate', async () => {
      const { objectiveId } = await seedDivisionObjective();
      await linkToPastYearOpPlan(objectiveId);

      activeTestUser.value = PLATFORM_ADMIN_USER;

      await retire(objectiveId).expect(204);
      await reactivate(objectiveId).expect(204);
    });
  });
});
