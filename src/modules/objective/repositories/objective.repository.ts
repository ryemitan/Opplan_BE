import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { TCreatedResponse } from '@common/types/common.types';
import { InjectModel } from '@nestjs/sequelize';
import { Objective } from '@common/database/models/objective.model';
import { CreateObjectiveDto } from '@modules/objective/dto/create-objective.dto';
import {
  col,
  fn,
  Includeable,
  Op,
  QueryTypes,
  Transaction,
  where,
  WhereOptions,
} from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectivesFilterDto } from '@modules/objective/dto/objectives-filter.dto';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import {
  IDbObjective,
  ObjectiveForObjectivesActivitiesHierarchy,
  ObjectivNameLookupPayload,
} from '@modules/objective/interfaces/db-objective.interface';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { ObjectiveEdge } from '@common/database/models/objective-edge.model';
import {
  IGetObjectiveByTier,
  IUpdateObjectiveParams,
} from '@modules/objective/interfaces/manipulate-objective.interface';
import { EObjectiveAssignmentEntityType } from '@common/enums/objective-enum';
import { EObjectiveRetirementStatus } from '@modules/objective/enums/objective-retirement-status.enum';
import { ObjectiveTierResolver } from '@modules/assessment-level/objective-tier.resolver';
import ISOLATION_LEVELS = Transaction.ISOLATION_LEVELS;

@Injectable()
export class ObjectiveRepository {
  constructor(
    @InjectModel(Objective)
    private objectiveModel: typeof Objective,
    @InjectModel(ObjectiveToDepartment)
    private objectiveToDepartmentModel: typeof ObjectiveToDepartment,
    @InjectModel(ObjectiveToDivision)
    private objectiveToDivisionModel: typeof ObjectiveToDivision,
    @InjectModel(ObjectiveEdge)
    private objectiveEdgeModel: typeof ObjectiveEdge,
    private sequelize: Sequelize,
    private logger: AppLogger,
    private readonly objectiveTierResolver: ObjectiveTierResolver,
  ) {}

