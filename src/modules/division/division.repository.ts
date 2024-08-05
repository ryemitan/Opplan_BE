import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Division } from '@common/database/models/division.model';

@Injectable()
export class DivisionRepository extends PostgresAbstractRepository<Division> {
  constructor(
    @InjectModel(Division) private readonly divisionModel: typeof Division,
  ) {
    super(divisionModel);
  }
}
