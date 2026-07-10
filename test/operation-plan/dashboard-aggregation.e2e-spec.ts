import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createTestApp, cleanTestDatabase } from '../app-test.factory';
import { OperationPlan } from '../../src/common/database/schemas/operation-plan.schema';
import { OperationPlanRepository } from '../../src/modules/operation-plan/repositories/operation-plan.repository';
import { EOperationPlanEntityType } from '../../src/common/enums/operation-plan.enum';
import { EOperationPlanStatus } from '../../src/modules/operation-plan/enums/operation-plan-status.enum';
import { EBudgetCategoryKind } from '../../src/common/enums/budget-category-kind.enum';

/**
 * P7 — verifies the aggregation rewrite (normalize-into-legacy-path) against a
 * REAL MongoDB. Unit tests can only assert the stage shape; only a live Mongo
 * executes the `$reduce`/`$objectToArray` normalization.
 *
 * Core proof: a plan whose entities live under an OPAQUE section key produces
 * byte-identical dashboard output to an otherwise-identical plan with entities
 * at the legacy `section4` key. If the normalize stages work, the section key
 * is irrelevant; if they don't, the dynamic plan yields empty/no rows.
 *
 * Budget note: `total_expenses` reads the generalized budget tree, resolved by
 * PRESENCE (not a fixed key). The legacy plan keeps budget at `section7`; the
 * dynamic plan places it under an opaque key — both must yield the same total.
 * The tree also exercises the kind filter (Revenue excluded) and the depth
 * flatten (a value nested inside a group).
 */
