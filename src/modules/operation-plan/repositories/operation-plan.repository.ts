import { Model, ObjectId, Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import {
  EOperationPlanAdminTab,
  EOperationPlanEntityType,
  EOperationPlanFilter,
} from '@common/enums/operation-plan.enum';
import { IOPEntityIds } from '@common/interfaces/operation-plan.interface';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { statusesMatchingLabel } from '@modules/operation-plan/utils/op-status-search.util';
import { scanTierIdsInUse } from '@modules/operation-plan/utils/tier-usage-scan.util';
import { EArchiveReason } from '@modules/operation-plan/enums/archive-reason.enum';
import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  dashboardAllExpendituresExpression,
  dashboardAllValuesExpression,
} from '@modules/operation-plan/utils/dashboard-expenditure-aggregation.util';
import {
  normalizeEntitiesStage,
  normalizeObjectivesHierarchyStage,
} from '@modules/operation-plan/utils/section-aggregation.util';
import {
  DashboardPlanProjection,
  flattenDashboardItems,
  flattenDashboardSteps,
} from '@modules/operation-plan/utils/dashboard-flatten.util';

@Injectable()
export class OperationPlanRepository extends MongoAbstractRepository<OperationPlan> {
  constructor(
    @InjectModel(OperationPlan.name)
    private readonly operationPlanModel: Model<OperationPlan>,
  ) {
    super(operationPlanModel);
  }

  async deleteMany(ids: string[]) {
    await this.operationPlanModel.deleteMany({
      _id: { $in: ids },
    });
  }

