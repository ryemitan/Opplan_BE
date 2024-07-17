import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { DivisionPersonalAssistant } from '@common/database/models/division-personal-assistant.model';

@Injectable()
export class DivisionPersonalAssistantRepository extends PostgresAbstractRepository<DivisionPersonalAssistant> {
  constructor(
    @InjectModel(DivisionPersonalAssistant)
    private readonly divisionPersonalAssistantModel: typeof DivisionPersonalAssistant,
  ) {
    super(divisionPersonalAssistantModel);
  }
}
