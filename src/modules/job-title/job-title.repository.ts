import { JobTitle } from '@common/database/models/job-title.model';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';

@Injectable()
export class JobTitleRepository extends PostgresAbstractRepository<JobTitle> {
  constructor(
    @InjectModel(JobTitle) private readonly jobTitleModel: typeof JobTitle,
  ) {
    super(jobTitleModel);
  }
}
