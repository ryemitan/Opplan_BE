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
import { PLATFORM_ADMIN_USER } from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { EOperationPlanEntityType } from '../../src/common/enums/operation-plan.enum';
import { ESectionContentType } from '../../src/common/enums/operation-plan.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';
import { buildDefaultTemplateStructure } from '../../src/modules/op-plan-template/utils/default-template-structure.util';
import { EBudgetCategoryKind } from '../../src/common/enums/budget-category-kind.enum';

/**
 * End-to-end tests for the AOP-6534 default template structure.
 *
 * Routes (all /v1):
 *   POST /v1/op-plan-templates(/:id/publish), PUT /v1/op-plan-templates/:id
 *                                              – publish a template whose title
 *                                                format + sections come straight
 *                                                from `buildDefaultTemplateStructure`
 *                                                (the shape the migration DCR seeds)
 *   POST /v1/operation-plan                    – create OP, materializing that
 *                                                template for the year
 *
 * Contract under test (AOP-6534 AC 1/2/4, AOP-6612 create path):
 *   - A Department OP created from the default template reproduces the legacy
 *     structure: the resolved title, the 7 sections in order, the Overview
 *     subsection/description pairs (incl. the ENTITY_TYPE-token "Goal" heading),
 *     the Key Processes / Risks table columns, and the Budget / Work Programmes
 *     elements.
 *   - A Subsidiary OP materializes only the (subsidiary-visible) Work Programmes
 *     section — every other section is filtered out.
 *   - The Budget element carries the **legacy** structure (three categories, four
 *     Operating Expenditure groups, four Capital Expenditure fields), not the
 *     twelve-group default — AOP-1511's Migration section over its AC #5,
 *     see AOP-7081.
 *
 * Determinism: the OP year is `Math.max(currentYear, 2027)` — the only value that
 * is both PA-publishable (publish window floors at 2027) and inside the OP
 * creatable window (`end = currentYear + 1`), matching op-template.helper.
 */
