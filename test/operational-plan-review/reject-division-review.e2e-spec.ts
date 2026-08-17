import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  MANAGING_DIRECTOR_USER,
  PLATFORM_ADMIN_USER,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { EOperationPlanEntityType } from '../../src/common/enums/operation-plan.enum';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationalPlanReviewRepository } from '@modules/operational-plan-review/operational-plan-review.repository';
import { EOperationalPlanReviewStage } from '@modules/operational-plan-review/enums/operational-plan-review-stage.enum';
import { EOperationalPlanReviewStatus } from '@modules/operational-plan-review/enums/operational-plan-review-status.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';

/**
 * E2E for rejecting a Division OP Plan that sits in Division Review (AOP-6974):
 *   POST /v1/operational-plan-review/reject/:documentId – CAN_REJECT_DOCUMENT_REVIEW
 *
 * A Division plan's review chain starts at DIVISION_REVIEW with no previous
 * review row, so a reject by the division's Managing Director must close that
 * row and walk the document all the way back to Draft in one step.
 */
describe('Reject a Division plan in Division Review (e2e)', () => {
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

  let seq = 0;

  const budgetCategories = () => [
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

  const templateItems = () => [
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
      categories: budgetCategories(),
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
      required: false,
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

  async function publishedTemplate(): Promise<void> {
    seq += 1;
    const name = `RDR T ${seq}-${Date.now()}`;
    const created = await request(httpServer)
      .post('/v1/op-plan-templates')
      .send({ name });
    expect(created.status).toBe(201);

    const put = await request(httpServer)
      .put(`/v1/op-plan-templates/${created.body.id}`)
      .send({
        name,
        opPlanTitleFormat: [{ kind: 'text', value: 'OP Plan' }],
        sections: [
          {
            uid: 'sec-a',
            titleFormat: [{ kind: 'text', value: 'Section A' }],
            order: 1,
            items: templateItems(),
          },
        ],
      });
    expect(put.status).toBe(200);

    const publish = await request(httpServer)
      .post(`/v1/op-plan-templates/${created.body.id}/publish`)
      .send({ year: YEAR });
    expect(publish.status).toBe(200);
  }

  async function createDivision(): Promise<number> {
    const cluster = await request(httpServer)
      .post('/v1/cluster')
      .send({ shortName: 'CL-RDR', fullName: 'RDR Cluster' });
    expect(cluster.status).toBe(201);
    const division = await request(httpServer).post('/v1/division').send({
      shortName: 'DIV-RDR',
      fullName: 'RDR Division',
      clusterId: cluster.body.id,
      canHasAnOpPlan: true,
    });
    expect(division.status).toBe(201);
    return division.body.id as number;
  }

  /** Platform Admin scoped to the division, so create + submit resolve. */
  function asDivisionAdmin(divisionId: number) {
    activeTestUser.value = {
      ...PLATFORM_ADMIN_USER,
      roles: [
        {
          role: 'platform_administrator',
          roleAssignments: [
            {
              entityType: EUserAssignment.DIVISION,
              entityId: divisionId,
              isMainAssignment: true,
            },
          ],
        },
      ],
    } as unknown as typeof activeTestUser.value;
  }

  /**
   * Puts the plan where `POST /request/:documentId` would put it — Division
   * Review with one open, PENDING division-stage review row and no previous
   * review. Set directly because the API route cannot reach that state without
   * a fully populated plan (submit-for-review validation), and the plan's
   * content is irrelevant to the reject transition under test.
   */
  async function putInDivisionReview(documentId: string) {
    const reviews = app.get(OperationalPlanReviewRepository);
    const plans = app.get(OperationPlanRepository);

    await reviews.create({
      documentId,
      reviewStage: EOperationalPlanReviewStage.DIVISION_REVIEW,
      requesterId: PLATFORM_ADMIN_USER.id,
      status: EOperationalPlanReviewStatus.PENDING,
    });
    await plans.update(documentId, {
      status: EOperationPlanStatus.DIVISION_REVIEW,
    } as never);
  }

  /** The division's Managing Director — the reviewer at the Division stage. */
  function asManagingDirector(divisionId: number) {
    activeTestUser.value = {
      ...MANAGING_DIRECTOR_USER,
      roles: [
        {
          role: 'managing_director',
          roleAssignments: [
            {
              entityType: EUserAssignment.DIVISION,
              entityId: divisionId,
              isMainAssignment: true,
            },
          ],
        },
      ],
    } as unknown as typeof activeTestUser.value;
  }

  it('sends the plan back to Draft when the Managing Director rejects it', async () => {
    await publishedTemplate();
    const divisionId = await createDivision();
    asDivisionAdmin(divisionId);

    const created = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DIVISION,
      entityId: divisionId,
      year: YEAR,
    });
    expect(created.status).toBe(201);
    const documentId = (created.body.id ?? created.body._id) as string;

    await putInDivisionReview(documentId);

    asManagingDirector(divisionId);
    const reject = await request(httpServer)
      .post(`/v1/operational-plan-review/reject/${documentId}`)
      .send({ feedback: 'Needs more detail.' });

    expect(reject.status).toBe(201);

    const afterReject = await request(httpServer).get(
      `/v1/operation-plan/${documentId}`,
    );
    expect(afterReject.body.status).toBe(EOperationPlanStatus.DRAFT);
  });

  it('rejects after the reviewer opened the plan for editing', async () => {
    await publishedTemplate();
    const divisionId = await createDivision();
    asDivisionAdmin(divisionId);

    const created = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DIVISION,
      entityId: divisionId,
      year: YEAR,
    });
    expect(created.status).toBe(201);
    const documentId = (created.body.id ?? created.body._id) as string;

    await putInDivisionReview(documentId);

    asManagingDirector(divisionId);
    const editStart = await request(httpServer).post(
      `/v1/operation-plan/${documentId}/edit/start`,
    );
    expect(editStart.status).toBe(201);

    // The reviewer's own untouched copy is discarded by the guard, so the
    // "someone is editing" check must not fire on it.
    const reject = await request(httpServer)
      .post(`/v1/operational-plan-review/reject/${documentId}`)
      .send({ feedback: 'Needs more detail.' });

    expect(reject.status).toBe(201);
    const afterReject = await request(httpServer).get(
      `/v1/operation-plan/${documentId}`,
    );
    expect(afterReject.body.status).toBe(EOperationPlanStatus.DRAFT);
  });

  it('rejects when someone else left an untouched copy open', async () => {
    await publishedTemplate();
    const divisionId = await createDivision();
    asDivisionAdmin(divisionId);

    const created = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DIVISION,
      entityId: divisionId,
      year: YEAR,
    });
    expect(created.status).toBe(201);
    const documentId = (created.body.id ?? created.body._id) as string;

    await putInDivisionReview(documentId);

    // The author leaves an untouched copy behind — only they could ever close
    // it, so the reviewer used to be stuck with "someone is still editing".
    const editStart = await request(httpServer).post(
      `/v1/operation-plan/${documentId}/edit/start`,
    );
    expect(editStart.status).toBe(201);

    asManagingDirector(divisionId);
    const reject = await request(httpServer)
      .post(`/v1/operational-plan-review/reject/${documentId}`)
      .send({ feedback: 'Needs more detail.' });

    expect(reject.status).toBe(201);
    const afterReject = await request(httpServer).get(
      `/v1/operation-plan/${documentId}`,
    );
    expect(afterReject.body.status).toBe(EOperationPlanStatus.DRAFT);
  });

  it('rejects a plan stuck in review with no open review row left', async () => {
    await publishedTemplate();
    const divisionId = await createDivision();
    asDivisionAdmin(divisionId);

    const created = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DIVISION,
      entityId: divisionId,
      year: YEAR,
    });
    expect(created.status).toBe(201);
    const documentId = (created.body.id ?? created.body._id) as string;

    // Status says Division Review but no review row backs it — the plan could
    // neither be decided nor returned to Draft, so it was stuck for good.
    await app.get(OperationPlanRepository).update(documentId, {
      status: EOperationPlanStatus.DIVISION_REVIEW,
    } as never);

    asManagingDirector(divisionId);
    const reject = await request(httpServer)
      .post(`/v1/operational-plan-review/reject/${documentId}`)
      .send({ feedback: 'Needs more detail.' });

    expect(reject.status).toBe(201);
    const afterReject = await request(httpServer).get(
      `/v1/operation-plan/${documentId}`,
    );
    expect(afterReject.body.status).toBe(EOperationPlanStatus.DRAFT);
  });

  it('refuses to reject a plan that is not in review', async () => {
    await publishedTemplate();
    const divisionId = await createDivision();
    asDivisionAdmin(divisionId);

    const created = await request(httpServer).post('/v1/operation-plan').send({
      entityType: EOperationPlanEntityType.DIVISION,
      entityId: divisionId,
      year: YEAR,
    });
    expect(created.status).toBe(201);
    const documentId = (created.body.id ?? created.body._id) as string;

    asManagingDirector(divisionId);
    const reject = await request(httpServer)
      .post(`/v1/operational-plan-review/reject/${documentId}`)
      .send({ feedback: 'Needs more detail.' });

    expect(reject.status).toBe(400);
    expect(reject.body.error_code).toBe(44); // CANNOT_FIND_REVIEW

    const afterReject = await request(httpServer).get(
      `/v1/operation-plan/${documentId}`,
    );
    expect(afterReject.body.status).toBe(EOperationPlanStatus.DRAFT);
  });
});
