import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { DepartmentOfficeManager } from '@common/database/models/department-office-manager.model';

@Injectable()
export class DepartmentOfficeManagerRepository extends PostgresAbstractRepository<DepartmentOfficeManager> {
  constructor(
    @InjectModel(DepartmentOfficeManager)
    private readonly departmentOfficeManagerModel: typeof DepartmentOfficeManager,
  ) {
    super(departmentOfficeManagerModel);
  }
}
