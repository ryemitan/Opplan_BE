import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { WorkEntityStepInfo } from '@common/database/models/work-entity-step-info.model';

@Injectable()
export class WorkEntityStepInfoRepository extends PostgresAbstractRepository<WorkEntityStepInfo> {
  constructor(
    @InjectModel(WorkEntityStepInfo)
    private readonly workEntityStepInfoModel: typeof WorkEntityStepInfo,
  ) {
    super(workEntityStepInfoModel);
  }
}
