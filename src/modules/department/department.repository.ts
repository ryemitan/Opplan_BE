import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Department } from '@common/database/models/department.model';
import { Op, Transaction } from 'sequelize';
import { IDepartmentByShortName } from '@common/interfaces/department.interface';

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

  async countByIds(ids: number[]): Promise<number> {
    return await this.departmentModel.count({
      where: { id: { [Op.in]: ids } },
    });
  }
}