  async findAndCountAllOpPlans(
    filter: EOperationPlanFilter,
    tab: EOperationPlanAdminTab | undefined,
    opPlanEntityIds: IOPEntityIds,
    options: {
      page?: number;
      limit?: number;
      sort?: any;
      search?: string;
    } = {},
    user: User,
  ) {
    const { page, limit, sort, search } = options;
    const { departmentIds, divisionIds, subsidiaryIds } = opPlanEntityIds;
    const currentYear = new Date().getFullYear();

    // AOP-6898: case-insensitive partial search on title OR status (matched by
    // its displayed label → stored enum values). DocumentDB-safe ($regex
    // string + $options, no aggregation). ANDed into the permission-scoped
    // filter of each branch below so search never widens visibility.
    const searchClause = search
      ? {
          $or: [
            {
              title: {
                $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                $options: 'i',
              },
            },
            { status: { $in: statusesMatchingLabel(search) } },
          ],
        }
      : undefined;

    const filterObj: {
      year?: object;
      isArchived?: boolean | object;
    } = {};

    switch (filter) {
      case EOperationPlanFilter.ACTIVE:
        filterObj.year = { $gte: currentYear };
        filterObj.isArchived = { $ne: true };
        break;
      case EOperationPlanFilter.PREVIOUS:
        filterObj.year = { $lt: currentYear };
        filterObj.isArchived = { $ne: true };
        break;
      case EOperationPlanFilter.ARCHIVED:
        filterObj.isArchived = true;
        break;
      default:
        break;
    }

    // ADMIN FLOW
    const platformAdminRole = user.roles.find(
      (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
    );

    if (platformAdminRole) {
      // Map EUserAssignment to the capitalized entityType stored on OP plans.
      // Cluster assignments are intentionally absent: OP plans only ever exist
      // for Division / Department / Subsidiary, so a cluster assignment can
      // never own an OP plan and is skipped below.
      const entityTypeMap = {
        [EUserAssignment.DIVISION]: EOperationPlanEntityType.DIVISION,
        [EUserAssignment.DEPARTMENT]: EOperationPlanEntityType.DEPARTMENT,
        [EUserAssignment.SUBSIDIARY]: EOperationPlanEntityType.SUBSIDIARY,
      };

      // "My OP Plans" must span EVERY entity the administrator is assigned to.
      // Previously only `roleAssignments[0]` was used, so the tab returned an
      // empty list whenever that arbitrary first assignment owned no active
      // plan (or was an unmapped type such as Cluster) — the source of the
      // "some admins see no plans" bug. Build one condition per mapped
      // assignment instead.
      const myEntityConditions = (platformAdminRole.roleAssignments ?? [])
        .map((assignment) => ({
          entityId: assignment.entityId,
          entityType: entityTypeMap[assignment.entityType],
        }))
        .filter((condition) => condition.entityType && condition.entityId);

      let filterForTab: any = { ...filterObj };

      if (tab === EOperationPlanAdminTab.MY_OP_PLANS) {
        // No mapped assignments → nothing qualifies as "mine". Return early
        // rather than building an invalid `$or: []`.
        if (!myEntityConditions.length) {
          return { rows: [], count: 0 };
        }
        filterForTab = { ...filterObj, $or: myEntityConditions };
      } else if (tab === EOperationPlanAdminTab.OTHER_OP_PLANS) {
        // No mapped assignments → every plan is "other".
        filterForTab = myEntityConditions.length
          ? { ...filterObj, $nor: myEntityConditions }
          : { ...filterObj };
      }

      // AND search into the tab-scoped filter (which itself carries the
      // permission $or/$nor) so the scope is preserved, not overwritten.
      const adminFilter = searchClause
        ? { $and: [filterForTab, searchClause] }
        : filterForTab;

      const [rows, count] = await Promise.all([
        this.operationPlanModel
          .find(adminFilter)
          .populate({
            path: 'copies',
            model: OperationPlanCopy.name,
            select: ['_id'],
            match: {
              createdByUser: user.id,
            },
          })
          .skip((page - 1) * limit)
          .limit(limit)
          .sort(sort)
          .lean()
          .exec(),
        this.operationPlanModel.countDocuments(adminFilter),
      ]);

      return { rows, count };
    }

    // BASE USER FLOW
    const queryConditions = [];

    if (divisionIds.length > 0) {
      queryConditions.push({
        entityId: { $in: divisionIds },
        entityType: EOperationPlanEntityType.DIVISION,
      });
    }

    if (departmentIds.length > 0) {
      queryConditions.push({
        entityId: { $in: departmentIds },
        entityType: EOperationPlanEntityType.DEPARTMENT,
      });
    }

    if (subsidiaryIds.length > 0) {
      queryConditions.push({
        entityId: { $in: subsidiaryIds },
        entityType: EOperationPlanEntityType.SUBSIDIARY,
      });
    }

    // Permission-scoped base filter; AND search on top so it narrows within
    // the user's visible plans rather than replacing the scope $or.
    const baseFilter = {
      ...filterObj,
      $or: queryConditions,
    };
    const finalBaseFilter = searchClause
      ? { $and: [baseFilter, searchClause] }
      : baseFilter;

    const [rows, count] = await Promise.all([
      this.operationPlanModel
        .find(finalBaseFilter)
        .populate({
          path: 'copies',
          model: OperationPlanCopy.name,
          select: ['_id'],
          match: {
            createdByUser: user.id,
          },
        })
        .skip((page - 1) * limit)
        .limit(limit ? limit : null)
        .sort(sort)
        .lean()
        .exec(),
      this.operationPlanModel.countDocuments(finalBaseFilter).exec(),
    ]);

    return { rows, count };
  }

  /**
   * How many OP Plans were created from a given template (`templateId`).
   * Feeds the Unpublish freeze guard (AOP-6678). Indexed on `templateId`.
   */
  async countOpPlansByTemplateId(templateId: string): Promise<number> {
    return this.operationPlanModel.countDocuments({ templateId }).exec();
  }

  /**
   * How many legacy OP Plans (pre-template, `legacyOpPlan: true`) exist for a
   * planning year. Feeds the Unpublish freeze for the seeded default year
   * templates (AOP-6678 bugfix): legacy plans carry no `templateId`, so
   * `countOpPlansByTemplateId` misses them.
   */
  async countLegacyOpPlansByYear(year: number): Promise<number> {
    return this.operationPlanModel
      .countDocuments({ year, legacyOpPlan: true })
      .exec();
  }

  /**
   * The subset of the given template ids that have ≥1 OP Plan created from
   * them, resolved in a single indexed `distinct` query. Feeds the template
   * list's `hasCreatedOpPlans` flag (AOP-6678) without a per-row count.
   */
  async getTemplateIdsWithOpPlans(templateIds: string[]): Promise<Set<string>> {
    if (templateIds.length === 0) {
      return new Set();
    }
    const found = (await this.operationPlanModel
      .distinct('templateId', { templateId: { $in: templateIds } })
      .exec()) as (string | null)[];
    return new Set(found.filter((id): id is string => id != null));
  }

  /**
   * The set of op-type tier ids referenced by any OP plan, scanned
   * depth-independently across the whole `sections` tree (AOP-1234).
   * `activeYearOnly` restricts to current/future planning years for the Retire
   * check.
   */
  async getOpTierIdsInUse(activeYearOnly = false): Promise<Set<number>> {
    return scanTierIdsInUse(this.operationPlanModel, activeYearOnly);
  }

  // Intentionally includes archived plans: archived plans with status
  // CLEARED/EXECUTIVE_REVIEW/APPROVED remain copyable when creating a new
  // OP plan for a future year.
  async findPriorOPPlansForEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ) {
    const currentYear = new Date().getFullYear();

    const queryConditions = [];

    if (entityType === EOperationPlanEntityType.DEPARTMENT) {
      queryConditions.push({
        entityId: entityId,
        entityType: EOperationPlanEntityType.DEPARTMENT,
      });
    } else if (entityType === EOperationPlanEntityType.DIVISION) {
      queryConditions.push({
        entityId: entityId,
        entityType: EOperationPlanEntityType.DIVISION,
      });
    } else if (entityType === EOperationPlanEntityType.SUBSIDIARY) {
      queryConditions.push({
        entityId: entityId,
        entityType: EOperationPlanEntityType.SUBSIDIARY,
      });
    }

    const queryFilter =
      queryConditions.length > 1
        ? { $and: queryConditions }
        : queryConditions[0] ?? {};

    queryFilter.status = {
      $in: [
        EOperationPlanStatus.CLEARED,
        EOperationPlanStatus.EXECUTIVE_REVIEW,
        EOperationPlanStatus.APPROVED,
      ],
    };

    const [rows, count] = await Promise.all([
      this.operationPlanModel.find(queryFilter).lean().exec(),
      this.operationPlanModel.countDocuments(queryFilter).exec(),
    ]);

    return { count, rows };
  }

