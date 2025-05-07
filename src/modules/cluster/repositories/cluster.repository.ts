import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { IncludeOptions, Op, QueryTypes, Transaction } from 'sequelize';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { Sequelize } from 'sequelize-typescript';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { CLUSTER_RELATIONS } from '../constants/constants';
import { buildRoleAssignmentIncludeForSearch } from '@common/helpers/search-role-per-entity';

@Injectable()
export class ClusterRepository extends PostgresAbstractRepository<Cluster> {
  constructor(
    @InjectModel(Cluster) private readonly clusterModel: typeof Cluster,
    private readonly sequelize: Sequelize,
  ) {
    super(clusterModel);
  }

  async findAndCountAllClusters(data: {
    page?: number;
    limit?: number;
    search?: string;
    transaction?: Transaction;
    idsArr?: number[];
    canGetAllClusters?: boolean;
  }): Promise<{ rows: Cluster[]; count: number }> {
    const {
      page = 1,
      limit = 10,
      search,
      transaction,
      idsArr,
      canGetAllClusters,
    } = data;
    const offset = (page - 1) * limit;

    const where: any = {};

    if (search) {
      where[Op.or] = [
        { shortName: { [Op.iLike]: `%${search}%` } },
        { fullName: { [Op.iLike]: `%${search}%` } },
        {
          '$roleAssignments.userRole.user.firstName$': {
            [Op.iLike]: `%${search}%`,
          },
        },
        {
          '$roleAssignments.userRole.user.lastName$': {
            [Op.iLike]: `%${search}%`,
          },
        },
        {
          '$departments.shortName$': { [Op.iLike]: `%${search}%` },
        },
        {
          '$departments.fullName$': { [Op.iLike]: `%${search}%` },
        },
        {
          '$divisions.shortName$': { [Op.iLike]: `%${search}%` },
        },
        {
          '$divisions.fullName$': { [Op.iLike]: `%${search}%` },
        },
      ];
    }

    if (idsArr?.length && !canGetAllClusters) {
      where.id = { [Op.in]: idsArr };
    }

    const roleAssignmentInclude = search
      ? buildRoleAssignmentIncludeForSearch(search, EUserAssignment.CLUSTER)
      : undefined;

    const include = [...CLUSTER_RELATIONS, roleAssignmentInclude].filter(
      Boolean,
    );

    return await this.clusterModel.findAndCountAll({
      where,
      include,
      distinct: true,
      order: [['createdAt', 'DESC']],
      ...(search ? { subQuery: false } : {}),
      limit,
      offset,
      transaction,
    });
  }

  async findAllByShortNames(
    shortNames: string[],
    transaction: Transaction,
  ): Promise<IClusterByShortName[]> {
    return (await this.clusterModel.findAll({
      where: {
        shortName: {
          [Op.in]: shortNames,
        },
      },
      attributes: ['id', 'shortName'],
      transaction,
    })) as IClusterByShortName[];
  }

  async getClusterWithRelations(id: number, transaction?: Transaction) {
    return this.clusterModel.findOne({
      where: { id },
      include: [
        {
          model: Division,
          as: 'divisions',
          required: false,
        },
        {
          model: Department,
          as: 'departments',
          required: false,
        },
      ],
      transaction,
    });
  }
}