  async findAllByIds(ids: number[], transaction?: Transaction) {
    return this.objectiveModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
      attributes: ['id', 'name', 'tierId', 'isRetired'],
      transaction,
    });
  }

  async getParentObjectives(
    childId: number,
    transaction?: Transaction,
  ): Promise<{ id: number; name: string }[]> {
    const edges = await this.objectiveEdgeModel.findAll({
      where: { childId },
      attributes: ['parentId'],
      transaction,
    });
    const parentIds = edges.map((edge) => edge.parentId);
    if (!parentIds.length) {
      return [];
    }
    const parents = await this.objectiveModel.findAll({
      where: { id: { [Op.in]: parentIds } },
      attributes: ['id', 'name'],
      transaction,
    });
    return parents.map((parent) => ({ id: parent.id, name: parent.name }));
  }

  async create(dto: CreateObjectiveDto): Promise<TCreatedResponse> {
    const transaction = await this.sequelize.transaction({
      isolationLevel: ISOLATION_LEVELS.READ_COMMITTED,
    });

    try {
      const { tierId, name, departmentId, divisionId, parentIds } = dto;

      const createdObjective = await this.objectiveModel.create(
        { tierId, name },
        { transaction },
      );

      if (departmentId) {
        await this.objectiveToDepartmentModel.create(
          { departmentId, objectiveId: createdObjective.id },
          { transaction },
        );
      }

      if (divisionId) {
        await this.objectiveToDivisionModel.create(
          { divisionId, objectiveId: createdObjective.id },
          { transaction },
        );
      }

      if (parentIds?.length) {
        await this.objectiveEdgeModel.bulkCreate(
          parentIds?.map((parentId) => ({
            parentId,
            childId: createdObjective.id,
          })) ?? [],
          {
            transaction,
            ignoreDuplicates: true,
            validate: true,
          },
        );
      }

      await transaction.commit();

      return { id: createdObjective.id };
    } catch (err: Error | unknown) {
      this.logger.error('Failed to create objective', err);
      await transaction.rollback();

      throw new InternalServerErrorException('Failed to create objective', {
        cause: err,
      });
    }
  }

  async update(
    id: number,
    params: IUpdateObjectiveParams,
    tx?: Transaction,
  ): Promise<void> {
    const transaction =
      tx ??
      (await this.sequelize.transaction({
        isolationLevel: ISOLATION_LEVELS.READ_COMMITTED,
      }));

    try {
      const { tierId, name, departmentId, divisionId, parentIds } = params;

      await this.objectiveModel.update(
        { tierId, name },
        { transaction, where: { id } },
      );

      // Unlinking departments and divisions in case tier is changed
      await this.objectiveToDepartmentModel.destroy({
        where: { objectiveId: id },
        transaction,
      });
      await this.objectiveToDivisionModel.destroy({
        where: { objectiveId: id },
        transaction,
      });

      if (departmentId) {
        await this.objectiveToDepartmentModel.create(
          { departmentId, objectiveId: id },
          { transaction },
        );
      }

      if (divisionId) {
        await this.objectiveToDivisionModel.create(
          { divisionId, objectiveId: id },
          { transaction },
        );
      }

      // Update objective edges
      const uniqueParentIds = [...new Set(parentIds ?? [])];
      const oldParentIds = (
        await this.objectiveEdgeModel.findAll({
          where: { childId: id },
          attributes: ['parentId'],
          transaction,
        })
      ).map((edge) => edge.parentId);

      const toAdd = uniqueParentIds.filter((p) => !oldParentIds.includes(p));
      const toRemove = oldParentIds.filter((p) => !uniqueParentIds.includes(p));
      if (toAdd.length) {
        await this.objectiveEdgeModel.bulkCreate(
          toAdd.map((parentId) => ({
            parentId,
            childId: id,
          })),
          { transaction, ignoreDuplicates: true },
        );
      }
      if (toRemove.length) {
        await this.objectiveEdgeModel.destroy({
          where: { parentId: { [Op.in]: toRemove }, childId: id },
          transaction,
        });
      }

      if (!tx) {
        await transaction.commit();
      }
    } catch (err: Error | unknown) {
      this.logger.error('Failed to create objective', err);
      if (!tx) {
        await transaction.rollback();
      }

      throw new InternalServerErrorException('Failed to create objective', {
        cause: err,
      });
    }
  }

  async findIdByName(
    payload: ObjectivNameLookupPayload,
  ): Promise<{ id: number } | null> {
    const {
      name,
      rung,
      entityId,
      entityType,
      clusterRungTierIds,
      entityAssessmentLevel,
    } = payload;
    const isClusterRung = rung === EObjectiveRung.CLUSTER;
    let include: Includeable[] = [];

    if (!isClusterRung && entityId) {
      // Division/Standalone-Department rung: can be Division OR Department
      //   (the department only if standalone).
      // Reporting-Department rung: Department under Division.
      switch (rung) {
        case EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT:
          if (entityType === EObjectiveAssignmentEntityType.DIVISION) {
            // Division → Cluster (Division must be standalone - directly under Cluster)
            include = [
              {
                model: Division,
                as: 'divisions',
                where: {
                  id: entityId,
                  // Division is standalone if it has clusterId but no parent division
                },
              },
            ];
          } else if (entityType === EObjectiveAssignmentEntityType.DEPARTMENT) {
            // Department → Cluster (Department must be standalone - directly under Cluster)
            include = [
              {
                model: Department,
                as: 'departments',
                where: {
                  id: entityId,
                  // Department is standalone if it has clusterId but no divisionId
                  divisionId: null,
                },
              },
            ];
          }
          break;
        // Reporting-Department rung — Department under Division
        case EObjectiveRung.REPORTING_DEPARTMENT:
          include = [
            {
              model: Department,
              as: 'departments',
              where: {
                id: entityId,
                // Department must be under a Division (not standalone)
                divisionId: { [Op.ne]: null },
              },
            },
          ];
          break;
        default:
          break;
      }
    }

    return (await this.objectiveModel.findOne({
      where: {
        name: {
          [Op.iLike]: name,
        },
        // Cluster-rung objectives have no org entity to scope uniqueness by, so
        // the name is scoped to the Cluster rung itself. Falls back to the
        // caller's own tier id if the rung's id set wasn't supplied, which keeps
        // the check narrow rather than matching every objective.
        ...(isClusterRung && {
          tierId: {
            [Op.in]: clusterRungTierIds?.length
              ? clusterRungTierIds
              : [entityAssessmentLevel],
          },
        }),
      },
      attributes: ['id'],
      include,
    })) as { id: number } | null;
  }

  async findById(id: number) {
    return this.objectiveModel.findOne({
      where: { id },
      include: [
        {
          model: Division,
          as: 'divisions',
        },
        {
          model: Department,
          as: 'departments',
        },
      ],
    });
  }

  private resolveByTierIsRetiredFilter(
    excludeRetired: boolean | undefined,
    defaultExcludeRetired: boolean,
  ): WhereOptions {
    if (excludeRetired === true) {
      return { isRetired: false };
    }

    if (excludeRetired === false) {
      return {};
    }

    return defaultExcludeRetired ? { isRetired: false } : {};
  }

  private resolveIsRetiredFilter(
    filter: ObjectivesFilterDto,
  ): boolean | undefined {
    if (filter.onlyActiveRetirementStatus === true) {
      return false;
    }

    return (
      (filter.retirementStatus ?? EObjectiveRetirementStatus.ACTIVE) ===
      EObjectiveRetirementStatus.RETIRED
    );
  }

  private async buildListWhereConditions(filter: ObjectivesFilterDto): Promise<{
    whereCondition: Record<string, any> & { [Op.or]?: object[] };
    whereConditionAssessmentLevel: Record<string, any>;
  }> {
    const {
      divisionIds,
      departmentIds,
      childDepartmentIds,
      search,
      tierId,
      isPersonalAssistant,
      assessmentLevelId,
    } = filter;

    let whereCondition: Record<string, any> & { [Op.or]?: object[] } = {
      isRetired: this.resolveIsRetiredFilter(filter),
    };

    if (search) {
      const searchLower = search.toLowerCase();
      const searchPattern = `%${searchLower}%`;
      const escapedPattern = this.sequelize.escape(searchPattern);

      whereCondition = {
        isRetired: this.resolveIsRetiredFilter(filter),
        [Op.and]: [
          {
            [Op.or]: [
              where(fn('LOWER', col('Objective.name')), {
                [Op.like]: searchPattern,
              }),
              where(fn('LOWER', col('tier.title')), {
                [Op.like]: searchPattern,
              }),
              this.sequelize.literal(
                `"Objective"."id" IN (SELECT "objectiveId" FROM "objectives_to_departments" INNER JOIN "department" ON "department"."id" = "objectives_to_departments"."departmentId" WHERE LOWER("department"."shortName") LIKE ${escapedPattern})`,
              ),
              this.sequelize.literal(
                `"Objective"."id" IN (SELECT "objectiveId" FROM "objectives_to_divisions" INNER JOIN "division" ON "division"."id" = "objectives_to_divisions"."divisionId" WHERE LOWER("division"."shortName") LIKE ${escapedPattern})`,
              ),
            ],
          },
        ],
      };
    }

    if (filter.specificObjectiveIds !== undefined) {
      whereCondition.id = {
        [Op.in]: filter.specificObjectiveIds,
      };
    } else if (
      divisionIds?.length ||
      (departmentIds?.length && !isPersonalAssistant)
    ) {
      const objectiveIds = await this.getObjectiveIdsByDivisionsAndDepartments(
        divisionIds ?? [],
        departmentIds ?? [],
      );

      whereCondition.id = {
        [Op.in]: objectiveIds,
      };
    }

    const whereConditionAssessmentLevel: Record<string, any> = {};

    if (tierId) {
      whereConditionAssessmentLevel.id = tierId;
    }

    if (!tierId && assessmentLevelId) {
      whereConditionAssessmentLevel.id = assessmentLevelId;
    }

    if (isPersonalAssistant) {
      const objectiveIds: number[] = [];

      if (departmentIds.length || childDepartmentIds.length) {
        const objectiveIdsByDepartmentIds =
          await this.getObjectiveIdsByDepartments(
            [...departmentIds, ...childDepartmentIds].filter((item) => item),
          );

        if (objectiveIdsByDepartmentIds.length) {
          objectiveIds.push(...objectiveIdsByDepartmentIds);
        }
      }

      if (divisionIds.length) {
        // Division-scoped objectives are those at the Division/Standalone-Dept
        // rung, resolved from the org level rather than id 6 (AOP-1234 Phase 4).
        // includeRetired: objectives on a retired tier still resolve their scope.
        const divisionRungTierIds =
          await this.objectiveTierResolver.tierIdsAtRung(
            EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
            true,
          );
        const objectiveIdsByDivisionIds = await this.getObjectiveIdsByDivisions(
          divisionIds,
          divisionRungTierIds,
        );

        if (objectiveIdsByDivisionIds.length) {
          objectiveIds.push(...objectiveIdsByDivisionIds);
        }
      }

      whereCondition.id = {
        [Op.in]: objectiveIds,
      };
    }

    return { whereCondition, whereConditionAssessmentLevel };
  }

  async countMany(
    filter: ObjectivesFilterDto,
    assessmentLevelId?: number,
  ): Promise<number> {
    const filterWithAssessment: ObjectivesFilterDto = {
      ...filter,
      assessmentLevelId: filter.assessmentLevelId ?? assessmentLevelId,
    };
    const { whereCondition, whereConditionAssessmentLevel } =
      await this.buildListWhereConditions(filterWithAssessment);

    return Objective.count({
      where: whereCondition,
      include: [
        {
          model: AssessmentLevel,
          as: 'tier',
          required: true,
          where: whereConditionAssessmentLevel,
        },
      ],
      distinct: true,
    });
  }

  /**
   * How many objectives are linked to any of the given objective-type
   * `assessment_level` (tier-child) ids. Feeds the Tier linkage guard/flags
   * (AOP-1234). `onlyActive` excludes retired objectives — used by the Retire
   * eligibility check ("all linked objectives retired").
   */
  async countByTierIds(tierIds: number[], onlyActive = false): Promise<number> {
    if (tierIds.length === 0) {
      return 0;
    }
    const where: WhereOptions<Objective> = { tierId: { [Op.in]: tierIds } };
    if (onlyActive) {
      where.isRetired = false;
    }
    return Objective.count({ where });
  }

  async findMany(
    filter: ObjectivesFilterDto,
    assessmentLevelId?: number,
  ): Promise<IPaginationOutput<IDbObjective>> {
    const { page, limit } = filter;
    const filterWithAssessment: ObjectivesFilterDto = {
      ...filter,
      assessmentLevelId: filter.assessmentLevelId ?? assessmentLevelId,
    };
    const { whereCondition, whereConditionAssessmentLevel } =
      await this.buildListWhereConditions(filterWithAssessment);

    const objectivesPage = await Objective.findAll({
      attributes: ['id'],
      include: [
        {
          model: AssessmentLevel,
          as: 'tier',
          required: true,
          where: whereConditionAssessmentLevel,
          attributes: [],
        },
      ],
      where: whereCondition,
      subQuery: false,
      offset: page != null && limit != null ? (page - 1) * limit : undefined,
      limit,
      order: [
        [{ model: AssessmentLevel, as: 'tier' }, 'title', 'ASC'],
        ['createdAt', 'DESC'],
      ],
    });
    const objectiveIds = objectivesPage.map((obj) => obj.id);

    const count = await Objective.count({
      where: whereCondition,
      include: [
        {
          model: AssessmentLevel,
          as: 'tier',
          required: true,
          where: whereConditionAssessmentLevel,
        },
      ],
      distinct: true,
    });

    const rows = await Objective.findAll({
      where: {
        ...whereCondition,
        id: { [Op.in]: objectiveIds },
      },
      attributes: {
        include: [
          'isRetired',
          [
            this.sequelize.literal(`
              EXISTS (
                SELECT 1
                FROM objectives_edges oe
                WHERE oe."parentId" = "Objective"."id"
              )
            `),
            'hasChildren',
          ],
        ],
      },
      include: [
        {
          model: ObjectivesToOperationPlans,
          as: 'objectivesToOperationPlans',
        },
        {
          model: AssessmentLevel,
          as: 'tier',
          required: true,
          attributes: ['id', 'title', 'type'],
        },
        {
          model: Department,
          as: 'departments',
          required: false,
          attributes: ['id', 'shortName', 'hasAnOpPlan', 'divisionId'],
          through: { attributes: [] },
        },
        {
          model: Division,
          as: 'divisions',
          required: false,
          attributes: ['id', 'shortName', 'hasAnOpPlan'],
          through: { attributes: [] },
        },
        {
          model: Objective,
          as: 'parents',
          required: false,
          attributes: ['id', 'name'],
          through: { attributes: [] },
        },
      ],
      order: [
        [{ model: AssessmentLevel, as: 'tier' }, 'title', 'ASC'],
        ['createdAt', 'DESC'],
      ],
    });

    return { count, rows } as IPaginationOutput<IDbObjective>;
  }

  async updateRetirementStatus(
    id: number,
    isRetired: boolean,
    transaction?: Transaction,
  ): Promise<void> {
    await this.objectiveModel.update(
      { isRetired },
      { where: { id }, transaction },
    );
  }

  async findOne(id: number): Promise<IDbObjective> {
    const objective = await this.objectiveModel.findOne({
      attributes: [
        'id',
        'name',
        'isRetired',
        'createdAt',
        'updatedAt',
      ] satisfies (keyof Objective)[],
      include: [
        {
          model: ObjectivesToOperationPlans,
          as: 'objectivesToOperationPlans',
        },
        {
          model: AssessmentLevel,
          as: 'tier',
          attributes: [
            'id',
            'title',
            'type',
          ] satisfies (keyof AssessmentLevel)[],
        },
        {
          model: Department,
          as: 'departments',
          required: false,
          attributes: [
            'id',
            'shortName',
            'hasAnOpPlan',
          ] satisfies (keyof Department)[],
          through: {
            attributes: [],
          },
        },
        {
          model: Division,
          as: 'divisions',
          required: false,
          attributes: [
            'id',
            'shortName',
            'hasAnOpPlan',
          ] satisfies (keyof Division)[],
          through: {
            attributes: [],
          },
        },
      ],
      where: { id },
    });

    return objective ? (objective.toJSON() as IDbObjective) : null;
  }

  async delete(id: number): Promise<void> {
    await this.objectiveModel.destroy({ where: { id } });
  }

  /**
   * Ids of every objective belonging to any of `tierIds` (AOP-6922).
   *
   * Replaces the former `getAllTier1ObjectiveIds()`: callers pass the tier ids
   * at the rung they care about — resolved via `ObjectiveTierResolver` — instead
   * of this method hardcoding the legacy Tier 1 id.
   */
  async getObjectiveIdsByTierIds(tierIds: number[]): Promise<number[]> {
    if (!tierIds.length) {
      return [];
    }

    const objectives = await this.objectiveModel.findAll({
      attributes: ['id'],
      where: { tierId: { [Op.in]: tierIds } },
    });
    return objectives.map((o) => o.id);
  }

  async getObjectiveIdsByDivisionsAndDepartments(
    divisionIds: number[],
    departmentIds: number[],
  ): Promise<number[]> {
    const [objectiveIdsByDivisions, objectiveIdsByDepartments] =
      await Promise.all([
        this.getObjectiveIdsByDivisions(divisionIds ?? []),
        this.getObjectiveIdsByDepartments(departmentIds ?? []),
      ]);

    return [
      ...new Set(objectiveIdsByDivisions.concat(objectiveIdsByDepartments)),
    ];
  }

  private async getObjectiveIdsByDivisions(
    divisionIds: number[],
    tierIds?: number[],
  ): Promise<number[]> {
    if (!divisionIds.length) {
      return [];
    }

    const include = tierIds?.length
      ? [
          {
            model: Objective,
            as: 'objective',
            where: {
              tierId: { [Op.in]: tierIds },
            },
            required: true,
          },
        ]
      : [];

    return await this.objectiveToDivisionModel
      .findAll({
        attributes: ['objectiveId'],
        group: include.length ? [] : ['objectiveId'],
        where: {
          divisionId: { [Op.in]: divisionIds },
        },
        include,
      })
      .then((objectiveIdObjects) =>
        objectiveIdObjects.map(({ objectiveId }) => objectiveId),
      );
  }

  private async getObjectiveIdsByDepartments(
    departmentIds: number[],
    tierId?: EAssessmentLevelIdObjective,
  ): Promise<number[]> {
    if (!departmentIds.length) {
      return [];
    }

    const include = tierId
      ? [
          {
            model: Objective,
            as: 'objective',
            where: {
              tierId,
            },
            required: true,
          },
        ]
      : [];

    return await this.objectiveToDepartmentModel
      .findAll({
        attributes: ['objectiveId'],
        group: include.length ? [] : ['objectiveId'],
        where: {
          departmentId: { [Op.in]: departmentIds },
        },
        include,
      })
      .then((objectiveIdObjects) =>
        objectiveIdObjects.map(({ objectiveId }) => objectiveId),
      );
  }

  public async findObjectivesIdsByDivisionId(
    divisionId: number,
  ): Promise<number[]> {
    return await this.objectiveToDivisionModel
      .findAll({
        attributes: ['objectiveId'],
        where: {
          divisionId: { [Op.in]: [divisionId] },
        },
      })
      .then((objectiveIdObjects) =>
        objectiveIdObjects.map(({ objectiveId }) => objectiveId),
      );
  }

  public async findObjectivesByDepartmentId(
    params: IGetObjectiveByTier,
  ): Promise<IPaginationOutput<IDbObjective>> {
    const {
      entityId: departmentId,
      page,
      limit,
      search,
      excludeRetired,
    } = params;
    const objectiveWhere: WhereOptions = {
      ...(search
        ? {
            name: { [Op.iLike]: `%${search}%` },
          }
        : {}),
      ...this.resolveByTierIsRetiredFilter(excludeRetired, false),
    };
    const objectives = await this.objectiveToDepartmentModel.findAll({
      attributes: ['objectiveId'],
      where: {
        departmentId: { [Op.in]: [departmentId] },
      },
      include: [
        {
          model: Objective,
          as: 'objective',
          required: true,
          where: objectiveWhere,
        },
      ],
      offset: (page - 1) * limit,
      limit,
    });
    const rows = objectives.map(
      (obj) => obj.objective.toJSON() as IDbObjective,
    );
    const count = rows.length;
    return { count, rows } as IPaginationOutput<IDbObjective>;
  }

  public async findObjectivesByDivisionId(
    params: IGetObjectiveByTier,
  ): Promise<IPaginationOutput<IDbObjective>> {
    const {
      entityId: divisionId,
      page,
      limit,
      search,
      excludeRetired,
    } = params;
    const objectiveWhere: WhereOptions = {
      ...(search
        ? {
            name: { [Op.iLike]: `%${search}%` },
          }
        : {}),
      ...this.resolveByTierIsRetiredFilter(excludeRetired, false),
    };

    const objectives = await this.objectiveToDivisionModel.findAll({
      attributes: ['objectiveId'],
      where: {
        divisionId: { [Op.in]: [divisionId] },
      },
      include: [
        {
          model: Objective,
          as: 'objective',
          required: true,
          where: objectiveWhere,
        },
      ],
      offset: (page - 1) * limit,
      limit,
    });
    const rows = objectives.map(
      (obj) => obj.objective.toJSON() as IDbObjective,
    );
    const count = rows.length;
    return { count, rows } as IPaginationOutput<IDbObjective>;
  }

  /**
   * Brief objectives across a **set** of objective tier ids (AOP-7083).
   *
   * Takes a set rather than one id because a parent-objective lookup is by
   * organizational *layer*, and several tiers can share a layer — querying only
   * one of them would silently hide the others' objectives.
   */
  public async findManyBrief(
    tierIds: number[],
    dto: IGetObjectiveByTier,
    filter?: { [x: string]: number[] },
  ): Promise<IPaginationOutput<IDbObjective>> {
    if (!tierIds.length) {
      return { count: 0, rows: [] };
    }

    const tierFilter = { tierId: { [Op.in]: tierIds } };
    const { page, limit, search, excludeRetired } = dto;
    const retiredFilter = this.resolveByTierIsRetiredFilter(
      excludeRetired,
      true,
    );

    const hasDepartmentFilter = filter?.departmentIds?.length > 0;
    const hasDivisionFilter = filter?.divisionIds?.length > 0;

    if (hasDepartmentFilter && hasDivisionFilter) {
      const [departmentObjectiveIds, divisionObjectiveIds] = await Promise.all([
        this.objectiveToDepartmentModel
          .findAll({
            attributes: ['objectiveId'],
            where: { departmentId: { [Op.in]: filter.departmentIds } },
          })
          .then((results) => results.map((r) => r.objectiveId)),
        this.objectiveToDivisionModel
          .findAll({
            attributes: ['objectiveId'],
            where: { divisionId: { [Op.in]: filter.divisionIds } },
          })
          .then((results) => results.map((r) => r.objectiveId)),
      ]);

      const allObjectiveIds = [
        ...new Set([...departmentObjectiveIds, ...divisionObjectiveIds]),
      ];

      if (allObjectiveIds.length === 0) {
        return { count: 0, rows: [] };
      }

      const nameSearch: WhereOptions = search
        ? {
            name: { [Op.iLike]: `%${search}%` },
          }
        : {};

      const whereClause: WhereOptions = {
        id: { [Op.in]: allObjectiveIds },
        ...tierFilter,
        ...retiredFilter,
        ...nameSearch,
      };

      const count = await Objective.count({
        where: whereClause,
      });

      const rows = await Objective.findAll({
        attributes: ['id', 'name'],
        where: whereClause,
        offset: (page - 1) * limit,
        limit,
      });

      return { count, rows } as IPaginationOutput<IDbObjective>;
    }

    const include: Includeable[] = [];

    if (hasDepartmentFilter) {
      include.push({
        model: Department,
        as: 'departments',
        required: true,
        attributes: ['id'],
        where: { id: { [Op.in]: filter.departmentIds } },
      });
    } else if (hasDivisionFilter) {
      include.push({
        model: Division,
        as: 'divisions',
        required: true,
        attributes: ['id'],
        where: { id: { [Op.in]: filter.divisionIds } },
      });
    }

    const nameSearch: WhereOptions = search
      ? {
          name: { [Op.iLike]: `%${search}%` },
        }
      : {};
    const whereClause: WhereOptions = {
      ...tierFilter,
      ...retiredFilter,
      ...nameSearch,
    };

    const count = await Objective.count({
      where: whereClause,
      include,
    });

    const rows = await Objective.findAll({
      attributes: ['id', 'name'],
      where: whereClause,
      include,
      offset: (page - 1) * limit,
      limit,
    });

    return { count, rows } as IPaginationOutput<IDbObjective>;
  }

  async findAllByDepartmentId(id: number, transaction: Transaction) {
    return this.objectiveModel.findAll({
      attributes: ['id', 'name', 'tierId'],
      include: [
        {
          model: Department,
          as: 'departments',
          required: true,
          attributes: ['id'] satisfies (keyof Department)[],
          through: {
            attributes: [],
          },
          where: { id },
        },
      ],
      transaction,
    });
  }

  async getObjectivesHierarchy(
    objectiveIds: number[],
    direction: 'up' | 'down',
    transaction?: Transaction,
  ): Promise<ObjectiveForObjectivesActivitiesHierarchy[]> {
    try {
      if (!objectiveIds.length) {
        return [];
      }
      const seedIds = [...new Set(objectiveIds)];
      let result = [];
      if (direction === 'up') {
        result = await this.sequelize.query(
          `
          WITH RECURSIVE obj_hierarchy AS (
            SELECT
              e."childId"   AS id,
              c.name,
              c."tierId",
              e."parentId",
              ARRAY[e."childId"]::int[] AS path,
              0 AS depth
            FROM objectives_edges e
            JOIN objective c ON c.id = e."childId"
            WHERE e."childId" = ANY(ARRAY[:seedIds])
          UNION
            SELECT
              e."parentId"       AS id,
              p.name,
              p."tierId",
              e2."parentId"      AS "parentId",
              h.path || e."parentId",
              h.depth + 1
            FROM obj_hierarchy h
            JOIN objectives_edges e  ON e."childId" = h.id
            JOIN objective        p  ON p.id = e."parentId"
            LEFT JOIN objectives_edges e2 ON e2."childId" = p.id
            WHERE NOT (e."parentId" = ANY(h.path))
              AND h.depth < 128
          )
          SELECT DISTINCT ON (id)
            id, name, "tierId", "parentId"
          FROM obj_hierarchy
          ORDER BY id, depth ASC;
          `,
          {
            replacements: { seedIds },
            type: QueryTypes.SELECT,
            transaction,
          },
        );
      } else {
        // @TODO: Implement 'down' direction logic when needed
        return [];
      }

      return result;
    } catch (error) {
      throw new InternalServerErrorException(
        'Failed to get objectives hierarchy',
      );
    }
  }

  /**
   * Per parent, whether it has children at any of `childTierIds` and whether any
   * of those children is still active (AOP-6922: a rung can hold several tiers,
   * so this takes an id set rather than one legacy tier id).
   */
  async getChildRetirementSummaryByParentIds(
    parentIds: number[],
    childTierIds: number[],
  ): Promise<
    Map<number, { hasChildren: boolean; hasActiveChildren: boolean }>
  > {
    const result = new Map<
      number,
      { hasChildren: boolean; hasActiveChildren: boolean }
    >();

    for (const parentId of parentIds) {
      result.set(parentId, { hasChildren: false, hasActiveChildren: false });
    }

    if (!parentIds.length || !childTierIds.length) {
      return result;
    }

    const rows = await this.sequelize.query<{
      parentId: number;
      hasActiveChildren: boolean;
    }>(
      `
        SELECT
          e."parentId" AS "parentId",
          BOOL_OR(NOT c."isRetired") AS "hasActiveChildren"
        FROM objectives_edges e
        INNER JOIN objective c ON c.id = e."childId"
        WHERE e."parentId" IN (:parentIds)
          AND c."tierId" IN (:childTierIds)
        GROUP BY e."parentId"
      `,
      {
        replacements: { parentIds, childTierIds },
        type: QueryTypes.SELECT,
      },
    );

    for (const row of rows) {
      result.set(row.parentId, {
        hasChildren: true,
        hasActiveChildren: row.hasActiveChildren,
      });
    }

    return result;
  }

  async hasChildren(objectiveId: number): Promise<boolean> {
    const count = await this.objectiveEdgeModel.count({
      where: { parentId: objectiveId },
    });
    return count > 0;
  }

  async hasChildrenOrParent(objectiveId: number): Promise<boolean> {
    const count = await this.objectiveEdgeModel.count({
      where: {
        [Op.or]: [{ parentId: objectiveId }, { childId: objectiveId }],
      },
    });
    return count > 0;
  }

  // Caution! This method ONLY updates the tierId. It does not handle validation or objectives relations
  async bulkUpdateTiers(
    objectiveIds: number[],
    tierId: number,
    transaction?: Transaction,
  ): Promise<number> {
    const [affectedCount] = await this.objectiveModel.update(
      { tierId },
      {
        where: { id: { [Op.in]: objectiveIds } },
        transaction,
      },
    );
    return affectedCount;
  }
}
