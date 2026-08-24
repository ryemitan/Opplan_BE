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
import { ERole } from '../../src/modules/user-role/enums/role.enum';
import { EDepartmentType } from '../../src/common/enums/department';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/entity-conversion.error.vocabulary';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '../../src/common/error-vocabularies/operation-plan.error.vocabulary';
import { Department } from '../../src/common/database/models/department.model';
import { Division } from '../../src/common/database/models/division.model';
import { Unit } from '../../src/common/database/models/unit.model';
import { Association } from '../../src/modules/unit/enums/association.enum';
import { OperationPlan } from '../../src/common/database/schemas/operation-plan.schema';
import { WorkEntity } from '../../src/common/database/models/work-entity.model';
import { ObjectiveToDivision } from '../../src/common/database/models/objectives-to-divisions.model';
import { ObjectiveToDepartment } from '../../src/common/database/models/objectives-to-departments.model';
import { WorkProgramToDivision } from '../../src/common/database/models/work-programs-to-divisions.model';
import { WorkProgramToDepartment } from '../../src/common/database/models/work-programs-to-departments.model';
import { WorkProgram } from '../../src/common/database/models/work-program.model';
import { EAssessmentLevelIdObjective } from '../../src/common/enums/assessment-level.enum';

/**
 * End-to-end tests for the Division → Department demotion endpoint
 * (AOP-4875 P5, new AC in AOP-7082).
 *
 * Routes (prefixed with /v1 due to URI versioning):
 *   GET  /v1/division/:id/convert-to-department/preflight
 *     -> { hasOwnOpPlan, missingYears } (AC 4.a)
 *   POST /v1/division/:id/convert-to-department
 *     body: { targetType, clusterId, divisionId?, keepUnitsOnDivision?,
 *             acknowledgeMissingPlans? }
 *
 * `targetType` (Department | Management Unit) and `clusterId` are REQUIRED;
 * `divisionId` is an OPTIONAL parent division. AOP-7082 replaced P5's
 * `clusterId` XOR `divisionId` rule, so a body carrying **both** is now the
 * valid "reports to a Division" payload rather than a 400 — see the
 * "accepts cluster plus optional parent division" case below.
 *
 * Permission model (CASL layer):
 *   CONVERT on DivisionPermissionEntity → PLATFORM_ADMINISTRATOR only, on BOTH
 *   routes — the preflight reveals the Division's OP-plan coverage.
 *   HoD / MD / standard user → 403.
 *
 * Guards (service layer, in order): self-placement (400/266) → not found (404)
 *   → not archived (400/260) → no active child departments (400/265) →
 *   approval gate across ALL years incl. past (400/264, AC 2.b) →
 *   missing-plan-years acknowledged (400/282, AC 4.a) → target cluster exists
 *   (404) → target parent division active and in that cluster (400/266).
 *
 * Config: config.test.json has opYears.earliest=2023, window=4.
 */
