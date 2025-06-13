import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Objective } from '@common/database/models/objective.model';
import { CreateObjectiveDto } from '@modules/objective/dto/create/create-objective.dto';
import { Includeable, literal, Op, Transaction } from 'sequelize';
import ISOLATION_LEVELS = Transaction.ISOLATION_LEVELS;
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
  ObjectivNameLookupPayload,
} from '@modules/objective/interfaces/db-objective.interface';
import { UpdateObjectiveDto } from '@modules/objective/dto/update/update-objective.dto';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { ObjectiveEdge } from '@common/database/models/objective-edge.model';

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
  ) {}

  async findAllByIds(ids: number[], transaction?: Transaction) {
    return this.objectiveModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
      attributes: ['id', 'name', 'tierId'],
      transaction,
    });
  }

  async create(dto: CreateObjectiveDto): Promise<void> {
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
    } catch (err: Error | unknown) {
      this.logger.error('Failed to create objective', err);
      await transaction.rollback();

      throw new InternalServerErrorException('Failed to create objective', {
        cause: err,
      });
    }
  }

  async update(id: number, dto: UpdateObjectiveDto): Promise<void> {
    const transaction = await this.sequelize.transaction({
      isolationLevel: ISOLATION_LEVELS.READ_COMMITTED,
    });

    try {
      const { tierId, name, departmentId, divisionId, parentIds } = dto;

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
/*
      // @TODO: Implement objectives edges linking (using parentIds)
      const uniqueParentIds = [...new Set(parentIds ?? [])];
      // check for cycles in parent-child relationships
      const cycle = await this.objectiveEdgeModel.findOne({
        where: { parentId: id, childId: uniqueParentIds },
        transaction,
      });
      if (cycle) {
        // CHECK IF THIS IS EVEN POSSIBLE AND ADD SPECIFIC ERROR
        throw new InternalServerErrorException('Cycle detected in parent-child relationships');
      }

      // update edges
      const oldParentIds = (
        await this.objectiveEdgeModel.findAll({
          where: { childId: id },
          attributes: ['parentId'],
          transaction,
        })
      ).map((edge) => edge.parentId);

      console.log('Old parent IDs:', oldParentIds);


      throw new InternalServerErrorException('Temp block');
*/
      await transaction.commit();
    } catch (err: Error | unknown) {
      this.logger.error('Failed to create objective', err);
      await transaction.rollback();

      throw new InternalServerErrorException('Failed to create objective', {
        cause: err,
      });
    }
  }

  async findIdByName(
    payload: ObjectivNameLookupPayload,
  ): Promise<{ id: number } | null> {
    const { name, entityAssessmentLevel, entityId } = payload;

    let include: Includeable[] = [];
    if (
      entityAssessmentLevel !== EAssessmentLevelIdObjective.TIER_1 &&
      entityId
    ) {
      include = [
        {
          model:
            entityAssessmentLevel === EAssessmentLevelIdObjective.TIER_175
              ? Division
              : Department,
          as:
            entityAssessmentLevel === EAssessmentLevelIdObjective.TIER_175
              ? 'divisions'
              : 'departments',
          where: { id: entityId },
        },
      ];
    }

    return (await this.objectiveModel.findOne({
      where: {
        name: {
          [Op.iLike]: name,
        },
        ...(entityAssessmentLevel === EAssessmentLevelIdObjective.TIER_1 && {
          tierId: 5,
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

  async findMany(
    filter: ObjectivesFilterDto,
    assessmentLevelId?: number,
  ): Promise<IPaginationOutput<IDbObjective>> {
    const {
      divisionIds,
      departmentIds,
      childDepartmentIds,
      page,
      limit,
      search,
      tierId,
      isPersonalAssistant,
    } = filter;

    let whereCondition: Record<string, any> & { [Op.or]?: object[] } = {};

    if (search) {
      const searchObject = {
        [Op.like]: literal(`LOWER("name") LIKE ('%${search}%')`),
      };

      whereCondition = { ...searchObject };
    }

    if (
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
            EAssessmentLevelIdObjective.TIER_2,
          );

        if (objectiveIdsByDepartmentIds.length) {
          objectiveIds.push(...objectiveIdsByDepartmentIds);
        }
      }

      if (divisionIds.length) {
        const objectiveIdsByDivisionIds = await this.getObjectiveIdsByDivisions(
          divisionIds,
          EAssessmentLevelIdObjective.TIER_175,
        );

        if (objectiveIdsByDivisionIds.length) {
          objectiveIds.push(...objectiveIdsByDivisionIds);
        }
      }

      whereCondition.id = {
        [Op.in]: objectiveIds,
      };
    }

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
      offset: (page - 1) * limit,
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
          attributes: ['id', 'shortName', 'hasAnOpPlan'],
          through: { attributes: [] },
        },
        {
          model: Division,
          as: 'divisions',
          required: false,
          attributes: ['id', 'shortName', 'hasAnOpPlan'],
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

  async findOne(id: number): Promise<IDbObjective> {
    const objective = await this.objectiveModel.findOne({
      attributes: [
        'id',
        'name',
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
    tierId?: EAssessmentLevelIdObjective,
  ): Promise<number[]> {
    if (!divisionIds.length) {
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
}
