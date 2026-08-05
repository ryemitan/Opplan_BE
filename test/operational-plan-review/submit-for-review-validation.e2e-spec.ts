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
import { EOperationPlanEntityType } from '../../src/common/enums/operation-plan.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';

/**
 * E2E for the flag-driven submit-for-review validation (AOP-6708):
 *   POST /v1/operational-plan-review/request/:documentId
 *
 * Proves the wire: a template-driven OP Plan (created from a published template,
 * so `legacyOpPlan: false`) that is empty runs the NEW engine on submit and is
 * rejected with the part-based `OP_PLAN_ELEMENTS_MISSING` (250) — not a legacy
 * positional `SECTION_n` code. The engine's rule matrix is covered by the unit
 * spec; this asserts the dispatch + HTTP envelope end-to-end.
 *
 * Routes:
 *   POST /v1/operational-plan-review/request/:documentId – REQUEST_DOCUMENT_REVIEW
 */
describe('Submit-for-review validation (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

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

  // ─── Template + entity helpers (mirror op-plan-template-unpublish.e2e-spec) ──

  let seq = 0;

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

  /** Create + configure + publish a template for YEAR. */
  async function publishedTemplate(): Promise<string> {
    seq += 1;
    const name = `SFR T ${seq}-${Date.now()}`;
    const created = await request(httpServer)
      .post('/v1/op-plan-templates')
      .send({ name });
    expect(created.status).toBe(201);
    const id = created.body.id as string;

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

    const publish = await request(httpServer)
      .post(`/v1/op-plan-templates/${id}/publish`)
      .send({ year: YEAR });
    expect(publish.status).toBe(200);
    return id;
  }

  async function createDepartment(): Promise<number> {
    const cluster = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: 'CL-SFR', fullName: 'SFR Cluster' });
    expect(cluster.status).toBe(201);
    const division = await request(httpServer).post('/v1/division').send({
      shortName: 'DIV-SFR',
      fullName: 'SFR Division',
      clusterId: cluster.body.id,
    });
    expect(division.status).toBe(201);
    const department = await request(httpServer).post('/v1/department').send({
      shortName: 'DEPT-SFR',
      fullName: 'SFR Department',
      divisionId: division.body.id,
    });
    expect(department.status).toBe(201);
    return department.body.id as number;
  }

  /** Switch identity to a user assigned to `departmentId` (so create + submit resolve). */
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

  it('template plan missing OP Plan Elements is rejected on submit', async () => {
    await publishedTemplate();
    const departmentId = await createDepartment();
    asOpUser(departmentId);

    // Create-from-template → an EMPTY, template-driven plan (legacyOpPlan: false).
    const created = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: departmentId,
      year: YEAR,
    });
    expect(created.status).toBe(201);
    const documentId = (created.body.id ?? created.body._id) as string;

    // Submit-for-review → new engine fires on the empty OP Plan Elements part.
    const submit = await request(httpServer).post(
      `/v1/operational-plan-review/request/${documentId}`,
    );

    expect(submit.status).toBe(400);
    expect(submit.body.error_code).toBe(250); // OP_PLAN_ELEMENTS_MISSING
  });
});