describe('Convert Division to Department (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let departmentModel: typeof Department;
  let divisionModel: typeof Division;
  let unitModel: typeof Unit;
  let workEntityModel: typeof WorkEntity;
  let objectiveToDivisionModel: typeof ObjectiveToDivision;
  let objectiveToDepartmentModel: typeof ObjectiveToDepartment;
  let workProgramToDivisionModel: typeof WorkProgramToDivision;
  let workProgramToDepartmentModel: typeof WorkProgramToDepartment;
  let workProgramModel: typeof WorkProgram;
  let opModel: Model<OperationPlan>;

  const OP_YEAR = Math.max(new Date().getFullYear(), 2027);
  const CURRENT_YEAR = new Date().getFullYear();
  /**
   * A year strictly before the current one and at or after the pinned 2024
   * preflight floor — the window the all-years gate (AC 2.b) newly covers.
   * Derived, never hardcoded, so it cannot fall out of the OP year window.
   */
  const PAST_YEAR = CURRENT_YEAR - 1;

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
    departmentModel = app.get<typeof Department>(getModelToken(Department));
    divisionModel = app.get<typeof Division>(getModelToken(Division));
    unitModel = app.get<typeof Unit>(getModelToken(Unit));
    workEntityModel = app.get<typeof WorkEntity>(getModelToken(WorkEntity));
    objectiveToDivisionModel = app.get<typeof ObjectiveToDivision>(
      getModelToken(ObjectiveToDivision),
    );
    objectiveToDepartmentModel = app.get<typeof ObjectiveToDepartment>(
      getModelToken(ObjectiveToDepartment),
    );
    workProgramToDivisionModel = app.get<typeof WorkProgramToDivision>(
      getModelToken(WorkProgramToDivision),
    );
    workProgramToDepartmentModel = app.get<typeof WorkProgramToDepartment>(
      getModelToken(WorkProgramToDepartment),
    );
    workProgramModel = app.get<typeof WorkProgram>(getModelToken(WorkProgram));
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

  async function createUnit(divisionId: number): Promise<string> {
    const shortName = `UN-${suffix()}`;
    await request(httpServer)
      .post('/v1/unit')
      .send({
        shortName,
        fullName: `Unit ${shortName}`,
        association: Association.Division,
        associationId: divisionId,
      })
      .expect(201);
    return shortName;
  }

  async function createCluster(): Promise<number> {
    const s = suffix();
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: `CL-${s}`, fullName: `Cluster ${s}` });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDivision(
    clusterId: number,
    overrides: {
      managingDirectorId?: number;
      // Work programmes must be assigned at CREATE, not via PUT: the update path
      // nests its `$set('workPrograms', …)` inside a scalar-change guard, so a
      // programme-only payload is a silent no-op (see the AC 9.a case below).
      workProgramIds?: number[];
    } = {},
  ): Promise<number> {
    const s = suffix();
    const res = await request(httpServer)
      .post('/v1/division')
      .send({
        shortName: `DIV-${s}`,
        fullName: `Division ${s}`,
        clusterId,
        ...overrides,
      });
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

  const preflight = (divisionId: number) =>
    request(httpServer).get(
      `/v1/division/${divisionId}/convert-to-department/preflight`,
    );

  /**
   * AOP-7082: `targetType` and `clusterId` are required on every demotion, so
   * the valid-body shape is factored out. Tests that probe *missing* required
   * fields call `demote` with a raw literal instead.
   *
   * `acknowledgeMissingPlans` is defaulted on for the same reason the `promote`
   * helper below does it: this suite's source divisions own plans only for
   * OP_YEAR, leaving 2024..current as gaps that the AC 4.a backstop would
   * otherwise reject with a 282. The backstop itself is covered by the two
   * dedicated cases in the "Missing OP plan years" block, which pass a raw body.
   */
  const demoteBody = (
    clusterId: number,
    extra: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    targetType: EDepartmentType.DEPARTMENT,
    clusterId,
    acknowledgeMissingPlans: true,
    ...extra,
  });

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

    const standalone = await demote(standaloneSource, demoteBody(clusterId));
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

    const reporting = await demote(
      reportingSource,
      demoteBody(clusterId, { divisionId: targetParent }),
    );
    expect(reporting.status).toBe(201);
    expect(reporting.body.divisionId).toBe(targetParent);
    // `clusterId` is required since AOP-7082, so a reporting successor carries
    // both its cluster and its parent division.
    expect(reporting.body.clusterId).toBe(clusterId);

    const archivedReporting = await divisionModel.findByPk(reportingSource);
    expect(archivedReporting?.isArchived).toBe(true);
  });

  // ─── Placement validation ─────────────────────────────────────────────────

  // AOP-7082 AC 4.b.2 — this was a 400 under P5's XOR rule. The inversion is
  // deliberate: cluster is now required and division is an optional parent.
  it('accepts cluster plus optional parent division', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const other = await createDivision(clusterId);

    const res = await demote(
      divisionId,
      demoteBody(clusterId, { divisionId: other }),
    );

    expect(res.status).toBe(201);
    expect(res.body.clusterId).toBe(clusterId);
    expect(res.body.divisionId).toBe(other);
  });

  it('rejects a parent division outside the selected cluster', async () => {
    const clusterId = await createCluster();
    const otherClusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const foreignParent = await createDivision(otherClusterId);

    const res = await demote(
      divisionId,
      demoteBody(clusterId, { divisionId: foreignParent }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT.error_code,
    );
  });

  it('demotes a division to a Management Unit successor', async () => {
    const clusterId = await createCluster();
    const source = await createDivision(clusterId);

    const res = await demote(source, {
      targetType: EDepartmentType.MANAGEMENT_UNIT,
      clusterId,
    });

    expect(res.status).toBe(201);
    expect(res.body.type).toBe(EDepartmentType.MANAGEMENT_UNIT);

    const archived = await divisionModel.findByPk(source);
    expect(archived?.isArchived).toBe(true);
    expect(archived?.convertedToDepartmentId).toBe(res.body.id);
  });

  it('rejects a body without targetType', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    // Raw literal on purpose — `demoteBody` injects targetType, which is the
    // very field this case must omit.
    const res = await demote(divisionId, { clusterId });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message ?? res.body)).toContain(
      'targetType',
    );
  });

  it('rejects a body without clusterId', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    const res = await demote(divisionId, {
      targetType: EDepartmentType.DEPARTMENT,
    });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message ?? res.body)).toContain('clusterId');
  });

  it('rejects an empty body (both required fields missing)', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    const res = await demote(divisionId, {});

    expect(res.status).toBe(400);
    // AOP-7082: the envelope now names the two REQUIRED fields. `divisionId` is
    // optional, so it is absent from the errors — that is the contract change.
    const messages = JSON.stringify(res.body.message ?? res.body);
    expect(messages).toContain('targetType');
    expect(messages).toContain('clusterId');
  });

  it('rejects placing the department under the division being converted', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    const res = await demote(divisionId, demoteBody(clusterId, { divisionId }));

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

    const res = await demote(
      divisionId,
      demoteBody(clusterId, { divisionId: archivedTarget }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT.error_code,
    );
  });

  // ─── Approval gate: all years (AOP-7082 AC 2.b / 3.b) ─────────────────────

  it('rejects demotion when a past-year division plan is unapproved', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await createOP(
      EOperationPlanEntityType.DIVISION,
      EUserAssignment.DIVISION,
      divisionId,
    );
    // Re-date the plan into the past. Before AOP-7082 the gate scanned only
    // current/future years, so this demotion succeeded — the 400 is the AC 2.b
    // widening.
    await opModel.updateOne(
      { entityType: EOperationPlanEntityType.DIVISION, entityId: divisionId },
      { year: PAST_YEAR, status: EOperationPlanStatus.DRAFT },
    );

    const res = await demote(divisionId, demoteBody(clusterId));

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS
        .error_code,
    );
    const division = await divisionModel.findByPk(divisionId);
    expect(division?.isArchived).toBe(false);
  });

  it('rejects demotion when an approved plan was reopened', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const documentId = await createOP(
      EOperationPlanEntityType.DIVISION,
      EUserAssignment.DIVISION,
      divisionId,
    );
    await opModel.updateOne(
      { _id: documentId },
      { status: EOperationPlanStatus.APPROVED },
    );

    // AC 3.b.i — drive the REAL reopen transition rather than writing DRAFT
    // directly. Writing the status would make this a duplicate of the plain
    // unapproved-plan case; going through the endpoint proves the gate reads the
    // plan's live status after a reopen, so an approved plan that was reopened no
    // longer counts as approved for conversion purposes.
    const reopened = await request(httpServer).post(
      `/v1/operational-plan-review/reopen/${documentId}`,
    );
    expect(reopened.status).toBe(201);
    // Fail loudly here if reopen ever stops writing the status, instead of
    // surfacing as a confusing 201 from the demotion below.
    expect((await opModel.findById(documentId).lean())?.status).toBe(
      EOperationPlanStatus.DRAFT,
    );

    const res = await demote(divisionId, demoteBody(clusterId));

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS
        .error_code,
    );
    const division = await divisionModel.findByPk(divisionId);
    expect(division?.isArchived).toBe(false);
  });

  // ─── Missing OP plan years (AOP-7082 AC 4.a) ──────────────────────────────

  it('requires acknowledgement when OP plan years are missing', async () => {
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

    // Raw body — no acknowledgement, which is the point of this case.
    const res = await demote(divisionId, {
      targetType: EDepartmentType.DEPARTMENT,
      clusterId,
    });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.MISSING_OP_PLAN_YEARS_NOT_ACKNOWLEDGED
        .error_code,
    );
    // The years ride along so the FE renders the warning without a second call.
    expect(res.body.missingYears).toEqual(expect.arrayContaining([PAST_YEAR]));
    const division = await divisionModel.findByPk(divisionId);
    expect(division?.isArchived).toBe(false);
  });

  it('proceeds once missing OP plan years are acknowledged', async () => {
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

    const res = await demote(
      divisionId,
      demoteBody(clusterId, { acknowledgeMissingPlans: true }),
    );

    expect(res.status).toBe(201);
  });

  // ─── Preflight (AOP-7082 AC 4.a) ──────────────────────────────────────────

  it('reports missing OP plan years for a division that owns plans', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await createOP(
      EOperationPlanEntityType.DIVISION,
      EUserAssignment.DIVISION,
      divisionId,
    );
    await opModel.updateOne(
      { entityType: EOperationPlanEntityType.DIVISION, entityId: divisionId },
      { year: PAST_YEAR },
    );

    const res = await preflight(divisionId);

    expect(res.status).toBe(200);
    expect(res.body.hasOwnOpPlan).toBe(true);
    // Owns PAST_YEAR only, so the current year is a gap and PAST_YEAR is not.
    expect(res.body.missingYears).toEqual(
      expect.arrayContaining([CURRENT_YEAR]),
    );
    expect(res.body.missingYears).not.toContain(PAST_YEAR);
  });

  it('reports no own plan for a division with no plans', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    const res = await preflight(divisionId);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ hasOwnOpPlan: false, missingYears: [] });
  });

  it('preflight rejects unknown and archived divisions', async () => {
    const unknown = await preflight(999999);
    expect(unknown.status).toBe(404);

    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await divisionModel.update(
      { isArchived: true, archivedAt: new Date() },
      { where: { id: divisionId } },
    );

    const archived = await preflight(divisionId);
    expect(archived.status).toBe(400);
    expect(archived.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
    );
  });

  it('forbids HoD, MD and standard users from reading the downgrade preflight', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    for (const user of [
      HEAD_OF_DEPARTMENT_USER,
      MANAGING_DIRECTOR_USER,
      STANDARD_USER_FIXTURE,
    ]) {
      activeTestUser.value = user;
      const res = await preflight(divisionId);
      expect(res.status).toBe(403);
    }
  });

  // ─── Archive provenance (AOP-7082 AC 12.d / 12.g) ─────────────────────────

  it('records the archiving user on the archived division', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    const res = await demote(divisionId, demoteBody(clusterId));
    expect(res.status).toBe(201);

    const division = await divisionModel.findByPk(divisionId);
    expect(division?.isArchived).toBe(true);
    // PLATFORM_ADMIN_USER is the active identity for this suite.
    expect(division?.archivedById).toBe(PLATFORM_ADMIN_USER.id);
    expect(division?.archivedAt).toBeInstanceOf(Date);
  });

  it('freezes the personnel role snapshot on the archived division', async () => {
    const clusterId = await createCluster();
    // A real Managing Director assignment, so there is something to freeze.
    const divisionId = await createDivision(clusterId, {
      managingDirectorId: MANAGING_DIRECTOR_USER.id,
    });

    const res = await demote(divisionId, demoteBody(clusterId));
    expect(res.status).toBe(201);

    const division = await divisionModel.findByPk(divisionId);
    // The division-side role is frozen even though the live assignment was
    // remapped to HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT on the successor.
    expect(division?.archivedRoleSnapshot).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: MANAGING_DIRECTOR_USER.id,
          role: ERole.MANAGING_DIRECTOR,
          fullName: `${MANAGING_DIRECTOR_USER.firstName} ${MANAGING_DIRECTOR_USER.lastName}`,
        }),
      ]),
    );
  });

  it('leaves the role snapshot null when the division had no assignments', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    const res = await demote(divisionId, demoteBody(clusterId));
    expect(res.status).toBe(201);

    const division = await divisionModel.findByPk(divisionId);
    // null, not [] — keeps "nothing captured" distinguishable from "captured an
    // empty set" for rows archived before the migration.
    expect(division?.archivedRoleSnapshot).toBeNull();
  });

  // ─── Unit placement (AOP-7082 AC 6) ───────────────────────────────────────

  it('reassigns units to the successor department by default', async () => {
    const clusterId = await createCluster();
    const source = await createDivision(clusterId);
    const unitShortName = await createUnit(source);

    const res = await demote(source, demoteBody(clusterId));
    expect(res.status).toBe(201);

    const unit = await unitModel.findOne({
      where: { shortName: unitShortName },
    });
    expect(unit?.departmentId).toBe(res.body.id);
    expect(unit?.divisionId).toBeNull();
  });

  it('keeps units on the division when keepUnitsOnDivision is true', async () => {
    const clusterId = await createCluster();
    const source = await createDivision(clusterId);
    const unitShortName = await createUnit(source);

    const res = await demote(
      source,
      demoteBody(clusterId, { keepUnitsOnDivision: true }),
    );
    expect(res.status).toBe(201);

    const unit = await unitModel.findOne({
      where: { shortName: unitShortName },
    });
    // No unit data is lost (AC 6.a) and the row stays on the now-archived
    // division. "Remains active" (AC 6.a.i) is structural rather than asserted:
    // `unit` has no isArchived column, so the conversion has no way to
    // deactivate one — the guarantee is that the row survives untouched.
    expect(unit).not.toBeNull();
    expect(unit?.divisionId).toBe(source);
    expect(unit?.departmentId).toBeNull();

    const archived = await divisionModel.findByPk(source);
    expect(archived?.isArchived).toBe(true);
  });

  // ─── Guards ─────────────────────────────────────────────────────────────

  it('rejects demoting an archived division', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await divisionModel.update(
      { isArchived: true, archivedAt: new Date() },
      { where: { id: divisionId } },
    );

    const res = await demote(divisionId, demoteBody(clusterId));

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(
      ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
    );
  });

  it('blocks demotion while the division has child departments', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    await createDepartment({ divisionId });

    const res = await demote(divisionId, demoteBody(clusterId));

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

    const res = await demote(divisionId, demoteBody(clusterId));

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

    const res = await demote(divisionId, demoteBody(clusterId));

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
      const res = await demote(divisionId, demoteBody(clusterId));
      expect(res.status).toBe(403);
    }

    const division = await divisionModel.findByPk(divisionId);
    expect(division?.isArchived).toBe(false);
  });

  // Round-trip: department → division → department

  // ─── Regression sweep: AC that need no new code (AOP-7082 Phase 5) ─────────
  //
  // These pin behaviour the shipped flow already satisfies, so a later refactor
  // of the demotion transaction cannot silently break an accepted AC.

  /**
   * AC 7 + AC 8 — the demotion moves *ownership* and nothing else: objective
   * junction rows re-point at the successor with their tier ids untouched, work
   * entities swap `responsibleDivisionId` for `responsibleDepartmentId`, and the
   * OP document in Mongo is not written at all (it stays attached to the now
   * archived division as history).
   */
  it('preserves objectives and remaps work entities without touching plan content', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);

    // A Tier-2 objective owned by the division, parented to a Tier-1 objective.
    const tier1 = await request(httpServer)
      .post('/v1/objective')
      .send({
        tierId: EAssessmentLevelIdObjective.TIER_1,
        name: `Cluster objective ${suffix()}`,
      });
    expect(tier1.status).toBe(201);
    const tier2 = await request(httpServer)
      .post('/v1/objective')
      .send({
        tierId: EAssessmentLevelIdObjective.TIER_2,
        name: `Division objective ${suffix()}`,
        divisionId,
        parentIds: [tier1.body.id],
      });
    expect(tier2.status).toBe(201);
    const objectiveId = tier2.body.id as number;

    // A work entity owned by the division. Inserted directly: work entities are
    // only ever produced by an OP publish walk, which this case does not need —
    // the AC under test is the conversion's remap, not the publish flow.
    // `work_entity_type` is seeded reference data (PRESERVED_TABLES).
    // `typeId: 3` (PROJECT) is required, not incidental: the
    // `work_entity_responsible_xor_chk` CHECK only permits a responsible
    // division/department on types 3 (PROJECT) and 4 (KEY-ACTIVITY) — an
    // INITIATIVE or PROGRAMME must have BOTH columns NULL, so it could never
    // carry the ownership this AC is about. Type 3 also sits outside the
    // `work_entity_name_unique` partial index (types 1–2 only).
    //
    // `path` is a Postgres `ltree`: labels are [A-Za-z0-9_] only (no hyphens) and
    // the only structural rule enforced in the DB is `nlevel(path) >= 1`, so a
    // single synthetic label is legal. Production would nest a PROJECT under its
    // initiative/programme ancestry, which this case does not need — nothing in
    // the conversion reads `path`.
    const workEntity = await workEntityModel.create({
      typeId: 3,
      path: `we_${suffix()}`,
      name: `Work entity ${suffix()}`,
      responsibleDivisionId: divisionId,
      responsibleDepartmentId: null,
    });

    const opId = await createOP(
      EOperationPlanEntityType.DIVISION,
      EUserAssignment.DIVISION,
      divisionId,
    );
    await opModel.updateOne(
      { entityType: EOperationPlanEntityType.DIVISION, entityId: divisionId },
      { status: EOperationPlanStatus.APPROVED },
    );
    const planBefore = await opModel.findById(opId).lean();

    const res = await demote(divisionId, demoteBody(clusterId));
    expect(res.status).toBe(201);
    const departmentId = res.body.id as number;

    // AC 7 — the junction row moved; the objective itself (tier included) did not.
    expect(
      await objectiveToDivisionModel.count({ where: { divisionId } }),
    ).toBe(0);
    expect(
      await objectiveToDepartmentModel.count({
        where: { objectiveId, departmentId },
      }),
    ).toBe(1);
    const objective = await request(httpServer)
      .get(`/v1/objective/${objectiveId}`)
      .expect(200);
    // `findOne` joins AssessmentLevel as `tier`; there is no flat tierId here.
    expect(objective.body.tier.id).toBe(EAssessmentLevelIdObjective.TIER_2);

    // AC 8 — the work entity is now the department's responsibility.
    const remapped = await workEntityModel.findByPk(workEntity.id);
    expect(remapped?.responsibleDepartmentId).toBe(departmentId);
    expect(remapped?.responsibleDivisionId).toBeNull();

    // AC 8 — the plan document is untouched, still owned by the archived
    // division. The conversion writes only Postgres.
    const planAfter = await opModel.findById(opId).lean();
    expect(planAfter?.entityType).toBe(EOperationPlanEntityType.DIVISION);
    expect(planAfter?.entityId).toBe(divisionId);
    expect(planAfter?.status).toBe(EOperationPlanStatus.APPROVED);
    expect(planAfter?.title).toBe(planBefore?.title);
    expect(JSON.stringify(planAfter?.sections)).toBe(
      JSON.stringify(planBefore?.sections),
    );
    expect(String(planAfter?.updatedAt)).toBe(String(planBefore?.updatedAt));
  });

  /**
   * AC 9.a — a work programme assigned to the division for the current OP year
   * follows it down to the successor, so the successor can keep planning against
   * the same programme. AC 9.b (re-assignment afterwards) is plain CRUD on the
   * successor and needs no conversion-specific code.
   */
  it('carries the work programme assignment to the successor', async () => {
    const clusterId = await createCluster();

    // The 12 work programmes are seeded reference data (PRESERVED_TABLES). Their
    // ids are read rather than hardcoded — the seed is auto-increment, so a
    // future migration reordering it must not break this test.
    const programmes = await workProgramModel.findAll({
      attributes: ['id'],
      order: [['id', 'ASC']],
      limit: 2,
    });
    const workProgramIds = programmes.map((wp) => wp.id);
    expect(workProgramIds).toHaveLength(2);

    // Assigned through the real POST /v1/division route. NOT via PUT: the update
    // path only writes work programmes when a scalar field also changes, so a
    // programme-only PUT returns 200 and writes nothing.
    const divisionId = await createDivision(clusterId, { workProgramIds });
    expect(
      await workProgramToDivisionModel.count({ where: { divisionId } }),
    ).toBe(2);

    const res = await demote(divisionId, demoteBody(clusterId));
    expect(res.status).toBe(201);
    const departmentId = res.body.id as number;

    expect(
      await workProgramToDivisionModel.count({ where: { divisionId } }),
    ).toBe(0);
    const carried = await workProgramToDepartmentModel.findAll({
      where: { departmentId },
    });
    expect(carried.map((row) => row.workProgramId).sort()).toEqual(
      [...workProgramIds].sort(),
    );

    // Visible on the successor's own detail response, not just in the junction.
    const successor = await request(httpServer)
      .get(`/v1/department/${departmentId}`)
      .expect(200);
    expect(
      (successor.body.workPrograms as { id: number }[])
        .map((wp) => wp.id)
        .sort(),
    ).toEqual([...workProgramIds].sort());
  });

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
    const demoted = await demote(intermediateDivisionId, demoteBody(clusterId));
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

    // AC 10.b — one plan per year holds across the WHOLE chain, not per row: the
    // final successor cannot create its own OP_YEAR plan while the original
    // department's plan for that year exists two hops back.
    const duplicate = await request(httpServer)
      .post('/v1/operation-plan')
      .send({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: finalDeptId,
        year: OP_YEAR,
      });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.error_code).toBe(
      OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS.error_code,
    );
  });
});
