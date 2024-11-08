import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StepInfo } from '@common/database/models/step-info.model';

@Injectable()
export class StepInfoRepository extends PostgresAbstractRepository<StepInfo> {
  constructor(
    @InjectModel(StepInfo) private readonly stepInfoModel: typeof StepInfo,
  ) {
    super(stepInfoModel);
  }
}
