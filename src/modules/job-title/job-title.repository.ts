import { JobTitle } from '@common/database/models/job-title.model';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Op, Transaction } from 'sequelize';
import { IJobTitleBase } from '@common/interfaces/job-title.interface';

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

  async findAllByFullName(fullNames: string[]) {
    return (await this.jobTitleModel.findAll({
      where: {
        fullName: {
          [Op.in]: fullNames,
        },
      },
      attributes: ['id', 'fullName'],
    })) as IJobTitleBase[];
  }
}
