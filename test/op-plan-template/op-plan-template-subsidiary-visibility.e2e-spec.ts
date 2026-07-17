import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import { PLATFORM_ADMIN_USER } from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';

/**
 * Routes covered (AOP-6736 — subsidiary-visibility flags):
 *  - PUT /v1/op-plan-templates/:id — the bulk template update, the single
 *    write path for the `visibleForSubsidiary` flag on sections and on
 *    `sections[].items`. Omitted flags default to false; the Work Programmes
 *    element and the section containing it are silently forced to true
 *    (HTTP 200, no error).
 *  - GET /v1/op-plan-templates/:id — flags round-trip on the read path.
 *  - POST /v1/op-plan-templates/:id/sections — new sections are seeded with
 *    `visibleForSubsidiary: false` (the per-section endpoints accept only
 *    `titleFormat`; the flag is writable only via the bulk PUT).
 *
 * Permission model: UPDATE_OP_PLAN_TEMPLATE / VIEW_OP_PLAN_TEMPLATE (Platform
 * Admin). The 403 permission matrix for these routes is owned by
 * op-plan-template-item.e2e-spec.ts and not duplicated here.
 *
 * Save-time rejection envelopes (one representative case per error code):
 *  - 238 SUBSIDIARY_INCOMPATIBLE_ELEMENT_VISIBLE — an incompatible element
 *    (OP Plan Elements / Manpower Table / Budget) flagged visible,
 *  - 240 SUBSIDIARY_SECTION_ONLY_INCOMPATIBLE_ELEMENTS — a visible section
 *    whose elements are all incompatible,
 *  - 239 SUBSIDIARY_SECTION_REQUIRES_VISIBLE_ELEMENT — a visible section
 *    with no visible element.
 * Rule branching beyond the envelope is unit-owned
 * (op-plan-template.subsidiary-visibility.spec.ts).
 */
