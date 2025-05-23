import { JobTitle } from '@common/database/models/job-title.model';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Op, Transaction } from 'sequelize';
import { IJobTitleBase } from '@common/interfaces/job-title.interface';
import { User } from '@common/database/models/user.model';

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

  async findAndCountAllJobTitles(params: {
    page?: number;
    limit?: number;
    search?: string;
    transaction?: Transaction;
  }): Promise<{ rows: any[]; count: number }> {
    const { page = 1, limit = 10, search, transaction } = params;
    const offset = (page - 1) * limit;

    const and: any[] = [];

    if (search) {
      and.push({
        [Op.or]: [
          { shortName: { [Op.iLike]: `%${search}%` } },
          { fullName: { [Op.iLike]: `%${search}%` } },
        ],
      });
    }

    const whereClause = and.length ? { [Op.and]: and } : {};

    const idRows = await this.jobTitleModel.findAll({
      attributes: ['id'],
      where: whereClause,
      order: [['createdAt', 'DESC']],
      limit,
      offset,
      subQuery: false,
      transaction,
    });

    const ids = idRows.map((r) => r.id);
    if (!ids.length) return { rows: [], count: 0 };

    const count = await this.jobTitleModel.count({
      where: whereClause,
      distinct: true,
      transaction,
    });

    const jobTitles = await this.jobTitleModel.findAll({
      where: { id: { [Op.in]: ids } },
      include: [User],
      transaction,
    });

    const rows = jobTitles.map((jobTitle) => {
      const jtObj = jobTitle.toJSON();
      const hasAssignedUsers = !!jtObj.users?.length;
      delete jtObj.users;
      return { ...jtObj, hasAssignedUsers };
    });

    return { rows, count };
  }
}
