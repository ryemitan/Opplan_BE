import { OperationPlanRepository } from './operation-plan.repository';
import {
  dashboardAllExpendituresExpression,
  dashboardAllValuesExpression,
} from '../utils/dashboard-expenditure-aggregation.util';

describe('OperationPlanRepository.collectDashboardData', () => {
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
    // Both shared expenditure expressions are present in the layer.
    expect(serialized).toContain(
      JSON.stringify(dashboardAllExpendituresExpression),
    );
    expect(serialized).toContain(JSON.stringify(dashboardAllValuesExpression));
  };

  it('uses the shared presence-based expenditure aggregation in all four dashboard layers', async () => {
    const { repository, aggregate } = buildRepository();

    await repository.collectDashboardData();

    expect(aggregate).toHaveBeenCalledTimes(4);
    for (const [pipeline] of aggregate.mock.calls) {
      pipelineUsesSharedExpenditureAggregation(pipeline);
    }
  });
});
