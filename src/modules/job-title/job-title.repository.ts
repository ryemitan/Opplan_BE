import { JobTitle } from '@common/database/models/job-title.model';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Transaction } from 'sequelize';

@Injectable()
export class JobTitleRepository extends PostgresAbstractRepository<JobTitle> {
  constructor(
    @InjectModel(JobTitle) private readonly jobTitleModel: typeof JobTitle,
  ) {
    super(jobTitleModel);
  }

  async findByShortName(shortName: string, transaction?: Transaction) {
    return this.jobTitleModel.findOne({ where: { shortName }, transaction });
  }

  async findByFullName(fullName: string, transaction?: Transaction) {
    return this.jobTitleModel.findOne({ where: { fullName }, transaction });
  }
}
