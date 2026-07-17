import { OperationPlanRepository } from './operation-plan.repository';
import {
  dashboardAllExpendituresExpression,
  dashboardAllValuesExpression,
} from '../utils/dashboard-expenditure-aggregation.util';

describe('OperationPlanRepository dashboard collectors', () => {
  const buildRepository = () => {
    const aggregate = jest.fn().mockResolvedValue([]);
    const operationPlanModel = { aggregate };
    const repository = new OperationPlanRepository(operationPlanModel as any);
    return { repository, aggregate };
  };

  const pipelineUsesSharedExpenditureAggregation = (pipeline: object[]) => {
    const serialized = JSON.stringify(pipeline);
    // Budget is resolved by presence over the section map — never a fixed key.
    expect(serialized).not.toContain('section7.budgetData');
    // Both shared expenditure expressions are present in the pipeline.
    expect(serialized).toContain(
      JSON.stringify(dashboardAllExpendituresExpression),
    );
    expect(serialized).toContain(JSON.stringify(dashboardAllValuesExpression));
  };

  // AOP-6797: the depth-dependent "layer1..4" ladders were replaced by a single
  // per-plan aggregation + a depth-independent Node flatten. Each collector now
  // runs exactly ONE aggregation (not one per nesting depth) and still resolves
  // the budget by presence.
  it('collectDashboardData runs a single presence-based aggregation', async () => {
    const { repository, aggregate } = buildRepository();

    const rows = await repository.collectDashboardData();

    expect(aggregate).toHaveBeenCalledTimes(1);
    pipelineUsesSharedExpenditureAggregation(aggregate.mock.calls[0][0]);
    expect(rows).toEqual([]); // no plans → no rows
  });

  it('collectDashboardItemsData runs a single presence-based aggregation', async () => {
    const { repository, aggregate } = buildRepository();

    const rows = await repository.collectDashboardItemsData();

    expect(aggregate).toHaveBeenCalledTimes(1);
    pipelineUsesSharedExpenditureAggregation(aggregate.mock.calls[0][0]);
    expect(rows).toEqual([]);
  });
});