describe('OpPlanTemplate subsidiary visibility (e2e)', () => {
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
    return section as Record<string, unknown>;
  }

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

  const makeWorkProgrammesItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    type: ETemplateItemType.WORK_PROGRAMMES,
    order,
    label: 'Work Programmes',
    required: true,
    ...overrides,
  });

  const makeOpPlanElementsItem = (
    uid: string,
    order: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    type: ETemplateItemType.OP_PLAN_ELEMENTS,
    order,
    label: 'OP Plan Elements',
    required: true,
    ...overrides,
  });

  const makeSection = (
    uid: string,
    order: number,
    items: unknown[],
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    titleFormat: [{ kind: 'text', value: `Section ${uid}` }],
    order,
    items,
    ...overrides,
  });

  /** PUT the whole template with arbitrary sections. */
  function putTemplateSections(
    templateId: string,
    name: string,
    sections: unknown[],
  ) {
    return request(httpServer)
      .put(`/v1/op-plan-templates/${templateId}`)
      .send({ name, sections });
  }

  const findSection = (body: any, sectionUid: string) =>
    body.sections.find((s: any) => s.uid === sectionUid);

  // ─── PUT /:id — defaults ────────────────────────────────────────────────────

  describe('PUT /:id flag defaults', () => {
    it('defaults visibleForSubsidiary to false when omitted', async () => {
      const { id: templateId, name } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      const res = await putTemplateSections(templateId, name, [
        makeSection(section.uid as string, 1, [makeTextAreaItem('ta1', 1)]),
      ]);

      expect(res.status).toBe(200);
      const saved = findSection(res.body, section.uid as string);
      expect(saved.visibleForSubsidiary).toBe(false);
      expect(saved.items[0].visibleForSubsidiary).toBe(false);
    });

    // Note: this pins the response contract; the stored seed itself is not
    // API-observable (every read maps absent flags to false).
    it('returns visibleForSubsidiary=false for a newly added section', async () => {
      const { id: templateId } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      expect(section.visibleForSubsidiary).toBe(false);
    });

    it('persists explicit flags on compatible elements', async () => {
      const { id: templateId, name } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      const res = await putTemplateSections(templateId, name, [
        makeSection(
          section.uid as string,
          1,
          [makeTextAreaItem('ta1', 1, { visibleForSubsidiary: true })],
          { visibleForSubsidiary: true },
        ),
      ]);

      expect(res.status).toBe(200);
      const saved = findSection(res.body, section.uid as string);
      expect(saved.visibleForSubsidiary).toBe(true);
      expect(saved.items[0].visibleForSubsidiary).toBe(true);
    });
  });

  // ─── PUT /:id — Work Programmes force ───────────────────────────────────────

  describe('PUT /:id Work Programmes force', () => {
    it('forces the Work Programmes element and its section to visible', async () => {
      const { id: templateId, name } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      const res = await putTemplateSections(templateId, name, [
        makeSection(
          section.uid as string,
          1,
          [makeWorkProgrammesItem('wp1', 1, { visibleForSubsidiary: false })],
          { visibleForSubsidiary: false },
        ),
      ]);

      expect(res.status).toBe(200);
      const saved = findSection(res.body, section.uid as string);
      expect(saved.visibleForSubsidiary).toBe(true);
      expect(saved.items[0].visibleForSubsidiary).toBe(true);
    });

    it('leaves sibling sections without Work Programmes untouched by the force', async () => {
      const { id: templateId, name } = await createTemplate();
      const sectionA = await addSection(templateId, 'Section A');
      const sectionB = await addSection(templateId, 'Section B');

      const res = await putTemplateSections(templateId, name, [
        makeSection(sectionA.uid as string, 1, [
          makeWorkProgrammesItem('wp1', 1),
        ]),
        makeSection(sectionB.uid as string, 2, [makeTextAreaItem('ta1', 1)]),
      ]);

      expect(res.status).toBe(200);
      expect(
        findSection(res.body, sectionA.uid as string).visibleForSubsidiary,
      ).toBe(true);
      expect(
        findSection(res.body, sectionB.uid as string).visibleForSubsidiary,
      ).toBe(false);
    });
  });

  // ─── PUT /:id — save-time rejections ────────────────────────────────────────

  describe('PUT /:id save-time rejections', () => {
    it('rejects an incompatible element flagged visible with 243', async () => {
      const { id: templateId, name } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      const res = await putTemplateSections(templateId, name, [
        makeSection(section.uid as string, 1, [
          makeTextAreaItem('ta1', 1, { visibleForSubsidiary: true }),
          makeOpPlanElementsItem('ope1', 2, { visibleForSubsidiary: true }),
        ]),
      ]);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        error_code: 243,
        message:
          'OP Plan Elements, Manpower Table and Budget elements are not ' +
          'available for Subsidiary OP Plans.',
      });
    });

    it('rejects a visible section with only incompatible elements with 245', async () => {
      const { id: templateId, name } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      const res = await putTemplateSections(templateId, name, [
        makeSection(
          section.uid as string,
          1,
          [makeOpPlanElementsItem('ope1', 1)],
          { visibleForSubsidiary: true },
        ),
      ]);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        error_code: 245,
        message:
          'This section contains no elements compatible with Subsidiary OP Plans.',
      });
    });

    it('rejects a visible section without a visible element with 244', async () => {
      const { id: templateId, name } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      const res = await putTemplateSections(templateId, name, [
        makeSection(section.uid as string, 1, [makeTextAreaItem('ta1', 1)], {
          visibleForSubsidiary: true,
        }),
      ]);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        error_code: 244,
        message:
          'At least one element must be visible in a section enabled for ' +
          'Subsidiaries. Disable the section toggle if you want to hide this ' +
          'section entirely.',
      });
    });

    it('stores a visible element inside a hidden section faithfully', async () => {
      const { id: templateId, name } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      const res = await putTemplateSections(templateId, name, [
        makeSection(
          section.uid as string,
          1,
          [makeTextAreaItem('ta1', 1, { visibleForSubsidiary: true })],
          { visibleForSubsidiary: false },
        ),
      ]);

      expect(res.status).toBe(200);
      const saved = findSection(res.body, section.uid as string);
      expect(saved.visibleForSubsidiary).toBe(false);
      expect(saved.items[0].visibleForSubsidiary).toBe(true);
    });
  });

  // ─── GET /:id — read path ───────────────────────────────────────────────────

  describe('GET /:id', () => {
    it('echoes stored flags on the read path', async () => {
      const { id: templateId, name } = await createTemplate();
      const section = await addSection(templateId, 'Section A');

      await putTemplateSections(templateId, name, [
        makeSection(
          section.uid as string,
          1,
          [
            makeTextAreaItem('ta1', 1, { visibleForSubsidiary: true }),
            makeTextAreaItem('ta2', 2, {
              label: 'Second',
              visibleForSubsidiary: false,
            }),
          ],
          { visibleForSubsidiary: true },
        ),
      ]).expect(200);

      const res = await request(httpServer).get(
        `/v1/op-plan-templates/${templateId}`,
      );

      expect(res.status).toBe(200);
      const saved = findSection(res.body, section.uid as string);
      expect(saved.visibleForSubsidiary).toBe(true);
      expect(saved.items[0].visibleForSubsidiary).toBe(true);
      expect(saved.items[1].visibleForSubsidiary).toBe(false);
    });
  });
});
