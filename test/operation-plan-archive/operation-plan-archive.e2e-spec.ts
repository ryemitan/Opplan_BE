import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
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
import {
  EOperationPlanEntityType,
  EOperationPlanFilter,
} from '../../src/common/enums/operation-plan.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';
import { OperationPlan } from '../../src/common/database/schemas/operation-plan.schema';

/**
 * End-to-end tests for the Archive OP plan feature.
 *
 * Covered routes (all prefixed with /v1):
 *   POST   /v1/operation-plan/:id/archive – manual archive (PLATFORM_ADMIN only)
 *   GET    /v1/operation-plan?opPlanFilter=archived – archived tab
 */
describe('Operation Plan Archive (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let operationPlanModel: Model<OperationPlan>;

  const CURRENT_YEAR = new Date().getFullYear();
  const PREVIOUS_YEAR = CURRENT_YEAR - 1;
  const NONEXISTENT_MONGO_ID = '64a99f2e4f3b2c1a8e7d6f5a';

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
    operationPlanModel = app.get<Model<OperationPlan>>(
      getModelToken(OperationPlan.name),
    );
    await cleanTestDatabase(app);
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

  async function createCluster(): Promise<number> {
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: 'CL-OPA', fullName: 'Archive Test Cluster' });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDivision(clusterId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/division').send({
      shortName: 'DIV-OPA',
      fullName: 'Archive Test Division',
      clusterId,
    });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDepartment(divisionId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/department').send({
      shortName: 'DEPT-OPA',
      fullName: 'Archive Test Department',
      divisionId,
    });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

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

  /**
   * Inserts an OP directly into Mongo, bypassing the template-driven create()
   * flow (AOP-6612) and the year-window validation. OP creation now requires a
   * Published template for the year, which cannot exist for the current/previous
   * year (publish floors at 2027); these archive tests only need an OP document
   * to exist, not the full creation path.
   */
  async function insertOP(
    departmentId: number,
    year: number,
    status = 'approved',
  ): Promise<string> {
    const doc: any = await operationPlanModel.create({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year,
      title: 'Test OP',
      status,
      sections: {},
      copies: [],
      isArchived: false,
      exemptFromAutoArchive: false,
      createdByUser: PLATFORM_ADMIN_USER.id,
    });
    return String(doc._id);
  }

  const createOPForPreviousYear = (departmentId: number): Promise<string> =>
    insertOP(departmentId, PREVIOUS_YEAR);

  // ─── Tests ────────────────────────────────────────────────────────────────

  describe('POST /v1/operation-plan/:id/archive', () => {
    let departmentId: number;

    beforeEach(async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const clusterId = await createCluster();
      const divisionId = await createDivision(clusterId);
      departmentId = await createDepartment(divisionId);
      asOpUser(departmentId);
    });

    it('archives a previous-year OP plan and sets archive metadata', async () => {
      const opId = await createOPForPreviousYear(departmentId);

      const res = await request(httpServer)
        .post(`/v1/operation-plan/${opId}/archive`)
        .expect(201);

      expect(res.body.archived).toBe(true);
      expect(res.body.operationPlanId).toBe(opId);

      const doc = await operationPlanModel.findById(opId).lean().exec();
      expect(doc).toBeTruthy();
      expect((doc as any).isArchived).toBe(true);
      expect((doc as any).archivedAt).toBeTruthy();
      expect((doc as any).archiveReason).toBe('manual');
    });

    it('archived plan disappears from ACTIVE/PREVIOUS filters and appears in ARCHIVED', async () => {
      const opId = await createOPForPreviousYear(departmentId);

      await request(httpServer)
        .post(`/v1/operation-plan/${opId}/archive`)
        .expect(201);

      const previousRes = await request(httpServer)
        .get('/v1/operation-plan/')
        .query({ opPlanFilter: EOperationPlanFilter.PREVIOUS })
        .expect(200);

      expect(
        (previousRes.body.rows as any[]).some((op) => String(op.id) === opId),
      ).toBe(false);

      const archivedRes = await request(httpServer)
        .get('/v1/operation-plan/')
        .query({ opPlanFilter: EOperationPlanFilter.ARCHIVED })
        .expect(200);

      expect(
        (archivedRes.body.rows as any[]).some((op) => String(op.id) === opId),
      ).toBe(true);
    });

    it('returns 400 when archiving an OP plan for the current year', async () => {
      const opId = await insertOP(departmentId, CURRENT_YEAR);

      await request(httpServer)
        .post(`/v1/operation-plan/${opId}/archive`)
        .expect(400);
    });

    it('returns 400 when archiving an already-archived plan', async () => {
      const opId = await createOPForPreviousYear(departmentId);

      await request(httpServer)
        .post(`/v1/operation-plan/${opId}/archive`)
        .expect(201);

      await request(httpServer)
        .post(`/v1/operation-plan/${opId}/archive`)
        .expect(400);
    });

    it('returns 404 when the OP plan does not exist', async () => {
      await request(httpServer)
        .post(`/v1/operation-plan/${NONEXISTENT_MONGO_ID}/archive`)
        .expect(404);
    });

    it('STANDARD_USER is forbidden from archiving', async () => {
      const opId = await createOPForPreviousYear(departmentId);

      activeTestUser.value = STANDARD_USER_FIXTURE;

      await request(httpServer)
        .post(`/v1/operation-plan/${opId}/archive`)
        .expect(403);
    });
  });

  describe('Mutation endpoints are blocked on archived plans', () => {
    let departmentId: number;

    beforeEach(async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const clusterId = await createCluster();
      const divisionId = await createDivision(clusterId);
      departmentId = await createDepartment(divisionId);
      asOpUser(departmentId);
    });

    it('editStart returns 403 for an archived plan', async () => {
      const opId = await createOPForPreviousYear(departmentId);
      await request(httpServer)
        .post(`/v1/operation-plan/${opId}/archive`)
        .expect(201);

      await request(httpServer)
        .post(`/v1/operation-plan/${opId}/edit/start`)
        .expect(403);
    });
  });
});
