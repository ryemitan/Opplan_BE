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
import { ERole } from '../../src/modules/user-role/enums/role.enum';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/entity-conversion.error.vocabulary';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/operation-plan.error.vocabulary';
import { Department } from '../../src/common/database/models/department.model';
import { Division } from '../../src/common/database/models/division.model';
import { Unit } from '../../src/common/database/models/unit.model';
import { OperationPlan } from '../../src/common/database/schemas/operation-plan.schema';
import { Association } from '../../src/modules/unit/enums/association.enum';
import { ConvertDepartmentToDivisionDto } from '../../src/modules/entity-conversion/dto/convert-department-to-division.dto';

/**
 * End-to-end tests for the Department → Division promotion endpoint
 * (AOP-4875 P4, extended by AOP-6910).
 *
 * Routes (prefixed with /v1 due to URI versioning):
 *   POST /v1/department/:id/convert-to-division            – promote a Department to a Division
 *   GET  /v1/department/:id/convert-to-division/preflight   – pre-upgrade check (AC 4.a)
 *
 * Request body (AOP-6910):
 *   { clusterId: number (required), keepUnitsOnDepartment?: boolean,
 *     acknowledgeMissingPlans?: boolean }
 *
 * Permission model (CASL layer):
 *   CONVERT on DepartmentPermissionEntity → PLATFORM_ADMINISTRATOR only, for
 *   both routes. HoD / MD / standard user → 403.
 *
 * Guards (service layer, in order): not found (404) → convertible source type
 *   (400/261 — Department **or** Management Unit, AC 1.d) → not archived
 *   (400/260) → approval gate (400/264 — **all years** incl. past, AC 2.b/3.a)
 *   → missing-OP-plan-years acknowledged (400/282, AC 4.a) → requested cluster
 *   exists (404).
 *
 * Config: config.test.json has opYears.earliest=2023, window=4.
 */
