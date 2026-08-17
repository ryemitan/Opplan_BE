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
import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';

/**
 * Routes covered:
 *  - PUT /v1/op-plan-templates/:id — the bulk template update, which is the
 *    single write path for section content elements (`sections[].items`), a
 *    `type`-discriminated union: Subsection Name (`subsection`), Text Area
 *    (`textArea`), Table (`table`), Key Processes Table (`keyProcesses` —
 *    always-mandatory element with 1..11 columns; template-wide singleton
 *    enforced on the bulk PUT), OP Plan Elements
 *    (`opPlanElements` — always-mandatory, payload-less, template-wide
 *    singleton; reorder/move/delete flow through the same bulk PUT) and Work
 *    Programmes (`workProgrammes` — always-mandatory, payload-less,
 *    template-wide singleton; internal tables fixed in code per AOP-6181).
 *  - GET /v1/op-plan-templates/:id — items round-trip on the read path.
 *
 * Permission model: UPDATE_OP_PLAN_TEMPLATE (Platform Admin only); standard
 * users get 403 on the write path.
 */
describe('OpPlanTemplate items via bulk PUT (e2e)', () => {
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
    const name = `Template ${templateSeq}-${Date.now()}`;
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

  /** Create a template with a single section and return the update basics. */
  async function setup() {
    const { id: templateId, name } = await createTemplate();
    const sectionUid = await addSection(templateId, 'Section A');
    return { templateId, name, sectionUid };
  }

  const makeItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    type: ETemplateItemType.SUBSECTION,
    order,
    label: 'Subsection',
    required: false,
    predefinedText: [],
    ...overrides,
  });

  const makeTextAreaItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    type: ETemplateItemType.TEXT_AREA,
    order,
    label: 'Description',
    required: false,
    predefinedText: [],
    ...overrides,
  });

  /** Pass `label: undefined` in overrides to omit the key entirely. */
  const makeTableItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => {
    const item: Record<string, unknown> = {
      uid,
      type: ETemplateItemType.TABLE,
      order,
      label: 'Risks',
      required: false,
      columns: [
        { uid: `${uid}-c1`, label: 'Risk' },
        { uid: `${uid}-c2`, label: 'Mitigant' },
      ],
      ...overrides,
    };
    if (item.label === undefined) {
      delete item.label;
    }
    return item;
  };

  const makeColumns = (count: number, uidPrefix = 'col') =>
    Array.from({ length: count }, (_, i) => ({
      uid: `${uidPrefix}-${i + 1}`,
      label: `Column ${i + 1}`,
    }));

  /** The four predefined Key Processes columns (one non-mandatory: Outcomes). */
  const keyProcessesPredefinedColumns = () => [
    { uid: 'kp-c1', label: 'Key Processes', mandatory: true },
    { uid: 'kp-c2', label: 'Outcomes', mandatory: false },
    { uid: 'kp-c3', label: 'Deliverables', mandatory: true },
    { uid: 'kp-c4', label: 'Primary Customers', mandatory: true },
  ];

  const makeKpColumns = (count: number, uidPrefix = 'kp') =>
    Array.from({ length: count }, (_, i) => ({
      uid: `${uidPrefix}-${i + 1}`,
      label: `Column ${i + 1}`,
      mandatory: false,
    }));

  const makeKeyProcessesItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    type: ETemplateItemType.KEY_PROCESSES,
    order,
    label: 'Key Processes',
    required: true,
    columns: keyProcessesPredefinedColumns(),
    ...overrides,
  });

  const makeOpPlanElementsItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => {
    const item: Record<string, unknown> = {
      uid,
      type: ETemplateItemType.OP_PLAN_ELEMENTS,
      order,
      label: 'OP Plan Elements',
      required: true,
      ...overrides,
    };
    if (item.label === undefined) {
      delete item.label;
    }
    return item;
  };

  /** Pass `label: undefined` in overrides to omit the key entirely. */
  const makeWorkProgrammesItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => {
    const item: Record<string, unknown> = {
      uid,
      type: ETemplateItemType.WORK_PROGRAMMES,
      order,
      label: 'Work Programmes',
      required: true,
      ...overrides,
    };
    if (item.label === undefined) {
      delete item.label;
    }
    return item;
  };

  /**
   * The six predefined Manpower Table columns (all mandatory). Headers carry
   * dynamic/year tokens as plain-label text (resolved by the FE).
   */
  const manpowerPredefinedColumns = () => [
    {
      uid: 'mp-c1',
      label: '{Organization Entity Short Name}',
      mandatory: true,
    },
    { uid: 'mp-c2', label: 'Current Staff {OP Year-1}', mandatory: true },
    { uid: 'mp-c3', label: 'Total {OP Year-1}', mandatory: true },
    { uid: 'mp-c4', label: 'Required Additional {OP Year}', mandatory: true },
    {
      uid: 'mp-c5',
      label: 'Total Required Additional {OP Year}',
      mandatory: true,
    },
    { uid: 'mp-c6', label: 'Total {OP Year}', mandatory: true },
  ];

  const makeMpColumns = (count: number, uidPrefix = 'mp') =>
    Array.from({ length: count }, (_, i) => ({
      uid: `${uidPrefix}-${i + 1}`,
      label: `Column ${i + 1}`,
      mandatory: false,
    }));

  const makeManpowerItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    type: ETemplateItemType.MANPOWER_TABLE,
    order,
    label: 'Manpower',
    required: true,
    columns: manpowerPredefinedColumns(),
    ...overrides,
  });

  /** The two predefined Risks and Mitigants columns (both mandatory). */
  const risksMitigantsPredefinedColumns = () => [
    { uid: 'rm-c1', label: 'Risks', mandatory: true },
    { uid: 'rm-c2', label: 'Mitigants', mandatory: true },
  ];

  const makeRmColumns = (count: number, uidPrefix = 'rm') =>
    Array.from({ length: count }, (_, i) => ({
      uid: `${uidPrefix}-${i + 1}`,
      label: `Column ${i + 1}`,
      mandatory: false,
    }));

  const makeRisksMitigantsItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    type: ETemplateItemType.RISKS_MITIGANTS_TABLE,
    order,
    label: 'Risks and Mitigants',
    // Default optional — unlike Manpower/Key Processes, `required` is
    // admin-configurable on this element.
    required: false,
    columns: risksMitigantsPredefinedColumns(),
    ...overrides,
  });

  /** PUT the whole template with the given items in its single section. */
  function putTemplateItems(
    templateId: string,
    name: string,
    sectionUid: string,
    items: unknown[],
  ) {
    return request(httpServer)
      .put(`/v1/op-plan-templates/${templateId}`)
      .send({
        name,
        sections: [
          {
            uid: sectionUid,
            titleFormat: [{ kind: 'text', value: 'Section A' }],
            order: 1,
            items,
          },
        ],
      });
  }

  /** PUT the whole template with arbitrary sections (multi-section cases). */
  function putTemplateSections(
    templateId: string,
    name: string,
    sections: unknown[],
  ) {
    return request(httpServer)
      .put(`/v1/op-plan-templates/${templateId}`)
      .send({ name, sections });
  }

  const sectionItems = (body: any, sectionUid: string) =>
    body.sections.find((s: any) => s.uid === sectionUid).items as any[];

  // ─── PUT /:id — persist items ───────────────────────────────────────────────

  describe('PUT /:id with sections[].items', () => {
    it('persists subsection elements and derives serialNumber from order', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('i2', 2, { label: 'Mandate' }),
        makeItem('i1', 1, { label: 'Objectives', required: true }),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      // Output is sorted by order with render-time serial numbers.
      expect(items.map((it) => [it.uid, it.order, it.serialNumber])).toEqual([
        ['i1', 1, 1],
        ['i2', 2, 2],
      ]);
      expect(items[0]).toMatchObject({
        type: ETemplateItemType.SUBSECTION,
        label: 'Objectives',
        required: true,
        predefinedText: [],
      });
    });

    it('accepts predefined text with plain-text and variable-token segments', async () => {
      const { templateId, name, sectionUid } = await setup();

      const predefinedText = [
        { kind: 'text', value: 'Objectives for ' },
        { kind: 'token', token: ETemplateTitleToken.CURRENT_YEAR },
      ];
      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('i1', 1, { predefinedText }),
      ]);

      expect(res.status).toBe(200);
      expect(sectionItems(res.body, sectionUid)[0]).toMatchObject({
        predefinedText,
      });
    });

    it('allows an empty label (draft) and clearing all items', async () => {
      const { templateId, name, sectionUid } = await setup();

      const withItem = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('i1', 1, { label: '' }),
      ]);
      expect(withItem.status).toBe(200);
      expect(sectionItems(withItem.body, sectionUid)[0].label).toBe('');

      const cleared = await putTemplateItems(templateId, name, sectionUid, []);
      expect(cleared.status).toBe(200);
      expect(sectionItems(cleared.body, sectionUid)).toHaveLength(0);
    });

    it('persists text-area elements alongside subsections; only subsections get serialNumber', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeTextAreaItem('d1', 2, {
          predefinedText: [{ kind: 'text', value: 'Prefilled overview' }],
        }),
        makeItem('s2', 3, { label: 'Mandate' }),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      // Sorted by order; subsection numbering skips the text-area item.
      expect(items.map((it) => [it.uid, it.type, it.serialNumber])).toEqual([
        ['s1', ETemplateItemType.SUBSECTION, 1],
        ['d1', ETemplateItemType.TEXT_AREA, undefined],
        ['s2', ETemplateItemType.SUBSECTION, 2],
      ]);
      // The text-area entity carries no serialNumber key at all.
      expect(items[1]).not.toHaveProperty('serialNumber');
      expect(items[1]).toMatchObject({
        label: 'Description',
        required: false,
        predefinedText: [{ kind: 'text', value: 'Prefilled overview' }],
      });
    });

    it('rejects an empty text-area label (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const empty = await putTemplateItems(templateId, name, sectionUid, [
        makeTextAreaItem('d1', 1, { label: '' }),
      ]);
      expect(empty.status).toBe(400);

      // Whitespace-only labels are trimmed before the non-empty check.
      const blank = await putTemplateItems(templateId, name, sectionUid, [
        makeTextAreaItem('d1', 1, { label: '   ' }),
      ]);
      expect(blank.status).toBe(400);
    });

    it('round-trips mixed items through GET /:id', async () => {
      const { templateId, name, sectionUid } = await setup();
      const subsection = makeItem('i1', 1, {
        label: 'Objectives',
        required: true,
        predefinedText: [{ kind: 'text', value: 'Keep me' }],
      });
      const textArea = makeTextAreaItem('d1', 2, {
        label: 'Overview',
        required: true,
        predefinedText: [{ kind: 'text', value: 'Prefilled overview' }],
      });
      await putTemplateItems(templateId, name, sectionUid, [
        subsection,
        textArea,
      ]);

      const res = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );

      expect(res.status).toBe(200);
      expect(sectionItems(res.body, sectionUid)[0]).toMatchObject(subsection);
      expect(sectionItems(res.body, sectionUid)[1]).toMatchObject(textArea);
    });

    it('persists table elements alongside other items; tables get no serialNumber', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeTableItem('t1', 2, { required: true }),
        makeItem('s2', 3, { label: 'Mandate' }),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      // Sorted by order; subsection numbering skips the table item.
      expect(items.map((it) => [it.uid, it.type, it.serialNumber])).toEqual([
        ['s1', ETemplateItemType.SUBSECTION, 1],
        ['t1', ETemplateItemType.TABLE, undefined],
        ['s2', ETemplateItemType.SUBSECTION, 2],
      ]);
      // The table entity carries no serialNumber key at all and preserves
      // its columns in array order.
      expect(items[1]).not.toHaveProperty('serialNumber');
      expect(items[1]).toMatchObject({
        label: 'Risks',
        required: true,
        columns: [
          { uid: 't1-c1', label: 'Risk' },
          { uid: 't1-c2', label: 'Mitigant' },
        ],
      });

      // Round-trips identically through the read path.
      const get = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );
      expect(get.status).toBe(200);
      expect(sectionItems(get.body, sectionUid)[1]).toMatchObject({
        uid: 't1',
        type: ETemplateItemType.TABLE,
        columns: [
          { uid: 't1-c1', label: 'Risk' },
          { uid: 't1-c2', label: 'Mitigant' },
        ],
      });
    });

    it('rejects a table with zero or more than 11 columns (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const zero = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { columns: [] }),
      ]);
      expect(zero.status).toBe(400);

      const twelve = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { columns: makeColumns(12) }),
      ]);
      expect(twelve.status).toBe(400);

      // 11 columns is the inclusive maximum and passes.
      const eleven = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { columns: makeColumns(11) }),
      ]);
      expect(eleven.status).toBe(200);
      expect(sectionItems(eleven.body, sectionUid)[0].columns).toHaveLength(11);
    });

    it('rejects empty column labels and missing column uids (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const emptyLabel = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { columns: [{ uid: 'c1', label: '' }] }),
      ]);
      expect(emptyLabel.status).toBe(400);

      // Whitespace-only labels are trimmed before the non-empty check.
      const blankLabel = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { columns: [{ uid: 'c1', label: '   ' }] }),
      ]);
      expect(blankLabel.status).toBe(400);

      const noUid = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { columns: [{ label: 'Risk' }] }),
      ]);
      expect(noUid.status).toBe(400);
    });

    it('accepts a single unlabeled table in a section', async () => {
      const { templateId, name, sectionUid } = await setup();

      // The subsection sibling pins the label rule's type-scoping: only
      // `table` items may join the ≥2-per-section count, so one unlabeled
      // table next to another element type must pass.
      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { label: undefined }),
        makeItem('s1', 2, { label: 'Objectives' }),
      ]);

      expect(res.status).toBe(200);
      // The read model defaults a missing label to ''.
      expect(sectionItems(res.body, sectionUid)[0].label).toBe('');
    });

    it('rejects a section with multiple tables where one lacks a label (400, TABLE_LABEL_REQUIRED)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { label: 'Risks' }),
        makeTableItem('t2', 2, { label: undefined }),
      ]);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        error_code: 228,
        message: 'Label is required.',
      });

      // Both labeled — the same pair passes.
      const ok = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { label: 'Risks' }),
        makeTableItem('t2', 2, { label: 'Mitigants' }),
      ]);
      expect(ok.status).toBe(200);
    });

    it('rejects a table with duplicate column uids (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, {
          columns: [
            { uid: 'dup', label: 'Risk' },
            { uid: 'dup', label: 'Mitigant' },
          ],
        }),
      ]);
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        error_code: 234,
        message: 'Table column identifiers (uid) must be unique.',
      });

      // Two tables reusing the same column uids across tables is fine —
      // uids are scoped per element.
      const sharedColumns = [
        { uid: 'c1', label: 'Risk' },
        { uid: 'c2', label: 'Mitigant' },
      ];
      const ok = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { label: 'Risks', columns: sharedColumns }),
        makeTableItem('t2', 2, { label: 'Mitigants', columns: sharedColumns }),
      ]);
      expect(ok.status).toBe(200);
    });

    // QUARANTINED (flake, not a product bug): passes in isolation (this file +
    // this test alone), but flakes to 403 in the full serial suite. The 403 is
    // the CheckPermission guard denying before the ValidationPipe runs —
    // CaslAbilityFactory.defineAbility does per-request DB reads and can throw
    // ForbiddenException, so ability-building is sensitive to residual state
    // left by earlier specs in the shared test DB. Re-enable once the cross-file
    // isolation leak is fixed (the assertion itself is correct).
    it.skip('rejects a non-whitelisted table field (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const onItem = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, { rows: [['data']] }),
      ]);
      expect(onItem.status).toBe(400);

      const onColumn = await putTemplateItems(templateId, name, sectionUid, [
        makeTableItem('t1', 1, {
          columns: [{ uid: 'c1', label: 'Risk', width: 120 }],
        }),
      ]);
      expect(onColumn.status).toBe(400);
    });

    it('persists a key-processes element and round-trips through GET without a serialNumber', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeKeyProcessesItem('kp1', 2),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      // Sorted by order; subsection numbering skips the key-processes item.
      expect(items.map((it) => [it.uid, it.type, it.serialNumber])).toEqual([
        ['s1', ETemplateItemType.SUBSECTION, 1],
        ['kp1', ETemplateItemType.KEY_PROCESSES, undefined],
      ]);
      // The key-processes entity carries no serialNumber key, is always
      // mandatory, and preserves its columns + mandatory flags in order.
      expect(items[1]).not.toHaveProperty('serialNumber');
      expect(items[1]).toMatchObject({
        label: 'Key Processes',
        required: true,
        columns: keyProcessesPredefinedColumns(),
      });

      // Round-trips identically through the read path.
      const get = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );
      expect(get.status).toBe(200);
      expect(sectionItems(get.body, sectionUid)[1]).toMatchObject({
        uid: 'kp1',
        type: ETemplateItemType.KEY_PROCESSES,
        required: true,
        columns: keyProcessesPredefinedColumns(),
      });
    });

    it('rejects a key-processes element with required false (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1, { required: false }),
      ]);

      expect(res.status).toBe(400);
    });

    it('rejects a key-processes table with zero or more than 11 columns (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const zero = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1, { columns: [] }),
      ]);
      expect(zero.status).toBe(400);

      const twelve = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1, { columns: makeKpColumns(12) }),
      ]);
      expect(twelve.status).toBe(400);

      // 11 columns is the inclusive maximum and passes.
      const eleven = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1, { columns: makeKpColumns(11) }),
      ]);
      expect(eleven.status).toBe(200);
      expect(sectionItems(eleven.body, sectionUid)[0].columns).toHaveLength(11);
    });

    it('rejects empty key-processes column labels and missing column uids (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const emptyLabel = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1, {
          columns: [{ uid: 'c1', label: '', mandatory: true }],
        }),
      ]);
      expect(emptyLabel.status).toBe(400);

      // Whitespace-only labels are trimmed before the non-empty check.
      const blankLabel = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1, {
          columns: [{ uid: 'c1', label: '   ', mandatory: true }],
        }),
      ]);
      expect(blankLabel.status).toBe(400);

      const noUid = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1, {
          columns: [{ label: 'Key Processes', mandatory: true }],
        }),
      ]);
      expect(noUid.status).toBe(400);
    });

    it('rejects adding a second key-processes table (409)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1),
        makeKeyProcessesItem('kp2', 2, { columns: makeKpColumns(2, 'kp2') }),
      ]);

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        error_code: 229,
        message:
          'A Key Processes Table has already been added to this template.',
      });

      // A single key-processes table passes.
      const ok = await putTemplateItems(templateId, name, sectionUid, [
        makeKeyProcessesItem('kp1', 1),
      ]);
      expect(ok.status).toBe(200);
    });

    it('persists a manpower-table element and round-trips through GET without a serialNumber', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeManpowerItem('mp1', 2),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      // Sorted by order; subsection numbering skips the manpower item.
      expect(items.map((it) => [it.uid, it.type, it.serialNumber])).toEqual([
        ['s1', ETemplateItemType.SUBSECTION, 1],
        ['mp1', ETemplateItemType.MANPOWER_TABLE, undefined],
      ]);
      // The manpower entity carries no serialNumber key, is always mandatory,
      // and preserves its columns + mandatory flags in order.
      expect(items[1]).not.toHaveProperty('serialNumber');
      expect(items[1]).toMatchObject({
        label: 'Manpower',
        required: true,
        columns: manpowerPredefinedColumns(),
      });

      // Round-trips identically through the read path.
      const get = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );
      expect(get.status).toBe(200);
      expect(sectionItems(get.body, sectionUid)[1]).toMatchObject({
        uid: 'mp1',
        type: ETemplateItemType.MANPOWER_TABLE,
        required: true,
        columns: manpowerPredefinedColumns(),
      });
    });

    it('rejects a manpower-table element with required false (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1, { required: false }),
      ]);

      expect(res.status).toBe(400);
    });

    it('rejects a manpower-table with zero or more than 11 columns (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const zero = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1, { columns: [] }),
      ]);
      expect(zero.status).toBe(400);

      const twelve = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1, { columns: makeMpColumns(12) }),
      ]);
      expect(twelve.status).toBe(400);

      // 11 columns is the inclusive maximum and passes.
      const eleven = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1, { columns: makeMpColumns(11) }),
      ]);
      expect(eleven.status).toBe(200);
      expect(sectionItems(eleven.body, sectionUid)[0].columns).toHaveLength(11);
    });

    it('rejects empty manpower-table column labels and missing column uids (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const emptyLabel = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1, {
          columns: [{ uid: 'c1', label: '', mandatory: true }],
        }),
      ]);
      expect(emptyLabel.status).toBe(400);

      // Whitespace-only labels are trimmed before the non-empty check.
      const blankLabel = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1, {
          columns: [{ uid: 'c1', label: '   ', mandatory: true }],
        }),
      ]);
      expect(blankLabel.status).toBe(400);

      const noUid = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1, {
          columns: [{ label: 'Manpower', mandatory: true }],
        }),
      ]);
      expect(noUid.status).toBe(400);
    });

    it('rejects adding a second manpower-table (409)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1),
        makeManpowerItem('mp2', 2, { columns: makeMpColumns(2, 'mp2') }),
      ]);

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        error_code: 232,
        message: 'A Manpower Table has already been added to this template.',
      });

      // A single manpower table passes.
      const ok = await putTemplateItems(templateId, name, sectionUid, [
        makeManpowerItem('mp1', 1),
      ]);
      expect(ok.status).toBe(200);
    });

    it('persists a risks-mitigants-table element and round-trips through GET without a serialNumber', async () => {
      const { templateId, name, sectionUid } = await setup();

      // Include a non-mandatory admin-added column so the `mandatory`
      // passthrough is asserted against both true and false — a regression that
      // forced every column mandatory (or dropped the flag) would be caught.
      const columns = [
        ...risksMitigantsPredefinedColumns(),
        { uid: 'rm-c3', label: 'Owner', mandatory: false },
      ];
      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeRisksMitigantsItem('rm1', 2, { columns }),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      // Sorted by order; subsection numbering skips the risks-mitigants item.
      expect(items.map((it) => [it.uid, it.type, it.serialNumber])).toEqual([
        ['s1', ETemplateItemType.SUBSECTION, 1],
        ['rm1', ETemplateItemType.RISKS_MITIGANTS_TABLE, undefined],
      ]);
      // The entity carries no serialNumber key and preserves its configurable
      // `required` flag plus its columns + mandatory flags (true and false) in
      // order.
      expect(items[1]).not.toHaveProperty('serialNumber');
      expect(items[1]).toMatchObject({
        label: 'Risks and Mitigants',
        required: false,
        columns,
      });

      // Round-trips identically through the read path.
      const get = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );
      expect(get.status).toBe(200);
      expect(sectionItems(get.body, sectionUid)[1]).toMatchObject({
        uid: 'rm1',
        type: ETemplateItemType.RISKS_MITIGANTS_TABLE,
        required: false,
        columns,
      });
    });

    it('persists a risks-mitigants-table element with required false and required true', async () => {
      const { templateId, name, sectionUid } = await setup();

      // Optional (default).
      const optional = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, { required: false }),
      ]);
      expect(optional.status).toBe(200);
      expect(sectionItems(optional.body, sectionUid)[0].required).toBe(false);

      // Mandatory — the same element persists a true flag faithfully.
      const mandatory = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, { required: true }),
      ]);
      expect(mandatory.status).toBe(200);
      expect(sectionItems(mandatory.body, sectionUid)[0].required).toBe(true);
    });

    it('rejects a risks-mitigants-table element with a non-boolean required (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, { required: 'yes' }),
      ]);

      expect(res.status).toBe(400);
    });

    it('rejects a risks-mitigants-table with fewer than 2 or more than 11 columns (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const one = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, { columns: makeRmColumns(1) }),
      ]);
      expect(one.status).toBe(400);

      const twelve = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, { columns: makeRmColumns(12) }),
      ]);
      expect(twelve.status).toBe(400);

      // 2 is the inclusive minimum and 11 the inclusive maximum — both pass.
      const two = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, { columns: makeRmColumns(2) }),
      ]);
      expect(two.status).toBe(200);

      const eleven = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, { columns: makeRmColumns(11) }),
      ]);
      expect(eleven.status).toBe(200);
      expect(sectionItems(eleven.body, sectionUid)[0].columns).toHaveLength(11);
    });

    it('rejects empty risks-mitigants-table column labels and missing column uids (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const emptyLabel = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, {
          columns: [
            { uid: 'c1', label: '', mandatory: true },
            { uid: 'c2', label: 'Mitigants', mandatory: true },
          ],
        }),
      ]);
      expect(emptyLabel.status).toBe(400);

      // Whitespace-only labels are trimmed before the non-empty check.
      const blankLabel = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, {
          columns: [
            { uid: 'c1', label: '   ', mandatory: true },
            { uid: 'c2', label: 'Mitigants', mandatory: true },
          ],
        }),
      ]);
      expect(blankLabel.status).toBe(400);

      const noUid = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1, {
          columns: [
            { label: 'Risks', mandatory: true },
            { uid: 'c2', label: 'Mitigants', mandatory: true },
          ],
        }),
      ]);
      expect(noUid.status).toBe(400);
    });

    it('rejects adding a second risks-mitigants-table (409)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1),
        makeRisksMitigantsItem('rm2', 2, {
          columns: makeRmColumns(2, 'rm2'),
        }),
      ]);

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        error_code:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.RISKS_MITIGANTS_TABLE_ALREADY_EXISTS
            .error_code,
        message:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.RISKS_MITIGANTS_TABLE_ALREADY_EXISTS
            .message,
      });

      // A single risks-mitigants table passes.
      const ok = await putTemplateItems(templateId, name, sectionUid, [
        makeRisksMitigantsItem('rm1', 1),
      ]);
      expect(ok.status).toBe(200);
    });

    it('persists an OP Plan Elements element and returns it in the read model', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeOpPlanElementsItem('ope1', 2),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      // Sorted by order; subsection numbering skips the OP Plan Elements item.
      expect(items.map((it) => [it.uid, it.type, it.serialNumber])).toEqual([
        ['s1', ETemplateItemType.SUBSECTION, 1],
        ['ope1', ETemplateItemType.OP_PLAN_ELEMENTS, undefined],
      ]);
      // Payload-less, always mandatory, never numbered.
      expect(items[1]).not.toHaveProperty('serialNumber');
      expect(items[1]).not.toHaveProperty('columns');
      expect(items[1]).toMatchObject({
        label: 'OP Plan Elements',
        required: true,
      });

      // Round-trips identically through the read path.
      const get = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );
      expect(get.status).toBe(200);
      expect(sectionItems(get.body, sectionUid)[1]).toMatchObject({
        uid: 'ope1',
        type: ETemplateItemType.OP_PLAN_ELEMENTS,
        required: true,
      });
    });

    it('defaults a missing OP Plan Elements label to an empty string', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeOpPlanElementsItem('ope1', 1, { label: undefined }),
      ]);

      expect(res.status).toBe(200);
      expect(sectionItems(res.body, sectionUid)[0].label).toBe('');
    });

    it('rejects a second OP Plan Elements element with 409', async () => {
      const { templateId, name, sectionUid } = await setup();

      // Two in the same section.
      const sameSection = await putTemplateItems(templateId, name, sectionUid, [
        makeOpPlanElementsItem('ope1', 1),
        makeOpPlanElementsItem('ope2', 2),
      ]);
      expect(sameSection.status).toBe(409);
      expect(sameSection.body).toMatchObject({
        error_code: 231,
        message: 'OP Plan Element has already been added to this template.',
      });

      // Two across different sections — the singleton spans the whole template.
      const sectionB = await addSection(templateId, 'Section B');
      const crossSection = await putTemplateSections(templateId, name, [
        {
          uid: sectionUid,
          titleFormat: [{ kind: 'text', value: 'Section A' }],
          order: 1,
          items: [makeOpPlanElementsItem('ope1', 1)],
        },
        {
          uid: sectionB,
          titleFormat: [{ kind: 'text', value: 'Section B' }],
          order: 2,
          items: [makeOpPlanElementsItem('ope2', 1)],
        },
      ]);
      expect(crossSection.status).toBe(409);
      expect(crossSection.body).toMatchObject({ error_code: 231 });

      // A single element passes.
      const ok = await putTemplateItems(templateId, name, sectionUid, [
        makeOpPlanElementsItem('ope1', 1),
      ]);
      expect(ok.status).toBe(200);
    });

    it('rejects an OP Plan Elements element with required false', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeOpPlanElementsItem('ope1', 1, { required: false }),
      ]);

      expect(res.status).toBe(400);
    });

    it('moves and deletes the OP Plan Elements element via the bulk PUT', async () => {
      const { templateId, name, sectionUid } = await setup();
      const sectionB = await addSection(templateId, 'Section B');

      const sectionA = (items: unknown[]) => ({
        uid: sectionUid,
        titleFormat: [{ kind: 'text', value: 'Section A' }],
        order: 1,
        items,
      });
      const sectionBWith = (items: unknown[]) => ({
        uid: sectionB,
        titleFormat: [{ kind: 'text', value: 'Section B' }],
        order: 2,
        items,
      });

      // Start: element lives in Section A.
      const placed = await putTemplateSections(templateId, name, [
        sectionA([makeOpPlanElementsItem('ope1', 1)]),
        sectionBWith([]),
      ]);
      expect(placed.status).toBe(200);
      expect(sectionItems(placed.body, sectionUid)).toHaveLength(1);
      expect(sectionItems(placed.body, sectionB)).toHaveLength(0);

      // Move to Section B (reordered behind a subsection to exercise ordering).
      const moved = await putTemplateSections(templateId, name, [
        sectionA([makeItem('s1', 1, { label: 'Objectives' })]),
        sectionBWith([makeOpPlanElementsItem('ope1', 2)]),
      ]);
      expect(moved.status).toBe(200);
      expect(sectionItems(moved.body, sectionUid).map((it) => it.type)).toEqual(
        [ETemplateItemType.SUBSECTION],
      );
      expect(sectionItems(moved.body, sectionB)[0]).toMatchObject({
        uid: 'ope1',
        type: ETemplateItemType.OP_PLAN_ELEMENTS,
        order: 2,
      });

      // Reorder within Section B: move the element ahead of a sibling
      // subsection. The read model sorts by order, so ope1 now leads.
      const reordered = await putTemplateSections(templateId, name, [
        sectionA([]),
        sectionBWith([
          makeOpPlanElementsItem('ope1', 1),
          makeItem('s1', 2, { label: 'Objectives' }),
        ]),
      ]);
      expect(reordered.status).toBe(200);
      expect(
        sectionItems(reordered.body, sectionB).map((it) => [it.uid, it.order]),
      ).toEqual([
        ['ope1', 1],
        ['s1', 2],
      ]);

      // Delete: element removed entirely.
      const deleted = await putTemplateSections(templateId, name, [
        sectionA([makeItem('s1', 1, { label: 'Objectives' })]),
        sectionBWith([]),
      ]);
      expect(deleted.status).toBe(200);
      const allTypes = [
        ...sectionItems(deleted.body, sectionUid),
        ...sectionItems(deleted.body, sectionB),
      ].map((it) => it.type);
      expect(allTypes).not.toContain(ETemplateItemType.OP_PLAN_ELEMENTS);
    });

    it('accepts a Work Programmes element and returns it on GET', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeWorkProgrammesItem('wp1', 2),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      // Sorted by order; subsection numbering skips the Work Programmes item.
      expect(items.map((it) => [it.uid, it.type, it.serialNumber])).toEqual([
        ['s1', ETemplateItemType.SUBSECTION, 1],
        ['wp1', ETemplateItemType.WORK_PROGRAMMES, undefined],
      ]);
      // Payload-less, always mandatory, never numbered.
      expect(items[1]).not.toHaveProperty('serialNumber');
      expect(items[1]).not.toHaveProperty('columns');
      expect(items[1]).toMatchObject({
        label: 'Work Programmes',
        required: true,
      });

      // Round-trips identically through the read path.
      const get = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );
      expect(get.status).toBe(200);
      expect(sectionItems(get.body, sectionUid)[1]).toMatchObject({
        uid: 'wp1',
        type: ETemplateItemType.WORK_PROGRAMMES,
        required: true,
      });
    });

    it('defaults a missing Work Programmes label to an empty string', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeWorkProgrammesItem('wp1', 1, { label: undefined }),
      ]);

      expect(res.status).toBe(200);
      expect(sectionItems(res.body, sectionUid)[0].label).toBe('');
    });

    it('rejects a second Work Programmes element with 409', async () => {
      const { templateId, name, sectionUid } = await setup();

      // Two in the same section.
      const sameSection = await putTemplateItems(templateId, name, sectionUid, [
        makeWorkProgrammesItem('wp1', 1),
        makeWorkProgrammesItem('wp2', 2),
      ]);
      expect(sameSection.status).toBe(409);
      expect(sameSection.body).toMatchObject({
        error_code:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.WORK_PROGRAMMES_ALREADY_EXISTS
            .error_code,
        message:
          'Work Programmes element has already been added to this template.',
      });

      // Two across different sections — the singleton spans the whole template.
      const sectionB = await addSection(templateId, 'Section B');
      const crossSection = await putTemplateSections(templateId, name, [
        {
          uid: sectionUid,
          titleFormat: [{ kind: 'text', value: 'Section A' }],
          order: 1,
          items: [makeWorkProgrammesItem('wp1', 1)],
        },
        {
          uid: sectionB,
          titleFormat: [{ kind: 'text', value: 'Section B' }],
          order: 2,
          items: [makeWorkProgrammesItem('wp2', 1)],
        },
      ]);
      expect(crossSection.status).toBe(409);
      expect(crossSection.body).toMatchObject({
        error_code:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.WORK_PROGRAMMES_ALREADY_EXISTS
            .error_code,
      });

      // A single element passes.
      const ok = await putTemplateItems(templateId, name, sectionUid, [
        makeWorkProgrammesItem('wp1', 1),
      ]);
      expect(ok.status).toBe(200);
    });

    it('accepts a Work Programmes element with any or no required flag', async () => {
      // AOP-6978: the element has no mandatory/optional setting — requiredness
      // lives on each pillar table. `required` is legacy and simply ignored, so
      // both a stale client that still sends it and a current one that omits it
      // are accepted.
      const { templateId, name, sectionUid } = await setup();

      const withFalse = await putTemplateItems(templateId, name, sectionUid, [
        makeWorkProgrammesItem('wp1', 1, { required: false }),
      ]);
      expect(withFalse.status).toBe(200);

      const omitted = await putTemplateItems(templateId, name, sectionUid, [
        makeWorkProgrammesItem('wp1', 1, { required: undefined }),
      ]);
      expect(omitted.status).toBe(200);
    });

    it('removes the Work Programmes element when omitted from the resubmitted sections', async () => {
      const { templateId, name, sectionUid } = await setup();

      // Start: element present alongside a subsection.
      const placed = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeWorkProgrammesItem('wp1', 2),
      ]);
      expect(placed.status).toBe(200);
      expect(
        sectionItems(placed.body, sectionUid).map((it) => it.type),
      ).toContain(ETemplateItemType.WORK_PROGRAMMES);

      // Resubmit without it: element removed entirely.
      const removed = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
      ]);
      expect(removed.status).toBe(200);
      expect(
        sectionItems(removed.body, sectionUid).map((it) => it.type),
      ).not.toContain(ETemplateItemType.WORK_PROGRAMMES);
    });

    it('rejects an unknown element type (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('i1', 1, { type: 'not-a-real-element-type' }),
      ]);

      expect(res.status).toBe(400);
    });

    it('rejects a manually-typed / invalid variable token (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('i1', 1, {
          predefinedText: [{ kind: 'token', token: 'NOT_A_TOKEN' }],
        }),
      ]);

      expect(res.status).toBe(400);
    });

    it('rejects a non-whitelisted item field (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('i1', 1, { config: { nested: true } }),
      ]);

      expect(res.status).toBe(400);
    });

    it('rejects an item missing required fields (400)', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        { uid: 'i1', type: ETemplateItemType.SUBSECTION, order: 1 },
      ]);

      expect(res.status).toBe(400);
    });

    it('forbids a standard user (403)', async () => {
      const { templateId, name, sectionUid } = await setup();
      activeTestUser.value = STANDARD_USER_FIXTURE;

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('i1', 1),
      ]);

      expect(res.status).toBe(403);
    });
  });

  describe('PUT /:id with + Add Field elements (AOP-6768)', () => {
    const makeAddFieldItem = (
      uid: string,
      order: number,
      overrides: Record<string, unknown> = {},
    ) => ({
      uid,
      type: ETemplateItemType.ADD_FIELD,
      order,
      ...overrides,
    });

    it('accepts a section with a single + Add Field element', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeAddFieldItem('af1', 2),
      ]);

      expect(res.status).toBe(200);
      const items = sectionItems(res.body, sectionUid);
      const addField = items.find(
        (it) => it.type === ETemplateItemType.ADD_FIELD,
      );
      expect(addField).toMatchObject({
        uid: 'af1',
        type: ETemplateItemType.ADD_FIELD,
        order: 2,
      });
      expect(addField).not.toHaveProperty('label');
      expect(addField).not.toHaveProperty('required');
      expect(addField).not.toHaveProperty('serialNumber');
    });

    it('rejects a second + Add Field element in the same section', async () => {
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeAddFieldItem('af1', 1),
        makeAddFieldItem('af2', 2),
      ]);

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        error_code:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.ADD_FIELD_ALREADY_EXISTS.error_code,
      });
    });

    it('rejects a + Add Field element carrying a required/mandatory flag (400)', async () => {
      // AC 2.1: the element is never mandatory/optional — `required` is not a
      // whitelisted field on the Add Field DTO, so the global pipe rejects it.
      const { templateId, name, sectionUid } = await setup();

      const res = await putTemplateItems(templateId, name, sectionUid, [
        makeAddFieldItem('af1', 1, { required: true }),
      ]);

      expect(res.status).toBe(400);
    });

    it('accepts + Add Field elements in different sections', async () => {
      const { templateId, name, sectionUid } = await setup();
      const sectionB = await addSection(templateId, 'Section B');

      const res = await putTemplateSections(templateId, name, [
        {
          uid: sectionUid,
          titleFormat: [{ kind: 'text', value: 'Section A' }],
          order: 1,
          items: [makeAddFieldItem('af1', 1)],
        },
        {
          uid: sectionB,
          titleFormat: [{ kind: 'text', value: 'Section B' }],
          order: 2,
          items: [makeAddFieldItem('af2', 1)],
        },
      ]);

      expect(res.status).toBe(200);
      expect(sectionItems(res.body, sectionUid).map((it) => it.type)).toContain(
        ETemplateItemType.ADD_FIELD,
      );
      expect(sectionItems(res.body, sectionB).map((it) => it.type)).toContain(
        ETemplateItemType.ADD_FIELD,
      );
    });
  });
});