describe('Dashboard aggregation — dynamic section keys (P7) (e2e)', () => {
  let app: INestApplication;
  let opModel: Model<OperationPlan>;
  let repo: OperationPlanRepository;

  const LEGACY_ENTITY_ID = 90501;
  const DYNAMIC_ENTITY_ID = 90502;
  const LEGACY_STEP_ID = 901000;
  const DYNAMIC_STEP_ID = 902000;
  const OPAQUE_KEY = 'op-elements-7c1f3a';

  // New budget tree. total_expenses = sum of Operating + Capital field values,
  // at any depth (revenue excluded). Here: 20 (operating, nested in a group) +
  // 10 + 5 (capital, direct fields) = 35. Revenue (150) must NOT be counted.
  const BUDGET = {
    uid: 'budget-1',
    categories: [
      {
        uid: 'cat-rev',
        kind: EBudgetCategoryKind.REVENUE,
        label: 'Revenue',
        order: 0,
        fields: [
          { uid: 'r1', label: 'Interest Income', order: 0, value: 100 },
          { uid: 'r2', label: 'Fees Income', order: 1, value: 50 },
          { uid: 'r3', label: 'Other Income', order: 2, value: 0 },
        ],
        groups: [],
      },
      {
        uid: 'cat-op',
        kind: EBudgetCategoryKind.EXPENDITURE,
        label: 'Operating Expenditure',
        order: 1,
        fields: [],
        groups: [
          {
            uid: 'g-sal',
            label: 'Salaries & Other Personal Expenses',
            order: 0,
            fields: [
              { uid: 'o1', label: 'Basic Salaries', order: 0, value: 20 },
            ],
          },
        ],
      },
      {
        uid: 'cat-cap',
        kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
        label: 'Capital Expenditure',
        order: 2,
        fields: [
          { uid: 'c1', label: 'Motor Vehicle', order: 0, value: 10 },
          { uid: 'c2', label: 'IT Infrastructure', order: 1, value: 5 },
        ],
        groups: [],
      },
    ],
  };
  const EXPECTED_TOTAL_EXPENSES = 35;

  const buildEntities = (stepId: number) => [
    {
      // Numeric type code 4 = ACTIVITY (legacy encoding). collectDashboardData
      // keys off the child's 'STEP'; collectDashboardItemsData keys off this
      // numeric object type — the fixture must satisfy both.
      type: 4,
      id: 10,
      item: { id: 100, name: 'Key Activity 1' },
      children: [
        {
          type: 'STEP',
          item: { id: stepId, name: 'Step 1' },
          description: 'Do the thing',
          info: { status: 'complete', budgetSpent: 7 },
          budget: 0,
          manpower: [],
          timeline: 1,
          targetDate: '2026-03-01',
          tierTrackingLevel: [],
        },
      ],
    },
  ];

  // A 2-level objectives hierarchy (objective → child objective with activities,
  // no grandchildren) → hits the `lvl2` branch of collectDashboardObjectivesData.
  // Field name keeps the legacy `objectvies…` typo on purpose.
  const buildObjectivesHierarchy = () => [
    {
      id: 'obj-1',
      name: 'Objective 1',
      tierId: 2,
      children: [
        {
          id: 'child-1',
          name: 'Child Objective 1',
          tierId: 25,
          activities: [
            { type: 4, item: { id: 1 } },
            { type: 1, item: { id: 2 } },
          ],
        },
      ],
    },
  ];

  const buildPlan = (
    elementsSectionKey: string,
    entityId: number,
    stepId: number,
    budgetSectionKey: string,
  ) => ({
    entityType: EOperationPlanEntityType.DEPARTMENT,
    entityId,
    year: 2026,
    title: 'Dashboard Aggregation Test OP',
    status: EOperationPlanStatus.DRAFT,
    createdByUser: 1,
    sections: {
      // The "OP Plan Elements" section holds both the entities hierarchy and the
      // objectives hierarchy (as in legacy section4). For the dynamic plan this
      // sits under an opaque key so the normalize stages must resolve both.
      [elementsSectionKey]: {
        title: 'OP Plan Elements',
        entities: buildEntities(stepId),
        objectviesActivitiesHierarchy: buildObjectivesHierarchy(),
      },
      // Budget is resolved by presence, so the dynamic plan places it under an
      // opaque key (not section7) — total_expenses must still resolve to 35.
      [budgetSectionKey]: { title: 'Budget', budgetData: BUDGET },
    },
  });

  // Drop fields that legitimately differ between two distinct documents.
  // `step_id` is plan-specific (the two fixtures use different step ids), so it
  // is stripped for the parity comparison and asserted separately below.
  const normalizeRow = (row: Record<string, any>) => {
    const { opplan_id, entity_id, created_at, step_id, ...rest } = row;
    void opplan_id;
    void entity_id;
    void created_at;
    void step_id;
    return rest;
  };

  beforeAll(async () => {
    app = await createTestApp();
    await app.init();
    opModel = app.get<Model<OperationPlan>>(getModelToken(OperationPlan.name));
    repo = app.get(OperationPlanRepository);
    await cleanTestDatabase(app);
  });

  afterAll(async () => {
    await cleanTestDatabase(app);
    await app.close();
  });

  beforeEach(async () => {
    // Legacy plan: entities + budget at legacy keys. Dynamic plan: both under
    // opaque keys — exercises presence-based resolution of entities AND budget.
    await opModel.create(
      buildPlan('section4', LEGACY_ENTITY_ID, LEGACY_STEP_ID, 'section7'),
    );
    await opModel.create(
      buildPlan(
        OPAQUE_KEY,
        DYNAMIC_ENTITY_ID,
        DYNAMIC_STEP_ID,
        'budget-9f2a1c',
      ),
    );
  });

  afterEach(async () => {
    await cleanTestDatabase(app);
  });

  it('collectDashboardData: opaque-key plan yields identical row to the legacy-key plan', async () => {
    const rows = await repo.collectDashboardData();

    const legacyRow = rows.find((r) => r.entity_id === LEGACY_ENTITY_ID);
    const dynamicRow = rows.find((r) => r.entity_id === DYNAMIC_ENTITY_ID);

    // If normalization failed, the dynamic plan would produce no entity row.
    expect(legacyRow).toBeDefined();
    expect(dynamicRow).toBeDefined();

    // The entities resolved correctly under the opaque key → same projection.
    expect(normalizeRow(dynamicRow)).toEqual(normalizeRow(legacyRow));

    // Sanity: real values came through (not an empty/zero row).
    expect(legacyRow.activity_id).toBe(100);
    expect(legacyRow.step_name).toBe('Do the thing');
    expect(legacyRow.step_status).toBe('complete');
    expect(legacyRow.total_expenses).toBe(EXPECTED_TOTAL_EXPENSES);

    // AOP-1421: step identity + actual budget spent (from the step's info).
    expect(legacyRow.step_id).toBe(LEGACY_STEP_ID);
    expect(dynamicRow.step_id).toBe(DYNAMIC_STEP_ID);
    expect(legacyRow.budget_spent).toBe(7);
  });

  it('collectDashboardItemsData: opaque-key plan yields identical row to the legacy-key plan', async () => {
    const rows = await repo.collectDashboardItemsData();

    const legacyRow = rows.find((r) => r.entity_id === LEGACY_ENTITY_ID);
    const dynamicRow = rows.find((r) => r.entity_id === DYNAMIC_ENTITY_ID);

    expect(legacyRow).toBeDefined();
    expect(dynamicRow).toBeDefined();
    expect(normalizeRow(dynamicRow)).toEqual(normalizeRow(legacyRow));

    // AOP-1421: the activity is top-level in the fixture → no parent object.
    expect(legacyRow.parent_object_id).toBeNull();
  });

  it('collectDashboardObjectivesData: opaque-key plan yields identical row to the legacy-key plan', async () => {
    const rows = await repo.collectDashboardObjectivesData();

    const legacyRow = rows.find((r) => r.entity_id === LEGACY_ENTITY_ID);
    const dynamicRow = rows.find((r) => r.entity_id === DYNAMIC_ENTITY_ID);

    // No row for the dynamic plan ⇒ the objectives hierarchy wasn't resolved
    // from under its opaque key.
    expect(legacyRow).toBeDefined();
    expect(dynamicRow).toBeDefined();
    expect(normalizeRow(dynamicRow)).toEqual(normalizeRow(legacyRow));

    // Sanity: the hierarchy actually resolved (not an empty/null row).
    expect(legacyRow.main_objective_id).toBe('obj-1');
    expect(legacyRow.child_objective_id).toBe('child-1');
    expect(legacyRow.child_objective_key_activities_count).toBe(1);
    expect(legacyRow.child_objective_initiatives_count).toBe(1);
  });

  it('findDocumentIdByStepId: finds a step that lives under an opaque section key', async () => {
    const dynamicPlan = await opModel
      .findOne({ entityId: DYNAMIC_ENTITY_ID })
      .lean()
      .exec();
    const legacyPlan = await opModel
      .findOne({ entityId: LEGACY_ENTITY_ID })
      .lean()
      .exec();

    const dynamicHits = (await repo.findDocumentIdByStepId(
      DYNAMIC_STEP_ID,
    )) as Array<{ _id: unknown }>;
    const legacyHits = (await repo.findDocumentIdByStepId(
      LEGACY_STEP_ID,
    )) as Array<{ _id: unknown }>;

    expect(dynamicHits.map((h) => String(h._id))).toContain(
      String(dynamicPlan?._id),
    );
    expect(legacyHits.map((h) => String(h._id))).toContain(
      String(legacyPlan?._id),
    );
  });
});