describe('Convert Department to Division (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let departmentModel: typeof Department;
  let divisionModel: typeof Division;
  let unitModel: typeof Unit;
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
    unitModel = app.get<typeof Unit>(getModelToken(Unit));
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
    canHasAnOpPlan?: boolean;
    headOfDepartmentOrManagementUnitId?: number;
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

  /** Creates a unit attached to a department; returns its short name. */
  async function createUnit(departmentId: number): Promise<string> {
    const shortName = `UN-${suffix()}`;
    await request(httpServer)
      .post('/v1/unit')
      .send({
        shortName,
        fullName: `Unit ${shortName}`,
        association: Association.Department,
        associationId: departmentId,
      })
      .expect(201);
    return shortName;
  }

  /**
   * AOP-6910: the endpoint now takes a body. `clusterId` is required, so every
   * call passes one; `body` overrides let a test flip the unit choice.
   *
   * No `acknowledgeMissingPlans` default: per AC 4.a.ii the backstop only fires
   * for a department that actually HAS plans with a gap, and these fixtures have
   * none — so nothing needs masking. The tests that create plans pass the flag
   * themselves.
   */
  const convert = (
    departmentId: number,
    body: Partial<ConvertDepartmentToDivisionDto>,
  ) =>
    request(httpServer)
      .post(`/v1/department/${departmentId}/convert-to-division`)
      .send(body);

  const preflight = (departmentId: number) =>
    request(httpServer).get(
      `/v1/department/${departmentId}/convert-to-division/preflight`,
    );

  // ─── Happy path ───────────────────────────────────────────────────────────

  it('Platform Admin converts a standalone department to a division', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    const res = await convert(departmentId, { clusterId });

    expect(res.status).toBe(201);
    expect(res.body.id).toEqual(expect.any(Number));
    expect(res.body.clusterId).toBe(clusterId);

    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(true);
    expect(dept?.convertedToDivisionId).toBe(res.body.id);
  });

  // AOP-6910 AC 4.c.i — the admin-selected cluster wins over the cluster the
  // conversion used to auto-derive from the parent division.
  it('creates the division in the requested cluster, not the parent division cluster', async () => {
    const parentClusterId = await createCluster();
    const requestedClusterId = await createCluster();
    const divisionId = await createDivision(parentClusterId);
    const departmentId = await createDepartment({ divisionId });

    const res = await convert(departmentId, { clusterId: requestedClusterId });

    expect(res.status).toBe(201);
    expect(res.body.clusterId).toBe(requestedClusterId);
    expect(res.body.clusterId).not.toBe(parentClusterId);
  });

  it('rejects a missing clusterId', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    const res = await convert(departmentId, {});

    expect(res.status).toBe(400);
    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(false);
  });

  it('rejects an invalid clusterId', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    // Non-integer → rejected by the global ValidationPipe.
    const malformed = await convert(departmentId, {
      clusterId: 'abc' as unknown as number,
    });
    expect(malformed.status).toBe(400);

    // A numeric string is NOT silently coerced for a JSON body.
    const numericString = await convert(departmentId, {
      clusterId: '1' as unknown as number,
    });
    expect(numericString.status).toBe(400);

    // Guards the coercion trap: with `@Type(() => Number)` on clusterId this
    // became cluster 1 and returned 201, placing the division in the wrong
    // cluster after the source had already been archived.
    const bool = await convert(departmentId, {
      clusterId: true as unknown as number,
    });
    expect(bool.status).toBe(400);

    // Syntactically valid but unknown cluster → resolved inside the transaction.
    const unknown = await convert(departmentId, { clusterId: 99999 });
    expect(unknown.status).toBe(404);

    // None of the attempts archived the source.
    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(false);
  });

  // ─── Archive provenance (AOP-6910 AC 12.d / 12.g) ─────────────────────────

  it('records the archiving user on the archived department', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    const res = await convert(departmentId, { clusterId });
    expect(res.status).toBe(201);

    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(true);
    // PLATFORM_ADMIN_USER is the active identity for this suite.
    expect(dept?.archivedById).toBe(PLATFORM_ADMIN_USER.id);
    expect(dept?.archivedAt).toBeInstanceOf(Date);
  });

  it('freezes the personnel role snapshot on the archived department', async () => {
    const clusterId = await createCluster();
    // A real HoD assignment, so there is something to freeze.
    const departmentId = await createDepartment({
      clusterId,
      headOfDepartmentOrManagementUnitId: HEAD_OF_DEPARTMENT_USER.id,
    });

    const res = await convert(departmentId, { clusterId });
    expect(res.status).toBe(201);

    const dept = await departmentModel.findByPk(departmentId);
    // The department-side role is frozen even though the live assignment was
    // remapped to MANAGING_DIRECTOR on the successor division.
    expect(dept?.archivedRoleSnapshot).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: HEAD_OF_DEPARTMENT_USER.id,
          role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          fullName: `${HEAD_OF_DEPARTMENT_USER.firstName} ${HEAD_OF_DEPARTMENT_USER.lastName}`,
        }),
      ]),
    );
  });

  // ─── Upgrade preflight + missing-plans backstop (AOP-6910 AC 4.a) ─────────

  it('preflight skips the check for a contributing department', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({
      clusterId,
      canHasAnOpPlan: false,
    });

    const res = await preflight(departmentId);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ hasOwnOpPlan: false, missingYears: [] });
  });

  it('preflight lists missing OP-plan years', async () => {
    const clusterId = await createCluster();
    // Owns one plan in OP_YEAR, so 2024..current are all gaps.
    const departmentId = await departmentWithPlanGaps(clusterId);

    const res = await preflight(departmentId);

    expect(res.status).toBe(200);
    expect(res.body.hasOwnOpPlan).toBe(true);
    expect(res.body.missingYears).toContain(2024);
    expect(res.body.missingYears).toContain(new Date().getFullYear());
    // Never reports a future year — not even the one it does have a plan for.
    expect(res.body.missingYears).not.toContain(new Date().getFullYear() + 1);
    expect(res.body.missingYears).not.toContain(OP_YEAR);
  });

  // AC 4.a.ii — toggle on but nothing ever planned ⇒ no warning.
  it('preflight reports no plans for a department that never planned', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    const res = await preflight(departmentId);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ hasOwnOpPlan: false, missingYears: [] });
  });

  it('preflight 404s for a department that does not exist', async () => {
    const res = await preflight(99999);

    expect(res.status).toBe(404);
  });

  it('preflight rejects an archived source', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await departmentModel.update(
      { isArchived: true, archivedAt: new Date() },
      { where: { id: departmentId } },
    );

    const res = await preflight(departmentId);

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
    );
  });

  /**
   * A department that HAS plans but with gaps — the only state that warns.
   * The single plan sits in OP_YEAR (>= current year) and is moved to an
   * allowed status so the AC 2.b gate passes and the AC 4.a backstop is what
   * fires; every year from 2024 to the current year is therefore a gap.
   */
  async function departmentWithPlanGaps(clusterId: number): Promise<number> {
    const departmentId = await createDepartment({ clusterId });
    await createOP(departmentId);
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
      },
      { status: EOperationPlanStatus.APPROVED },
    );
    return departmentId;
  }

  it('blocks upgrade with unacknowledged missing years', async () => {
    const clusterId = await createCluster();
    const departmentId = await departmentWithPlanGaps(clusterId);

    const res = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: false,
    });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.MISSING_OP_PLAN_YEARS_NOT_ACKNOWLEDGED
        .error_code,
    );
    // The missing years ride along so the FE can render them without a re-fetch.
    expect(res.body.missingYears).toContain(2024);

    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(false);
  });

  it('allows the upgrade once missing years are acknowledged', async () => {
    const clusterId = await createCluster();
    const departmentId = await departmentWithPlanGaps(clusterId);

    const res = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: true,
    });

    expect(res.status).toBe(201);
  });

  it('skips the backstop for a contributing department without acknowledgement', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({
      clusterId,
      canHasAnOpPlan: false,
    });

    const res = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: false,
    });

    expect(res.status).toBe(201);
  });

  // AC 4.a.ii — the toggle only says the department MAY plan. One that never
  // planned has no history for a gap to exist in, so no acknowledgement needed.
  it('skips the backstop for a department that never planned', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    const res = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: false,
    });

    expect(res.status).toBe(201);
  });

  // ─── Widened convertibility scan (AOP-6910 AC 2.b / 3.a) ──────────────────

  it('blocks the upgrade for an unapproved PAST-year plan', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await createOP(departmentId);
    // Re-date the plan into the past and leave it in DRAFT. Before AC 2.b this
    // did not block; the widened scan must now catch it.
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
      },
      {
        year: new Date().getFullYear() - 1,
        status: EOperationPlanStatus.DRAFT,
      },
    );

    const res = await convert(departmentId, { clusterId });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS
        .error_code,
    );

    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(false);
  });

  it('allows the upgrade when the past-year plan is Approved', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await createOP(departmentId);
    await opModel.updateOne(
      {
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
      },
      {
        year: new Date().getFullYear() - 1,
        status: EOperationPlanStatus.APPROVED,
      },
    );

    // The department now owns a plan, so the AC 4.a backstop applies and the
    // remaining years are gaps — acknowledge so the gate is what is under test.
    const res = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: true,
    });

    expect(res.status).toBe(201);
  });

  // ─── Unit placement (AOP-6910 AC 6) ───────────────────────────────────────

  it('reassigns units to the new division by default', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    const unitShortName = await createUnit(departmentId);

    const res = await convert(departmentId, { clusterId });
    expect(res.status).toBe(201);

    const unit = await unitModel.findOne({
      where: { shortName: unitShortName },
    });
    expect(unit?.divisionId).toBe(res.body.id);
    expect(unit?.departmentId).toBeNull();
  });

  it('keeps units on the department when keepUnitsOnDepartment is true', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    const unitShortName = await createUnit(departmentId);

    const res = await convert(departmentId, {
      clusterId,
      keepUnitsOnDepartment: true,
    });
    expect(res.status).toBe(201);

    const unit = await unitModel.findOne({
      where: { shortName: unitShortName },
    });
    // Still on the (now archived) department, and still active so it can be
    // re-homed later — the conversion never archives a unit.
    expect(unit?.departmentId).toBe(departmentId);
    expect(unit?.divisionId).toBeNull();

    const source = await departmentModel.findByPk(departmentId);
    expect(source?.isArchived).toBe(true);
  });

  // ─── Guards ─────────────────────────────────────────────────────────────

  it('rejects converting an archived department', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await departmentModel.update(
      { isArchived: true, archivedAt: new Date() },
      { where: { id: departmentId } },
    );

    const res = await convert(departmentId, { clusterId });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
    );
  });

  // AOP-6910 AC 1.d — a Management Unit is now a valid upgrade source (it was
  // rejected with 261 before this increment).
  it('converts a Management Unit to a division', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({
      clusterId,
      type: EDepartmentType.MANAGEMENT_UNIT,
    });

    const res = await convert(departmentId, { clusterId });

    expect(res.status).toBe(201);
    expect(res.body.clusterId).toBe(clusterId);

    const source = await departmentModel.findByPk(departmentId);
    expect(source?.isArchived).toBe(true);
    expect(source?.convertedToDivisionId).toBe(res.body.id);
  });

  it('rejects conversion when a current-year plan is unapproved', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });
    await createOP(departmentId); // DRAFT for OP_YEAR (current/future)

    const res = await convert(departmentId, { clusterId });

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

    const res = await convert(departmentId, { clusterId });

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

    const res = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: true,
    });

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

    const res = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: true,
    });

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
      const res = await convert(departmentId, { clusterId });
      expect(res.status).toBe(403);
    }

    // The department is untouched by any of the forbidden attempts.
    const dept = await departmentModel.findByPk(departmentId);
    expect(dept?.isArchived).toBe(false);
  });

  it('forbids HoD, MD and standard users from reading the preflight', async () => {
    const clusterId = await createCluster();
    const departmentId = await createDepartment({ clusterId });

    for (const user of [
      HEAD_OF_DEPARTMENT_USER,
      MANAGING_DIRECTOR_USER,
      STANDARD_USER_FIXTURE,
    ]) {
      activeTestUser.value = user;
      const res = await preflight(departmentId);
      expect(res.status).toBe(403);
    }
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

    const conv = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: true,
    });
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

    const conv = await convert(departmentId, {
      clusterId,
      acknowledgeMissingPlans: true,
    });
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
