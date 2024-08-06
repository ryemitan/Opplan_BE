import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Department } from '@common/database/models/department.model';

@Injectable()
export class DepartmentRepository extends PostgresAbstractRepository<Department> {
  constructor(
    @InjectModel(Department)
    private readonly departmentModel: typeof Department,
  ) {
    super(departmentModel);
  }
}
