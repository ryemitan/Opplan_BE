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
import { EOperationPlanEntityType } from '../../src/common/enums/operation-plan.enum';

/**
 * E2E for Preview Template (AOP-6614 / AOP-6645):
 *   GET /v1/op-plan-templates/:id/preview?entityType=&entityId=
 *
 * Exercises routing, permission (VIEW_OP_PLAN_TEMPLATE), the read-only
 * materialization for a selected entity, the Published/Unpublished template
 * meta, and the not-found + validation rejections. The endpoint persists
 * nothing — it only materializes the template body for the chosen entity.
 *
 * Routes:
 *   GET /v1/op-plan-templates/:id/preview  – VIEW_OP_PLAN_TEMPLATE
 */
describe('OpPlanTemplate preview (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

  // Publishable (>= 2027) so one template backs both publish + preview paths.
  const YEAR = Math.max(new Date().getFullYear(), 2027);
  // Syntactically valid, non-existent ObjectId for the 404 path.
  const MISSING_TEMPLATE_ID = '64a99f2e4f3b2c1a8e7d6f5a';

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

  // ─── Template helpers (mirror op-plan-template-unpublish.e2e-spec.ts) ────────

  let seq = 0;

  async function createTemplate(): Promise<{ id: string; name: string }> {
    seq += 1;
    const name = `Preview T ${seq}-${Date.now()}`;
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

  /** Create + configure a fully materializable template; returns {id, name}. */
  async function configuredTemplate(): Promise<{ id: string; name: string }> {
    const { id, name } = await createTemplate();
    const put = await request(httpServer)
      .put(`/v1/op-plan-templates/${id}`)
      .send({
        name,
        opPlanTitleFormat: [{ kind: 'text', value: 'OP Plan' }],
        sections: [
          {
            uid: 'sec-a',
            titleFormat: [{ kind: 'text', value: 'Section A' }],
            order: 1,
            items: mandatoryItems(),
          },
        ],
      });
    expect(put.status).toBe(200);
    return { id, name };
  }

  /** Configured + published template for YEAR; returns {id, name}. */
  async function publishedTemplate(): Promise<{ id: string; name: string }> {
    const { id, name } = await configuredTemplate();
    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: YEAR });
    expect(res.status).toBe(200);
    return { id, name };
  }

  async function createDepartment(): Promise<number> {
    const cluster = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: 'CL-PV', fullName: 'Preview Cluster' });
    expect(cluster.status).toBe(201);
    const division = await request(httpServer).post('/v1/division').send({
      shortName: 'DIV-PV',
      fullName: 'Preview Division',
      clusterId: cluster.body.id,
    });
    expect(division.status).toBe(201);
    const department = await request(httpServer).post('/v1/department').send({
      shortName: 'DEPT-PV',
      fullName: 'Preview Department',
      divisionId: division.body.id,
    });
    expect(department.status).toBe(201);
    return department.body.id as number;
  }

  function previewUrl(
    id: string,
    entityType: string,
    entityId: number | string,
  ) {
    return `/v1/op-plan-templates/${id}/preview?entityType=${entityType}&entityId=${entityId}`;
  }

  // ─── Tests ──────────────────────────────────────────────────────────────

  it('previews a published template for a department → 200 with materialized body', async () => {
    const { id } = await publishedTemplate();
    const departmentId = await createDepartment();

    const res = await request(httpServer).get(
      previewUrl(id, EOperationPlanEntityType.DEPARTMENT, departmentId),
    );

    expect(res.status).toBe(200);
    expect(typeof res.body.title).toBe('string');
    expect(res.body.title.length).toBeGreaterThan(0);
    expect(res.body.sections).toBeInstanceOf(Object);
    expect(Array.isArray(res.body.sections)).toBe(false);
    expect(res.body.template).toMatchObject({
      status: 'published',
      year: YEAR,
    });
  });

  it('previews an unpublished template → 200 with year null', async () => {
    const { id } = await configuredTemplate(); // configured but not published
    const departmentId = await createDepartment();

    const res = await request(httpServer).get(
      previewUrl(id, EOperationPlanEntityType.DEPARTMENT, departmentId),
    );

    expect(res.status).toBe(200);
    expect(res.body.template.status).toBe('unpublished');
    expect(res.body.template.year).toBeNull();
  });

  it('unknown template id → 404 TEMPLATE_NOT_FOUND', async () => {
    const res = await request(httpServer).get(
      previewUrl(MISSING_TEMPLATE_ID, EOperationPlanEntityType.DEPARTMENT, 1),
    );

    expect(res.status).toBe(404);
    expect(res.body.error_code).toBe(213);
  });

  it('valid template but non-existent entityId → 404 (entity does not resolve)', async () => {
    const { id } = await publishedTemplate();

    const res = await request(httpServer).get(
      previewUrl(id, EOperationPlanEntityType.DEPARTMENT, 999999),
    );

    expect(res.status).toBe(404);
    // getOpPlanEntity → departmentService.findById(id, true) → DEPARTMENT_NOT_FOUND
    expect(res.body.error_code).toBe(11);
  });

  it('rejects a malformed entityType → 400', async () => {
    const { id } = await createTemplate();

    const res = await request(httpServer).get(
      previewUrl(id, 'NotAnEntityType', 1),
    );

    expect(res.status).toBe(400);
  });

  it('forbids preview without VIEW_OP_PLAN_TEMPLATE', async () => {
    const { id } = await publishedTemplate();
    const departmentId = await createDepartment();
    activeTestUser.value = STANDARD_USER_FIXTURE;

    const res = await request(httpServer).get(
      previewUrl(id, EOperationPlanEntityType.DEPARTMENT, departmentId),
    );

    expect(res.status).toBe(403);
  });
});
