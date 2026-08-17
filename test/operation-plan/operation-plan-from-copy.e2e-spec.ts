import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import { OperationPlan } from '../../src/common/database/schemas/operation-plan.schema';
import {
  PLATFORM_ADMIN_USER,
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import {
  budgetItem,
  keyProcessesItem,
  manpowerItem,
  opPlanElementsItem,
  publishTemplate,
  workProgrammesItem,
} from '../fixtures/op-template.helper';
import {
  EOperationPlanEntityType,
  ESectionContentType,
} from '../../src/common/enums/operation-plan.enum';
import { EOperationPlanStatus } from '../../src/modules/operation-plan/enums/operation-plan-status.enum';
import { ETemplateItemType } from '../../src/modules/op-plan-template/enums/template-item-type.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';

/**
 * End-to-end tests for template-aware copy (AOP-6775 / AOP-6779).
 *
 * Routes (all /v1):
 *   POST /v1/operation-plan/copy/:id          – create a new OP by copying data
 *                                                from an existing OP (target
 *                                                structure = target-year template)
 *   POST /v1/op-plan-templates(/:id/publish)  – target template setup (helper)
 *
 * Permission model: `@CheckPermission(CREATE_OP_PLAN, OperationPlanPermissionEntity)`
 * at the guard + a service-layer `checkOPermissions(..., CREATE_OP_PLAN, year)`
 * entity-scope check. A user without the action → 403 at the guard; a user
 * scoped to a different entity than the source → 403 at the service.
 *
 * Contract under test (AC 2–7):
 *   - The new plan's structure + title come from the target-year published
 *     template; the source's data is mapped in (budget by label, tables by
 *     column label, content by position). OP Plan Elements are never copied.
 *   - No published template for the target year → 400 `error_code: 246`.
 *
 * Determinism: the only year that is both PA-publishable (floor 2027) and inside
 * the OP creatable window (`end = currentYear + 1`) is `Math.max(currentYear,
 * 2027)`, used as the TARGET year. The source plan is seeded directly at
 * `SOURCE_YEAR` (a distinct in-window year) because it cannot be created through
 * the API for a year with no publishable template — and copy always reuses the
 * source's entity, so an API-created source would collide with the target year.
 */
describe('Operation Plan from copy (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let operationPlanModel: Model<OperationPlan>;

  const TARGET_YEAR = Math.max(new Date().getFullYear(), 2027);
  const SOURCE_YEAR = TARGET_YEAR - 1;
  const OUT_OF_WINDOW_YEAR = TARGET_YEAR + 3;
  const MISSING_OBJECT_ID = '64a99f2e4f3b2c1a8e7d6f5a';

  const richText = (text: string) => ({ root: { children: [{ text }] } });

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

  /** Persisted section objects (source of truth — the response serializes the Map to `{}`). */
  async function readSections(opId: string): Promise<Record<string, any>[]> {
    const doc: any = await operationPlanModel.findById(opId).lean();
    return Object.values(doc?.sections ?? {});
  }

  // ─── Org-entity helpers ─────────────────────────────────────────────────────

  async function createDepartment(shortName: string): Promise<number> {
    const cluster = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: `CL-${shortName}`, fullName: `Cluster ${shortName}` });
    expect(cluster.status).toBe(201);
    const division = await request(httpServer)
      .post('/v1/division')
      .send({
        shortName: `DIV-${shortName}`,
        fullName: `Division ${shortName}`,
        clusterId: cluster.body.id,
      });
    expect(division.status).toBe(201);
    const department = await request(httpServer)
      .post('/v1/department')
      .send({
        shortName: `DEP-${shortName}`,
        fullName: `Department ${shortName}`,
        divisionId: division.body.id,
      });
    expect(department.status).toBe(201);
    return department.body.id as number;
  }

  function asDeptUser(departmentId: number) {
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

  async function createSubsidiary(shortName: string): Promise<number> {
    const cluster = await request(httpServer)
      .post('/v1/cluster')
      .send({
        shortName: `CLS-${shortName}`,
        fullName: `Cluster ${shortName}`,
      });
    expect(cluster.status).toBe(201);
    const subsidiary = await request(httpServer)
      .post('/v1/subsidiary')
      .send({
        shortName: `SUB-${shortName}`,
        fullName: `Subsidiary ${shortName}`,
        clusterId: cluster.body.id,
        canHasAnOpPlan: true,
      });
    expect(subsidiary.status).toBe(201);
    return subsidiary.body.id as number;
  }

  function asSubsidiaryUser(subsidiaryId: number) {
    activeTestUser.value = {
      ...PLATFORM_ADMIN_USER,
      roles: [
        {
          role: 'platform_administrator',
          roleAssignments: [
            {
              entityType: EUserAssignment.SUBSIDIARY,
              entityId: subsidiaryId,
              isMainAssignment: true,
            },
          ],
        },
      ],
    } as unknown as typeof activeTestUser.value;
  }

  /**
   * A target template split so only the Work-Programmes section is
   * subsidiary-visible (mirrors AOP-6736); the core section is filtered out for
   * a Subsidiary OP, matching `operation-plan-from-template.e2e-spec.ts`.
   */
  const subsidiaryTargetSections = () => [
    {
      uid: 'sec-wp',
      titleFormat: [{ kind: 'text', value: 'Work Programmes' }],
      order: 1,
      items: [workProgrammesItem(1)],
    },
    {
      uid: 'sec-core',
      titleFormat: [{ kind: 'text', value: 'Plan' }],
      order: 2,
      items: [
        opPlanElementsItem(1),
        budgetItem(2),
        keyProcessesItem(3),
        manpowerItem(4),
      ],
    },
  ];

  /** Seeds a legacy subsidiary source OP (Work-Programmes-only structure). */
  async function seedLegacySubsidiarySource(entityId: number): Promise<string> {
    const emptyTable = { columns: [], data: [] };
    const doc = await operationPlanModel.create({
      title: 'Legacy Subsidiary Plan',
      entityType: EOperationPlanEntityType.SUBSIDIARY,
      entityId,
      year: SOURCE_YEAR,
      status: EOperationPlanStatus.CLEARED,
      createdByUser: 1,
      templateId: null,
      legacyOpPlan: true,
      sections: {
        section2: {
          title: 'Work Programmes',
          workPrograms: [
            {
              id: 1,
              name: 'Legacy Programme',
              strategicTableTitle: 'Strategic Initiatives and Activities',
              strategicTable: emptyTable,
              newProductsTable: emptyTable,
            },
          ],
        },
      },
    });
    return doc._id.toString();
  }

  /**
   * The target template: a narrative section (one free subsection + one with
   * predefined text) followed by a section carrying all five mandatory elements.
   * Budget/Key-Processes labels are chosen to overlap the seeded source so the
   * label-matched copy has something to move.
   */
  const targetTemplateSections = () => [
    {
      uid: 'sec-narrative',
      titleFormat: [{ kind: 'text', value: 'Overview' }],
      order: 1,
      items: [
        {
          uid: 'sub-free',
          type: ETemplateItemType.SUBSECTION,
          order: 1,
          required: false,
          visibleForSubsidiary: false,
          predefinedText: [],
        },
        {
          uid: 'sub-pinned',
          type: ETemplateItemType.SUBSECTION,
          order: 2,
          required: false,
          visibleForSubsidiary: false,
          predefinedText: [{ kind: 'text', value: 'Predefined Heading' }],
        },
      ],
    },
    {
      uid: 'sec-core',
      titleFormat: [{ kind: 'text', value: 'Plan' }],
      order: 2,
      items: [
        opPlanElementsItem(1),
        budgetItem(2),
        keyProcessesItem(3),
        manpowerItem(4),
        workProgrammesItem(5),
      ],
    },
  ];

  /**
   * Seeds a legacy source OP (`templateId: null`, legacy `section*` keys) with
   * data in the shapes the copy maps: two subsections, a key-processes table, an
   * OP-plan-elements section, and a budget with entered values.
   */
  async function seedLegacySource(
    entityId: number,
    year = SOURCE_YEAR,
  ): Promise<string> {
    const doc = await operationPlanModel.create({
      title: 'Original Legacy Title',
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId,
      year,
      status: EOperationPlanStatus.CLEARED,
      createdByUser: 1,
      templateId: null,
      legacyOpPlan: true,
      sections: {
        section1: {
          title: 'Overview',
          content: [
            {
              type: ESectionContentType.SUBSECTION,
              value: { text: 'Copied Heading' },
            },
            {
              type: ESectionContentType.SUBSECTION,
              value: { text: 'Should Not Override' },
            },
          ],
        },
        section3: {
          title: 'Key Processes',
          keyProcessesTable: {
            columns: [{ header: 'Key Processes', accessorKey: 'keyProcesses' }],
            data: [{ keyProcesses: richText('kp source cell') }],
          },
        },
        section4: {
          title: 'Elements',
          entities: [{ id: 1, name: 'Source Initiative' }],
        },
        section7: {
          title: 'Budget',
          budgetData: {
            uid: 'src-b',
            categories: [
              {
                uid: 'r',
                kind: 'revenue',
                label: 'Revenue',
                order: 0,
                fields: [
                  { uid: 'rf', label: 'Interest', order: 0, value: 100 },
                ],
                groups: [],
              },
              {
                uid: 'e',
                kind: 'expenditure',
                label: 'Operating Expenditure',
                order: 1,
                fields: [
                  { uid: 'ef', label: 'Salaries', order: 0, value: 200 },
                ],
                groups: [],
              },
            ],
          },
        },
      },
    });
    return doc._id.toString();
  }

  const findBudget = (sections: Record<string, any>[]) =>
    sections.find((s) => s.budgetData != null)?.budgetData;

  const fieldValue = (budget: any, categoryLabel: string, fieldLabel: string) =>
    budget?.categories
      ?.find((c: any) => c.label === categoryLabel)
      ?.fields?.find((f: any) => f.label === fieldLabel)?.value;

  // ─── Happy path ─────────────────────────────────────────────────────────────

  it('creates a draft plan structured by the target template with mapped source data', async () => {
    const departmentId = await createDepartment('SRC');
    const sourceId = await seedLegacySource(departmentId);
    const templateId = await publishTemplate(
      httpServer,
      targetTemplateSections(),
      TARGET_YEAR,
    );

    asDeptUser(departmentId);
    const res = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe(EOperationPlanStatus.DRAFT);
    expect(res.body.templateId).toBe(templateId);
    // The response must expose the canonical `id` — clients open the new plan
    // with it, and its absence left the copy flow stranded on the list (AOP-6962).
    expect(res.body.id).toBe(String(res.body._id));
    // Title comes from the target template's name format, not the source.
    expect(res.body.title).toBe(`OP Plan ${TARGET_YEAR}`);
    expect(res.body.title).not.toBe('Original Legacy Title');

    // Structure is the target template's (fields only materialization sets).
    const sections = await readSections(res.body._id ?? res.body.id);
    expect(sections.some((s) => s.budgetData != null)).toBe(true);
    expect(sections.some((s) => Array.isArray(s.workPrograms))).toBe(true);
    expect(sections.some((s) => s.keyProcessesTable != null)).toBe(true);

    // Key-processes row data copied and re-keyed onto the target column accessor.
    const kp = sections.find(
      (s) => s.keyProcessesTable != null,
    )?.keyProcessesTable;
    expect(kp.data[0]['kp-c1']).toEqual(richText('kp source cell'));
  });

  it('copies budget values for label-matched fields', async () => {
    const departmentId = await createDepartment('BUD');
    const sourceId = await seedLegacySource(departmentId);
    await publishTemplate(httpServer, targetTemplateSections(), TARGET_YEAR);

    asDeptUser(departmentId);
    const res = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });
    expect(res.status).toBe(201);

    const budget = findBudget(await readSections(res.body._id ?? res.body.id));
    // Matched by label → copied.
    expect(fieldValue(budget, 'Revenue', 'Interest')).toBe(100);
    expect(fieldValue(budget, 'Operating Expenditure', 'Salaries')).toBe(200);
    // Target-only field (no source match) stays empty.
    expect(fieldValue(budget, 'Capital Expenditure', 'Vehicle')).toBeNull();
  });

  it('copies position-matched content and honors predefined text', async () => {
    const departmentId = await createDepartment('CNT');
    const sourceId = await seedLegacySource(departmentId);
    await publishTemplate(httpServer, targetTemplateSections(), TARGET_YEAR);

    asDeptUser(departmentId);
    const res = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });
    expect(res.status).toBe(201);

    const sections = await readSections(res.body._id ?? res.body.id);
    const narrative = sections.find(
      (s) =>
        Array.isArray(s.content) &&
        s.content.some((c: any) => c.type === ESectionContentType.SUBSECTION),
    );
    expect(narrative).toBeDefined();
    // 1st (predefined-text-free) target subsection took the source value…
    expect(narrative!.content[0].value).toEqual({ text: 'Copied Heading' });
    // …the 2nd target subsection keeps its predefined text (source ignored).
    const serialized = JSON.stringify(narrative!.content);
    expect(serialized).toContain('Predefined Heading');
    expect(serialized).not.toContain('Should Not Override');
  });

  it('never copies OP plan elements', async () => {
    const departmentId = await createDepartment('OPE');
    const sourceId = await seedLegacySource(departmentId);
    await publishTemplate(httpServer, targetTemplateSections(), TARGET_YEAR);

    asDeptUser(departmentId);
    const res = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });
    expect(res.status).toBe(201);

    // The source's initiative never transfers — every section's entities is empty.
    const sections = await readSections(res.body._id ?? res.body.id);
    expect(
      sections.every(
        (s) => !Array.isArray(s.entities) || s.entities.length === 0,
      ),
    ).toBe(true);
  });

  it('copies from a legacy plan into a template-based plan', async () => {
    // The whole happy path already runs against a legacy (`templateId: null`)
    // source; this pins the legacy-era → template-era bridge explicitly.
    const departmentId = await createDepartment('LEG');
    const sourceId = await seedLegacySource(departmentId);
    const templateId = await publishTemplate(
      httpServer,
      targetTemplateSections(),
      TARGET_YEAR,
    );

    asDeptUser(departmentId);
    const res = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });

    expect(res.status).toBe(201);
    expect(res.body.templateId).toBe(templateId);
    expect(res.body.legacyOpPlan).toBe(false);
    const budget = findBudget(await readSections(res.body._id ?? res.body.id));
    expect(fieldValue(budget, 'Revenue', 'Interest')).toBe(100);
  });

  it('copies a subsidiary plan into a subsidiary-visible target', async () => {
    const subsidiaryId = await createSubsidiary('SUBSRC');
    const sourceId = await seedLegacySubsidiarySource(subsidiaryId);
    const templateId = await publishTemplate(
      httpServer,
      subsidiaryTargetSections(),
      TARGET_YEAR,
    );

    asSubsidiaryUser(subsidiaryId);
    const res = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe(EOperationPlanStatus.DRAFT);
    expect(res.body.templateId).toBe(templateId);

    // Only the subsidiary-visible Work-Programmes section materializes; the
    // core section is filtered out (AOP-6736), so the copied plan has exactly
    // the one section, carrying work programmes.
    const sections = await readSections(res.body._id ?? res.body.id);
    expect(sections).toHaveLength(1);
    expect(Array.isArray(sections[0].workPrograms)).toBe(true);
    expect(sections.some((s) => s.budgetData != null)).toBe(false);
  });

  // ─── Error envelope ──────────────────────────────────────────────────────────

  it('returns 400 error_code 246 when the target year has no published template', async () => {
    const departmentId = await createDepartment('NOTPL');
    const sourceId = await seedLegacySource(departmentId);
    // No template published for TARGET_YEAR.

    asDeptUser(departmentId);
    const res = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(246);
  });

  it('rejects invalid source, year and duplicate plan', async () => {
    const departmentId = await createDepartment('REJ');
    const sourceId = await seedLegacySource(departmentId);
    asDeptUser(departmentId);

    // Source not found (valid but non-existent id).
    const notFound = await request(httpServer)
      .post(`/v1/operation-plan/copy/${MISSING_OBJECT_ID}`)
      .send({ year: TARGET_YEAR });
    expect(notFound.status).toBe(404);

    // Target year outside the creatable window.
    const badYear = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: OUT_OF_WINDOW_YEAR });
    expect(badYear.status).toBe(400);

    // Duplicate: an OP already exists for this entity in the target year.
    await operationPlanModel.create({
      title: 'Existing Target-Year Plan',
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: TARGET_YEAR,
      status: EOperationPlanStatus.DRAFT,
      createdByUser: 1,
      templateId: null,
      legacyOpPlan: true,
      sections: {},
    });
    const duplicate = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });
    expect(duplicate.status).toBe(400);
  });

  // ─── Permission guard ─────────────────────────────────────────────────────────

  it('permission guard', async () => {
    const departmentId = await createDepartment('PERM');
    const otherDepartmentId = await createDepartment('OTHER');
    const sourceId = await seedLegacySource(departmentId);
    await publishTemplate(httpServer, targetTemplateSections(), TARGET_YEAR);

    // No CREATE_OP_PLAN grant → blocked at the guard.
    activeTestUser.value = STANDARD_USER_FIXTURE;
    const forbidden = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });
    expect(forbidden.status).toBe(403);

    // Has the action but scoped to a different entity than the source → blocked
    // at the service-layer entity-scope check.
    asDeptUser(otherDepartmentId);
    const outOfScope = await request(httpServer)
      .post(`/v1/operation-plan/copy/${sourceId}`)
      .send({ year: TARGET_YEAR });
    expect(outOfScope.status).toBe(403);
  });
});
