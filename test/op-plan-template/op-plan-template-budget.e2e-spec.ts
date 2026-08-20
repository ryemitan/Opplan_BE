import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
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
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

/**
 * E2E for the Budget element (Add Budget Element, AOP-1511). Mirrors the QA doc
 * `add-budget-element-QA-and-verification.md`:
 *  - GET /v1/op-plan-templates/budget/default-structure — the default blueprint.
 *  - PUT /v1/op-plan-templates/:id — budget save-time invariants (single budget,
 *    singleton Capital, valid kinds, Revenue-only visibility, uid uniqueness,
 *    mandatory flag), placement/move, and round-trip via GET.
 *
 * Permission model: UPDATE_OP_PLAN_TEMPLATE (Platform Admin only) on the write
 * path; standard users get 403.
 */
describe('OpPlanTemplate budget element (e2e)', () => {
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

  let templateSeq = 0;

  async function createTemplate(): Promise<{ id: string; name: string }> {
    templateSeq += 1;
    const name = `Budget Template ${templateSeq}-${Date.now()}`;
    const res = await request(httpServer)
      .post('/v1/op-plan-templates')
      .send({ name });
    expect(res.status).toBe(201);
    return { id: res.body.id as string, name };
  }

  async function addSection(templateId: string, title: string) {
    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${templateId}/sections`)
      .send({ titleFormat: [{ kind: 'text', value: title }] });
    expect(res.status).toBe(201);
    const section = res.body.sections.find(
      (s: any) =>
        Array.isArray(s.titleFormat) && s.titleFormat[0]?.value === title,
    );
    return section.uid as string;
  }

  async function setup() {
    const { id: templateId, name } = await createTemplate();
    const sectionUid = await addSection(templateId, 'Section A');
    return { templateId, name, sectionUid };
  }

  const section = (uid: string, title: string, items: unknown[]) => ({
    uid,
    titleFormat: [{ kind: 'text', value: title }],
    order: 1,
    items,
  });

  function putTemplate(templateId: string, name: string, sections: unknown[]) {
    return request(httpServer)
      .put(`/v1/op-plan-templates/${templateId}`)
      .send({ name, sections });
  }

  /** PUT the whole template with the given items in its single Section A. */
  function putItems(
    templateId: string,
    name: string,
    sectionUid: string,
    items: unknown[],
  ) {
    return putTemplate(templateId, name, [
      section(sectionUid, 'Section A', items),
    ]);
  }

  const sectionItems = (body: any, sectionUid: string) =>
    body.sections.find((s: any) => s.uid === sectionUid).items as any[];

  const field = (uid: string, order: number) => ({
    uid,
    label: `Field ${uid}`,
    order,
  });

  /** A structurally valid category set: Revenue + Expenditure + Capital. */
  const validCategories = () => [
    {
      uid: 'rev',
      kind: EBudgetCategoryKind.REVENUE,
      label: 'Revenue',
      order: 0,
      fields: [field('rf1', 0)],
      groups: [],
    },
    {
      uid: 'op',
      kind: EBudgetCategoryKind.EXPENDITURE,
      label: 'Operating Expenditure',
      order: 1,
      fields: [],
      groups: [
        {
          uid: 'g1',
          label: 'Salaries',
          order: 0,
          fields: [field('gf1', 0)],
          groups: [],
        },
      ],
    },
    {
      uid: 'cap',
      kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
      label: 'Capital Expenditure',
      order: 2,
      fields: [field('cf1', 0)],
      groups: [],
    },
  ];

  const makeBudget = (overrides: Record<string, unknown> = {}) => ({
    uid: 'b1',
    type: ETemplateItemType.BUDGET,
    order: 1,
    label: '',
    required: true,
    categories: validCategories(),
    ...overrides,
  });

  // ─── GET /budget/default-structure (AC 5) ───────────────────────────────────

  describe('GET /budget/default-structure', () => {
    const getDefault = () =>
      request(httpServer).get('/v1/op-plan-templates/budget/default-structure');

    const UUID_V4 =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    it('returns the default blueprint (Revenue + Operating + Capital)', async () => {
      const res = await getDefault();
      expect(res.status).toBe(200);

      const categories = res.body.categories as any[];
      expect(categories.map((c) => c.kind)).toEqual([
        EBudgetCategoryKind.REVENUE,
        EBudgetCategoryKind.EXPENDITURE,
        EBudgetCategoryKind.CAPITAL_EXPENDITURE,
      ]);
      expect(categories.map((c) => c.order)).toEqual([0, 1, 2]);
      expect(categories[0].fields).toHaveLength(3);
      expect(categories[1].groups).toHaveLength(12);
      expect(categories[2].fields).toHaveLength(8);
      expect(UUID_V4.test(categories[0].uid)).toBe(true);
    });

    it('mints fresh uids on every call', async () => {
      const [a, b] = await Promise.all([getDefault(), getDefault()]);
      expect(a.body.categories[0].uid).not.toBe(b.body.categories[0].uid);
    });

    it('returns a blueprint that is accepted by the save path (round-trip)', async () => {
      const { templateId, name, sectionUid } = await setup();
      const { body } = await getDefault();

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ categories: body.categories }),
      ]);

      expect(res.status).toBe(200);
      expect(sectionItems(res.body, sectionUid)[0].categories).toHaveLength(3);
    });
  });

  // ─── PUT /:id — budget invariants ────────────────────────────────────────────

  describe('PUT /:id budget validation', () => {
    it('persists a valid budget and round-trips through GET (AC 8)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const put = await putItems(templateId, name, sectionUid, [makeBudget()]);
      expect(put.status).toBe(200);
      const saved = sectionItems(put.body, sectionUid)[0];
      expect(saved).toMatchObject({
        type: ETemplateItemType.BUDGET,
        required: true,
      });
      expect(saved.categories).toHaveLength(3);
      // Only Subsection Name elements are numbered — budget carries no serialNumber.
      expect(saved).not.toHaveProperty('serialNumber');

      const get = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );
      expect(get.status).toBe(200);
      expect(sectionItems(get.body, sectionUid)[0].categories).toHaveLength(3);
    });

    it('rejects a second budget element — 409 (AC 1.2)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget(),
        makeBudget({ uid: 'b2', order: 2 }),
      ]);

      expect(res.status).toBe(409);
      expect(res.body.error_code).toBe(221);
    });

    it('rejects zero Capital Expenditure categories — 400 (AC 4.1)', async () => {
      const { templateId, name, sectionUid } = await setup();
      const noCapital = validCategories().filter(
        (c) => c.kind !== EBudgetCategoryKind.CAPITAL_EXPENDITURE,
      );

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ categories: noCapital }),
      ]);

      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(222);
    });

    it('rejects more than one Capital Expenditure category — 400 (AC 4.1)', async () => {
      const { templateId, name, sectionUid } = await setup();
      const cats = validCategories();
      cats.push({
        uid: 'cap2',
        kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
        label: 'Capital Expenditure 2',
        order: 3,
        fields: [field('cf2', 0)],
        groups: [],
      });

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ categories: cats }),
      ]);

      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(222);
    });

    it('rejects a legacy / invalid category kind — 400 (AC 2.2)', async () => {
      const { templateId, name, sectionUid } = await setup();
      const cats = validCategories();
      (cats[1] as any).kind = 'operating_expenditure';

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ categories: cats }),
      ]);

      // Rejected by the DTO (@IsIn) before reaching the service.
      expect(res.status).toBe(400);
    });

    it('allows hiddenForEntities on a Revenue category — 200 (AC 7.1)', async () => {
      const { templateId, name, sectionUid } = await setup();
      const cats = validCategories();
      // cats[0] is the Revenue category.
      (cats[0] as any).hiddenForEntities = [
        { type: EOperationPlanEntityType.DEPARTMENT, id: 1 },
        { type: EOperationPlanEntityType.DIVISION, id: 2 },
      ];

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ categories: cats }),
      ]);

      expect(res.status).toBe(200);
    });

    it('rejects hiddenForEntities on a non-Revenue category — 400 (AC 7.1)', async () => {
      const { templateId, name, sectionUid } = await setup();
      const cats = validCategories();
      // cats[1] is Expenditure — visibility overrides are Revenue-only.
      (cats[1] as any).hiddenForEntities = [
        { type: EOperationPlanEntityType.DEPARTMENT, id: 5 },
      ];

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ categories: cats }),
      ]);

      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(227);
    });

    it('rejects an unknown entity type in hiddenForEntities — 400', async () => {
      const { templateId, name, sectionUid } = await setup();
      const cats = validCategories();
      // Subsidiaries are excluded — the Budget element is not part of a
      // Subsidiary OP Plan, so @IsIn rejects it before the service runs.
      (cats[0] as any).hiddenForEntities = [
        { type: EOperationPlanEntityType.SUBSIDIARY, id: 1 },
      ];

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ categories: cats }),
      ]);

      expect(res.status).toBe(400);
    });

    it('rejects duplicate uids in the budget subtree — 400', async () => {
      const { templateId, name, sectionUid } = await setup();
      const cats = validCategories();
      // Collide a field uid with its category uid.
      (cats[0].fields[0] as any).uid = 'rev';

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ categories: cats }),
      ]);

      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(223);
    });

    it('rejects a budget marked as not required — 400 (AC 8.1)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ required: false }),
      ]);

      expect(res.status).toBe(400);
    });

    it('allows an optional label on the budget element — 200 (AC 8.2)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putItems(templateId, name, sectionUid, [
        makeBudget({ label: 'Annual Budget' }),
      ]);

      expect(res.status).toBe(200);
      expect(sectionItems(res.body, sectionUid)[0].label).toBe('Annual Budget');
    });

    it('can live in a different section (move via bulk PUT) — AC 9.2', async () => {
      const { templateId, name, sectionUid } = await setup();
      const sectionUidB = await addSection(templateId, 'Section B');

      const res = await putTemplate(templateId, name, [
        section(sectionUid, 'Section A', []),
        {
          uid: sectionUidB,
          titleFormat: [{ kind: 'text', value: 'Section B' }],
          order: 2,
          items: [makeBudget()],
        },
      ]);

      expect(res.status).toBe(200);
      expect(sectionItems(res.body, sectionUid)).toHaveLength(0);
      expect(sectionItems(res.body, sectionUidB)[0].type).toBe(
        ETemplateItemType.BUDGET,
      );
    });

    it('forbids a standard user on the write path — 403', async () => {
      const { templateId, name, sectionUid } = await setup();
      activeTestUser.value = STANDARD_USER_FIXTURE;

      const res = await putItems(templateId, name, sectionUid, [makeBudget()]);

      expect(res.status).toBe(403);
    });
  });
});
