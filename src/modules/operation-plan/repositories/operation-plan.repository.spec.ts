import { OperationPlanRepository } from './operation-plan.repository';
import {
  dashboardAllExpendituresExpression,
  dashboardAllValuesExpression,
} from '../utils/dashboard-expenditure-aggregation.util';
import {
  EOperationPlanAdminTab,
  EOperationPlanEntityType,
  EOperationPlanFilter,
} from '../../../common/enums/operation-plan.enum';
import { ERole } from '../../user-role/enums/role.enum';
import { EUserAssignment } from '../../user/enums/user-assignment.enum';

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

// Regression coverage for the "some Platform Administrators see no OP plans"
// bug: the admin My/Other tab filter used to key off only `roleAssignments[0]`,
// so it returned an empty list whenever that arbitrary first assignment owned
// no active plan (or was an unmapped Cluster type). "My OP Plans" must span
// EVERY mapped assignment.
describe('OperationPlanRepository.findAndCountAllOpPlans admin tabs', () => {
  const buildListRepository = () => {
    const chain: any = {};
    ['populate', 'skip', 'limit', 'sort', 'lean'].forEach((method) => {
      chain[method] = jest.fn().mockReturnValue(chain);
    });
    chain.exec = jest.fn().mockResolvedValue([{ _id: 'op1' }]);

    const captured: { findFilter?: any; countFilter?: any } = {};
    const find = jest.fn().mockImplementation((filter) => {
      captured.findFilter = filter;
      return chain;
    });
    const countDocuments = jest.fn().mockImplementation((filter) => {
      captured.countFilter = filter;
      return Promise.resolve(1);
    });

    const operationPlanModel = { find, countDocuments };
    const repository = new OperationPlanRepository(operationPlanModel as any);
    return { repository, find, countDocuments, captured };
  };

  const currentYear = new Date().getFullYear();
  const activeFilterObj = {
    year: { $gte: currentYear },
    isArchived: { $ne: true },
  };
  const emptyEntityIds = {
    departmentIds: [],
    divisionIds: [],
    subsidiaryIds: [],
  };

  const platformAdmin = (roleAssignments: any[]) =>
    ({
      id: 5,
      roles: [{ role: ERole.PLATFORM_ADMINISTRATOR, roleAssignments }],
    }) as any;

  it('scopes MY_OP_PLANS to every mapped assignment, not just the first', async () => {
    const { repository, find, captured } = buildListRepository();
    const user = platformAdmin([
      { entityType: EUserAssignment.DEPARTMENT, entityId: 10 },
      { entityType: EUserAssignment.DIVISION, entityId: 20 },
      { entityType: EUserAssignment.SUBSIDIARY, entityId: 30 },
    ]);

    await repository.findAndCountAllOpPlans(
      EOperationPlanFilter.ACTIVE,
      EOperationPlanAdminTab.MY_OP_PLANS,
      emptyEntityIds,
      {},
      user,
    );

    expect(find).toHaveBeenCalledTimes(1);
    expect(captured.findFilter).toEqual({
      ...activeFilterObj,
      $or: [
        { entityId: 10, entityType: EOperationPlanEntityType.DEPARTMENT },
        { entityId: 20, entityType: EOperationPlanEntityType.DIVISION },
        { entityId: 30, entityType: EOperationPlanEntityType.SUBSIDIARY },
      ],
    });
  });

  it('includes later assignments even when the first is an unmapped Cluster', async () => {
    const { repository, captured } = buildListRepository();
    const user = platformAdmin([
      { entityType: EUserAssignment.CLUSTER, entityId: 99 },
      { entityType: EUserAssignment.DEPARTMENT, entityId: 10 },
    ]);

    await repository.findAndCountAllOpPlans(
      EOperationPlanFilter.ACTIVE,
      EOperationPlanAdminTab.MY_OP_PLANS,
      emptyEntityIds,
      {},
      user,
    );

    expect(captured.findFilter).toEqual({
      ...activeFilterObj,
      $or: [{ entityId: 10, entityType: EOperationPlanEntityType.DEPARTMENT }],
    });
  });

  it('returns empty for MY_OP_PLANS when no assignment maps to an OP entity', async () => {
    const { repository, find, countDocuments } = buildListRepository();
    const user = platformAdmin([
      { entityType: EUserAssignment.CLUSTER, entityId: 99 },
    ]);

    const result = await repository.findAndCountAllOpPlans(
      EOperationPlanFilter.ACTIVE,
      EOperationPlanAdminTab.MY_OP_PLANS,
      emptyEntityIds,
      {},
      user,
    );

    expect(result).toEqual({ rows: [], count: 0 });
    expect(find).not.toHaveBeenCalled();
    expect(countDocuments).not.toHaveBeenCalled();
  });

  it('excludes every mapped assignment for OTHER_OP_PLANS', async () => {
    const { repository, captured } = buildListRepository();
    const user = platformAdmin([
      { entityType: EUserAssignment.DEPARTMENT, entityId: 10 },
      { entityType: EUserAssignment.DIVISION, entityId: 20 },
    ]);

    await repository.findAndCountAllOpPlans(
      EOperationPlanFilter.ACTIVE,
      EOperationPlanAdminTab.OTHER_OP_PLANS,
      emptyEntityIds,
      {},
      user,
    );

    expect(captured.findFilter).toEqual({
      ...activeFilterObj,
      $nor: [
        { entityId: 10, entityType: EOperationPlanEntityType.DEPARTMENT },
        { entityId: 20, entityType: EOperationPlanEntityType.DIVISION },
      ],
    });
  });
});
