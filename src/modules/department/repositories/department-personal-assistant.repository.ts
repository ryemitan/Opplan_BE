import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { DepartmentPersonalAssistant } from '@common/database/models/department-personal-assistant.model';

@Injectable()
export class DepartmentPersonalAssistantRepository extends PostgresAbstractRepository<DepartmentPersonalAssistant> {
  constructor(
    @InjectModel(DepartmentPersonalAssistant)
    private readonly departmentPersonalAssistantModel: typeof DepartmentPersonalAssistant,
  ) {
    super(departmentPersonalAssistantModel);
  }
}
