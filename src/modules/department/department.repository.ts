import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Department } from '@common/database/models/department.model';
import { Op, Transaction } from 'sequelize';
import { IDepartmentByShortName } from '@common/interfaces/department.interface';
import { DEPARTMENT_RELATIONS } from '@modules/department/constants/constants';

@Injectable()
export class DepartmentRepository extends PostgresAbstractRepository<Department> {
  constructor(
    @InjectModel(Department)
    private readonly departmentModel: typeof Department,
  ) {
    super(departmentModel);
  }

  async findDepartmentByShortNames(
    shortNamesArr: string[],
    transaction?: Transaction,
  ): Promise<IDepartmentByShortName[]> {
    return (await this.departmentModel.findAll({
      where: {
        shortName: {
          [Op.in]: shortNamesArr,
        },
      },
      attributes: ['id', 'shortName'],
      transaction,
    })) as IDepartmentByShortName[];
  }

  async findAllByDivisionIdsArr(divisionIds: number[]) {
    return this.departmentModel.findAll({
      where: {
        divisionId: {
          [Op.in]: divisionIds,
        },
      },
      attributes: ['id'],
    });
  }

  async countByIds(ids: number[]): Promise<number> {
    return await this.departmentModel.count({
      where: { id: { [Op.in]: ids } },
    });
  }

  async updateHasAnOpPlanColumn(
    id: number,
    hasAnOpPlan = true,
    transaction?: Transaction,
  ) {
    await this.departmentModel.update(
      {
        hasAnOpPlan,
      },
      {
        where: {
          id,
        },
        transaction,
      },
    );
  }

  async getHasAnOpPlanColumn(id: number): Promise<{
    hasAnOpPlan: boolean;
    canHasAnOpPlan: boolean;
    divisionId: number;
  }> {
    return this.departmentModel.findOne({
      where: {
        id,
      },
      attributes: ['hasAnOpPlan', 'divisionId', 'canHasAnOpPlan'],
    });
  }

  async findAndCountAllDepartments(data: {
    page?: number;
    limit?: number;
    transaction?: Transaction;
    search?: string;
    idsArr?: number[];
    divisionId?: number;
    tierId?: number;
    canGetAllDepartments?: boolean;
  }): Promise<{ rows: Department[]; count: number }> {
    const {
      page,
      limit,
      search,
      transaction,
      idsArr,
      divisionId,
      canGetAllDepartments,
    } = data;
    const offset = (page - 1) * limit;

    const where: {
      shortName?: string;
      fullName?: string;
      id?: object;
      divisionId?: number;
      canHasAnOpPlan?: boolean;
      tierId?: number;
    } = {};

    if (search) {
      where[Op.or] = [
        { shortName: { [Op.iLike]: `%${search}%` } },
        { fullName: { [Op.iLike]: `%${search}%` } },
      ];
    }

    if (idsArr && idsArr.length && !canGetAllDepartments) {
      where.id = {
        [Op.in]: idsArr,
      };
    }

    if (divisionId) {
      where.divisionId = divisionId;
      where.canHasAnOpPlan = false;
    }

    const include: object[] = [...DEPARTMENT_RELATIONS];

    return this.departmentModel.findAndCountAll({
      where: where ? where : {},
      order: [['createdAt', 'DESC']],
      distinct: true,
      limit,
      offset,
      transaction,
      include,
    });
  }

  async getAllIds(): Promise<number[]> {
    return (
      await this.departmentModel.findAll({
        attributes: ['id'],
      })
    ).map((department) => department.id);
  }
}
