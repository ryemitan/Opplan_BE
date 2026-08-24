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
import { publishTwoSectionTemplate } from '../fixtures/op-template.helper';
import {
  EOperationPlanEntityType,
  EOperationPlanFilter,
} from '../../src/common/enums/operation-plan.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/operation-plan.error.vocabulary';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/entity-conversion.error.vocabulary';
import { getModelToken } from '@nestjs/sequelize';
import { Department } from '../../src/common/database/models/department.model';
import { Division } from '../../src/common/database/models/division.model';

/**
 * End-to-end tests for the Operation Plan module.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/operation-plan                   – create OP
 *   POST   /v1/operation-plan/:id/edit/start    – start edit (returns copy)
 *   PUT    /v1/operation-plan/:id               – update copy
 *   POST   /v1/operation-plan/:id/edit/publish  – publish copy → main OP
 *   GET    /v1/operation-plan/:id               – find OP or copy by id
 *   GET    /v1/operation-plan/                  – paginated list of OPs
 *
 * Permission model (CASL layer):
 *   CREATE_OP_PLAN  → HEAD_OF_DEPT, DEPT_ADMIN, MANAGING_DIRECTOR, DIV_ADMIN, PLATFORM_ADMIN, ...
 *   UPDATE_OP_PLAN  → same set (minus STANDARD_USER, DELEGATED_AUTHORITY, EXECUTIVE)
 *   VIEW_OP_PLAN    → all roles including STANDARD_USER → guard never returns 403
 *   STANDARD_USER   → VIEW_OP_PLAN only → 403 on all mutating endpoints
 *
 * Service-level permission model (getUserOPPermissions / checkOPermissions):
 *   For PLATFORM_ADMINISTRATOR the service calls standardUserCreateOPLogic /
 *   standardUserUpdateOPLogic which iterate req.user.roles[*].roleAssignments.
 *   For VIEW_OP_PLAN, PLATFORM_ADMINISTRATOR uses getOPEntityIds() which fetches
 *   all OP documents from MongoDB – no roleAssignment wiring needed for viewing.
 *   Tests must attach a roleAssignment (via asOpUser()) only for mutating flows.
 *
 * OP flow covered here:
 *   CREATE → editStart → update (copy) → publish → findById → findAll
 *
 * Config: config.test.json has opYears.earliest=2023, window=4.
 *   Allowed years (2026): [2024, 2025, 2026, 2027].
 */
