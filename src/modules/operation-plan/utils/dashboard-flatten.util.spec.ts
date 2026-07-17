import {
  DashboardPlanProjection,
  flattenDashboardItems,
  flattenDashboardSteps,
} from './dashboard-flatten.util';

/**
 * Unit tests for the depth-independent dashboard flatten (AOP-6797). The prior
 * aggregation ladders captured STEPs only at depths 2–5 and items at depths
 * 1–3, so a `Department → Initiative → Programme → Project → Key Activity →
 * Step` branch (STEP at depth 6) was silently dropped. These tests build that
 * exact shape and assert every node is captured regardless of depth.
 */
describe('dashboard-flatten.util', () => {
  const step = (
    id: number,
    name: string,
    over: Record<string, unknown> = {},
  ) => ({
    type: 'STEP',
    item: { id },
    description: name,
    info: { status: 'in_progress', budgetSpent: 10 },
    budget: 500,
    manpower: [{ id: 45 }],
    timeline: 3,
    targetDate: '2026-12-31',
    tierTrackingLevel: [{ title: 'Tier 1' }],
    ...over,
  });

  // DEPARTMENT(55)
  //   ├─ Key Activity(1124)                          → steps A1,A2  (depth 3)
  //   └─ Initiative(201) → Programme(202) → Project(203) → Key Activity(1125)
  //                                                    → steps A3,A4,A5 (depth 6)
  const plan = (): DashboardPlanProjection => ({
    _id: 'plan-1',
    createdAt: '2026-07-16T00:00:00Z',
    status: 'published',
    title: 'BID2 OP',
    year: 2026,
    entityType: 'Division',
    entityId: 10,
    total_expenses: 1500,
    entities: [
      {
        type: 'DEPARTMENT',
        id: 55,
        children: [
          {
            type: 4, // Key Activity
            item: { id: 1124, name: 'Shallow KA' },
            children: [step(9001, 'KA-A1'), step(9002, 'KA-A2')],
          },
          {
            type: 1, // Initiative
            item: { id: 201, name: 'Init' },
            children: [
              {
                type: 2, // Programme
                item: { id: 202, name: 'Prog' },
                children: [
                  {
                    type: 3, // Project
                    item: { id: 203, name: 'Proj' },
                    children: [
                      {
                        type: 4, // Key Activity (deep)
                        item: { id: 1125, name: 'Deep KA' },
                        children: [
                          step(9003, 'KA-A3'),
                          step(9004, 'KA-A4'),
                          step(9005, 'KA-A5', { info: {} }), // no status → default
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });

  describe('flattenDashboardSteps', () => {
    it('captures every STEP regardless of depth (shallow depth-3 AND deep depth-6)', () => {
      const rows = flattenDashboardSteps([plan()]);
      expect(rows).toHaveLength(5); // 2 shallow + 3 deep — the ladder captured only 2
      expect(rows.map((r) => r.step_name).sort()).toEqual([
        'KA-A1',
        'KA-A2',
        'KA-A3',
        'KA-A4',
        'KA-A5',
      ]);
    });

    it('sets activity_id to the owning Key Activity and department_id to the root department', () => {
      const rows = flattenDashboardSteps([plan()]);
      const a1 = rows.find((r) => r.step_name === 'KA-A1')!;
      const a3 = rows.find((r) => r.step_name === 'KA-A3')!;
      expect(a1.activity_id).toBe(1124); // shallow KA
      expect(a3.activity_id).toBe(1125); // deep KA (depth 6)
      expect(a1.department_id).toBe(55);
      expect(a3.department_id).toBe(55);
      // total_expenses is the plan-level value, stamped on every row
      expect(a1.total_expenses).toBe(1500);
      expect(a3.total_expenses).toBe(1500);
    });

    it('preserves the step field projection incl. the "incomplete" status default', () => {
      const rows = flattenDashboardSteps([plan()]);
      const a1 = rows.find((r) => r.step_name === 'KA-A1')!;
      expect(a1).toMatchObject({
        opplan_id: 'plan-1',
        entity_type: 'Division',
        entity_id: 10,
        step_id: 9001,
        step_status: 'in_progress',
        step_budget: 500,
        budget_spent: 10,
        manpower: [{ id: 45 }],
        timeline: 3,
        target_date: '2026-12-31',
        tier: [{ title: 'Tier 1' }],
      });
      const a5 = rows.find((r) => r.step_name === 'KA-A5')!;
      expect(a5.step_status).toBe('incomplete'); // info.status missing → default
      expect(a5.budget_spent).toBe(0);
    });
  });

  describe('flattenDashboardItems', () => {
    it('captures every item regardless of depth, with the string type label', () => {
      const rows = flattenDashboardItems([plan()]);
      expect(rows).toHaveLength(5); // shallow KA + Init + Prog + Proj + deep KA
      const byId = new Map(rows.map((r) => [r.object_id, r]));
      expect(byId.get(1124)?.type).toBe('ACTIVITY');
      expect(byId.get(201)?.type).toBe('INITIATIVE');
      expect(byId.get(202)?.type).toBe('PROGRAMME');
      expect(byId.get(203)?.type).toBe('PROJECT');
      expect(byId.get(1125)?.type).toBe('ACTIVITY'); // depth-5 item, previously dropped
    });

    it('sets parent_object_id to the parent item, step_count for activities, and department_id', () => {
      const rows = flattenDashboardItems([plan()]);
      const byId = new Map(rows.map((r) => [r.object_id, r]));
      // Department carries no `item`, so items directly under it have null parent.
      expect(byId.get(1124)?.parent_object_id).toBeNull();
      expect(byId.get(201)?.parent_object_id).toBeNull();
      expect(byId.get(202)?.parent_object_id).toBe(201); // Programme under Initiative
      expect(byId.get(203)?.parent_object_id).toBe(202); // Project under Programme
      expect(byId.get(1125)?.parent_object_id).toBe(203); // deep KA under Project
      // step_count only for Activity nodes (count of direct STEP children)
      expect(byId.get(1124)?.step_count).toBe(2);
      expect(byId.get(1125)?.step_count).toBe(3);
      expect(byId.get(201)?.step_count).toBeNull();
      expect(byId.get(1124)?.department_id).toBe(55);
    });

    it(
      'defaults object_status to "incompleted" (distinct from steps' +
        ' "incomplete")',
      () => {
        const rows = flattenDashboardItems([
          {
            _id: 'p2',
            entities: [
              { type: 1, item: { id: 1, name: 'I' }, info: {}, children: [] },
            ],
          },
        ]);
        expect(rows[0].object_status).toBe('incompleted');
      },
    );
  });

  it('returns no rows for a plan with no entities', () => {
    expect(flattenDashboardSteps([{ _id: 'x', entities: [] }])).toEqual([]);
    expect(flattenDashboardItems([{ _id: 'x' }])).toEqual([]);
  });
});
