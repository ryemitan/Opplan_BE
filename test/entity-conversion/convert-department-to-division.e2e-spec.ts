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
  PLATFORM_ADMIN_USER,
  HEAD_OF_DEPARTMENT_USER,
  MANAGING_DIRECTOR_USER,
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { publishTwoSectionTemplate } from '../fixtures/op-template.helper';
import { EOperationPlanEntityType } from '../../src/common/enums/operation-plan.enum';
import { EOperationPlanStatus } from '../../src/modules/operation-plan/enums/operation-plan-status.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';
import { EDepartmentType } from '../../src/common/enums/department';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/entity-conversion.error.vocabulary';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/operation-plan.error.vocabulary';
import { Department } from '../../src/common/database/models/department.model';
import { Division } from '../../src/common/database/models/division.model';
import { OperationPlan } from '../../src/common/database/schemas/operation-plan.schema';

/**
 * End-to-end tests for the Department → Division promotion endpoint (AOP-4875 P4).
 *
 * Route (prefixed with /v1 due to URI versioning):
 *   POST /v1/department/:id/convert-to-division  – promote a Department to a Division
 *
 * Permission model (CASL layer):
 *   CONVERT on DepartmentPermissionEntity → PLATFORM_ADMINISTRATOR only.
 *   HoD / MD / standard user → 403.
 *
 * Guards (service layer, in order): not found (404) → not a Management Unit
 *   (400/261) → not archived (400/260) → approval gate (400/264: every current
 *   or future-year OP plan must be Cleared / Executive Review / Approved).
 *
 * Config: config.test.json has opYears.earliest=2023, window=4.
 */
