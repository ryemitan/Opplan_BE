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

  const pipelineUsesUidTolerantExpenditureAggregation = (
    pipeline: object[],
  ) => {
    const serialized = JSON.stringify(pipeline);
    expect(serialized).toContain('"uid"');
    expect(serialized).not.toMatch(/\$isArray.*\$objectToArray/);
    expect(serialized).toContain(
      JSON.stringify(dashboardAllExpendituresExpression),
    );
    expect(serialized).toContain(JSON.stringify(dashboardAllValuesExpression));
  };

  it('uses uid-tolerant expenditure aggregation in all four dashboard layers', async () => {
    const { repository, aggregate } = buildRepository();

    await repository.collectDashboardData();

    expect(aggregate).toHaveBeenCalledTimes(4);
    for (const [pipeline] of aggregate.mock.calls) {
      pipelineUsesUidTolerantExpenditureAggregation(pipeline);
    }
  });
});