describe('Operation Plan from the default template structure (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let operationPlanModel: Model<OperationPlan>;

  const YEAR = Math.max(new Date().getFullYear(), 2027);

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

  /** Reads the persisted OP document (source of truth for the materialized structure). */
  async function readPlan(opId: string): Promise<{
    title: string;
    legacyOpPlan: boolean;
    sections: Record<string, any>[];
  }> {
    const doc: any = await operationPlanModel.findById(opId).lean();
    return {
      title: doc?.title,
      legacyOpPlan: doc?.legacyOpPlan,
      sections: Object.values(doc?.sections ?? {}),
    };
  }

  /**
   * Pillar names for the blueprint's Work Programmes element — the seeded
   * `work_program` rows this spec's assertions do not depend on (the pillars are
   * replaced below), so a short stand-in list is enough.
   */
  const WORK_PROGRAMME_NAMES = ['Pillar 1', 'Pillar 2', 'Pillar 3', 'Pillar 4'];

  const sortByOrder = (sections: Record<string, any>[]) =>
    [...sections].sort((a, b) => a.order - b.order);

  /**
   * A materialized budget reduced to what the blueprint decides: the categories
   * in order with their kind, their own field labels, and each group's label +
   * field count. Uids and values are freshly minted per plan, so they are left
   * out; group field labels are covered by the counts plus the builder's own
   * spec.
   */
  const budgetShape = (budgetData: any) =>
    (budgetData?.categories ?? []).map((category: any) => ({
      label: category.label,
      kind: category.kind,
      fields: category.fields.map((field: any) => field.label),
      groups: category.groups.map((group: any) => ({
        label: group.label,
        fields: group.fields.length,
      })),
    }));

  /**
   * Publishes a template whose title format + sections are the canonical default
   * structure (what the DCR seeds) — via the same create → bulk-update → publish
   * flow the DCR bypasses, so the API's own validation vets the shape.
   */
  async function publishDefaultTemplate(
    year: number,
    // AOP-6181: the entity that should be assigned to the injected pillar, so a
    // configurable Work Programmes section materializes populated for it. Must
    // be created BEFORE publishing (assignments are frozen at publish, AC 9).
    assignedEntity?: { id: number; entityType: EOperationPlanEntityType },
  ): Promise<string> {
    const structure = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);
    // The blueprint seeds one pillar per organizational work programme, all
    // unassigned (AOP-7079). Replace them with a single pillar assigned to
    // `assignedEntity`, so this spec can pin what a configurable Work Programmes
    // section materializes for the entity it belongs to (AOP-6181 AC 9).
    for (const section of structure.sections) {
      for (const item of section.items as Array<Record<string, unknown>>) {
        if (item.type === 'workProgrammes') {
          item.pillars = [
            {
              uid: 'wp-p1',
              order: 1,
              name: 'Pillar 1',
              assignedEntities: assignedEntity ? [assignedEntity] : [],
              tables: [
                {
                  uid: 'wp-t1',
                  order: 1,
                  required: false,
                  label: [{ kind: 'text', value: 'Strategic Initiatives' }],
                  columns: [{ uid: 'wp-c1', label: 'Initiative' }],
                },
              ],
            },
          ];
        }
      }
    }
    const name = `Default Tpl ${year}-${Date.now()}`;

    const created = await request(httpServer)
      .post('/v1/op-plan-templates')
      .send({ name });
    expect(created.status).toBe(201);
    const id = created.body.id as string;

    const put = await request(httpServer)
      .put(`/v1/op-plan-templates/${id}`)
      .send({
        name,
        opPlanTitleFormat: structure.opPlanTitleFormat,
        sections: structure.sections,
      });
    expect(put.status).toBe(200);

    const published = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year });
    expect(published.status).toBe(200);

    return id;
  }

  // ─── Org-entity helpers ─────────────────────────────────────────────────────

  async function createCluster(): Promise<number> {
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: 'CL-DEF', fullName: 'Default Tpl Cluster' });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDivision(clusterId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/division').send({
      shortName: 'DIV-DEF',
      fullName: 'Default Tpl Division',
      clusterId,
    });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDepartment(divisionId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/department').send({
      shortName: 'DEPT-DEF',
      fullName: 'Default Tpl Department',
      divisionId,
    });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createSubsidiary(clusterId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/subsidiary').send({
      shortName: 'SUB-DEF',
      fullName: 'Default Tpl Subsidiary',
      clusterId,
      canHasAnOpPlan: true,
    });
    expect(res.status).toBe(201);
    return res.body.id as number;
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

  // ─── Tests ──────────────────────────────────────────────────────────────────

  it('creates a Department OP whose structure matches the legacy default', async () => {
    // Create the department first so the injected pillar can be assigned to it
    // (assignments freeze at publish) — then the WP section materializes
    // populated for this department (AC 10.1/10.2).
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment(divisionId);
    await publishDefaultTemplate(YEAR, {
      id: departmentId,
      entityType: EOperationPlanEntityType.DEPARTMENT,
    });
    asDeptUser(departmentId);

    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: YEAR,
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('draft');

    const plan = await readPlan(res.body.id);

    // Created from a published template → flagged non-legacy (AOP-6534).
    expect(plan.legacyOpPlan).toBe(false);

    // Title tokens resolved against the department (fullName / shortName / year).
    expect(plan.title).toBe(
      `Default Tpl Department Department (DEPT-DEF) ${YEAR} Operational Plan`,
    );

    // Seven sections, in the legacy order, with the resolved legacy titles.
    const sections = sortByOrder(plan.sections);
    expect(sections).toHaveLength(7);
    expect(sections.map((s) => s.title)).toEqual([
      'Overview of the DEPT-DEF Department',
      'Work Programmes',
      'DEPT-DEF Collaboration and Synergies across the Bank',
      `DEPT-DEF's Operational Plan for ${YEAR}`,
      `Manpower Resources needed to support DEPT-DEF's ${YEAR} Operational Plan`,
      'Budget',
      'Risks and Mitigants',
    ]);

    // §1 Overview — three subsection/description pairs; the Goal heading resolves
    // from the ENTITY_TYPE token ("Department Goal").
    const overview = sections[0];
    expect(overview.content.map((c: any) => c.type)).toEqual([
      ESectionContentType.SUBSECTION,
      ESectionContentType.DESCRIPTION,
      ESectionContentType.SUBSECTION,
      ESectionContentType.DESCRIPTION,
      ESectionContentType.SUBSECTION,
      ESectionContentType.DESCRIPTION,
    ]);
    expect(JSON.stringify(overview.content[0].value)).toContain(
      'DEPT-DEF Mission',
    );
    expect(JSON.stringify(overview.content[4].value)).toContain(
      'Department Goal',
    );

    // §3 Key Processes columns, §7 Risks columns.
    expect(
      sections[2].keyProcessesTable.columns.map((c: any) => c.header),
    ).toEqual([
      'Key Processes',
      'Outcomes',
      'Deliverables',
      'Primary Customers',
    ]);
    // The Risks table lands on `tables[]` — the legacy single field is no
    // longer written (AOP-6971).
    expect(sections[6].tables[0].columns.map((c: any) => c.header)).toEqual([
      'Risks',
      'Mitigants',
    ]);
    expect(sections[6].tables[0].kind).toBe('risksMitigants');

    // §6 Budget materialized, §2 Work Programmes populated.
    expect(sections[5].budgetData).toBeTruthy();
    expect(Array.isArray(sections[1].workPrograms)).toBe(true);
    expect(sections[1].workPrograms.length).toBeGreaterThan(0);

    // §6 Budget carries the legacy structure, not the twelve-group default
    // (AOP-7081): the migrated years keep their fields per AOP-1511's Migration
    // section, so a plan built from this template must match what every
    // 2024-2026 plan already has. Pinned here because this is the assertion the
    // bug would have failed — the blueprint spec only pins the builder it calls.
    expect(budgetShape(sections[5].budgetData)).toEqual([
      {
        label: 'Revenue',
        kind: EBudgetCategoryKind.REVENUE,
        fields: ['Interest Income', 'Fees Income', 'Other Income'],
        groups: [],
      },
      {
        label: 'Operating Expenditure',
        kind: EBudgetCategoryKind.EXPENDITURE,
        fields: [],
        groups: [
          { label: 'Salaries & Other Personal Expenses', fields: 9 },
          { label: 'Professional Services Fees', fields: 8 },
          { label: 'General', fields: 6 },
          { label: 'Travel & Meetings', fields: 3 },
        ],
      },
      {
        label: 'Capital Expenditure',
        kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
        fields: [
          'Motor Vehicle',
          'IT Infrastructure and Telecommunication',
          'Furniture, Office Equipment & Computers',
          'Software',
        ],
        groups: [],
      },
    ]);

    // Structure only — the plan user enters the amounts.
    const budgetValues = sections[5].budgetData.categories.flatMap(
      (category: any) => [
        ...category.fields,
        ...category.groups.flatMap((group: any) => group.fields),
      ],
    );
    expect(budgetValues.length).toBe(3 + 9 + 8 + 6 + 3 + 4);
    expect(budgetValues.every((field: any) => field.value === null)).toBe(true);
  });

  it('materializes only the Work Programmes section for a Subsidiary', async () => {
    await publishDefaultTemplate(YEAR);

    const clusterId = await createCluster();
    const subsidiaryId = await createSubsidiary(clusterId);
    asSubsidiaryUser(subsidiaryId);

    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.SUBSIDIARY,
      entityId: subsidiaryId,
      year: YEAR,
    });
    expect(res.status).toBe(201);

    const plan = await readPlan(res.body.id);
    expect(plan.sections).toHaveLength(1);
    expect(plan.sections[0].title).toBe('Work Programmes');
    expect(Array.isArray(plan.sections[0].workPrograms)).toBe(true);
    // The subsidiary-incompatible sections (Budget / Key Processes) are gone.
    expect(plan.sections.some((s) => s.budgetData != null)).toBe(false);
    expect(plan.sections.some((s) => s.keyProcessesTable != null)).toBe(false);
  });
});
