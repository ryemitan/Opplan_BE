import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { Model } from 'mongoose';
import { getModelToken } from '@nestjs/sequelize';
import { getModelToken as getMongoModelToken } from '@nestjs/mongoose';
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
import { Department } from '@common/database/models/department.model';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { EOperationPlanEntityType } from '../../src/common/enums/operation-plan.enum';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';

/**
 * E2E for the archived-entity reopen guard (AOP-6910 AC 10.a.iii.1):
 *   POST   /v1/operational-plan-review/reopen/:documentId – CAN_REOPEN_DOCUMENT
 *   DELETE /v1/operational-plan-review/recall/:documentId – REQUEST_DOCUMENT_REVIEW
 *
 * An approved plan whose owning Department has been archived by an upgrade is
 * history: reopening it would put a frozen entity back into an editable state.
 * The guard sits *after* the APPROVED check, so a non-approved plan still
 * reports the status problem (400/196) rather than the archive one (400/283).
 *
 * Permission model: CAN_REOPEN_DOCUMENT is PLATFORM_ADMINISTRATOR-only.
 *
 * The plan document is inserted straight into Mongo and the department archived
 * straight on the model — the sanctioned exception for state the API cannot
 * express here (reaching APPROVED through the real routes needs a published
 * template plus a full review walk, none of which affects this transition).
 */
describe('Reopen an archived-entity OP plan (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let departmentModel: typeof Department;
  let opModel: Model<OperationPlan>;

  const YEAR = new Date().getFullYear();

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
    departmentModel = app.get<typeof Department>(getModelToken(Department));
    opModel = app.get<Model<OperationPlan>>(
      getMongoModelToken(OperationPlan.name),
    );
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

  const suffix = () => Math.random().toString(36).slice(2, 7).toUpperCase();

  async function createDepartment(): Promise<number> {
    const s = suffix();
    const cluster = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: `CL-${s}`, fullName: `Cluster ${s}` });
    expect(cluster.status).toBe(201);

    const department = await request(httpServer)
      .post('/v1/department')
      .send({
        shortName: `DEP-${s}`,
        fullName: `Department ${s}`,
        clusterId: cluster.body.id,
        canHasAnOpPlan: true,
      });
    expect(department.status).toBe(201);
    return department.body.id as number;
  }

  async function seedPlan(
    departmentId: number,
    status: EOperationPlanStatus = EOperationPlanStatus.APPROVED,
  ): Promise<string> {
    const plan = await opModel.create({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: YEAR,
      title: `Plan ${departmentId}/${YEAR}`,
      status,
      sections: {},
      createdByUser: PLATFORM_ADMIN_USER.id,
    });
    return String(plan._id);
  }

  async function archive(departmentId: number): Promise<void> {
    await departmentModel.update(
      { isArchived: true, archivedAt: new Date() },
      { where: { id: departmentId } },
    );
  }

  const reopen = (documentId: string) =>
    request(httpServer).post(
      `/v1/operational-plan-review/reopen/${documentId}`,
    );

  const statusOf = async (documentId: string) =>
    (await opModel.findById(documentId).lean())?.status;

  // ─── Guard ──────────────────────────────────────────────────────────────────

  it('blocks reopen for an archived department plan', async () => {
    const departmentId = await createDepartment();
    const documentId = await seedPlan(departmentId);
    await archive(departmentId);

    const res = await reopen(documentId);

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP
        .error_code,
    );
    // The plan must still be APPROVED — the guard runs before the status write.
    expect(await statusOf(documentId)).toBe(EOperationPlanStatus.APPROVED);
  });

  it('reopens an active-entity plan', async () => {
    const departmentId = await createDepartment();
    const documentId = await seedPlan(departmentId);

    const res = await reopen(documentId);

    expect(res.status).toBe(201);
    expect(await statusOf(documentId)).toBe(EOperationPlanStatus.DRAFT);
  });

  it('still reports the status problem for a non-approved archived plan', async () => {
    const departmentId = await createDepartment();
    const documentId = await seedPlan(departmentId, EOperationPlanStatus.DRAFT);
    await archive(departmentId);

    const res = await reopen(documentId);

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_OP.error_code,
    );
  });

  // ─── Recall shares the same freeze ──────────────────────────────────────────

  it('blocks recall for an archived-entity plan in Executive Review', async () => {
    const departmentId = await createDepartment();
    // EXECUTIVE_REVIEW is an allowed conversion-gate status, so an entity can be
    // archived while one of its plans still sits in review and is recallable.
    const documentId = await seedPlan(
      departmentId,
      EOperationPlanStatus.EXECUTIVE_REVIEW,
    );
    await archive(departmentId);

    const res = await request(httpServer).delete(
      `/v1/operational-plan-review/recall/${documentId}`,
    );

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP
        .error_code,
    );
    // Still in review — the guard runs before any walk-back.
    expect(await statusOf(documentId)).toBe(
      EOperationPlanStatus.EXECUTIVE_REVIEW,
    );
  });

  // ─── Detail flag (AC 10.a.iii.1 render-time signal) ─────────────────────────

  it('exposes belongsToArchivedEntity on the OP-plan detail', async () => {
    const activeDeptId = await createDepartment();
    const archivedDeptId = await createDepartment();
    const activePlanId = await seedPlan(activeDeptId);
    const archivedPlanId = await seedPlan(archivedDeptId);
    await archive(archivedDeptId);

    const active = await request(httpServer)
      .get(`/v1/operation-plan/${activePlanId}`)
      .expect(200);
    expect(active.body.belongsToArchivedEntity).toBe(false);

    const archived = await request(httpServer)
      .get(`/v1/operation-plan/${archivedPlanId}`)
      .expect(200);
    expect(archived.body.belongsToArchivedEntity).toBe(true);
  });

  // ─── Permission matrix ──────────────────────────────────────────────────────

  it('forbids a non-Platform-Admin from reopening', async () => {
    const departmentId = await createDepartment();
    const documentId = await seedPlan(departmentId);

    activeTestUser.value = HEAD_OF_DEPARTMENT_USER;
    const res = await reopen(documentId);

    expect(res.status).toBe(403);
    expect(await statusOf(documentId)).toBe(EOperationPlanStatus.APPROVED);
  });
});
