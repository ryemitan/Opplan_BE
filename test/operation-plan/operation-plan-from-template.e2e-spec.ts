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
import { OperationPlanCopy } from '../../src/common/database/schemas/operation-plan-copy.schema';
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
  standardMandatorySection,
  workProgrammesItem,
} from '../fixtures/op-template.helper';
import {
  EOperationPlanEntityType,
  ESectionContentType,
} from '../../src/common/enums/operation-plan.enum';
import { ETemplateItemType } from '../../src/modules/op-plan-template/enums/template-item-type.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';

/**
 * End-to-end tests for template-driven OP creation (AOP-6612 / AOP-6637).
 *
 * Routes (all /v1):
 *   POST /v1/operation-plan                    – create OP (now materializes the
 *                                                published template for the year)
 *   POST /v1/op-plan-templates(/:id/publish)   – template setup (shared helper)
 *
 * Contract under test (AC 2 / 3):
 *   - A year with a Published template → OP created in Draft, `templateId` set,
 *     structure materialized from the template.
 *   - A creatable year with NO Published template → 400 `error_code: 180`
 *     (NO_PUBLISHED_TEMPLATE_FOR_YEAR).
 *   - A Subsidiary OP materializes only `visibleForSubsidiary` sections/items.
 *
 * Determinism: the happy-path year is `Math.max(currentYear, 2027)` — the only
 * value that is both PA-publishable (publish window floors at 2027) and inside
 * the OP creatable window (`end = currentYear + 1`). The block-path year is the
 * current year, for which no template is ever published in these tests.
 */
