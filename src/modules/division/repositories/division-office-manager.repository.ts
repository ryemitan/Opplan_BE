import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { DivisionOfficeManager } from '@common/database/models/division-office-manager.model';

@Injectable()
export class DivisionOfficeManagerRepository extends PostgresAbstractRepository<DivisionOfficeManager> {
  constructor(
    @InjectModel(DivisionOfficeManager)
    private readonly divisionOfficeManagerModel: typeof DivisionOfficeManager,
  ) {
    super(divisionOfficeManagerModel);
  }
}
