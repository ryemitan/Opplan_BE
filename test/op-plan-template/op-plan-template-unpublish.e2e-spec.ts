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
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';

/**
 * E2E for Unpublish Template (AOP-6678): POST /v1/op-plan-templates/:id/unpublish.
 * Exercises routing, permission (PUBLISH_OP_PLAN_TEMPLATE), the status/year
 * transition, and the two guards — not-published (400) and the frozen-template
 * rule (409 when ≥1 OP Plan was created from the template). The "has plans"
 * case creates a real OP Plan through the template-driven create flow (AOP-6612).
 *
 * Routes:
 *   POST /v1/op-plan-templates/:id/unpublish  – PUBLISH_OP_PLAN_TEMPLATE
 */
describe('OpPlanTemplate unpublish (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

  // Both PA-publishable (>= 2027) and inside the OP creatable window
  // (<= currentYear + 1), so one template backs both publish and OP creation.
  const YEAR = Math.max(new Date().getFullYear(), 2027);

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

  // ─── Template helpers (mirror op-plan-template-publish.e2e-spec.ts) ──────────

  let seq = 0;

  async function createTemplate(): Promise<{ id: string; name: string }> {
    seq += 1;
    const name = `Unpublish T ${seq}-${Date.now()}`;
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

  /** Create + configure a fully publishable template; return {id, name}. */
  async function publishableTemplate(): Promise<{ id: string; name: string }> {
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

  /** Create + publish a template for YEAR; return {id, name}. */
  async function publishedTemplate(): Promise<{ id: string; name: string }> {
    const { id, name } = await publishableTemplate();
    const res = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: YEAR });
    expect(res.status).toBe(200);
    return { id, name };
  }

  // ─── Entity + OP-plan helpers (mirror operation-plan.e2e-spec.ts) ────────────

  async function createDepartment(): Promise<number> {
    const cluster = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: 'CL-UP', fullName: 'Unpublish Cluster' });
    expect(cluster.status).toBe(201);
    const division = await request(httpServer).post('/v1/division').send({
      shortName: 'DIV-UP',
      fullName: 'Unpublish Division',
      clusterId: cluster.body.id,
    });
    expect(division.status).toBe(201);
    const department = await request(httpServer).post('/v1/department').send({
      shortName: 'DEPT-UP',
      fullName: 'Unpublish Department',
      divisionId: division.body.id,
    });
    expect(department.status).toBe(201);
    return department.body.id as number;
  }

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

  /** Creates an OP Plan for YEAR from the (single) published template. */
  async function createOpPlan(departmentId: number): Promise<void> {
    const res = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: YEAR,
    });
    expect(res.status).toBe(201);
  }

  // ─── Tests ──────────────────────────────────────────────────────────────

  it('unpublishes a Published template → 200, status Unpublished + year cleared', async () => {
    const { id } = await publishedTemplate();

    const res = await request(httpServer).post(
      `/v1/op-plan-templates/${id}/unpublish`,
    );

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('unpublished');
    expect(res.body.year).toBeNull();
  });

  it('rejects unpublishing an already-unpublished template — 400', async () => {
    // A freshly created template is Unpublished.
    const { id } = await createTemplate();

    const res = await request(httpServer).post(
      `/v1/op-plan-templates/${id}/unpublish`,
    );

    expect(res.status).toBe(400);
    expect(res.body.error_code).toBe(247);
  });

  it('rejects when an OP Plan was created from the template — 409', async () => {
    const { id } = await publishedTemplate();
    const departmentId = await createDepartment();
    asOpUser(departmentId);
    await createOpPlan(departmentId);

    activeTestUser.value = PLATFORM_ADMIN_USER;
    const res = await request(httpServer).post(
      `/v1/op-plan-templates/${id}/unpublish`,
    );

    expect(res.status).toBe(409);
    expect(res.body.error_code).toBe(248);
  });

  it('forbids unpublish without PUBLISH_OP_PLAN_TEMPLATE', async () => {
    const { id } = await publishedTemplate();
    activeTestUser.value = STANDARD_USER_FIXTURE;

    const res = await request(httpServer).post(
      `/v1/op-plan-templates/${id}/unpublish`,
    );

    expect(res.status).toBe(403);
  });

  it('blocks creating an OP Plan for the year once the template is unpublished (AC 3.5)', async () => {
    // Publish for YEAR, then unpublish → the year has no published template.
    const { id } = await publishedTemplate();
    const departmentId = await createDepartment();

    const unpublish = await request(httpServer).post(
      `/v1/op-plan-templates/${id}/unpublish`,
    );
    expect(unpublish.status).toBe(200);

    // A create for that year now finds no published template and is rejected
    // (NO_PUBLISHED_TEMPLATE_FOR_YEAR, 246 — the AOP-6612 create guard).
    asOpUser(departmentId);
    const create = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: YEAR,
    });

    expect(create.status).toBe(400);
    expect(create.body.error_code).toBe(246);
  });

  // ─── hasCreatedOpPlans read signal (Phase 2) ────────────────────────────────

  it('list marks hasCreatedOpPlans true for a template with an OP Plan', async () => {
    // withPlan: published + one OP Plan created from it → frozen
    const { id: withPlanId } = await publishedTemplate();
    const departmentId = await createDepartment();
    asOpUser(departmentId);
    await createOpPlan(departmentId);
    activeTestUser.value = PLATFORM_ADMIN_USER;

    // noPlan: a plain Unpublished template with no plans
    const { id: noPlanId } = await createTemplate();

    const res = await request(httpServer).get('/v1/op-plan-templates');
    expect(res.status).toBe(200);

    const rows = res.body.rows as {
      id: string;
      hasCreatedOpPlans: boolean;
    }[];
    expect(rows.find((r) => r.id === withPlanId)?.hasCreatedOpPlans).toBe(true);
    expect(rows.find((r) => r.id === noPlanId)?.hasCreatedOpPlans).toBe(false);
  });

  it('detail exposes hasCreatedOpPlans', async () => {
    const { id } = await publishedTemplate();
    const departmentId = await createDepartment();
    asOpUser(departmentId);
    await createOpPlan(departmentId);
    activeTestUser.value = PLATFORM_ADMIN_USER;

    const res = await request(httpServer).get(`/v1/op-plan-templates/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.hasCreatedOpPlans).toBe(true);
  });
});