describe('Operation Plan from published template (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;
  let operationPlanModel: Model<OperationPlan>;
  let operationPlanCopyModel: Model<OperationPlanCopy>;

  const TEMPLATE_YEAR = Math.max(new Date().getFullYear(), 2027);
  const CURRENT_YEAR = new Date().getFullYear();

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
    operationPlanModel = app.get<Model<OperationPlan>>(
      getModelToken(OperationPlan.name),
    );
    operationPlanCopyModel = app.get<Model<OperationPlanCopy>>(
      getModelToken(OperationPlanCopy.name),
    );
    await cleanTestDatabase(app);
  });

  /**
   * Reads the persisted OP document's section objects. Read via the model with
   * `.lean()` because the create *response* serializes the Mongoose `Map`
   * (`sections`) to `{}` (`toObject()` without flattenMaps) — the persisted doc
   * is the source of truth for the materialized structure.
   */
  async function readSections(
    opId: string,
  ): Promise<Record<string, unknown>[]> {
    const doc: any = await operationPlanModel.findById(opId).lean();
    return Object.values(doc?.sections ?? {});
  }

  /** Reads the persisted edit-copy's section objects (source of truth). */
  async function readCopySections(
    copyId: string,
  ): Promise<Record<string, unknown>[]> {
    const doc: any = await operationPlanCopyModel.findById(copyId).lean();
    return Object.values(doc?.sections ?? {});
  }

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

  // ─── Org-entity helpers ─────────────────────────────────────────────────────

  async function createCluster(): Promise<number> {
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: 'CL-TPL', fullName: 'Template Test Cluster' });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDivision(clusterId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/division').send({
      shortName: 'DIV-TPL',
      fullName: 'Template Test Division',
      clusterId,
    });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createDepartment(divisionId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/department').send({
      shortName: 'DEPT-TPL',
      fullName: 'Template Test Department',
      divisionId,
    });
    expect(res.status).toBe(201);
    return res.body.id as number;
  }

  async function createSubsidiary(clusterId: number): Promise<number> {
    const res = await request(httpServer).post('/v1/subsidiary').send({
      shortName: 'SUB-TPL',
      fullName: 'Template Test Subsidiary',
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

  /**
   * Two sections: a Work-Programmes section (forced subsidiary-visible) and a
   * section holding the other mandatory elements (not subsidiary-visible).
   */
  const subsidiarySplitSections = () => [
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

  // ─── Tests ──────────────────────────────────────────────────────────────────

  it('creates a Draft OP from the published template with templateId set', async () => {
    const templateId = await publishTemplate(
      httpServer,
      [standardMandatorySection()],
      TEMPLATE_YEAR,
    );

    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment(divisionId);
    asDeptUser(departmentId);

    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: TEMPLATE_YEAR,
    });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('draft');
    expect(res.body.templateId).toBe(templateId);

    // Structure reflects the template's mandatory elements. Asserted on the
    // fields that only materialization sets (budget / work programmes / key
    // processes) — `entities`/`manpower` are Mongoose array paths that auto-
    // default to [] on every section, so they can't signal materialization.
    const sections = await readSections(res.body.id);
    expect(sections.some((s) => s.budgetData != null)).toBe(true);
    expect(sections.some((s) => Array.isArray(s.workPrograms))).toBe(true);
    expect(sections.some((s) => s.keyProcessesTable != null)).toBe(true);
  });

  it('resolves the published template for the selected year', async () => {
    const templateId = await publishTemplate(
      httpServer,
      [standardMandatorySection()],
      TEMPLATE_YEAR,
    );

    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment(divisionId);
    asDeptUser(departmentId);

    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: TEMPLATE_YEAR,
    });

    expect(res.status).toBe(201);
    expect(res.body.templateId).toBe(templateId);
  });

  it('blocks creation when no template is published for the year', async () => {
    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment(divisionId);
    asDeptUser(departmentId);

    // No template published for CURRENT_YEAR (it is creatable but PA can't
    // publish a sub-2027 year, so it never has a template here).
    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: CURRENT_YEAR,
    });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(246);
  });

  it('materializes only subsidiary-visible sections for a Subsidiary', async () => {
    await publishTemplate(httpServer, subsidiarySplitSections(), TEMPLATE_YEAR);

    const clusterId = await createCluster();
    const subsidiaryId = await createSubsidiary(clusterId);
    asSubsidiaryUser(subsidiaryId);

    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.SUBSIDIARY,
      entityId: subsidiaryId,
      year: TEMPLATE_YEAR,
    });

    expect(res.status).toBe(201);
    const sections = await readSections(res.body.id);
    // Only the Work Programmes section is subsidiary-visible; the core section
    // (budget + key processes) is filtered out. `budgetData`/`keyProcessesTable`
    // are reliable "not materialized" signals (unlike auto-defaulted `entities`).
    expect(sections).toHaveLength(1);
    expect(Array.isArray(sections[0].workPrograms)).toBe(true);
    expect(sections.some((s) => s.budgetData != null)).toBe(false);
    expect(sections.some((s) => s.keyProcessesTable != null)).toBe(false);
  });

  // ─── GET /v1/operation-plan/creatable-years (AC 2.3 proactive-disable feed) ──

  it('creatable-years returns only creatable years that have a published template', async () => {
    await publishTemplate(
      httpServer,
      [standardMandatorySection()],
      TEMPLATE_YEAR,
    );

    const res = await request(httpServer).get(
      '/v1/operation-plan/creatable-years',
    );

    expect(res.status).toBe(200);
    expect(res.body.years).toContain(TEMPLATE_YEAR);
    // A creatable year with no published template is excluded (CURRENT_YEAR - 1
    // is always inside the window and never equals TEMPLATE_YEAR).
    expect(res.body.years).not.toContain(CURRENT_YEAR - 1);
  });

  it('forbids creatable-years for a user without CREATE_OP_PLAN', async () => {
    activeTestUser.value = STANDARD_USER_FIXTURE;

    const res = await request(httpServer).get(
      '/v1/operation-plan/creatable-years',
    );

    expect(res.status).toBe(403);
  });

  // ─── + Add Field element (AOP-6768) ─────────────────────────────────────────

  /**
   * A narrative section holding a Subsection followed by a "+ Add Field"
   * element; paired with the mandatory section so the template can publish.
   */
  const addFieldSections = () => [
    standardMandatorySection(),
    {
      uid: 'sec-narrative',
      titleFormat: [{ kind: 'text', value: 'Overview' }],
      order: 2,
      items: [
        {
          uid: 'sub1',
          type: ETemplateItemType.SUBSECTION,
          order: 1,
          required: false,
          visibleForSubsidiary: false,
          predefinedText: [{ kind: 'text', value: 'Mission' }],
        },
        {
          uid: 'af1',
          type: ETemplateItemType.ADD_FIELD,
          order: 2,
          visibleForSubsidiary: false,
        },
      ],
    },
  ];

  it('materializes the + Add Field marker into the created OP', async () => {
    await publishTemplate(httpServer, addFieldSections(), TEMPLATE_YEAR);

    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment(divisionId);
    asDeptUser(departmentId);

    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: TEMPLATE_YEAR,
    });
    expect(res.status).toBe(201);

    const sections = await readSections(res.body.id);
    const narrative = sections.find(
      (s: any) =>
        Array.isArray(s.content) &&
        s.content.some((c: any) => c.type === ESectionContentType.ADD_FIELD),
    ) as { content: { type: string; value: unknown }[] } | undefined;
    expect(narrative).toBeDefined();
    // The marker sits after the subsection, at its template-defined position.
    expect(narrative!.content.map((c) => c.type)).toEqual([
      ESectionContentType.SUBSECTION,
      ESectionContentType.ADD_FIELD,
    ]);
  });

  it('round-trips the + Add Field content marker on OP update', async () => {
    await publishTemplate(httpServer, addFieldSections(), TEMPLATE_YEAR);

    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment(divisionId);
    asDeptUser(departmentId);

    const created = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: TEMPLATE_YEAR,
    });
    expect(created.status).toBe(201);

    const start = await request(httpServer).post(
      `/v1/operation-plan/${created.body.id}/edit/start`,
    );
    expect(start.status).toBe(201);
    const copyId = start.body.id;

    // Saving an edit copy whose section content includes the + Add Field marker
    // succeeds: the copy's SectionSchema enum-validates the content type on
    // `.save()`, so a missing ESectionContentType.ADD_FIELD would reject it.
    // Both sections are sent (the mandatory section is kept, not dropped).
    const update = await request(httpServer)
      .put(`/v1/operation-plan/${copyId}`)
      .send({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: departmentId,
        year: TEMPLATE_YEAR,
        opPlanHTML: '<p>Body</p>',
        sections: {
          'sec-a': { title: 'Plan' },
          'sec-narrative': {
            title: 'Overview',
            content: [
              { type: ESectionContentType.SUBSECTION, value: { text: 'M' } },
              {
                type: ESectionContentType.ADD_FIELD,
                value: { addField: true },
              },
            ],
          },
        },
      });
    expect(update.status).toBe(200);

    // The marker persisted on the copy (not silently dropped on save).
    const copySections = await readCopySections(copyId);
    const narrative = copySections.find(
      (s: any) =>
        Array.isArray(s.content) &&
        s.content.some((c: any) => c.type === ESectionContentType.ADD_FIELD),
    );
    expect(narrative).toBeDefined();
  });
  // ─── Multiple tables in one section (AOP-6971) ─────────────────────────────

  /**
   * Section holding TWO Table elements — one optional, one mandatory. Both
   * carry a label, which the template's own cross-item rule requires once a
   * section holds two or more tables.
   */
  const twoTableSections = () => [
    standardMandatorySection(),
    {
      uid: 'sec-tables',
      titleFormat: [{ kind: 'text', value: 'Tables' }],
      order: 2,
      items: [
        {
          uid: 'tbl-optional',
          type: ETemplateItemType.TABLE,
          order: 1,
          label: 'Optional Table',
          required: false,
          visibleForSubsidiary: false,
          columns: [{ uid: 'c-opt', label: 'Optional column' }],
        },
        {
          uid: 'tbl-mandatory',
          type: ETemplateItemType.TABLE,
          order: 2,
          label: 'Mandatory Table',
          required: true,
          visibleForSubsidiary: false,
          columns: [{ uid: 'c-req', label: 'Mandatory column' }],
        },
      ],
    },
  ];

  async function createOpFromTwoTableTemplate(): Promise<string> {
    await publishTemplate(httpServer, twoTableSections(), TEMPLATE_YEAR);

    const clusterId = await createCluster();
    const divisionId = await createDivision(clusterId);
    const departmentId = await createDepartment(divisionId);
    asDeptUser(departmentId);

    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: TEMPLATE_YEAR,
    });
    expect(res.status).toBe(201);
    return res.body.id as string;
  }

  it('persists BOTH tables of a two-table section on the created OP', async () => {
    const opId = await createOpFromTwoTableTemplate();

    const sections = await readSections(opId);
    const tablesSection = sections.find(
      (s: any) => s.templateSectionUid === 'sec-tables',
    ) as any;
    expect(tablesSection).toBeDefined();

    // The regression: only one table survived materialization.
    expect(tablesSection.tables).toHaveLength(2);
    expect(tablesSection.tables.map((t: any) => t.uid)).toEqual([
      'tbl-optional',
      'tbl-mandatory',
    ]);
    expect(tablesSection.tables.map((t: any) => t.label)).toEqual([
      'Optional Table',
      'Mandatory Table',
    ]);
    expect(tablesSection.tables.map((t: any) => t.required)).toEqual([
      false,
      true,
    ]);
    expect(tablesSection.tables.map((t: any) => t.kind)).toEqual([
      'table',
      'table',
    ]);
    // Each table kept its own column — they used to collapse into one.
    expect(
      tablesSection.tables.map((t: any) =>
        t.columns.map((c: any) => c.accessorKey),
      ),
    ).toEqual([['c-opt'], ['c-req']]);
    // Every table is seeded with one empty row, as the single-table path is.
    expect(tablesSection.tables.map((t: any) => t.data.length)).toEqual([1, 1]);
  });

  it('does not write the legacy `table` field', async () => {
    const opId = await createOpFromTwoTableTemplate();

    const sections = await readSections(opId);
    const tablesSection = sections.find(
      (s: any) => s.templateSectionUid === 'sec-tables',
    ) as any;

    // `tables[]` is the only place a materialized table lands. Mongoose leaves
    // the unset single-table path absent rather than defaulting it.
    expect(tablesSection.table).toBeUndefined();
  });

  it('carries both tables onto the edit copy the builder reads', async () => {
    const opId = await createOpFromTwoTableTemplate();

    const start = await request(httpServer).post(
      `/v1/operation-plan/${opId}/edit/start`,
    );
    expect(start.status).toBe(201);

    // This is the payload the OP builder renders — the bug reproduced here.
    const copySections = await readCopySections(start.body.id);
    const tablesSection = copySections.find(
      (s: any) => s.templateSectionUid === 'sec-tables',
    ) as any;
    expect(tablesSection.tables).toHaveLength(2);
    expect(tablesSection.tables.map((t: any) => t.label)).toEqual([
      'Optional Table',
      'Mandatory Table',
    ]);
  });
});