describe('Operation Plan (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

  // The single year that is both PA-publishable (>= 2027) and inside the OP
  // creatable window (<= currentYear + 1), so a template can back OP creation.
  const OP_YEAR = Math.max(new Date().getFullYear(), 2027);
  // A syntactically valid but non-existent MongoDB ObjectId
  const NONEXISTENT_MONGO_ID = '64a99f2e4f3b2c1a8e7d6f5a';

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
    await cleanTestDatabase(app);
  });

  afterAll(async () => {
    await cleanTestDatabase(app);
    await app.close();
  });

  beforeEach(async () => {
    activeTestUser.value = PLATFORM_ADMIN_USER;
    await seedTestUsers(app);
    // OP creation is now template-driven (AOP-6612): publish the template that
    // backs every createOP in this suite. Two sections so the concurrent-edit
    // tests (AOP-3677) have distinct sections k1/k2 to edit independently.
    await publishTwoSectionTemplate(httpServer, OP_YEAR);
  });

  afterEach(async () => {
    await cleanTestDatabase(app);
  });

  // ─── Helpers ────────────────────────────────────────────────────────────────

  async function createCluster(): Promise<number> {
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: 'CL-OP', fullName: 'OP Test Cluster' });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDivision(clusterId: number): Promise<number> {
    const res = await request(httpServer)
      .post('/v1/division')
      .send({ shortName: 'DIV-OP', fullName: 'OP Test Division', clusterId });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDepartment(divisionId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/department').send({
      shortName: 'DEPT-OP',
      fullName: 'OP Test Department',
      divisionId,
    });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  /**
   * Injects a DEPARTMENT role-assignment into the active test user so that
   * the service-level getUserOPPermissions / checkOPermissions calls that
   * iterate req.user.roles[*].roleAssignments resolve the correct entity IDs.
   *
   * Must be called after the department is created so the real DB id is known.
   */
  function asOpUser(departmentId: number) {
    activeTestUser.value = {
      ...PLATFORM_ADMIN_USER,
      roles: [
        {
          role: 'platform_administrator',
          roleAssignments: [
            {
              entityType: EUserAssignment.DEPARTMENT,
              entityId: departmentId,
              isMainAssignment: true,
            },
          ],
        },
      ],
    } as unknown as typeof activeTestUser.value;
  }

  /** Creates an OP for the given department and returns its MongoDB id. */
  async function createOP(departmentId: number): Promise<string> {
    const res = await request(httpServer)
      .post('/v1/operation-plan')
      .send({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
        year: OP_YEAR,
      })
      .expect(201);
    return String(res.body.id);
  }

  /**
   * Calls editStart on a main OP and returns the resulting edit-copy MongoDB id.
   * The `id` must be a main OP id (not a copy id).
   */
  async function startEdit(opId: string): Promise<string> {
    const res = await request(httpServer)
      .post(`/v1/operation-plan/${opId}/edit/start`)
      .expect(201);
    return String(res.body.id);
  }

  // ─── Permission guard ────────────────────────────────────────────────────────

  describe('Permission guard', () => {
    describe('STANDARD_USER → 403 on all mutating endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
      });

      it('POST /v1/operation-plan returns 403', async () => {
        await request(httpServer)
          .post('/v1/operation-plan')
          .send({
            entityType: EOperationPlanEntityType.DEPARTMENT,
            entityId: 1,
            year: OP_YEAR,
          })
          .expect(403);
      });

      it('POST /v1/operation-plan/:id/edit/start returns 403', async () => {
        await request(httpServer)
          .post(`/v1/operation-plan/${NONEXISTENT_MONGO_ID}/edit/start`)
          .expect(403);
      });

      it('PUT /v1/operation-plan/:id returns 403', async () => {
        await request(httpServer)
          .put(`/v1/operation-plan/${NONEXISTENT_MONGO_ID}`)
          .send({})
          .expect(403);
      });

      it('POST /v1/operation-plan/:id/edit/publish returns 403', async () => {
        await request(httpServer)
          .post(`/v1/operation-plan/${NONEXISTENT_MONGO_ID}/edit/publish`)
          .expect(403);
      });
    });

    describe('STANDARD_USER → guard passes on view endpoints (not 403)', () => {
      beforeEach(() => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
      });

      it('GET /v1/operation-plan/:id returns 404 (guard passed, OP not found)', async () => {
        // 404 confirms the guard was not triggered – a 403 would mean the guard blocked it
        await request(httpServer)
          .get(`/v1/operation-plan/${NONEXISTENT_MONGO_ID}`)
          .expect(404);
      });

      it('GET /v1/operation-plan/ returns 200 with empty list (no role assignments)', async () => {
        const res = await request(httpServer)
          .get('/v1/operation-plan/')
          .query({ opPlanFilter: EOperationPlanFilter.ACTIVE })
          .expect(200);

        expect(res.body.count).toBe(0);
        expect(res.body.rows).toEqual([]);
      });
    });
  });

  // ─── Search (AOP-6898) ──────────────────────────────────────────────────────

  describe('GET /v1/operation-plan — search', () => {
    let deptAId: number;
    let deptBId: number;

    beforeEach(async () => {
      const clusterId = await createCluster();
      const divisionId = await createDivision(clusterId);

      // Two departments (distinct names) under one division, each with an OP.
      deptAId = (
        await request(httpServer)
          .post('/v1/department')
          .send({
            shortName: 'DEPT-A',
            fullName: 'Alpha Department',
            divisionId,
          })
          .expect(201)
      ).body.id;
      deptBId = (
        await request(httpServer)
          .post('/v1/department')
          .send({
            shortName: 'DEPT-B',
            fullName: 'Beta Department',
            divisionId,
          })
          .expect(201)
      ).body.id;

      asOpUser(deptAId);
      await createOP(deptAId);
      asOpUser(deptBId);
      await createOP(deptBId);
    });

    it('searches operational plans by title within permission scope', async () => {
      // Platform admin, no tab → sees all active OPs. Derive the search term
      // from a real title (the template-driven format is not assumed here).
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const all = await request(httpServer)
        .get('/v1/operation-plan/')
        .query({ opPlanFilter: EOperationPlanFilter.ACTIVE })
        .expect(200);
      const opA = all.body.rows.find(
        (r: any) => Number(r.entityId) === deptAId,
      );
      expect(opA).toBeDefined();
      const term = opA.title.slice(0, 5).trim();
      expect(term.length).toBeGreaterThanOrEqual(2);

      const match = await request(httpServer)
        .get('/v1/operation-plan/')
        .query({ opPlanFilter: EOperationPlanFilter.ACTIVE, search: term })
        .expect(200);
      expect(match.body.rows.some((r: any) => r.title === opA.title)).toBe(
        true,
      );

      const noMatch = await request(httpServer)
        .get('/v1/operation-plan/')
        .query({ opPlanFilter: EOperationPlanFilter.ACTIVE, search: 'zzqqxx' })
        .expect(200);
      expect(noMatch.body.count).toBe(0);
      expect(noMatch.body.rows).toEqual([]);
    });

    it('searches operational plans by status label', async () => {
      // Both OPs are Draft. Searching the "Draft" label (which never appears in
      // a title) must match them via the status→enum map, not the title.
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const res = await request(httpServer)
        .get('/v1/operation-plan/')
        .query({ opPlanFilter: EOperationPlanFilter.ACTIVE, search: 'draft' })
        .expect(200);

      expect(res.body.count).toBe(2);
    });

    it('op search stays within permission scope', async () => {
      // "My Operational Plans" scoped to deptA; both OPs match the Draft-status
      // search, but only deptA's may surface — proving search is AND-ed into
      // the permission filter, not substituted for it.
      asOpUser(deptAId);

      const res = await request(httpServer)
        .get('/v1/operation-plan/')
        .query({
          opPlanFilter: EOperationPlanFilter.ACTIVE,
          adminTabType: 'my_op_plans',
          search: 'draft',
        })
        .expect(200);

      expect(res.body.count).toBe(1);
      expect(res.body.rows).toHaveLength(1);
      expect(Number(res.body.rows[0].entityId)).toBe(deptAId);
    });

    it('rejects op search under 2 characters', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;

      await request(httpServer)
        .get('/v1/operation-plan/')
        .query({ opPlanFilter: EOperationPlanFilter.ACTIVE, search: 'a' })
        .expect(400);
    });
  });

  // ─── CRUD flow (PLATFORM_ADMINISTRATOR) ─────────────────────────────────────

  describe('CRUD flow (PLATFORM_ADMINISTRATOR)', () => {
    let divisionId: number;
    let departmentId: number;

    beforeEach(async () => {
      // Re-assert PLATFORM_ADMIN as the active user for the CRUD section,
      // then create the supporting Postgres entities and wire up roleAssignments.
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const clusterId = await createCluster();
      divisionId = await createDivision(clusterId);
      departmentId = await createDepartment(divisionId);
      asOpUser(departmentId);
    });

    // ── POST /v1/operation-plan ──────────────────────────────────────────────

    describe('POST /v1/operation-plan (create)', () => {
      it('creates an OP for a department and returns a MongoDB id', async () => {
        const res = await request(httpServer)
          .post('/v1/operation-plan')
          .send({
            entityType: EOperationPlanEntityType.DEPARTMENT,
            entityId: departmentId,
            year: OP_YEAR,
          })
          .expect(201);

        expect(res.body.id).toBeTruthy();
        expect(typeof res.body.id).toBe('string');
        expect(res.body.entityId).toBe(departmentId);
        expect(res.body.year).toBe(OP_YEAR);
      });

      it('returns 400 when the department already has an OP for the given year', async () => {
        await createOP(departmentId);

        await request(httpServer)
          .post('/v1/operation-plan')
          .send({
            entityType: EOperationPlanEntityType.DEPARTMENT,
            entityId: departmentId,
            year: OP_YEAR,
          })
          .expect(400);
      });

      it('returns 400 when the year is outside the allowed window', async () => {
        await request(httpServer)
          .post('/v1/operation-plan')
          .send({
            entityType: EOperationPlanEntityType.DEPARTMENT,
            entityId: departmentId,
            year: 2000,
          })
          .expect(400);
      });

      it('returns 404 when the department does not exist', async () => {
        asOpUser(99999);
        await request(httpServer)
          .post('/v1/operation-plan')
          .send({
            entityType: EOperationPlanEntityType.DEPARTMENT,
            entityId: 99999,
            year: OP_YEAR,
          })
          .expect(404);
      });
    });

    // ── POST /v1/operation-plan/:id/edit/start ───────────────────────────────

    describe('POST /v1/operation-plan/:id/edit/start (start edit)', () => {
      it('creates an edit copy and returns its MongoDB id', async () => {
        const opId = await createOP(departmentId);

        const res = await request(httpServer)
          .post(`/v1/operation-plan/${opId}/edit/start`)
          .expect(201);

        expect(res.body.id).toBeTruthy();
        expect(typeof res.body.id).toBe('string');
        // The entity is embedded in the response under the lower-cased entity type key
        expect(res.body.department).toBeDefined();
      });

      it('returns the same copy id when called a second time (idempotent)', async () => {
        const opId = await createOP(departmentId);

        const first = await request(httpServer)
          .post(`/v1/operation-plan/${opId}/edit/start`)
          .expect(201);

        const second = await request(httpServer)
          .post(`/v1/operation-plan/${opId}/edit/start`)
          .expect(201);

        expect(first.body.id).toBe(second.body.id);
      });

      it('returns 404 when the OP does not exist', async () => {
        await request(httpServer)
          .post(`/v1/operation-plan/${NONEXISTENT_MONGO_ID}/edit/start`)
          .expect(404);
      });
    });

    // ── PUT /v1/operation-plan/:id (update copy) ─────────────────────────────

    describe('PUT /v1/operation-plan/:id (update)', () => {
      it('updates the edit copy and returns 200 (void)', async () => {
        const opId = await createOP(departmentId);
        const copyId = await startEdit(opId);

        await request(httpServer)
          .put(`/v1/operation-plan/${copyId}`)
          .send({
            entityType: EOperationPlanEntityType.DEPARTMENT,
            entityId: departmentId,
            year: OP_YEAR,
            opPlanHTML: '<p>Updated OP content</p>',
            sections: {},
          })
          .expect(200);
      });
    });

    // ── POST /v1/operation-plan/:id/edit/publish ─────────────────────────────

    describe('POST /v1/operation-plan/:id/edit/publish (publish)', () => {
      it('publishes the edit copy and returns the updated main OP', async () => {
        const opId = await createOP(departmentId);
        const copyId = await startEdit(opId);

        // Apply a change to the copy so publish has a real diff to merge
        await request(httpServer).put(`/v1/operation-plan/${copyId}`).send({
          entityType: EOperationPlanEntityType.DEPARTMENT,
          entityId: departmentId,
          year: OP_YEAR,
          opPlanHTML: '<p>Published OP content</p>',
          sections: {},
        });

        const res = await request(httpServer)
          .post(`/v1/operation-plan/${copyId}/edit/publish`)
          .expect(201);

        expect(res.body.entityId).toBe(departmentId);
        expect(res.body.year).toBe(OP_YEAR);
      });

      it('returns 400 when the copy does not exist', async () => {
        await request(httpServer)
          .post(`/v1/operation-plan/${NONEXISTENT_MONGO_ID}/edit/publish`)
          .expect(400);
      });
    });

    // ── POST .../edit/publish — concurrent edits (AOP-3677) ──────────────────

    describe('POST /v1/operation-plan/:id/edit/publish (concurrent edits)', () => {
      // Two distinct users, both platform admins assigned to the same
      // department, so each can hold their own edit copy of the same OP.
      const opUser = (id: number, depId: number) =>
        ({
          ...PLATFORM_ADMIN_USER,
          id,
          email: `op-user-${id}@test.com`,
          roles: [
            {
              role: 'platform_administrator',
              roleAssignments: [
                {
                  entityType: EUserAssignment.DEPARTMENT,
                  entityId: depId,
                  isMainAssignment: true,
                },
              ],
            },
          ],
        }) as unknown as typeof activeTestUser.value;

      const getCopySections = async (copyId: string) =>
        (
          await request(httpServer)
            .get(`/v1/operation-plan/${copyId}`)
            .query({ isCopy: true })
            .expect(200)
        ).body.sections as Record<string, { title?: string }>;

      const editSectionTitle = async (
        copyId: string,
        sections: Record<string, { title?: string }>,
        key: string,
        title: string,
      ) => {
        const next = { ...sections, [key]: { ...sections[key], title } };
        await request(httpServer)
          .put(`/v1/operation-plan/${copyId}`)
          .send({
            entityType: EOperationPlanEntityType.DEPARTMENT,
            entityId: departmentId,
            year: OP_YEAR,
            sections: next,
          })
          .expect(200);
      };

      /**
       * Forks two copies from the same base, has user A publish a change to
       * section `k1`, then has user B change a section and attempt to publish.
       * Returns the section keys and user B's publish response.
       */
      const runConcurrent = async (bEditsSameSection: boolean) => {
        const userA = opUser(1, departmentId);
        const userB = opUser(2, departmentId);
        const opId = await createOP(departmentId);

        // Both fork BEFORE anyone publishes → identical fork-time base.
        activeTestUser.value = userA;
        const copyA = await startEdit(opId);
        activeTestUser.value = userB;
        const copyB = await startEdit(opId);

        activeTestUser.value = userA;
        const sectionsA = await getCopySections(copyA);
        const keys = Object.keys(sectionsA);
        expect(keys.length).toBeGreaterThanOrEqual(2);
        const [k1, k2] = keys;

        // User A changes section k1 and publishes → main advances, base is bumped.
        await editSectionTitle(copyA, sectionsA, k1, 'A changed k1');
        await request(httpServer)
          .post(`/v1/operation-plan/${copyA}/edit/publish`)
          .expect(201);

        // User B changes either the SAME section (k1) or a DIFFERENT one (k2).
        activeTestUser.value = userB;
        const sectionsB = await getCopySections(copyB);
        const bKey = bEditsSameSection ? k1 : k2;
        await editSectionTitle(copyB, sectionsB, bKey, 'B changed');

        const publishB = await request(httpServer).post(
          `/v1/operation-plan/${copyB}/edit/publish`,
        );

        return { opId, k1, k2, publishB, userA };
      };

      it('publishes without conflict when the other user changed a different section', async () => {
        const { publishB } = await runConcurrent(false);
        expect(publishB.status).toBe(201);
      });

      it('merges the published version other-section changes into the result', async () => {
        const { opId, k1, k2, publishB, userA } = await runConcurrent(false);
        expect(publishB.status).toBe(201);

        activeTestUser.value = userA;
        const main = (
          await request(httpServer)
            .get(`/v1/operation-plan/${opId}`)
            .expect(200)
        ).body;

        // A's change to k1 survived (not reverted by B's publish) and B's
        // change to k2 is present — both sections coexist.
        expect(main.sections[k1].title).toBe('A changed k1');
        expect(main.sections[k2].title).toBe('B changed');
      });

      it('blocks publish with a conflict when the same section changed on both sides', async () => {
        const { publishB } = await runConcurrent(true);
        expect(publishB.status).toBe(400);
        expect(publishB.body.error_code).toBe(
          OPERATION_PLAN_ERROR_VOCABULARY.OP_CAN_NOT_BE_PUBLISHED_AUTOMATICALLY
            .error_code,
        );
      });

      it('resolve fast-forwards the other user section into the copy (no reload needed)', async () => {
        const userA = opUser(1, departmentId);
        const userB = opUser(2, departmentId);
        const opId = await createOP(departmentId);

        activeTestUser.value = userA;
        const copyA = await startEdit(opId);
        activeTestUser.value = userB;
        const copyB = await startEdit(opId);

        activeTestUser.value = userA;
        const sectionsA = await getCopySections(copyA);
        const [k1, k2] = Object.keys(sectionsA);

        // User A changes k1 and publishes.
        await editSectionTitle(copyA, sectionsA, k1, 'A changed k1');
        await request(httpServer)
          .post(`/v1/operation-plan/${copyA}/edit/publish`)
          .expect(201);

        // User B changes only k2, then clicks "Update from published version"
        // (resolve) sending B's current copy sections (k1 still stale).
        activeTestUser.value = userB;
        await editSectionTitle(copyB, await getCopySections(copyB), k2, 'B k2');
        const sectionsBAfterEdit = await getCopySections(copyB);
        await request(httpServer)
          .put(`/v1/operation-plan/${copyB}/conflicts/resolve`)
          .send({
            entityType: EOperationPlanEntityType.DEPARTMENT,
            entityId: departmentId,
            year: OP_YEAR,
            sections: sectionsBAfterEdit,
          })
          .expect(200);

        // B's copy now carries A's k1 change (fast-forwarded server-side) and
        // keeps B's own k2 change — available immediately, without a reload.
        const mergedCopy = await getCopySections(copyB);
        expect(mergedCopy[k1].title).toBe('A changed k1');
        expect(mergedCopy[k2].title).toBe('B k2');
      });
    });

    // ── Historical OP visibility across a conversion link (AOP-4875) ─────────
    // No conversion API exists yet (P3/P4), so the archive + conversion link is
    // simulated directly on the model. `departmentId` is a reporting department
    // under `divisionId`; here we archive it and point it at a *successor*
    // division, then assert a user assigned to that successor still sees the
    // department's historical plan (view-only) and cannot reuse its year.
    describe('Conversion-link historical visibility (AOP-4875)', () => {
      const divisionOpUser = (id: number, divId: number) =>
        ({
          ...PLATFORM_ADMIN_USER,
          id,
          email: `op-div-user-${id}@test.com`,
          roles: [
            {
              role: 'platform_administrator',
              roleAssignments: [
                {
                  entityType: EUserAssignment.DIVISION,
                  entityId: divId,
                  isMainAssignment: true,
                },
              ],
            },
          ],
        }) as unknown as typeof activeTestUser.value;

      /** Creates an OP for `departmentId`, then archives the department and
       * links it to a freshly-created successor division. Returns both ids. */
      const archiveDepartmentIntoSuccessor = async (): Promise<{
        opId: string;
        successorId: number;
      }> => {
        asOpUser(departmentId);
        const opId = await createOP(departmentId);

        const divisionModel = app.get<typeof Division>(getModelToken(Division));
        const departmentModel = app.get<typeof Department>(
          getModelToken(Department),
        );
        const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
        const successor = await divisionModel.create({
          shortName: `SUCC-${suffix}`,
          fullName: `Successor ${suffix}`,
          canHasAnOpPlan: true,
          hasAnOpPlan: false,
          isArchived: false,
        });
        await departmentModel.update(
          {
            isArchived: true,
            archivedAt: new Date(),
            convertedToDivisionId: successor.id,
          },
          { where: { id: departmentId } },
        );
        return { opId, successorId: successor.id };
      };

      it('successor-division user still sees the archived department plan (view-only)', async () => {
        const { opId, successorId } = await archiveDepartmentIntoSuccessor();

        activeTestUser.value = divisionOpUser(901, successorId);

        const res = await request(httpServer)
          .get(`/v1/operation-plan/${opId}`)
          .expect(200);
        // Non-empty body resolving to the archived department proves the
        // conversion-link expansion re-added it to the view scope.
        expect(res.body.entityId).toBe(departmentId);
        expect(res.body.entityType).toBe(EOperationPlanEntityType.DEPARTMENT);
      });

      it('year guard spans the chain: successor cannot create a plan for a year the archived predecessor covers', async () => {
        const { successorId } = await archiveDepartmentIntoSuccessor();

        activeTestUser.value = divisionOpUser(902, successorId);

        const res = await request(httpServer).post('/v1/operation-plan').send({
          entityType: EOperationPlanEntityType.DIVISION,
          entityId: successorId,
          year: OP_YEAR,
        });
        expect(res.status).toBe(400);
        expect(res.body.error_code).toBe(
          OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS
            .error_code,
        );
      });

      // A real Managing Director (not a Platform Admin, whose scope is "all OP
      // entities") so the roleGroupTwoPermissions VIEW path — which resolves
      // child departments via divisionService.getHasAnOpPlanColumnValue — is
      // actually exercised. This is the resolver the AOP-6849 live run caught
      // leaking archived children.
      const divisionMdUser = (id: number, divId: number) =>
        ({
          ...PLATFORM_ADMIN_USER,
          id,
          email: `op-md-user-${id}@test.com`,
          roles: [
            {
              role: 'managing_director',
              roleAssignments: [
                {
                  entityType: EUserAssignment.DIVISION,
                  entityId: divId,
                  isMainAssignment: true,
                },
              ],
            },
          ],
        }) as unknown as typeof activeTestUser.value;

      it('archived department drops out of its ORIGINAL parent division MD live scope (Finding A)', async () => {
        asOpUser(departmentId);
        const opId = await createOP(departmentId);

        // MD of the department's live parent division sees the child's plan.
        activeTestUser.value = divisionMdUser(903, divisionId);
        const before = await request(httpServer)
          .get(`/v1/operation-plan/${opId}`)
          .expect(200);
        expect(before.body.entityId).toBe(departmentId);

        // Archive + convert the department away to a successor the MD does NOT
        // hold, so no conversion-link expansion can re-add it to this MD.
        const divisionModel = app.get<typeof Division>(getModelToken(Division));
        const departmentModel = app.get<typeof Department>(
          getModelToken(Department),
        );
        const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
        const successor = await divisionModel.create({
          shortName: `SUCC-${suffix}`,
          fullName: `Successor ${suffix}`,
          canHasAnOpPlan: true,
          hasAnOpPlan: false,
          isArchived: false,
        });
        await departmentModel.update(
          {
            isArchived: true,
            archivedAt: new Date(),
            convertedToDivisionId: successor.id,
          },
          { where: { id: departmentId } },
        );

        // Now gone from the parent MD's live scope (empty body, not the plan).
        activeTestUser.value = divisionMdUser(903, divisionId);
        const after = await request(httpServer)
          .get(`/v1/operation-plan/${opId}`)
          .expect(200);
        expect(after.body.entityId).toBeUndefined();
      });

      it('rejects editStart on an archived-entity plan whose document is still live (Finding B)', async () => {
        asOpUser(departmentId);
        const opId = await createOP(departmentId);

        // Archive the ENTITY only — the OP document keeps isArchived=false, so
        // the plan-document guard (assertNotArchived) alone would let it pass.
        const departmentModel = app.get<typeof Department>(
          getModelToken(Department),
        );
        await departmentModel.update(
          { isArchived: true, archivedAt: new Date() },
          { where: { id: departmentId } },
        );

        asOpUser(departmentId);
        const res = await request(httpServer).post(
          `/v1/operation-plan/${opId}/edit/start`,
        );
        expect(res.status).toBe(403);
        expect(res.body.error_code).toBe(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
        );
      });
    });

    /**
     * AOP-7082 AC 10.d — the downgrade direction of the past-year restriction.
     * A Department created by demoting a Division must not be able to back-fill
     * the predecessor's years: the picker hides them and create refuses them.
     * A manually-created Department is unaffected, which is the AC's explicit
     * carve-out.
     */
    describe('Downgraded-department past-year restriction (AOP-7082 AC 10.d)', () => {
      // Always inside the window: getAllowedOpYears starts at currentYear - 2.
      const PAST_YEAR = new Date().getFullYear() - 1;

      /**
       * Marks `departmentId` as a downgrade successor by archiving a fresh
       * Division whose `convertedToDepartmentId` points at it. The reverse
       * association is the only thing that identifies a successor — the
       * department's own `convertedToDivisionId` belongs to the promotion
       * direction and stays NULL.
       */
      const makeDowngradeSuccessor = async (): Promise<number> => {
        const divisionModel = app.get<typeof Division>(getModelToken(Division));
        const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
        const predecessor = await divisionModel.create({
          shortName: `PRED-${suffix}`,
          fullName: `Predecessor ${suffix}`,
          canHasAnOpPlan: true,
          hasAnOpPlan: true,
          isArchived: true,
          archivedAt: new Date(),
          convertedToDepartmentId: departmentId,
        });
        return predecessor.id;
      };

      const allowedYears = async (entityId: number): Promise<number[]> => {
        const res = await request(httpServer)
          .get(`/v1/operation-plan/available/years/${entityId}`)
          .query({ entityType: EOperationPlanEntityType.DEPARTMENT })
          .expect(200);
        return res.body as number[];
      };

      it('omits past years for a department converted from a division', async () => {
        await makeDowngradeSuccessor();

        const years = await allowedYears(departmentId);

        expect(years).not.toContain(PAST_YEAR);
        expect(years).toContain(new Date().getFullYear());
        expect(Math.min(...years)).toBe(new Date().getFullYear());
      });

      it('keeps past years for a manually created department', async () => {
        // No predecessor division — the department was created by the API in
        // beforeEach, so nothing points at it.
        const years = await allowedYears(departmentId);

        expect(years).toContain(PAST_YEAR);
      });

      it('rejects a past-year plan for a department converted from a division', async () => {
        await makeDowngradeSuccessor();
        asOpUser(departmentId);

        const res = await request(httpServer).post('/v1/operation-plan').send({
          entityType: EOperationPlanEntityType.DEPARTMENT,
          entityId: departmentId,
          year: PAST_YEAR,
        });

        expect(res.status).toBe(400);
        expect(res.body.error_code).toBe(
          OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_YEAR_NOT_ALLOWED
            .error_code,
        );
      });
    });

    // ── GET /v1/operation-plan/:id (findById) ────────────────────────────────

    describe('GET /v1/operation-plan/:id (findById)', () => {
      it('returns the main OP when it exists and user can view it', async () => {
        const opId = await createOP(departmentId);

        const res = await request(httpServer)
          .get(`/v1/operation-plan/${opId}`)
          .expect(200);

        expect(res.body.id).toBe(opId);
        expect(res.body.entityId).toBe(departmentId);
        expect(res.body.year).toBe(OP_YEAR);
      });

      it('returns the edit copy when ?isCopy=true is passed', async () => {
        const opId = await createOP(departmentId);
        const copyId = await startEdit(opId);

        const res = await request(httpServer)
          .get(`/v1/operation-plan/${copyId}`)
          .query({ isCopy: true })
          .expect(200);

        expect(res.body.id).toBe(copyId);
        expect(res.body.entityId).toBe(departmentId);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer)
          .get(`/v1/operation-plan/${NONEXISTENT_MONGO_ID}`)
          .expect(404);
      });
    });

    // ── GET /v1/operation-plan/ (findAll) ────────────────────────────────────

    describe('GET /v1/operation-plan/ (findAll)', () => {
      it('includes the created OP in the active list', async () => {
        await createOP(departmentId);

        const res = await request(httpServer)
          .get('/v1/operation-plan/')
          .query({ opPlanFilter: EOperationPlanFilter.ACTIVE })
          .expect(200);

        expect(res.body.count).toBeGreaterThanOrEqual(1);
        expect(Array.isArray(res.body.rows)).toBe(true);

        const match = res.body.rows.find(
          (op: any) => op.entityId === departmentId,
        );
        expect(match).toBeDefined();
        expect(match.year).toBe(OP_YEAR);
      });

      it('returns empty list when no OPs have been created', async () => {
        // No createOP call – database was cleaned in beforeEach
        const res = await request(httpServer)
          .get('/v1/operation-plan/')
          .query({ opPlanFilter: EOperationPlanFilter.ACTIVE })
          .expect(200);

        expect(res.body.count).toBe(0);
        expect(res.body.rows).toEqual([]);
      });

      it('STANDARD_USER passes the guard and receives an empty list (no assignments)', async () => {
        await createOP(departmentId);

        // Switch to standard user AFTER creating the OP so the OP exists in the DB.
        // STANDARD_USER has no roleAssignments, so the service returns an empty result.
        activeTestUser.value = STANDARD_USER_FIXTURE;

        const res = await request(httpServer)
          .get('/v1/operation-plan/')
          .query({ opPlanFilter: EOperationPlanFilter.ACTIVE })
          .expect(200);

        expect(res.body.count).toBe(0);
        expect(res.body.rows).toEqual([]);
      });
    });
  });
});
