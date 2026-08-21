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
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/entity-conversion.error.vocabulary';
import { Department } from '../../src/common/database/models/department.model';
import { Division } from '../../src/common/database/models/division.model';
import { OperationPlan } from '../../src/common/database/schemas/operation-plan.schema';

/**
 * End-to-end tests for the Division → Department demotion endpoint (AOP-4875 P5).
 *
 * Route (prefixed with /v1 due to URI versioning):
 *   POST /v1/division/:id/convert-to-department
 *     body: { clusterId } (standalone) XOR { divisionId } (reporting)
 *
 * Permission model (CASL layer):
 *   CONVERT on DivisionPermissionEntity → PLATFORM_ADMINISTRATOR only.
 *   HoD / MD / standard user → 403.
 *
 * Guards (service layer, in order): placement XOR / self-placement (400/266) →
 *   not found (404) → not archived (400/260) → no active child departments
 *   (400/265) → approval gate (400/264) → target placement active (400/266).
 *
 * Config: config.test.json has opYears.earliest=2023, window=4.
 */
describe('Convert Division to Department (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let departmentModel: typeof Department;
  let divisionModel: typeof Division;
  let opModel: Model<OperationPlan>;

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

  /** Attaches an entity role-assignment so mutating OP flows resolve scope. */
  function asOpUser(entityType: EUserAssignment, entityId: number) {
    activeTestUser.value = {
      ...PLATFORM_ADMIN_USER,
      roles: [
        {
          role: 'platform_administrator',
          roleAssignments: [{ entityType, entityId, isMainAssignment: true }],
        },
      ],
    } as unknown as typeof activeTestUser.value;
  }

  const departmentOpUser = (id: number, deptId: number) =>
    ({
      ...PLATFORM_ADMIN_USER,
      id,
      email: `conv-dept-user-${id}@test.com`,
      roles: [
        {
          role: 'platform_administrator',
          roleAssignments: [
            {
              entityType: EUserAssignment.DEPARTMENT,
              entityId: deptId,
              isMainAssignment: true,
            },
          ],
        },
      ],
    }) as unknown as typeof activeTestUser.value;

  /** Creates an OP (DRAFT) for an entity via the real API. */
  async function createOP(
    entityType: EOperationPlanEntityType,
    assignmentType: EUserAssignment,
    entityId: number,
  ): Promise<string> {
    asOpUser(assignmentType, entityId);
    const res = await request(httpServer)
      .post('/v1/operation-plan')
      .send({ entityType, entityId, year: OP_YEAR })
      .expect(201);
    activeTestUser.value = PLATFORM_ADMIN_USER;
    return String(res.body.id);
  }

  const demote = (divisionId: number, body: Record<string, unknown>) =>
    request(httpServer)
      .post(`/v1/division/${divisionId}/convert-to-department`)
      .send(body);

  /**
   * AOP-6910: the promotion endpoint now requires a body (target cluster), and
   * `acknowledgeMissingPlans` is needed because this suite's source departments
   * own plans only for OP_YEAR — leaving 2024..current as gaps that the AC 4.a
   * backstop would otherwise reject. Promotion is only a fixture step here; the
   * backstop itself is covered in `convert-department-to-division.e2e-spec.ts`.
   */
  const promote = (departmentId: number, clusterId: number) =>
    request(httpServer)
      .post(`/v1/department/${departmentId}/convert-to-division`)
      .send({ clusterId, acknowledgeMissingPlans: true });

  // ─── Happy path ───────────────────────────────────────────────────────────

  it('demotes a division to standalone and to reporting placement', async () => {
    // Standalone: { clusterId }
    const clusterId = await createCluster();
    const standaloneSource = await createDivision(clusterId);

    const standalone = await demote(standaloneSource, { clusterId });
    expect(standalone.status).toBe(201);
    expect(standalone.body.id).toEqual(expect.any(Number));
    expect(standalone.body.clusterId).toBe(clusterId);
    expect(standalone.body.divisionId).toBeNull();

    const archivedStandalone = await divisionModel.findByPk(standaloneSource);
    expect(archivedStandalone?.isArchived).toBe(true);
    expect(archivedStandalone?.convertedToDepartmentId).toBe(
      standalone.body.id,
    );

    // Reporting: { divisionId } — lands under another active division.
    const targetParent = await createDivision(clusterId);
    const reportingSource = await createDivision(clusterId);

    const reporting = await demote(reportingSource, {
      divisionId: targetParent,
    });
    expect(reporting.status).toBe(201);
    expect(reporting.body.divisionId).toBe(targetParent);

    const archivedReporting = await divisionModel.findByPk(reportingSource);
    expect(archivedReporting?.isArchived).toBe(true);
  });

  // ─── Placement validation ─────────────────────────────────────────────────

  it('rejects a body with both clusterId and divisionId', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const other = await createDivision(clusterId);

    const res = await demote(divisionId, { clusterId, divisionId: other });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT.error_code,
    );
  });

  it('rejects an empty placement body (neither clusterId nor divisionId)', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    const res = await demote(divisionId, {});

    expect(res.status).toBe(400);
    // class-validator envelope names both missing placement fields.
    const messages = JSON.stringify(res.body.message ?? res.body);
    expect(messages).toContain('clusterId');
    expect(messages).toContain('divisionId');
  });

  it('rejects placing the department under the division being converted', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    const res = await demote(divisionId, { divisionId });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT.error_code,
    );
  });

  it('rejects a reporting placement under an archived division', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const archivedTarget = await createDivision(clusterId);
    await divisionModel.update(
      { isArchived: true, archivedAt: new Date() },
      { where: { id: archivedTarget } },
    );

    const res = await demote(divisionId, { divisionId: archivedTarget });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT.error_code,
    );
  });

  // ─── Guards ─────────────────────────────────────────────────────────────

  it('rejects demoting an archived division', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await divisionModel.update(
      { isArchived: true, archivedAt: new Date() },
      { where: { id: divisionId } },
    );

    const res = await demote(divisionId, { clusterId });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
    );
  });

  it('blocks demotion while the division has child departments', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await createDepartment({ divisionId });

    const res = await demote(divisionId, { clusterId });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.DIVISION_HAS_CHILD_DEPARTMENTS
        .error_code,
    );
    const division = await divisionModel.findByPk(divisionId);
    expect(division?.isArchived).toBe(false);
  });

  it('rejects demotion when a current/future-year division plan is unapproved', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await createOP(
      EOperationPlanEntityType.DIVISION,
      EUserAssignment.DIVISION,
      divisionId,
    ); // DRAFT

    const res = await demote(divisionId, { clusterId });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS
        .error_code,
    );
    const division = await divisionModel.findByPk(divisionId);
    expect(division?.isArchived).toBe(false);
  });

  it('allows demotion when the division plan is Approved', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await createOP(
      EOperationPlanEntityType.DIVISION,
      EUserAssignment.DIVISION,
      divisionId,
    );
    await opModel.updateOne(
      { entityType: EOperationPlanEntityType.DIVISION, entityId: divisionId },
      { status: EOperationPlanStatus.APPROVED },
    );

    const res = await demote(divisionId, { clusterId });

    expect(res.status).toBe(201);
  });

  // ─── Permission matrix ────────────────────────────────────────────────────

  it('forbids HoD, MD and standard users from demoting', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    for (const user of [
      HEAD_OF_DEPARTMENT_USER,
      MANAGING_DIRECTOR_USER,
      STANDARD_USER_FIXTURE,
    ]) {
      activeTestUser.value = user;
      const res = await demote(divisionId, { clusterId });
      expect(res.status).toBe(403);
    }

    const division = await divisionModel.findByPk(divisionId);
    expect(division?.isArchived).toBe(false);
  });

  // Round-trip: department → division → department

  it('round-trips department→division→department preserving historical plan visibility', async () => {
    const clusterId = await createCluster();
    const originalDeptId = await createDepartment({ clusterId });
    const opId = await createOP(
      EOperationPlanEntityType.DEPARTMENT,
      EUserAssignment.DEPARTMENT,
      originalDeptId,
    );
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: originalDeptId,
      },
      { status: EOperationPlanStatus.CLEARED },
    );

    // Promote: department -> division (P4 endpoint).
    const promoted = await promote(originalDeptId, clusterId);
    expect(promoted.status).toBe(201);
    const intermediateDivisionId = promoted.body.id as number;

    // Demote the successor back to a standalone department (P5 endpoint).
    const demoted = await demote(intermediateDivisionId, { clusterId });
    expect(demoted.status).toBe(201);
    const finalDeptId = demoted.body.id as number;

    // The short name survived the round trip (partial unique indexes allow
    // the archived predecessors to keep holding it).
    const original = await departmentModel.findByPk(originalDeptId);
    const finalDept = await departmentModel.findByPk(finalDeptId);
    expect(finalDept?.shortName).toBe(original?.shortName);
    expect(finalDept?.isArchived).toBe(false);

    // Both intermediate rows stay archived and chain-linked.
    expect(original?.isArchived).toBe(true);
    expect(original?.convertedToDivisionId).toBe(intermediateDivisionId);
    const intermediate = await divisionModel.findByPk(intermediateDivisionId);
    expect(intermediate?.isArchived).toBe(true);
    expect(intermediate?.convertedToDepartmentId).toBe(finalDeptId);

    // A user scoped only to the FINAL department still opens the ORIGINAL
    // department's plan — the permission chain walks two conversion hops.
    activeTestUser.value = departmentOpUser(9201, finalDeptId);
    const res = await request(httpServer)
      .get(`/v1/operation-plan/${opId}`)
      .expect(200);
    expect(res.body.entityId).toBe(originalDeptId);
    expect(res.body.entityType).toBe(EOperationPlanEntityType.DEPARTMENT);
  });
});