  // Intentionally includes archived plans: Progress Reporting must keep
  // archived plans visible per AOP archive requirements.
  async findAllWithStatuses(
    statuses: EOperationPlanStatus[],
  ): Promise<OperationPlan[]> {
    return this.operationPlanModel
      .find({ status: { $in: statuses } })
      .lean()
      .exec() as unknown as OperationPlan[];
  }

  async getAllOPEntities() {
    return this.operationPlanModel
      .find({}, { entityId: 1, entityType: 1 })
      .lean()
      .exec();
  }

  async getThisYearOpByEntity(
    entityId: number,
    entityType: EOperationPlanEntityType,
    year: number,
  ) {
    return this.operationPlanModel
      .findOne({ entityId, entityType, year })
      .lean()
      .exec();
  }

  async getOPYearsByEntity(
    entityId: number,
    entityType: EOperationPlanEntityType,
  ): Promise<number[]> {
    return this.operationPlanModel.distinct('year', {
      entityId,
      entityType,
    });
  }

  async getAllOPTitlesByIds(opPlanIds: string[]) {
    return this.operationPlanModel
      .find(
        {
          _id: {
            $in: opPlanIds,
          },
        },
        { title: 1 },
      )
      .lean()
      .exec();
  }

  async getOPbyEntityEndStatuses(
    entityIds: number[],
    entityType: EOperationPlanEntityType,
    statuses: EOperationPlanStatus[],
  ) {
    return this.operationPlanModel
      .find(
        {
          status: {
            $in: statuses.length
              ? statuses
              : Object.values(EOperationPlanStatus),
          },
          entityId: {
            $in: entityIds,
          },
          entityType,
        },
        { entityId: 1, entityType: 1, _id: 1, status: 1 },
      )
      .lean()
      .exec();
  }

  /**
   * AOP-4875 P4/P5 approval gate: the (year, status) of every LIVE plan owned
   * by an entity. Archived plans are excluded (only live plans of a live entity
   * gate a promote/demote).
   */
  async getPlanYearStatusesByEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<{ year: number; status: EOperationPlanStatus }[]> {
    return this.operationPlanModel
      .find(
        { entityType, entityId, isArchived: { $ne: true } },
        { year: 1, status: 1, _id: 0 },
      )
      .lean<{ year: number; status: EOperationPlanStatus }[]>()
      .exec();
  }

  /**
   * AOP-6910 — the batched form of `getPlanYearStatusesByEntity`, for the
   * departments list's `canUpgrade` flag: one query per page instead of one per
   * row. `entityId` is projected so the caller can group by entity.
   */
  async getPlanYearStatusesByEntities(
    entityType: EOperationPlanEntityType,
    entityIds: number[],
  ): Promise<
    { entityId: number; year: number; status: EOperationPlanStatus }[]
  > {
    if (!entityIds.length) {
      return [];
    }

    return this.operationPlanModel
      .find(
        {
          entityType,
          entityId: { $in: entityIds },
          isArchived: { $ne: true },
        },
        { entityId: 1, year: 1, status: 1, _id: 0 },
      )
      .lean<
        { entityId: number; year: number; status: EOperationPlanStatus }[]
      >()
      .exec();
  }

  async getOPByStatuses(statuses: EOperationPlanStatus[]) {
    return this.operationPlanModel
      .find(
        {
          status: {
            $in: statuses,
          },
        },
        { entityId: 1, entityType: 1, _id: 1, status: 1 },
      )
      .lean()
      .exec();
  }

  async findAllByYear(planId: string, year: number) {
    return await this.operationPlanModel
      .find({
        _id: { $ne: planId },
        year,
      })
      .lean()
      .exec();
  }

  async findAllByIdsArr(opIds: string[], projection?: Record<string, number>) {
    return this.operationPlanModel
      .find(
        {
          _id: {
            $in: opIds,
          },
        },
        projection,
      )
      .lean()
      .exec();
  }

  async getOPTitles(ids: string[]) {
    return (await this.operationPlanModel
      .find(
        {
          _id: {
            $in: ids,
          },
        },
        { title: 1 },
      )
      .lean()
      .exec()) as unknown as { title: string }[];
  }

  async getOPStatusAndId(
    status: EOperationPlanStatus,
    entityId: number,
    entityType: EOperationPlanEntityType,
  ) {
    return (await this.operationPlanModel
      .find(
        {
          status,
          entityId,
          entityType,
        },
        { _id: 1, status: 1 },
      )
      .lean()
      .exec()) as unknown as { _id: string; status: EOperationPlanStatus };
  }