describe('Convert Department to Division (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let departmentModel: typeof Department;
  let divisionModel: typeof Division;
  let opModel: Model<OperationPlan>;

  // A year that is both PA-publishable and inside the OP creatable window, so a
  // template can back OP creation. Always >= current year, so any plan created
  // for it is a "current or future" plan the approval gate must consider.
  const OP_YEAR = Math.max(new Date().getFullYear(), 2027);

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
    departmentModel = app.get<typeof Department>(getModelToken(Department));
    divisionModel = app.get<typeof Division>(getModelToken(Division));
    opModel = app.get<Model<OperationPlan>>(
      getMongoModelToken(OperationPlan.name),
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
    await publishTwoSectionTemplate(httpServer, OP_YEAR);
  });

  afterEach(async () => {
    await cleanTestDatabase(app);
  });

  // ─── Helpers ────────────────────────────────────────────────────────────────

  const suffix = () => Math.random().toString(36).slice(2, 7).toUpperCase();

  async function createCluster(): Promise<number> {
    const s = suffix();
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: `CL-${s}`, fullName: `Cluster ${s}` });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDivision(clusterId: number): Promise<number> {
    const s = suffix();
    const res = await request(httpServer)
      .post('/v1/division')
      .send({ shortName: `DIV-${s}`, fullName: `Division ${s}`, clusterId });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDepartment(overrides: {
    clusterId?: number;
    divisionId?: number;
    type?: EDepartmentType;
  }): Promise<number> {
    const s = suffix();
    const res = await request(httpServer)
      .post('/v1/department')
      .send({
        shortName: `DEP-${s}`,
        fullName: `Department ${s}`,
        ...overrides,
      });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  /** Attaches a DEPARTMENT role-assignment so mutating OP flows resolve scope. */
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

  const divisionOpUser = (id: number, divId: number) =>
    ({
      ...PLATFORM_ADMIN_USER,
      id,
      email: `conv-div-user-${id}@test.com`,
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

  /** Creates an OP (DRAFT) for a department via the real API. */
  async function createOP(departmentId: number): Promise<string> {
    asOpUser(departmentId);
    const res = await request(httpServer)
      .post('/v1/operation-plan')
      .send({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
        year: OP_YEAR,
      })
      .expect(201);
    activeTestUser.value = PLATFORM_ADMIN_USER;
    return String(res.body.id);
  }

  const convert = (departmentId: number) =>
    request(httpServer).post(
      `/v1/department/${departmentId}/convert-to-division`,
    );

  // ─── Happy path ───────────────────────────────────────────────────────────

  it('Platform Admin converts a standalone department to a division', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    const res = await convert(departmentId);

    expect(res.status).toBe(201);
    expect(res.body.id).toEqual(expect.any(Number));
    expect(res.body.clusterId).toBe(clusterId);

    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(true);
    expect(dept?.convertedToDivisionId).toBe(res.body.id);
  });

  it('converts a reporting department, inheriting the parent division cluster', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment({ divisionId });

    const res = await convert(departmentId);

    expect(res.status).toBe(201);
    expect(res.body.clusterId).toBe(clusterId);
  });

  // ─── Guards ─────────────────────────────────────────────────────────────

  it('rejects converting an archived department', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await departmentModel.update(
      { isArchived: true, archivedAt: new Date() },
      { where: { id: departmentId } },
    );

    const res = await convert(departmentId);

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
    );
  });

  it('rejects converting a Management Unit', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({
      clusterId,
      type: EDepartmentType.MANAGEMENT_UNIT,
    });

    const res = await convert(departmentId);

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.SOURCE_ENTITY_NOT_CONVERTIBLE
        .error_code,
    );
  });

  it('rejects conversion when a current-year plan is unapproved', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await createOP(departmentId); // DRAFT for OP_YEAR (current/future)

    const res = await convert(departmentId);

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS
        .error_code,
    );
    // Gate fired before any creation — no successor division exists.
    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(false);
  });

  it('rejects conversion when a current/future plan is still in a review status', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await createOP(departmentId);
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
      },
      { status: EOperationPlanStatus.DIVISION_REVIEW },
    );

    const res = await convert(departmentId);

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS
        .error_code,
    );
  });

  it('allows conversion when the current-year plan is Cleared', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await createOP(departmentId);
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
      },
      { status: EOperationPlanStatus.CLEARED },
    );

    const res = await convert(departmentId);

    expect(res.status).toBe(201);
  });

  it('allows conversion when the current-year plan is Approved', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await createOP(departmentId);
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
      },
      { status: EOperationPlanStatus.APPROVED },
    );

    const res = await convert(departmentId);

    expect(res.status).toBe(201);
  });

  // ─── Permission matrix ────────────────────────────────────────────────────

  it('forbids HoD, MD and standard users from converting', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    for (const user of [
      HEAD_OF_DEPARTMENT_USER,
      MANAGING_DIRECTOR_USER,
      STANDARD_USER_FIXTURE,
    ]) {
      activeTestUser.value = user;
      const res = await convert(departmentId);
      expect(res.status).toBe(403);
    }

    // The department is untouched by any of the forbidden attempts.
    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(false);
  });

  // ─── Post-conversion (P2 historical visibility through the real endpoint) ───

  it('successor-division user still sees the archived department plan through the API', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment({ divisionId });
    const opId = await createOP(departmentId);
    // The plan must be approved to clear the gate.
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
      },
      { status: EOperationPlanStatus.CLEARED },
    );

    const conv = await convert(departmentId);
    expect(conv.status).toBe(201);
    const successorId = conv.body.id as number;

    // A user scoped only to the successor division opens the predecessor plan.
    activeTestUser.value = divisionOpUser(9101, successorId);
    const res = await request(httpServer)
      .get(`/v1/operation-plan/${opId}`)
      .expect(200);
    expect(res.body.entityId).toBe(departmentId);
    expect(res.body.entityType).toBe(EOperationPlanEntityType.DEPARTMENT);
  });

  it('year guard spans the chain: successor cannot reuse a year the archived department covered', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment({ divisionId });
    await createOP(departmentId);
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
      },
      { status: EOperationPlanStatus.CLEARED },
    );

    const conv = await convert(departmentId);
    expect(conv.status).toBe(201);
    const successorId = conv.body.id as number;

    activeTestUser.value = divisionOpUser(9102, successorId);
    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DIVISION,
      entityId: successorId,
      year: OP_YEAR,
    });
    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS.error_code,
    );
  });
});
