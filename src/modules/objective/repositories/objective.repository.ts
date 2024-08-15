import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Objective } from '@common/database/models/objective.model';
import { CreateObjectiveDto } from '@modules/objective/dto/create-objective.dto';
import { Op, Transaction } from 'sequelize';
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
import { IDbObjective } from '@modules/objective/interfaces/db-objective.interface';

@Injectable()
export class ObjectiveRepository {
  constructor(
    @InjectModel(Objective)
    private objectiveModel: typeof Objective,
    @InjectModel(ObjectiveToDepartment)
    private objectiveToDepartmentModel: typeof ObjectiveToDepartment,
    @InjectModel(ObjectiveToDivision)
    private objectiveToDivisionModel: typeof ObjectiveToDivision,
    private sequelize: Sequelize,
    private logger: AppLogger,
  ) {}

  async create(dto: CreateObjectiveDto): Promise<void> {
    const transaction = await this.sequelize.transaction({
      isolationLevel: ISOLATION_LEVELS.READ_COMMITTED,
    });

    try {
      const { tierId, name, departmentIds, divisionIds } = dto;

      const createdObjective = await this.objectiveModel.create(
        { tierId, name },
        { transaction },
      );

      if (departmentIds?.length) {
        await this.objectiveToDepartmentModel.bulkCreate(
          departmentIds.map((departmentId) => ({
            departmentId,
            objectiveId: createdObjective.id,
          })),
          { transaction },
        );
      }

      if (divisionIds?.length) {
        await this.objectiveToDivisionModel.bulkCreate(
          divisionIds.map((divisionId) => ({
            divisionId,
            objectiveId: createdObjective.id,
          })),
          { transaction },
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

  async getIdByName(name: string): Promise<{ id: number } | null> {
    return (await this.objectiveModel.findOne({
      where: {
        name: {
          [Op.iLike]: name,
        },
      },
      attributes: ['id'],
    })) as { id: number } | null;
  }

  async findMany(
    filter: ObjectivesFilterDto,
  ): Promise<IPaginationOutput<IDbObjective>> {
    const { divisionIds, departmentIds, page, limit } = filter;

    return (await Objective.findAndCountAll({
      attributes: [
        'id',
        'name',
        'createdAt',
        'updatedAt',
      ] satisfies (keyof Objective)[],
      include: [
        {
          model: AssessmentLevel,
          as: 'tier',
          required: true,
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
          ...(departmentIds?.length
            ? { where: { id: { [Op.in]: departmentIds } } }
            : {}),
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
          ...(divisionIds?.length
            ? { where: { id: { [Op.in]: divisionIds } } }
            : {}),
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
      distinct: true,
      offset: (page - 1) * limit,
      limit,
      order: [['createdAt', 'DESC']],
    })) as IPaginationOutput<IDbObjective>;
  }
}
