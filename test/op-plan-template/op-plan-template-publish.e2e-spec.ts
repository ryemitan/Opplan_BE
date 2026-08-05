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

/**
 * E2E for Publish Template (AOP-567): POST /v1/op-plan-templates/:id/publish
 * and GET /v1/op-plan-templates/publish/available-years. Exercises routing,
 * permission, publish-time validation, per-year uniqueness (cross-document),
 * and the status/year transition.
 */
describe('OpPlanTemplate publish (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

  const PUBLISH_YEAR = Math.max(new Date().getFullYear(), 2027);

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

  let seq = 0;

  async function createTemplate(): Promise<{ id: string; name: string }> {
    seq += 1;
    const name = `Publish T ${seq}-${Date.now()}`;
    const res = await request(httpServer)
      .post('/v1/op-plan-templates')
      .send({ name });
    expect(res.status).toBe(201);
    return { id: res.body.id as string, name };
  }

  const validBudgetCategories = () => [
    {
      uid: 'rev',
      kind: 'revenue',
      label: 'Revenue',
      order: 0,
      fields: [{ uid: 'rf', label: 'Interest', order: 0 }],
      groups: [],
    },
    {
      uid: 'exp',
      kind: 'expenditure',
      label: 'Operating Expenditure',
      order: 1,
      fields: [{ uid: 'ef', label: 'Salaries', order: 0 }],
      groups: [],
    },
    {
      uid: 'cap',
      kind: 'capital_expenditure',
      label: 'Capital Expenditure',
      order: 2,
      fields: [{ uid: 'cf', label: 'Vehicle', order: 0 }],
      groups: [],
    },
  ];

  /** A section whose items include every mandatory element + a valid budget. */
  const mandatoryItems = () => [
    {
      uid: 'ope',
      type: ETemplateItemType.OP_PLAN_ELEMENTS,
      order: 1,
      required: true,
    },
    {
      uid: 'bud',
      type: ETemplateItemType.BUDGET,
      order: 2,
      required: true,
      categories: validBudgetCategories(),
    },
    {
      uid: 'kp',
      type: ETemplateItemType.KEY_PROCESSES,
      order: 3,
      required: true,
      columns: [{ uid: 'kp-c1', label: 'Key Processes', mandatory: true }],
    },
    {
      uid: 'mp',
      type: ETemplateItemType.MANPOWER_TABLE,
      order: 4,
      required: true,
      columns: [{ uid: 'mp-c1', label: 'Staff', mandatory: true }],
    },
    {
      uid: 'wp',
      type: ETemplateItemType.WORK_PROGRAMMES,
      order: 5,
      required: true,
      // AOP-6181: publishing requires ≥1 complete pillar (266/267).
      pillars: [
        {
          uid: 'wp-p1',
          order: 1,
          name: 'Pillar 1',
          assignedEntities: [],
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
      ],
    },
  ];

  function putTemplate(
    id: string,
    name: string,
    items: unknown[],
    withTitleFormat = true,
  ) {
    return request(httpServer)
      .put(`/v1/op-plan-templates/${id}`)
      .send({
        name,
        ...(withTitleFormat
          ? { opPlanTitleFormat: [{ kind: 'text', value: 'OP Plan' }] }
          : {}),
        sections: [
          {
            uid: 'sec-a',
            titleFormat: [{ kind: 'text', value: 'Section A' }],
            order: 1,
            items,
          },
        ],
      });
  }

  /** Create + configure a fully publishable template; return {id, name}. */
  async function publishableTemplate() {
    const { id, name } = await createTemplate();
    const put = await putTemplate(id, name, mandatoryItems());
    expect(put.status).toBe(200);
    return { id, name };
  }

  // ─── Tests ──────────────────────────────────────────────────────────────

  it('publishes a complete template → 200, status Published + year set', async () => {
    const { id } = await publishableTemplate();

    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: PUBLISH_YEAR });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'published', year: PUBLISH_YEAR });

    const get = await request(httpServer).get(`/v1/op-plan-templates/${id}`);
    expect(get.body).toMatchObject({ status: 'published', year: PUBLISH_YEAR });
  });

  it('GET /publish/available-years returns a floored, future window', async () => {
    const res = await request(httpServer).get(
      '/v1/op-plan-templates/publish/available-years',
    );
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.years)).toBe(true);
    expect(res.body.years).toContain(PUBLISH_YEAR);
    expect(res.body.years.every((y: number) => y >= 2027)).toBe(true);
  });

  it('excludes an already-published year from available-years', async () => {
    const { id } = await publishableTemplate();
    await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: PUBLISH_YEAR });

    const res = await request(httpServer).get(
      '/v1/op-plan-templates/publish/available-years',
    );
    expect(res.body.years).not.toContain(PUBLISH_YEAR);
  });

  it('rejects a second template for the same year — 409 (238)', async () => {
    const a = await publishableTemplate();
    await request(httpServer)
      .post(`/v1/op-plan-templates/${a.id}/publish`)
      .send({ year: PUBLISH_YEAR })
      .expect(200);

    const b = await publishableTemplate();
    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${b.id}/publish`)
      .send({ year: PUBLISH_YEAR });

    expect(res.status).toBe(409);
    expect(res.body.error_code).toBe(238);
  });

  it('rejects publishing an already-published template — 400 (235)', async () => {
    const { id } = await publishableTemplate();
    await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: PUBLISH_YEAR })
      .expect(200);

    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: PUBLISH_YEAR + 1 });
    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(235);
  });

  it('rejects when a mandatory element is missing — 400 (237) with names', async () => {
    const { id, name } = await createTemplate();
    // Drop the Budget element.
    const items = mandatoryItems().filter(
      (i) => i.type !== ETemplateItemType.BUDGET,
    );
    await putTemplate(id, name, items).expect(200);

    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: PUBLISH_YEAR });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(237);
    expect(res.body.missingElements).toContain('Budget');
    expect(res.body.message).toContain('Budget');
  });

  it('rejects when only the Work Programmes element is missing — 400 (237) (AOP-6610)', async () => {
    const { id, name } = await createTemplate();
    // Every mandatory element except Work Programmes.
    const items = mandatoryItems().filter(
      (i) => i.type !== ETemplateItemType.WORK_PROGRAMMES,
    );
    await putTemplate(id, name, items).expect(200);

    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: PUBLISH_YEAR });

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(237);
    expect(res.body.missingElements).toEqual(['Work Programmes']);
    expect(res.body.message).toContain('Work Programmes');
  });

  it('rejects when the OP Plan Name Format is empty — 400 (236)', async () => {
    const { id, name } = await createTemplate();
    await putTemplate(id, name, mandatoryItems(), false).expect(200);

    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: PUBLISH_YEAR });
    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(236);
  });

  it('forbids a standard user — 403', async () => {
    const { id } = await publishableTemplate();
    activeTestUser.value = STANDARD_USER_FIXTURE;

    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: PUBLISH_YEAR });
    expect(res.status).toBe(403);
  });

  // ─── Dry-run validate (POST /:id/publish/validate) ──────────────────────────

  describe('POST /:id/publish/validate — dry-run (with/without year)', () => {
    it('validates a complete template WITHOUT a year → 200 { valid: true }, no state change', async () => {
      const { id } = await publishableTemplate();

      const res = await request(httpServer)
        .post(`/v1/op-plan-templates/${id}/publish/validate`)
        .send({});
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ valid: true });

      // still Unpublished, no year stamped
      const get = await request(httpServer).get(`/v1/op-plan-templates/${id}`);
      expect(get.body.status).toBe('unpublished');
      expect(get.body.year ?? null).toBeNull();
    });

    it('validates WITH an available year → 200 and does NOT consume the year', async () => {
      const { id } = await publishableTemplate();

      const res = await request(httpServer)
        .post(`/v1/op-plan-templates/${id}/publish/validate`)
        .send({ year: PUBLISH_YEAR });
      expect(res.status).toBe(200);

      // the year is still available and the template can still be published for it
      const years = await request(httpServer).get(
        '/v1/op-plan-templates/publish/available-years',
      );
      expect(years.body.years).toContain(PUBLISH_YEAR);

      const publish = await request(httpServer)
        .post(`/v1/op-plan-templates/${id}/publish`)
        .send({ year: PUBLISH_YEAR });
      expect(publish.status).toBe(200);
    });

    it('rejects a missing mandatory element — 400 (237), no year needed', async () => {
      const { id, name } = await createTemplate();
      const items = mandatoryItems().filter(
        (i) => i.type !== ETemplateItemType.BUDGET,
      );
      await putTemplate(id, name, items).expect(200);

      const res = await request(httpServer)
        .post(`/v1/op-plan-templates/${id}/publish/validate`)
        .send({});
      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(237);
      expect(res.body.missingElements).toContain('Budget');
    });

    it('rejects a taken year when validating WITH a year — 409 (238)', async () => {
      const a = await publishableTemplate();
      await request(httpServer)
        .post(`/v1/op-plan-templates/${a.id}/publish`)
        .send({ year: PUBLISH_YEAR })
        .expect(200);

      const b = await publishableTemplate();
      const res = await request(httpServer)
        .post(`/v1/op-plan-templates/${b.id}/publish/validate`)
        .send({ year: PUBLISH_YEAR });
      expect(res.status).toBe(409);
      expect(res.body.error_code).toBe(238);
    });

    it('forbids a standard user — 403', async () => {
      const { id } = await publishableTemplate();
      activeTestUser.value = STANDARD_USER_FIXTURE;

      const res = await request(httpServer)
        .post(`/v1/op-plan-templates/${id}/publish/validate`)
        .send({});
      expect(res.status).toBe(403);
    });
  });
});
