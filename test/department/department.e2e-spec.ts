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
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { getModelToken } from '@nestjs/sequelize';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { ERole } from '@modules/user-role/enums/role.enum';
import { Model } from 'mongoose';
import { getModelToken as getMongoModelToken } from '@nestjs/mongoose';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

/**
 * End-to-end tests for the Department CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/department
 *   GET    /v1/department
 *   GET    /v1/department/:id
 *   PUT    /v1/department/:id
 *   DELETE /v1/department/:id
 *
 * Permission model:
 *   MANIPULATE_DEPARTMENT (POST, PUT, DELETE): PLATFORM_ADMINISTRATOR only.
 *   VIEW_DEPARTMENT       (GET, GET/:id):      PLATFORM_ADMINISTRATOR, MANAGING_DIRECTOR,
 *                                              DIVISION_ADMINISTRATOR, HEAD_OF_DEPARTMENT,
 *                                              DEPARTMENT_ADMINISTRATOR, EXECUTIVE,
 *                                              DELEGATED_AUTHORITY, PERSONAL_ASSISTANT.
 *   STANDARD_USER has neither permission → 403 on every endpoint.
 *
 * Department creation is simpler than division — shortName and fullName are
 * the only required fields. clusterId and divisionId are both optional.
 */
describe('Department (e2e)', () => {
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

  function makeDepartmentPayload(
    overrides: Partial<{ shortName: string; fullName: string }> = {},
  ) {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    return {
      shortName: `DP-${suffix}`,
      fullName: `Department ${suffix}`,
      ...overrides,
    };
  }

  /** Creates a department via API as the currently active user. */
  async function createDepartment(
    overrides: Partial<{ shortName: string; fullName: string }> = {},
  ): Promise<{ id: number }> {
    const res = await request(httpServer)
      .post('/v1/department')
      .send(makeDepartmentPayload(overrides));
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  // ─── Permission guard ─────────────────────────────────────────────────────

  describe('Permission guard', () => {
    // STANDARD_USER has neither VIEW_DEPARTMENT nor MANIPULATE_DEPARTMENT.
    describe('STANDARD_USER → 403 on all endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
      });

      it('POST /v1/department returns 403', async () => {
        await request(httpServer)
          .post('/v1/department')
          .send({ shortName: 'X', fullName: 'X' })
          .expect(403);
      });

      it('GET /v1/department returns 403', async () => {
        await request(httpServer).get('/v1/department').expect(403);
      });

      it('GET /v1/department/:id returns 403', async () => {
        await request(httpServer).get('/v1/department/1').expect(403);
      });

      it('PUT /v1/department/:id returns 403', async () => {
        await request(httpServer)
          .put('/v1/department/1')
          .send({ fullName: 'Updated' })
          .expect(403);
      });

      it('DELETE /v1/department/:id returns 403', async () => {
        await request(httpServer).delete('/v1/department/1').expect(403);
      });
    });

    // HEAD_OF_DEPARTMENT has VIEW_DEPARTMENT but not MANIPULATE_DEPARTMENT.
    // This is the semantically correct role for department permission testing —
    // it represents a user directly assigned to a department entity.
    describe('HEAD_OF_DEPARTMENT → 403 on mutating endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = HEAD_OF_DEPARTMENT_USER;
      });

      it('POST /v1/department returns 403', async () => {
        await request(httpServer)
          .post('/v1/department')
          .send({ shortName: 'X', fullName: 'X' })
          .expect(403);
      });

      it('PUT /v1/department/:id returns 403', async () => {
        await request(httpServer)
          .put('/v1/department/1')
          .send({ fullName: 'Updated' })
          .expect(403);
      });

      it('DELETE /v1/department/:id returns 403', async () => {
        await request(httpServer).delete('/v1/department/1').expect(403);
      });
    });

    describe('HEAD_OF_DEPARTMENT → 200 on read endpoints', () => {
      it('GET /v1/department returns 200', async () => {
        activeTestUser.value = HEAD_OF_DEPARTMENT_USER;

        await request(httpServer)
          .get('/v1/department')
          .expect(200)
          .expect((res) => {
            expect(res.body).toMatchObject({
              rows: expect.any(Array),
              count: 0,
            });
          });
      });

      it('GET /v1/department/:id returns 200 for an existing department', async () => {
        // Create the department as PLATFORM_ADMIN, then verify HEAD_OF_DEPARTMENT can read it
        const { id } = await createDepartment();

        activeTestUser.value = HEAD_OF_DEPARTMENT_USER;

        const res = await request(httpServer)
          .get(`/v1/department/${id}`)
          .expect(200);

        expect(res.body.id).toBe(id);
      });
    });
  });

  // ─── CRUD (PLATFORM_ADMINISTRATOR) ────────────────────────────────────────

  describe('CRUD (PLATFORM_ADMINISTRATOR)', () => {
    // POST /v1/department
    describe('POST /v1/department', () => {
      it('creates a department with only shortName and fullName', async () => {
        const res = await request(httpServer)
          .post('/v1/department')
          .send(makeDepartmentPayload())
          .expect(201);

        expect(typeof res.body.id).toBe('number');
      });

      it('creates a department linked to a cluster', async () => {
        const clusterRes = await request(httpServer)
          .post('/v1/cluster')
          .send({ shortName: 'CL-TEST', fullName: 'Test Cluster' })
          .expect(201);

        const res = await request(httpServer)
          .post('/v1/department')
          .send({ ...makeDepartmentPayload(), clusterId: clusterRes.body.id })
          .expect(201);

        expect(typeof res.body.id).toBe('number');
      });

      it('returns 400 when shortName is missing', async () => {
        const { shortName: _, ...payload } = makeDepartmentPayload();

        await request(httpServer)
          .post('/v1/department')
          .send(payload)
          .expect(400);
      });

      it('returns 400 when fullName is missing', async () => {
        const { fullName: _, ...payload } = makeDepartmentPayload();

        await request(httpServer)
          .post('/v1/department')
          .send(payload)
          .expect(400);
      });

      it('returns 400 when shortName is already taken', async () => {
        const payload = makeDepartmentPayload();
        await createDepartment({ shortName: payload.shortName });

        const res = await request(httpServer)
          .post('/v1/department')
          .send(payload);
        expect(res.status).toBe(400);
      });
    });

    // GET /v1/department
    describe('GET /v1/department', () => {
      it('returns an empty result set when no departments exist', async () => {
        const res = await request(httpServer).get('/v1/department').expect(200);

        expect(res.body).toMatchObject({ rows: [], count: 0 });
      });

      it('returns all created departments', async () => {
        await createDepartment();
        await createDepartment();

        const res = await request(httpServer).get('/v1/department').expect(200);

        expect(res.body.count).toBe(2);
        expect(res.body.rows).toHaveLength(2);
      });
    });

    // GET /v1/department/:id
    describe('GET /v1/department/:id', () => {
      it('returns the department for a valid id', async () => {
        const { id } = await createDepartment();

        const res = await request(httpServer)
          .get(`/v1/department/${id}`)
          .expect(200);

        expect(res.body.id).toBe(id);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).get('/v1/department/99999').expect(404);
      });
    });

    // PUT /v1/department/:id
    describe('PUT /v1/department/:id', () => {
      it('updates the fullName of a department', async () => {
        const { id } = await createDepartment();
        const newFullName = 'Updated Department Name';

        await request(httpServer)
          .put(`/v1/department/${id}`)
          .send({ fullName: newFullName })
          .expect(200);

        const res = await request(httpServer)
          .get(`/v1/department/${id}`)
          .expect(200);
        expect(res.body.fullName).toBe(newFullName);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer)
          .put('/v1/department/99999')
          .send({ fullName: 'Ghost' })
          .expect(404);
      });
    });

    // DELETE /v1/department/:id
    describe('DELETE /v1/department/:id', () => {
      it('deletes an existing department', async () => {
        const { id } = await createDepartment();

        await request(httpServer).delete(`/v1/department/${id}`).expect(200);

        await request(httpServer).get(`/v1/department/${id}`).expect(404);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).delete('/v1/department/99999').expect(404);
      });
    });
  });

  // ─── Archiving (AOP-4875) ───────────────────────────────────────────────────
  // No API archives a department yet (that arrives with conversion in P3/P4), so
  // archived state is set directly on the model — the sanctioned exception for
  // behaviour the API cannot express.
  describe('Archiving (AOP-4875)', () => {
    let departmentModel: typeof Department;
    let opModel: Model<OperationPlan>;

    beforeEach(() => {
      departmentModel = app.get<typeof Department>(getModelToken(Department));
      opModel = app.get<Model<OperationPlan>>(
        getMongoModelToken(OperationPlan.name),
      );
    });

    async function archive(
      id: number,
      provenance: {
        archivedById?: number;
        archivedRoleSnapshot?: unknown[];
      } = {},
    ): Promise<void> {
      await departmentModel.update(
        { isArchived: true, archivedAt: new Date(), ...provenance },
        { where: { id } },
      );
    }

    it('archived department stays in the default list and is resolvable by id', async () => {
      const { id } = await createDepartment();
      await archive(id);

      // AOP-6910 AC 12.f flipped this: the default is now ALL, so the archived
      // row is present (flagged) rather than hidden.
      const list = await request(httpServer).get('/v1/department').expect(200);
      expect(
        (list.body.rows as { id: number; isArchived: boolean }[]).find(
          (d) => d.id === id,
        ),
      ).toMatchObject({ id, isArchived: true });

      const detail = await request(httpServer)
        .get(`/v1/department/${id}`)
        .expect(200);
      expect(detail.body).toMatchObject({ id, isArchived: true });
    });

    it('update of archived department returns 400', async () => {
      const { id } = await createDepartment();
      await archive(id);

      const res = await request(httpServer)
        .put(`/v1/department/${id}`)
        .send({ fullName: 'Updated' });
      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
      );
    });

    it('delete of archived department returns 400', async () => {
      const { id } = await createDepartment();
      await archive(id);

      const res = await request(httpServer).delete(`/v1/department/${id}`);
      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
      );
    });

    it('partial unique index: an active department may reuse an archived department shortName', async () => {
      const shortName = `DP-ARCH-${Math.random()
        .toString(36)
        .slice(2, 7)
        .toUpperCase()}`;

      const { id } = await createDepartment({ shortName });
      await archive(id);

      // A new LIVE row may take the archived row's name (partial index skips archived).
      const reused = await departmentModel.create({
        shortName,
        fullName: 'Reuse',
        isArchived: false,
      });
      expect(reused.id).toBeDefined();

      // Two LIVE rows with the same name still violate the partial unique index.
      await expect(
        departmentModel.create({
          shortName,
          fullName: 'Conflict',
          isArchived: false,
        }),
      ).rejects.toThrow();
    });

    // ─── archiveStatus filter (AOP-6910 AC 12.e / 12.f) ──────────────────────

    it('returns all departments by default', async () => {
      const { id: liveId } = await createDepartment();
      const { id: archivedId } = await createDepartment();
      await archive(archivedId);

      const res = await request(httpServer).get('/v1/department').expect(200);
      const rows = res.body.rows as { id: number; isArchived: boolean }[];

      expect(rows.map((d) => d.id)).toEqual(
        expect.arrayContaining([liveId, archivedId]),
      );
      expect(rows.find((d) => d.id === archivedId)?.isArchived).toBe(true);
      expect(rows.find((d) => d.id === liveId)?.isArchived).toBe(false);
      // The count must agree with the rows — it used to hardcode isArchived=false.
      expect(res.body.count).toBeGreaterThanOrEqual(2);
    });

    it('filters to archived departments', async () => {
      const { id: liveId } = await createDepartment();
      const { id: archivedId } = await createDepartment();
      await archive(archivedId);

      const archivedOnly = await request(httpServer)
        .get('/v1/department?archiveStatus=ARCHIVED')
        .expect(200);
      const archivedIds = (archivedOnly.body.rows as { id: number }[]).map(
        (d) => d.id,
      );
      expect(archivedIds).toContain(archivedId);
      expect(archivedIds).not.toContain(liveId);

      const activeOnly = await request(httpServer)
        .get('/v1/department?archiveStatus=ACTIVE')
        .expect(200);
      const activeIds = (activeOnly.body.rows as { id: number }[]).map(
        (d) => d.id,
      );
      expect(activeIds).toContain(liveId);
      expect(activeIds).not.toContain(archivedId);
    });

    it('rejects an unknown archiveStatus', async () => {
      await request(httpServer)
        .get('/v1/department?archiveStatus=NOPE')
        .expect(400);
    });

    // ─── Archived metadata (AOP-6910 AC 12.d / 12.g) ─────────────────────────

    it('exposes archivedBy and archivedRoles on archived rows', async () => {
      const { id: liveId } = await createDepartment();
      const { id: archivedId } = await createDepartment();
      await archive(archivedId, {
        archivedById: PLATFORM_ADMIN_USER.id,
        archivedRoleSnapshot: [
          {
            userId: HEAD_OF_DEPARTMENT_USER.id,
            role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
            fullName: 'Hank Head',
          },
        ],
      });

      const res = await request(httpServer)
        .get('/v1/department?archiveStatus=ALL')
        .expect(200);
      const rows = res.body.rows as Record<string, any>[];

      const archivedRow = rows.find((d) => d.id === archivedId);
      expect(archivedRow?.archivedBy).toEqual({
        id: PLATFORM_ADMIN_USER.id,
        fullName: `${PLATFORM_ADMIN_USER.firstName} ${PLATFORM_ADMIN_USER.lastName}`,
      });
      expect(archivedRow?.archivedRoles).toEqual([
        {
          userId: HEAD_OF_DEPARTMENT_USER.id,
          role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          fullName: 'Hank Head',
        },
      ]);
      // The raw columns are not on the wire — one representation only.
      expect(archivedRow).not.toHaveProperty('archivedById');
      expect(archivedRow).not.toHaveProperty('archivedRoleSnapshot');

      // A live row reports the empty shape rather than omitting the fields.
      const liveRow = rows.find((d) => d.id === liveId);
      expect(liveRow?.archivedBy).toBeNull();
      expect(liveRow?.archivedRoles).toEqual([]);
    });

    // ─── Upgrade eligibility (AOP-6910 AC 3.a) ───────────────────────────────

    /**
     * Inserts a live OP plan straight into Mongo — the same sanctioned exception
     * this block uses for archiving. Going through `POST /v1/operation-plan`
     * would need a published template plus a scoped role assignment, which is
     * more machinery than the `canUpgrade` flag needs.
     */
    async function seedOpPlan(
      entityId: number,
      status: EOperationPlanStatus,
      year = new Date().getFullYear(),
    ): Promise<void> {
      await opModel.create({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId,
        year,
        title: `Plan ${entityId}/${year}`,
        status,
        sections: {},
        createdByUser: PLATFORM_ADMIN_USER.id,
      });
    }

    it('flags a non-upgradable department', async () => {
      const { id: upgradableId } = await createDepartment();
      const { id: archivedId } = await createDepartment();
      const { id: unapprovedId } = await createDepartment();
      await archive(archivedId);
      // Exercises the real batched Mongo read end to end: a projection or
      // map-keying bug would make this row report canUpgrade: true.
      await seedOpPlan(unapprovedId, EOperationPlanStatus.DRAFT);

      const res = await request(httpServer)
        .get('/v1/department?archiveStatus=ALL')
        .expect(200);
      const rows = res.body.rows as Record<string, any>[];

      // No OP plans at all ⇒ nothing blocks the upgrade.
      expect(rows.find((d) => d.id === upgradableId)?.canUpgrade).toBe(true);

      // A plan that is not yet Cleared / Executive Review / Approved blocks it.
      const unapprovedRow = rows.find((d) => d.id === unapprovedId);
      expect(unapprovedRow?.canUpgrade).toBe(false);
      expect(unapprovedRow?.upgradeBlockReason).toBe('UNAPPROVED_OP_PLANS');

      // Already converted ⇒ can never be upgraded again.
      const archivedRow = rows.find((d) => d.id === archivedId);
      expect(archivedRow?.canUpgrade).toBe(false);
      expect(archivedRow?.upgradeBlockReason).toBe('ALREADY_ARCHIVED');
    });

    it('does not block on an approved plan, of any year', async () => {
      const { id: clearedId } = await createDepartment();
      const { id: pastApprovedId } = await createDepartment();
      await seedOpPlan(clearedId, EOperationPlanStatus.CLEARED);
      await seedOpPlan(
        pastApprovedId,
        EOperationPlanStatus.APPROVED,
        new Date().getFullYear() - 2,
      );

      const res = await request(httpServer).get('/v1/department').expect(200);
      const rows = res.body.rows as Record<string, any>[];

      expect(rows.find((d) => d.id === clearedId)?.canUpgrade).toBe(true);
      expect(rows.find((d) => d.id === pastApprovedId)?.canUpgrade).toBe(true);
    });

    it('blocks on an unapproved PAST-year plan (AC 2.b widening)', async () => {
      const { id } = await createDepartment();
      await seedOpPlan(
        id,
        EOperationPlanStatus.DRAFT,
        new Date().getFullYear() - 2,
      );

      const res = await request(httpServer).get('/v1/department').expect(200);
      const row = (res.body.rows as Record<string, any>[]).find(
        (d) => d.id === id,
      );

      expect(row?.canUpgrade).toBe(false);
      expect(row?.upgradeBlockReason).toBe('UNAPPROVED_OP_PLANS');
    });
  });

  /**
   * AOP-7082 AC 13 — a Department created by downgrading a Division inherits
   * responsibility for that Division's historical OP plans, so deleting it is
   * refused with its own code (285) and the list row advertises the block ahead
   * of the attempt. Mirror of the division-side AOP-6910 AC 13 coverage.
   *
   * No API archives a division into a department in this spec's scope, so the
   * predecessor link is written straight onto the model — the same sanctioned
   * exception the Archiving block above uses.
   */
  describe('Delete guard for downgrade successors (AOP-7082 AC 13)', () => {
    let divisionModel: typeof Division;

    beforeEach(() => {
      divisionModel = app.get<typeof Division>(getModelToken(Division));
    });

    /**
     * Archives a fresh Division pointing at `departmentId`. Only
     * `convertedToDepartmentId` is written — a downgrade never touches the
     * department's own `convertedToDivisionId`, which belongs to the promotion
     * direction, so a guard reading that column would never fire.
     */
    async function linkPredecessor(
      departmentId: number,
      hasAnOpPlan: boolean,
    ): Promise<number> {
      const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      const predecessor = await divisionModel.create({
        shortName: `PRED-${suffix}`,
        fullName: `Predecessor ${suffix}`,
        canHasAnOpPlan: true,
        hasAnOpPlan,
        isArchived: true,
        archivedAt: new Date(),
        convertedToDepartmentId: departmentId,
      });
      return predecessor.id;
    }

    it('blocks deleting a department linked to an archived division with plans', async () => {
      const { id } = await createDepartment();
      await linkPredecessor(id, true);

      const res = await request(httpServer).delete(`/v1/department/${id}`);

      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(
        DEPARTMENT_ERROR_VOCABULARY
          .DEPARTMENT_LINKED_TO_ARCHIVED_DIVISION_CANNOT_DELETE.error_code,
      );
      // Still resolvable — the guard refused, it did not partially delete.
      await request(httpServer).get(`/v1/department/${id}`).expect(200);
    });

    it('flags a department linked to an archived division as undeletable', async () => {
      const { id } = await createDepartment();
      await linkPredecessor(id, true);

      const res = await request(httpServer).get('/v1/department').expect(200);
      const row = (res.body.rows as Record<string, any>[]).find(
        (d) => d.id === id,
      );

      expect(row?.canDelete).toBe(false);
      expect(row?.deleteBlockReason).toBe('PREDECESSOR_HAS_OP_PLANS');
    });

    it('allows deleting a department whose predecessor had no plans', async () => {
      const { id } = await createDepartment();
      const predecessorId = await linkPredecessor(id, false);

      const listed = await request(httpServer)
        .get('/v1/department')
        .expect(200);
      const row = (listed.body.rows as Record<string, any>[]).find(
        (d) => d.id === id,
      );
      expect(row?.canDelete).toBe(true);
      expect(row?.deleteBlockReason).toBeUndefined();

      await request(httpServer).delete(`/v1/department/${id}`).expect(200);
      await request(httpServer).get(`/v1/department/${id}`).expect(404);

      // `division.convertedToDepartmentId` is ON DELETE SET NULL, so the archived
      // predecessor SURVIVES the delete with its link severed. Pinned explicitly:
      // if that FK were ever changed to CASCADE, deleting a plan-less successor
      // would destroy the archived row along with its `archivedBy` /
      // `archivedRoleSnapshot` provenance — and an assertion that only checks the
      // department is gone would still pass.
      const predecessor = await divisionModel.findByPk(predecessorId);
      expect(predecessor).not.toBeNull();
      expect(predecessor?.isArchived).toBe(true);
      expect(predecessor?.convertedToDepartmentId).toBeNull();
    });

    it('reports a clean manually-created department as deletable', async () => {
      const { id } = await createDepartment();

      const res = await request(httpServer).get('/v1/department').expect(200);
      const row = (res.body.rows as Record<string, any>[]).find(
        (d) => d.id === id,
      );

      expect(row?.canDelete).toBe(true);
    });
  });
});
