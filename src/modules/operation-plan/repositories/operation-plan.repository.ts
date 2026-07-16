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
    options: { page?: number; limit?: number; sort?: any } = {},
    user: User,
  ) {
    const { page, limit, sort } = options;
    const { departmentIds, divisionIds, subsidiaryIds } = opPlanEntityIds;
    const currentYear = new Date().getFullYear();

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
    let isPlatformAdministrator = false;
    let entityType: string | null = null;
    let entityId: number | null = null;

    const platformAdminRole = user.roles.find(
      (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
    );
    if (platformAdminRole) {
      isPlatformAdministrator = true;
      const assignment = platformAdminRole.roleAssignments?.[0];
      if (assignment) {
        // Map EUserAssignment to capitalized string format
        const entityTypeMap = {
          [EUserAssignment.DIVISION]: 'Division',
          [EUserAssignment.DEPARTMENT]: 'Department',
          [EUserAssignment.SUBSIDIARY]: 'Subsidiary',
        };
        entityType = entityTypeMap[assignment.entityType];
        entityId = assignment.entityId;
      }
    }

    if (isPlatformAdministrator && entityId && entityType) {
      let filterForTab: any = { ...filterObj };

      if (tab === EOperationPlanAdminTab.MY_OP_PLANS) {
        filterForTab = { ...filterObj, entityId, entityType };
      } else if (tab === EOperationPlanAdminTab.OTHER_OP_PLANS) {
        filterForTab = { ...filterObj, $nor: [{ entityId, entityType }] };
      }

      const [rows, count] = await Promise.all([
        this.operationPlanModel
          .find(filterForTab)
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
        this.operationPlanModel.countDocuments(filterForTab),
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

    const [rows, count] = await Promise.all([
      this.operationPlanModel
        .find({
          ...filterObj,
          $or: queryConditions,
        })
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
      this.operationPlanModel
        .countDocuments({
          ...filterObj,
          $or: queryConditions,
        })
        .exec(),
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

  // https://github.com/africanexportimportbank/operation-plan-superset/blob/staging/backup/queries/mongo_db_pipelines/pipelines.txt
  async collectDashboardData() {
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
          allExpenditures: dashboardAllExpendituresExpression,
        },
      },
      {
        $match: {
          'sections.section4.entities.children.type': 'STEP',
        },
      },
      {
        $addFields: {
          allValues: dashboardAllValuesExpression,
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
          tier: '$sections.section4.entities.children.tierTrackingLevel',
          activity_id: {
            $ifNull: ['$sections.section4.entities.item.id', null],
          },
          step_name: {
            $ifNull: ['$sections.section4.entities.children.description', null],
          },
          step_status: {
            $ifNull: [
              '$sections.section4.entities.children.info.status',
              'incomplete',
            ],
          },
          step_budget: {
            $ifNull: ['$sections.section4.entities.children.budget', null],
          },
          step_id: {
            $ifNull: ['$sections.section4.entities.children.item.id', null],
          },
          budget_spent: {
            $ifNull: [
              '$sections.section4.entities.children.info.budgetSpent',
              0,
            ],
          },
          manpower: {
            $ifNull: ['$sections.section4.entities.children.manpower', []],
          },
          timeline: {
            $ifNull: ['$sections.section4.entities.children.timeline', 0],
          },
          target_date: {
            $ifNull: ['$sections.section4.entities.children.targetDate', null],
          },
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
          allExpenditures: dashboardAllExpendituresExpression,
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
        },
      },
      {
        $addFields: {
          allValues: dashboardAllValuesExpression,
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
          tier: '$sections.section4.entities.children.children.tierTrackingLevel',
          activity_id: {
            $ifNull: ['$sections.section4.entities.children.item.id', null],
          },
          step_name: {
            $ifNull: [
              '$sections.section4.entities.children.children.description',
              null,
            ],
          },
          step_status: {
            $ifNull: [
              '$sections.section4.entities.children.children.info.status',
              'incomplete',
            ],
          },
          step_budget: {
            $ifNull: [
              '$sections.section4.entities.children.children.budget',
              null,
            ],
          },
          step_id: {
            $ifNull: [
              '$sections.section4.entities.children.children.item.id',
              null,
            ],
          },
          budget_spent: {
            $ifNull: [
              '$sections.section4.entities.children.children.info.budgetSpent',
              0,
            ],
          },
          manpower: {
            $ifNull: [
              '$sections.section4.entities.children.children.manpower',
              [],
            ],
          },
          timeline: {
            $ifNull: [
              '$sections.section4.entities.children.children.timeline',
              0,
            ],
          },
          target_date: {
            $ifNull: [
              '$sections.section4.entities.children.children.targetDate',
              null,
            ],
          },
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
          allExpenditures: dashboardAllExpendituresExpression,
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
        },
      },
      {
        $addFields: {
          allValues: dashboardAllValuesExpression,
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
          tier: '$sections.section4.entities.children.children.children.tierTrackingLevel',
          activity_id: {
            $ifNull: [
              '$sections.section4.entities.children.children.item.id',
              null,
            ],
          },
          step_name: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.description',
              null,
            ],
          },
          step_status: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.info.status',
              'incomplete',
            ],
          },
          step_budget: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.budget',
              null,
            ],
          },
          step_id: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.item.id',
              null,
            ],
          },
          budget_spent: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.info.budgetSpent',
              0,
            ],
          },
          manpower: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.manpower',
              [],
            ],
          },
          timeline: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.timeline',
              0,
            ],
          },
          target_date: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.targetDate',
              null,
            ],
          },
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
          allExpenditures: dashboardAllExpendituresExpression,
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
        },
      },
      {
        $addFields: {
          allValues: dashboardAllValuesExpression,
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
          tier: '$sections.section4.entities.children.children.children.children.tierTrackingLevel',
          activity_id: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.item.id',
              null,
            ],
          },
          step_name: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.children.description',
              null,
            ],
          },
          step_status: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.children.info.status',
              'incomplete',
            ],
          },
          step_budget: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.children.budget',
              null,
            ],
          },
          step_id: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.children.item.id',
              null,
            ],
          },
          budget_spent: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.children.info.budgetSpent',
              0,
            ],
          },
          manpower: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.children.manpower',
              [],
            ],
          },
          timeline: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.children.timeline',
              0,
            ],
          },
          target_date: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.children.targetDate',
              null,
            ],
          },
        },
      },
    ]);

    return [...layer1, ...layer2, ...layer3, ...layer4];
  }

  async collectDashboardItemsData() {
    const layer1 = await this.operationPlanModel.aggregate([
      normalizeEntitiesStage,
      {
        $unwind: {
          path: '$sections.section4.entities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          $or: [
            {
              'sections.section4.entities.type': 4,
            },
            {
              'sections.section4.entities.type': 2,
            },
            {
              'sections.section4.entities.type': 1,
            },
            {
              'sections.section4.entities.type': 3,
            },
          ],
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
          step_count: {
            $cond: {
              if: { $eq: ['$sections.section4.entities.type', 4] },
              then: {
                $size: {
                  $filter: {
                    input: {
                      $ifNull: ['$sections.section4.entities.children', []],
                    },
                    as: 'child',
                    cond: { $eq: ['$$child.type', 'STEP'] },
                  },
                },
              },
              else: null,
            },
          },
          type: {
            $switch: {
              branches: [
                {
                  case: { $eq: ['$sections.section4.entities.type', 1] },
                  then: 'INITIATIVE',
                },
                {
                  case: { $eq: ['$sections.section4.entities.type', 2] },
                  then: 'PROGRAMME',
                },
                {
                  case: { $eq: ['$sections.section4.entities.type', 3] },
                  then: 'PROJECT',
                },
                {
                  case: { $eq: ['$sections.section4.entities.type', 4] },
                  then: 'ACTIVITY',
                },
              ],
              default: null,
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
          // Top-level object — no parent object above it.
          parent_object_id: null,
          object_id: {
            $ifNull: ['$sections.section4.entities.item.id', null],
          },
          object_name: {
            $ifNull: ['$sections.section4.entities.item.name', null],
          },
          tier: {
            $ifNull: ['$sections.section4.entities.tierTrackingLevel', null],
          },
          object_status: {
            $ifNull: ['$sections.section4.entities.info.status', 'incompleted'],
          },
          object_budget: {
            $ifNull: ['$sections.section4.entities.budget', null],
          },
          type: '$type',
          step_count: {
            $ifNull: ['$step_count', null],
          },
        },
      },
      {
        $group: {
          _id: {
            opplan_id: '$opplan_id',
            created_at: '$created_at',
            status: '$status',
            title: '$title',
            year: '$year',
            entity_type: '$entity_type',
            entity_id: '$entity_id',
            department_id: '$department_id',
            parent_object_id: '$parent_object_id',
            object_id: '$object_id',
            object_name: '$object_name',
            object_budget: '$object_budget',
            tier: '$tier',
            object_status: '$object_status',
            type: '$type',
            step_count: '$step_count',
          },
        },
      },
      {
        $project: {
          _id: 0,
          opplan_id: '$_id.opplan_id',
          created_at: '$_id.created_at',
          status: '$_id.status',
          title: '$_id.title',
          year: '$_id.year',
          entity_type: '$_id.entity_type',
          entity_id: '$_id.entity_id',
          department_id: '$_id.department_id',
          parent_object_id: '$_id.parent_object_id',
          object_id: '$_id.object_id',
          object_name: '$_id.object_name',
          object_budget: '$_id.object_budget',
          tier: '$_id.tier',
          object_status: '$_id.object_status',
          type: '$_id.type',
          step_count: {
            $ifNull: ['$_id.step_count', null],
          },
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
        $match: {
          $or: [
            {
              'sections.section4.entities.children.type': 4,
            },
            {
              'sections.section4.entities.children.type': 2,
            },
            {
              'sections.section4.entities.children.type': 1,
            },
            {
              'sections.section4.entities.children.type': 3,
            },
          ],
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
          step_count: {
            $cond: {
              if: { $eq: ['$sections.section4.entities.children.type', 4] },
              then: {
                $size: {
                  $filter: {
                    input: {
                      $ifNull: [
                        '$sections.section4.entities.children.children',
                        [],
                      ],
                    },
                    as: 'child',
                    cond: { $eq: ['$$child.type', 'STEP'] },
                  },
                },
              },
              else: null,
            },
          },
          type: {
            $switch: {
              branches: [
                {
                  case: {
                    $eq: ['$sections.section4.entities.children.type', 1],
                  },
                  then: 'INITIATIVE',
                },
                {
                  case: {
                    $eq: ['$sections.section4.entities.children.type', 2],
                  },
                  then: 'PROGRAMME',
                },
                {
                  case: {
                    $eq: ['$sections.section4.entities.children.type', 3],
                  },
                  then: 'PROJECT',
                },
                {
                  case: {
                    $eq: ['$sections.section4.entities.children.type', 4],
                  },
                  then: 'ACTIVITY',
                },
              ],
              default: null,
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
          parent_object_id: {
            $ifNull: ['$sections.section4.entities.item.id', null],
          },
          object_id: {
            $ifNull: ['$sections.section4.entities.children.item.id', null],
          },
          object_name: {
            $ifNull: ['$sections.section4.entities.children.item.name', null],
          },
          tier: {
            $ifNull: [
              '$sections.section4.entities.children.tierTrackingLevel',
              null,
            ],
          },
          object_status: {
            $ifNull: [
              '$sections.section4.entities.children.info.status',
              'incompleted',
            ],
          },
          object_budget: {
            $ifNull: ['$sections.section4.entities.children.budget', null],
          },
          type: '$type',
          step_count: {
            $ifNull: ['$step_count', null],
          },
        },
      },
      {
        $group: {
          _id: {
            opplan_id: '$opplan_id',
            created_at: '$created_at',
            status: '$status',
            title: '$title',
            year: '$year',
            entity_type: '$entity_type',
            entity_id: '$entity_id',
            department_id: '$department_id',
            parent_object_id: '$parent_object_id',
            object_id: '$object_id',
            object_name: '$object_name',
            object_budget: '$object_budget',
            tier: '$tier',
            object_status: '$object_status',
            type: '$type',
            step_count: '$step_count',
          },
        },
      },
      {
        $project: {
          _id: 0,
          opplan_id: '$_id.opplan_id',
          created_at: '$_id.created_at',
          status: '$_id.status',
          title: '$_id.title',
          year: '$_id.year',
          entity_type: '$_id.entity_type',
          entity_id: '$_id.entity_id',
          department_id: '$_id.department_id',
          parent_object_id: '$_id.parent_object_id',
          object_id: '$_id.object_id',
          object_name: '$_id.object_name',
          object_budget: '$_id.object_budget',
          tier: '$_id.tier',
          object_status: '$_id.object_status',
          type: '$_id.type',
          step_count: {
            $ifNull: ['$_id.step_count', null],
          },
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
        $match: {
          $or: [
            {
              'sections.section4.entities.children.children.type': 4,
            },
            {
              'sections.section4.entities.children.children.type': 2,
            },
            {
              'sections.section4.entities.children.children.type': 1,
            },
            {
              'sections.section4.entities.children.children.type': 3,
            },
          ],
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
          step_count: {
            $cond: {
              if: {
                $eq: ['$sections.section4.entities.children.children.type', 4],
              },
              then: {
                $size: {
                  $filter: {
                    input: {
                      $ifNull: [
                        '$sections.section4.entities.children.children.children',
                        [],
                      ],
                    },
                    as: 'child',
                    cond: { $eq: ['$$child.type', 'STEP'] },
                  },
                },
              },
              else: null,
            },
          },
          type: {
            $switch: {
              branches: [
                {
                  case: {
                    $eq: [
                      '$sections.section4.entities.children.children.type',
                      1,
                    ],
                  },
                  then: 'INITIATIVE',
                },
                {
                  case: {
                    $eq: [
                      '$sections.section4.entities.children.children.type',
                      2,
                    ],
                  },
                  then: 'PROGRAMME',
                },
                {
                  case: {
                    $eq: [
                      '$sections.section4.entities.children.children.type',
                      3,
                    ],
                  },
                  then: 'PROJECT',
                },
                {
                  case: {
                    $eq: [
                      '$sections.section4.entities.children.children.type',
                      4,
                    ],
                  },
                  then: 'ACTIVITY',
                },
              ],
              default: null,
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
          parent_object_id: {
            $ifNull: ['$sections.section4.entities.children.item.id', null],
          },
          object_id: {
            $ifNull: [
              '$sections.section4.entities.children.children.item.id',
              null,
            ],
          },
          object_name: {
            $ifNull: [
              '$sections.section4.entities.children.children.item.name',
              null,
            ],
          },
          tier: {
            $ifNull: [
              '$sections.section4.entities.children.children.tierTrackingLevel',
              null,
            ],
          },
          object_status: {
            $ifNull: [
              '$sections.section4.entities.children.children.info.status',
              'incompleted',
            ],
          },
          object_budget: {
            $ifNull: [
              '$sections.section4.entities.children.children.budget',
              null,
            ],
          },
          type: {
            $ifNull: [
              '$sections.section4.entities.children.children.type',
              null,
            ],
          },
          step_count: {
            $ifNull: ['$step_count', null],
          },
        },
      },
      {
        $group: {
          _id: {
            opplan_id: '$opplan_id',
            created_at: '$created_at',
            status: '$status',
            title: '$title',
            year: '$year',
            entity_type: '$entity_type',
            entity_id: '$entity_id',
            department_id: '$department_id',
            parent_object_id: '$parent_object_id',
            object_id: '$object_id',
            object_name: '$object_name',
            object_budget: '$object_budget',
            tier: '$tier',
            object_status: '$object_status',
            type: '$type',
            step_count: '$step_count',
          },
        },
      },
      {
        $project: {
          _id: 0,
          opplan_id: '$_id.opplan_id',
          created_at: '$_id.created_at',
          status: '$_id.status',
          title: '$_id.title',
          year: '$_id.year',
          entity_type: '$_id.entity_type',
          entity_id: '$_id.entity_id',
          department_id: '$_id.department_id',
          parent_object_id: '$_id.parent_object_id',
          object_id: '$_id.object_id',
          object_name: '$_id.object_name',
          object_budget: '$_id.object_budget',
          tier: '$_id.tier',
          object_status: '$_id.object_status',
          type: '$_id.type',
          step_count: {
            $ifNull: ['$_id.step_count', null],
          },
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
        $match: {
          $or: [
            {
              'sections.section4.entities.children.children.children.type': 4,
            },
            {
              'sections.section4.entities.children.children.children.type': 2,
            },
            {
              'sections.section4.entities.children.children.children.type': 1,
            },
            {
              'sections.section4.entities.children.children.children.type': 3,
            },
          ],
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
          step_count: {
            $cond: {
              if: {
                $eq: [
                  '$sections.section4.entities.children.children.children.type',
                  4,
                ],
              },
              then: {
                $size: {
                  $filter: {
                    input: {
                      $ifNull: [
                        '$sections.section4.entities.children.children.children.children',
                        [],
                      ],
                    },
                    as: 'child',
                    cond: { $eq: ['$$child.type', 'STEP'] },
                  },
                },
              },
              else: null,
            },
          },
          type: {
            $switch: {
              branches: [
                {
                  case: {
                    $eq: [
                      '$sections.section4.entities.children.children.children.type',
                      1,
                    ],
                  },
                  then: 'INITIATIVE',
                },
                {
                  case: {
                    $eq: [
                      '$sections.section4.entities.children.children.children.type',
                      2,
                    ],
                  },
                  then: 'PROGRAMME',
                },
                {
                  case: {
                    $eq: [
                      '$sections.section4.entities.children.children.children.type',
                      3,
                    ],
                  },
                  then: 'PROJECT',
                },
                {
                  case: {
                    $eq: [
                      '$sections.section4.entities.children.children.children.type',
                      4,
                    ],
                  },
                  then: 'ACTIVITY',
                },
              ],
              default: null,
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
          parent_object_id: {
            $ifNull: [
              '$sections.section4.entities.children.children.item.id',
              null,
            ],
          },
          object_id: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.item.id',
              null,
            ],
          },
          object_name: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.item.name',
              null,
            ],
          },
          tier: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.tierTrackingLevel',
              null,
            ],
          },
          object_status: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.info.status',
              'incompleted',
            ],
          },
          object_budget: {
            $ifNull: [
              '$sections.section4.entities.children.children.children.budget',
              null,
            ],
          },
          type: '$type',
          step_count: {
            $ifNull: ['$step_count', null],
          },
        },
      },
      {
        $group: {
          _id: {
            opplan_id: '$opplan_id',
            created_at: '$created_at',
            status: '$status',
            title: '$title',
            year: '$year',
            entity_type: '$entity_type',
            entity_id: '$entity_id',
            department_id: '$department_id',
            parent_object_id: '$parent_object_id',
            object_id: '$object_id',
            object_name: '$object_name',
            object_budget: '$object_budget',
            tier: '$tier',
            object_status: '$object_status',
            type: '$type',
            step_count: '$step_count',
          },
        },
      },
      {
        $project: {
          _id: 0,
          opplan_id: '$_id.opplan_id',
          created_at: '$_id.created_at',
          status: '$_id.status',
          title: '$_id.title',
          year: '$_id.year',
          entity_type: '$_id.entity_type',
          entity_id: '$_id.entity_id',
          department_id: '$_id.department_id',
          parent_object_id: '$_id.parent_object_id',
          object_id: '$_id.object_id',
          object_name: '$_id.object_name',
          object_budget: '$_id.object_budget',
          tier: '$_id.tier',
          object_status: '$_id.object_status',
          type: '$_id.type',
          step_count: {
            $ifNull: ['$_id.step_count', null],
          },
        },
      },
    ]);

    return [...layer1, ...layer2, ...layer3, ...layer4];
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