  async getOPByStatusesAndEntityId(
    statuses: EOperationPlanStatus[],
    entityId: number,
    entityType: EOperationPlanEntityType,
  ) {
    return (await this.operationPlanModel
      .findOne(
        {
          status: { $in: statuses },
          entityId,
          entityType,
        },
        { _id: 1, status: 1 },
      )
      .lean()
      .exec()) as unknown as {
      _id: string;
      status: EOperationPlanStatus;
    } | null;
  }

  async getOPEntityIdAndType(opId: string) {
    return (await this.operationPlanModel
      .findOne(
        {
          _id: opId,
        },
        { entityId: 1, entityType: 1 },
      )
      .lean()
      .exec()) as unknown as {
      entityId: number;
      entityType: EOperationPlanEntityType;
      year: number;
    };
  }

  /**
   * Per-plan projection for the dashboard collectors: plan fields, the
   * presence-normalized entities tree, and the plan-level `total_expenses`
   * (sum of every non-Revenue budget field value). One aggregation feeds both
   * collectors; the depth-dependent step/item extraction happens in Node
   * (`dashboard-flatten.util`), so nesting depth no longer matters (AOP-6797 —
   * the old hand-unrolled `layer1..4` ladders silently dropped any STEP/item
   * nested deeper than the ladder's fixed ceiling).
   *
   * Historical literal-path pipelines (pre-flatten):
   * https://github.com/africanexportimportbank/operation-plan-superset/blob/staging/backup/queries/mongo_db_pipelines/pipelines.txt
   */
  private async aggregateDashboardPlans(): Promise<DashboardPlanProjection[]> {
    return this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      { $addFields: { allExpenditures: dashboardAllExpendituresExpression } },
      { $addFields: { allValues: dashboardAllValuesExpression } },
      {
        $project: {
          _id: 1,
          createdAt: 1,
          status: 1,
          title: 1,
          year: 1,
          entityType: 1,
          entityId: 1,
          entities: { $ifNull: ['$sections.section4.entities', []] },
          total_expenses: {
            $ifNull: [
              {
                $sum: {
                  $filter: {
                    input: '$allValues',
                    as: 'v',
                    cond: { $ne: ['$$v', null] },
                  },
                },
              },
              0,
            ],
          },
        },
      },
    ]);
  }

  /**
   * Dashboard step rows (`dashboard_data`) — one per STEP node across all plans,
   * captured at any nesting depth. See `dashboard-flatten.util`.
   */
  async collectDashboardData() {
    return flattenDashboardSteps(await this.aggregateDashboardPlans());
  }

  /**
   * Dashboard item rows (`dashboard_items_data`) — one per Initiative /
   * Programme / Project / Activity node across all plans, at any depth.
   */
  async collectDashboardItemsData() {
    return flattenDashboardItems(await this.aggregateDashboardPlans());
  }

  async collectDashboardObjectivesData() {
    const lvl2 = await this.operationPlanModel.aggregate([
      normalizeObjectivesHierarchyStage,
      {
        $match: {
          'sections.section4.objectviesActivitiesHierarchy.children.0': {
            $exists: true,
          },
          'sections.section4.objectviesActivitiesHierarchy.children.children.0':
            { $exists: false },
        },
      },
      {
        $unwind: {
          path: '$sections.section4.objectviesActivitiesHierarchy',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.objectviesActivitiesHierarchy.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $addFields: {
          department_id: {
            $cond: {
              if: {
                $eq: ['$sections.section4.entities.type', 'DEPARTMENT'],
              },
              then: '$sections.section4.entities.id',
              else: null,
            },
          },
          child_objective_key_activities: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 4] },
            },
          },
          child_objective_initiatives: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 1] },
            },
          },
          child_objective_programmes: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 2] },
            },
          },
          child_objective_projects: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 3] },
            },
          },
          child_objective_activities: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 'STEP'] },
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          opplan_id: '$_id',
          created_at: '$createdAt',
          status: '$status',
          title: '$title',
          year: '$year',
          entity_type: '$entityType',
          entity_id: '$entityId',
          department_id: '$department_id',
          main_objective_id: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.id',
              null,
            ],
          },
          main_objective_name: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.name',
              null,
            ],
          },
          main_objective_tier: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.tierId',
              null,
            ],
          },
          child_objective_id: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.id',
              null,
            ],
          },
          child_objective_name: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.name',
              null,
            ],
          },
          child_objective_tier: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.tierId',
              null,
            ],
          },
          child_objective_key_activities_count: {
            $cond: {
              if: { $isArray: '$child_objective_key_activities' },
              then: { $size: '$child_objective_key_activities' },
              else: 0,
            },
          },
          child_objective_initiatives_count: {
            $cond: {
              if: { $isArray: '$child_objective_initiatives' },
              then: { $size: '$child_objective_initiatives' },
              else: 0,
            },
          },
          child_objective_programmes_count: {
            $cond: {
              if: { $isArray: '$child_objective_programmes' },
              then: { $size: '$child_objective_programmes' },
              else: 0,
            },
          },
          child_objective_projects: {
            $cond: {
              if: { $isArray: '$child_objective_projects' },
              then: { $size: '$child_objective_projects' },
              else: 0,
            },
          },
          child_objective_activities_count: {
            $cond: {
              if: { $isArray: '$child_objective_activities' },
              then: { $size: '$child_objective_activities' },
              else: 0,
            },
          },
        },
      },
    ]);

    const lvl3 = await this.operationPlanModel.aggregate([
      normalizeObjectivesHierarchyStage,
      {
        $match: {
          'sections.section4.objectviesActivitiesHierarchy.children.children.0':
            { $exists: true },
        },
      },
      {
        $unwind: {
          path: '$sections.section4.objectviesActivitiesHierarchy',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.objectviesActivitiesHierarchy.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.objectviesActivitiesHierarchy.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $addFields: {
          department_id: {
            $cond: {
              if: {
                $eq: ['$sections.section4.entities.type', 'DEPARTMENT'],
              },
              then: '$sections.section4.entities.id',
              else: null,
            },
          },
          child_objective_key_activities: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 4] },
            },
          },
          child_objective_initiatives: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 1] },
            },
          },
          child_objective_programmes: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 2] },
            },
          },
          child_objective_projects: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 3] },
            },
          },
          child_objective_activities: {
            $filter: {
              input:
                '$sections.section4.objectviesActivitiesHierarchy.children.children.activities',
              as: 'act',
              cond: { $eq: ['$$act.type', 'STEP'] },
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          opplan_id: '$_id',
          created_at: '$createdAt',
          status: '$status',
          title: '$title',
          year: '$year',
          entity_type: '$entityType',
          entity_id: '$entityId',
          department_id: '$department_id',
          main_objective_id: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.id',
              null,
            ],
          },
          main_objective_name: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.name',
              null,
            ],
          },
          main_objective_tier: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.tierId',
              null,
            ],
          },
          child_objective_id: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.children.id',
              null,
            ],
          },
          child_objective_name: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.children.name',
              null,
            ],
          },
          child_objective_tier: {
            $ifNull: [
              '$sections.section4.objectviesActivitiesHierarchy.children.children.tierId',
              null,
            ],
          },
          child_objective_key_activities_count: {
            $cond: {
              if: { $isArray: '$child_objective_key_activities' },
              then: { $size: '$child_objective_key_activities' },
              else: 0,
            },
          },
          child_objective_initiatives_count: {
            $cond: {
              if: { $isArray: '$child_objective_initiatives' },
              then: { $size: '$child_objective_initiatives' },
              else: 0,
            },
          },
          child_objective_programmes_count: {
            $cond: {
              if: { $isArray: '$child_objective_programmes' },
              then: { $size: '$child_objective_programmes' },
              else: 0,
            },
          },
          child_objective_projects: {
            $cond: {
              if: { $isArray: '$child_objective_projects' },
              then: { $size: '$child_objective_projects' },
              else: 0,
            },
          },
          child_objective_activities_count: {
            $cond: {
              if: { $isArray: '$child_objective_activities' },
              then: { $size: '$child_objective_activities' },
              else: 0,
            },
          },
        },
      },
    ]);

    return [...lvl2, ...lvl3];
  }

  async findDocumentIdByStepId(stepId: number) {
    const layer1 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.type': 'STEP',
          'sections.section4.entities.children.item.id': stepId,
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children',
        },
      },
    ]);

    const layer2 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.type': 'STEP',
          'sections.section4.entities.children.children.item.id': stepId,
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children',
        },
      },
    ]);

    const layer3 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.children.type': 'STEP',
          'sections.section4.entities.children.children.children.item.id':
            stepId,
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children.children',
        },
      },
    ]);

    const layer4 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.children.children.type':
            'STEP',
          'sections.section4.entities.children.children.children.children.item.id':
            stepId,
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children.children.children',
        },
      },
    ]);

    return [...layer1, ...layer2, ...layer3, ...layer4];
  }

  async findStepsIdsByUserIds(
    userIds: number[],
    statuses?: EOperationPlanStatus[],
  ): Promise<number[]> {
    const statusMatch = statuses?.length
      ? [{ $match: { status: { $in: statuses } } }]
      : [];

    const layer1 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.type': 'STEP',
          'sections.section4.entities.children.manpower.id': { $in: userIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children',
        },
      },
    ]);

    const layer2 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.type': 'STEP',
          'sections.section4.entities.children.children.manpower.id': {
            $in: userIds,
          },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children',
        },
      },
    ]);

    const layer3 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.children.type': 'STEP',
          'sections.section4.entities.children.children.children.manpower.id': {
            $in: userIds,
          },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children.children',
        },
      },
    ]);

    const layer4 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.children.children.type':
            'STEP',
          'sections.section4.entities.children.children.children.children.manpower.id':
            { $in: userIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children.children.children',
        },
      },
    ]);

    return [...layer1, ...layer2, ...layer3, ...layer4]
      .filter((elem) => elem.step?.item?.id)
      .map((elem) => elem.step.item.id);
  }

  async findStepsIdsByDepartmentsIds(
    departmentsIds: number[],
    statuses?: EOperationPlanStatus[],
  ): Promise<number[]> {
    const statusMatch = statuses?.length
      ? [{ $match: { status: { $in: statuses } } }]
      : [];

    const layer1 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          entityType: 'Department',
          entityId: { $in: departmentsIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children',
        },
      },
    ]);

    const layer2 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          entityType: 'Department',
          entityId: { $in: departmentsIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children',
        },
      },
    ]);

    const layer3 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          entityType: 'Department',
          entityId: { $in: departmentsIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children.children',
        },
      },
    ]);

    const layer4 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          entityType: 'Department',
          entityId: { $in: departmentsIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children.children.children',
        },
      },
    ]);

    return [...layer1, ...layer2, ...layer3, ...layer4]
      .filter((elem) => elem.step?.item?.id)
      .map((elem) => elem.step.item.id);
  }

  async findStepsIdsByDivisionsIds(
    divisionsIds: number[],
    statuses?: EOperationPlanStatus[],
  ): Promise<number[]> {
    const statusMatch = statuses?.length
      ? [{ $match: { status: { $in: statuses } } }]
      : [];

    const layer1 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          entityType: 'Division',
          entityId: { $in: divisionsIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children',
        },
      },
    ]);

    const layer2 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          entityType: 'Division',
          entityId: { $in: divisionsIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children',
        },
      },
    ]);

    const layer3 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          entityType: 'Division',
          entityId: { $in: divisionsIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children.children',
        },
      },
    ]);

    const layer4 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          entityType: 'Division',
          entityId: { $in: divisionsIds },
        },
      },
      {
        $project: {
          step: '$sections.section4.entities.children.children.children.children',
        },
      },
    ]);

    return [...layer1, ...layer2, ...layer3, ...layer4]
      .filter((elem) => elem.step?.item?.id)
      .map((elem) => elem.step.item.id);
  }

  async findAllDivisionsAndDepartmentsWithUsersActivities(userId: number) {
    const ops = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.manpower.id': userId,
        },
      },
    ]);

    const externalDivisionIds: number[] = [];
    const externalDepartmentIds: number[] = [];

    ops.forEach((op) => {
      if (op.entityType === EOperationPlanEntityType.DIVISION) {
        externalDivisionIds.push(op.entityId);
      } else {
        externalDepartmentIds.push(op.entityId);
      }
    });

    return { externalDivisionIds, externalDepartmentIds };
  }

  async findAllEntitiesWhereUserHasActivity(
    userId: number,
    statuses?: EOperationPlanStatus[],
  ) {
    const statusMatch = statuses?.length
      ? [{ $match: { status: { $in: statuses } } }]
      : [];

    const layer1 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.type': 'STEP',
          'sections.section4.entities.children.manpower.id': userId,
        },
      },
    ]);

    const layer2 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.type': 'STEP',
          'sections.section4.entities.children.children.manpower.id': userId,
        },
      },
    ]);

    const layer3 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.children.type': 'STEP',
          'sections.section4.entities.children.children.children.manpower.id':
            userId,
        },
      },
    ]);

    const layer4 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      ...statusMatch,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $unwind: {
          path: '$sections.section4.entities.children.children.children.children',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.children.children.children.type':
            'STEP',
          'sections.section4.entities.children.children.children.children.manpower.id':
            userId,
        },
      },
    ]);
    const ops = [...layer1, ...layer2, ...layer3, ...layer4];

    const allDivisionIdsWhereUserHasActivity: number[] = [];
    const allDepartmentIdsWhereUserHasActivity: number[] = [];

    ops.forEach((op) => {
      if (op.entityType === EOperationPlanEntityType.DIVISION) {
        allDivisionIdsWhereUserHasActivity.push(op.entityId);
      } else {
        allDepartmentIdsWhereUserHasActivity.push(op.entityId);
      }
    });

    return {
      allDivisionIdsWhereUserHasActivity,
      allDepartmentIdsWhereUserHasActivity,
    };
  }

  async migrateManpower() {
    await this.operationPlanModel.updateMany(
      {
        'sections.section6.table': { $exists: true },
      },
      {
        'sections.section6.table': null,
      },
    );

    await this.operationPlanModel.updateMany(
      {
        'sections.section6.manpower': { $exists: false },
      },
      {
        'sections.section6.manpower': [],
      },
    );
  }

  async pushCopyIdToOPCopies(id: string, copyId: ObjectId) {
    return this.operationPlanModel
      .findByIdAndUpdate(id, {
        $push: {
          copies: copyId,
        },
      })
      .lean()
      .exec();
  }

  async markArchived(
    id: string,
    reason: EArchiveReason,
    archivedByUserId: number | null,
  ): Promise<OperationPlan | null> {
    return this.operationPlanModel
      .findByIdAndUpdate(
        id,
        {
          $set: {
            isArchived: true,
            archivedAt: new Date(),
            archiveReason: reason,
            archivedByUserId,
          },
        },
        { new: true },
      )
      .lean()
      .exec() as unknown as Promise<OperationPlan | null>;
  }

  async findPlansEligibleForAutoArchive(
    thresholdYear: number,
  ): Promise<OperationPlan[]> {
    return this.operationPlanModel
      .find({
        isArchived: { $ne: true },
        exemptFromAutoArchive: { $ne: true },
        year: { $lte: thresholdYear },
      })
      .lean()
      .exec() as unknown as Promise<OperationPlan[]>;
  }

  async markUnarchived(id: string): Promise<OperationPlan | null> {
    const existing = (await this.operationPlanModel
      .findById(id)
      .lean()
      .exec()) as unknown as OperationPlan | null;

    if (!existing) {
      return null;
    }

    const setExemptFromAuto =
      existing.archiveReason === EArchiveReason.AUTO ? true : undefined;

    const update: Record<string, unknown> = {
      isArchived: false,
      archivedAt: null,
      archivedByUserId: null,
      archiveReason: null,
    };

    if (setExemptFromAuto === true) {
      update.exemptFromAutoArchive = true;
    }

    return this.operationPlanModel
      .findByIdAndUpdate(id, { $set: update }, { new: true })
      .lean()
      .exec() as unknown as Promise<OperationPlan | null>;
  }

  async pullCopyIdFromOPCopies(id: string, copyId: ObjectId | Types.ObjectId) {
    return this.operationPlanModel
      .findByIdAndUpdate(id, {
        $pull: {
          copies: copyId,
        },
      })
      .lean()
      .exec();
  }

  // Add this method to your OperationPlanRepository

  async findStepsByDescriptions(stepIds: number[]): Promise<any[]> {
    // Layer 1: Find steps directly under entities.children
    const layer1 = await this.operationPlanModel
      .aggregate([
        normalizeEntitiesStage,
        {
          $unwind: {
            path: '$sections.section4.entities',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $match: {
            'sections.section4.entities.type': 4,
            'sections.section4.entities.children.type': 'STEP',
            'sections.section4.entities.children.description': {
              $exists: true,
              $ne: null,
            },
            'sections.section4.entities.children.item.id': {
              $exists: true,
              $ne: null,
            },
          },
        },
        {
          $addFields: {
            itemIds: {
              $map: {
                input: {
                  $ifNull: ['$sections.section4.entities.children', []],
                },
                as: 'child',
                in: '$$child.item.id',
              },
            },
          },
        },
        {
          $unwind: {
            path: '$itemIds',
          },
        },
        {
          $match: {
            itemIds: { $in: stepIds },
          },
        },
        {
          $project: {
            _id: '$itemIds',
            keyActivityName: '$sections.section4.entities.item.name',
            keyActivityId: '$sections.section4.entities.item.id',
            opplanInfo: {
              id: '$_id',
              name: '$title',
              entityType: '$entityType',
              status: '$status',
            },
            stepsToParse: '$sections.section4.entities.children',
          },
        },
      ])
      .exec();

    // Layer 2: Find steps under entities.children.children
    const layer2 = await this.operationPlanModel
      .aggregate([
        normalizeEntitiesStage,
        {
          $unwind: {
            path: '$sections.section4.entities',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $unwind: {
            path: '$sections.section4.entities.children',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $match: {
            'sections.section4.entities.children.type': 4,
            'sections.section4.entities.children.children.type': 'STEP',
            'sections.section4.entities.children.children.description': {
              $exists: true,
              $ne: null,
            },
            'sections.section4.entities.children.children.item.id': {
              $exists: true,
              $ne: null,
            },
          },
        },
        {
          $addFields: {
            itemIds: {
              $map: {
                input: {
                  $ifNull: [
                    '$sections.section4.entities.children.children',
                    [],
                  ],
                },
                as: 'child',
                in: '$$child.item.id',
              },
            },
          },
        },
        {
          $unwind: {
            path: '$itemIds',
          },
        },
        {
          $match: {
            itemIds: { $in: stepIds },
          },
        },
        {
          $project: {
            _id: '$itemIds',
            keyActivityName: '$sections.section4.entities.children.item.name',
            keyActivityId: '$sections.section4.entities.children.item.id',
            opplanInfo: {
              id: '$_id',
              name: '$title',
              entityType: '$entityType',
              status: '$status',
            },
            stepsToParse: '$sections.section4.entities.children.children',
          },
        },
      ])
      .exec();

    // Layer 3: Find steps under entities.children.children.children
    const layer3 = await this.operationPlanModel
      .aggregate([
        normalizeEntitiesStage,
        {
          $unwind: {
            path: '$sections.section4.entities',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $unwind: {
            path: '$sections.section4.entities.children',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $unwind: {
            path: '$sections.section4.entities.children.children',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $match: {
            'sections.section4.entities.children.children.type': 4,
            'sections.section4.entities.children.children.children.type':
              'STEP',
            'sections.section4.entities.children.children.children.description':
              {
                $exists: true,
                $ne: null,
              },
            'sections.section4.entities.children.children.children.item.id': {
              $exists: true,
              $ne: null,
            },
          },
        },
        {
          $addFields: {
            itemIds: {
              $map: {
                input: {
                  $ifNull: [
                    '$sections.section4.entities.children.children.children',
                    [],
                  ],
                },
                as: 'child',
                in: '$$child.item.id',
              },
            },
          },
        },
        {
          $unwind: {
            path: '$itemIds',
          },
        },
        {
          $match: {
            itemIds: { $in: stepIds },
          },
        },
        {
          $project: {
            _id: '$itemIds',
            keyActivityName:
              '$sections.section4.entities.children.children.item.name',
            keyActivityId:
              '$sections.section4.entities.children.children.item.id',
            opplanInfo: {
              id: '$_id',
              name: '$title',
              entityType: '$entityType',
              status: '$status',
            },
            stepsToParse:
              '$sections.section4.entities.children.children.children',
          },
        },
      ])
      .exec();

    // Layer 4: Find steps under entities.children.children.children.children
    const layer4 = await this.operationPlanModel
      .aggregate([
        normalizeEntitiesStage,
        {
          $unwind: {
            path: '$sections.section4.entities',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $unwind: {
            path: '$sections.section4.entities.children',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $unwind: {
            path: '$sections.section4.entities.children.children',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $unwind: {
            path: '$sections.section4.entities.children.children.children',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $match: {
            'sections.section4.entities.children.children.children.type': 4,
            'sections.section4.entities.children.children.children.children.type':
              'STEP',
            'sections.section4.entities.children.children.children.children.description':
              {
                $exists: true,
                $ne: null,
              },
            'sections.section4.entities.children.children.children.children.item.id':
              {
                $exists: true,
                $ne: null,
              },
          },
        },
        {
          $addFields: {
            itemIds: {
              $map: {
                input: {
                  $ifNull: [
                    '$sections.section4.entities.children.children.children.children',
                    [],
                  ],
                },
                as: 'child',
                in: '$$child.item.id',
              },
            },
          },
        },
        {
          $unwind: {
            path: '$itemIds',
          },
        },
        {
          $match: {
            itemIds: { $in: stepIds },
          },
        },
        {
          $project: {
            _id: '$itemIds',
            keyActivityName:
              '$sections.section4.entities.children.children.children.item.name',
            keyActivityId:
              '$sections.section4.entities.children.children.children.item.id',
            opplanInfo: {
              id: '$_id',
              name: '$title',
              entityType: '$entityType',
              status: '$status',
            },
            stepsToParse:
              '$sections.section4.entities.children.children.children.children',
          },
        },
      ])
      .exec();

    // Combine all layers
    return [...layer1, ...layer2, ...layer3, ...layer4];
  }

  async updateEntityTitles(
    entityId: number,
    entityType: EOperationPlanEntityType,
    titleUpdates: {
      title: string;
      sectionOneTitle: string;
      sectionThreeTitle: string;
      sectionFourTitle: string;
      sectionSixTitle: string;
    },
  ) {
    // Titles embed each document's year, so we need per-document values.
    // Computed in Node and applied via bulkWrite with plain $set, because
    // aggregation-pipeline updates (updateMany with an array) are not
    // supported on AWS DocumentDB.
    //
    // LEGACY-STRUCTURE ONLY — gated on STRUCTURE, not `templateId`. This $sets
    // titles at the hardcoded section keys (section1/3/4/6). We must NOT key it
    // off `templateId == null`: the Default-Template migration links old plans
    // to a seeded template (so `templateId` becomes set) while they keep their
    // literal section keys — those plans still need this update, and have no
    // `titleFormat` to fall back on. So we gate on the entities section existing
    // at its legacy key (`sections.section4`), the reliable marker of a
    // hardcoded-structure plan, and additionally guard section1/3/6 per-doc so a
    // plan missing one is never given a fabricated partial section. Dynamic
    // (opaque-key) template plans have no `section4` here → skipped; their
    // titles are re-resolved from `titleFormat` by the template title-format
    // flow (a separate ticket), not here.
    const ops = (await this.operationPlanModel
      .find(
        { entityId, entityType, 'sections.section4': { $exists: true } },
        {
          _id: 1,
          year: 1,
          'sections.section1.title': 1,
          'sections.section3.title': 1,
          'sections.section6.title': 1,
        },
      )
      .lean()
      .exec()) as Array<{
      _id: unknown;
      year: number;
      sections?: Record<string, { title?: string } | undefined>;
    }>;

    if (!ops.length) {
      return { matchedCount: 0, modifiedCount: 0 };
    }

    const operations = ops.map((op) => {
      const { _id, year, sections } = op;
      // section4 is guaranteed by the filter; 1/3/6 only when actually present.
      const set: Record<string, string> = {
        title: `${titleUpdates.title}${year} Operational Plan`,
        'sections.section4.title': `${titleUpdates.sectionFourTitle}${year}`,
      };
      if (sections?.section1) {
        set['sections.section1.title'] = titleUpdates.sectionOneTitle;
      }
      if (sections?.section3) {
        set['sections.section3.title'] = titleUpdates.sectionThreeTitle;
      }
      if (sections?.section6) {
        set['sections.section6.title'] =
          `${titleUpdates.sectionSixTitle}${year} Operational Plan`;
      }
      return { updateOne: { filter: { _id }, update: { $set: set } } };
    });

    return this.operationPlanModel.bulkWrite(operations);
  }
}
