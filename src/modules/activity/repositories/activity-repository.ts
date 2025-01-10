import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Activity } from '@common/database/models/activity.model';
import { ICreateActivityDbInput } from '@modules/activity/interfaces/create-activity-db-input.interface';
import { Op, Transaction } from 'sequelize';
import { GetActivitiesFilterDto } from '@modules/activity/dto/get-activities-filter.dto';
import { Department } from '@common/database/models/department.model';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { Division } from '@common/database/models/division.model';
import { IFullDbActivity } from '@modules/activity/interfaces/full-db-activity.interface';
import { IUpdateActivityDbInput } from '@modules/activity/interfaces/update-activity-db-input.interface';
import { EActivityType } from '@common/enums/activity-type.enum';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';

@Injectable()
export class ActivityRepository {
  constructor(
    @InjectModel(Activity)
    private activityModel: typeof Activity,
    @InjectModel(Department)
    private departmentModel: typeof Department,
  ) {}

  async create(data: ICreateActivityDbInput) {
    return this.activityModel.create(data);
  }

  async update(id: number, data: IUpdateActivityDbInput): Promise<void> {
    await this.activityModel.update(data, {
      where: { id },
    });
  }

  async checkIfActivityNameExists(data: ICreateActivityDbInput) {
    const { type, name, responsibleDivisionId, responsibleDepartmentId } = data;
    const where = {
      name: { [Op.iLike]: `%${name}%` },
    };

    if (type === EActivityType.ACTIVITY) {
      where['type'] = EActivityType.ACTIVITY;
      if (responsibleDepartmentId) {
        const department = await this.departmentModel.findByPk(
          responsibleDepartmentId,
        );
        if (department.divisionId) {
          where[Op.or] = {
            responsibleDepartmentId,
            responsibleDivisionId: department.divisionId,
          };
        } else {
          where['responsibleDepartmentId'] = responsibleDepartmentId;
        }
      }

      if (responsibleDivisionId) {
        const childDepartmentsIds = (
          await this.departmentModel.findAll({
            where: { divisionId: responsibleDivisionId },
          })
        ).map((department) => department.id);
        where[Op.or] = {
          responsibleDivisionId,
          responsibleDepartmentId: {
            [Op.in]: childDepartmentsIds,
          },
        };
      }
    } else {
      where['type'] = {
        [Op.in]: [EActivityType.INITIATIVE, EActivityType.PROGRAMME],
      };
    }

    return Activity.findOne({ where });
  }

  async getFullActivityById(id: number): Promise<IFullDbActivity | null> {
    return (await Activity.findOne({
      attributes: [
        'id',
        'name',
        'type',
        'createdAt',
        'updatedAt',
      ] satisfies (keyof Activity)[],
      include: [
        {
          model: ActivitiesToOperationPlans,
          as: 'activitiesToOperationPlans',
        },
        {
          model: Department,
          as: 'responsibleDepartment',
          required: false,
          attributes: [
            'id',
            'shortName',
            'hasAnOpPlan',
          ] satisfies (keyof Department)[],
        },
        {
          model: Division,
          as: 'responsibleDivision',
          required: false,
          attributes: [
            'id',
            'shortName',
            'hasAnOpPlan',
          ] satisfies (keyof Division)[],
        },
      ],
      where: { id },
    })) as IFullDbActivity | null;
  }

  async getFullActivities(
    filter: GetActivitiesFilterDto & {
      divisionsIds?: number[];
      departmentsIds?: number[];
    },
  ): Promise<IPaginationOutput<IFullDbActivity>> {
    const { search, page, limit, departmentsIds, divisionsIds, type } = filter;
    const whereCondition: Record<keyof Activity, any> | Record<string, any> =
      {};

    if (type) {
      whereCondition.type = type;
    }

    if (search) {
      whereCondition.name = { [Op.iLike]: `%${search}%` };
    }

    const activitiesIds = (
      await Activity.findAll({
        where: { type: EActivityType.ACTIVITY },
        include: [
          {
            model: Department,
            as: 'responsibleDepartment',
            required: false,
            where:
              departmentsIds && departmentsIds.length
                ? { id: { [Op.in]: departmentsIds } }
                : {},
          },
          {
            model: Division,
            as: 'responsibleDivision',
            required: false,
            where:
              divisionsIds && divisionsIds.length
                ? { id: { [Op.in]: divisionsIds } }
                : {},
          },
        ],
      })
    )
      .filter(
        (activity) =>
          divisionsIds.includes(activity.responsibleDivisionId) ||
          departmentsIds.includes(activity.responsibleDepartmentId),
      )
      .map((activity) => activity.id);
    const programmesInitiativesIds = (
      await Activity.findAll({
        where: {
          type: {
            [Op.in]: [EActivityType.INITIATIVE, EActivityType.PROGRAMME],
          },
        },
      })
    ).map((activity) => activity.id);
    const ids = [...activitiesIds, ...programmesInitiativesIds];

    whereCondition.id = { [Op.in]: ids };

    return (await Activity.findAndCountAll({
      attributes: [
        'id',
        'name',
        'type',
        'createdAt',
        'updatedAt',
      ] satisfies (keyof Activity)[],
      distinct: true,
      where: whereCondition,
      offset: (page - 1) * limit,
      limit,
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: ActivitiesToOperationPlans,
          as: 'activitiesToOperationPlans',
        },
        {
          model: Department,
          as: 'responsibleDepartment',
          required: false,
          attributes: [
            'id',
            'shortName',
            'hasAnOpPlan',
          ] satisfies (keyof Department)[],
        },
        {
          model: Division,
          as: 'responsibleDivision',
          required: false,
          attributes: [
            'id',
            'shortName',
            'hasAnOpPlan',
          ] satisfies (keyof Division)[],
        },
      ],
    })) as IPaginationOutput<IFullDbActivity>;
  }

  async delete(id: number): Promise<void> {
    await this.activityModel.destroy({ where: { id } });
  }

  async deleteMany(ids: number[], transaction?: Transaction) {
    return this.activityModel.destroy({
      where: { id: { [Op.in]: ids } },
      transaction,
    });
  }

  async findAllByIds(ids: number[], transaction?: Transaction) {
    return this.activityModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
      attributes: ['id', 'name'],
      transaction,
    });
  }

  async findOneById(id: number, transaction?: Transaction) {
    return this.activityModel.findOne({
      where: {
        id,
      },
      transaction,
    });
  }

  async findAllWithEntities(ids: number[], transaction?: Transaction) {
    return this.activityModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
      include: [
        {
          model: Department,
          attributes: ['id', 'shortName', 'fullName'],
          as: 'responsibleDepartment',
          required: false,
        },
        {
          model: Division,
          attributes: ['id', 'shortName', 'fullName'],
          as: 'responsibleDivision',
          required: false,
        },
      ],
      attributes: ['id'],
      transaction,
    });
  }

  async findActivitiesWithRelations(transaction?: Transaction) {
    return this.activityModel.findAll({
      where: {
        type: 'ACTIVITY',
      },
      include: [
        {
          model: Department,
          required: false,
          as: 'responsibleDepartments',
        },
        {
          model: Division,
          required: false,
          as: 'responsibleDivisions',
        },
        {
          model: ActivitiesToOperationPlans,
        },
      ],
      transaction,
    });
  }
}
