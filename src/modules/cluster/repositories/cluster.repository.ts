import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { IncludeOptions, Op, Transaction } from 'sequelize';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { Sequelize } from 'sequelize-typescript';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { CLUSTER_RELATIONS } from '../constants/constants';
import { buildRoleAssignmentIncludeForSearch } from '@common/helpers/search-role-per-entity';
import { ERole } from '@modules/user-role/enums/role.enum';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';

@Injectable()
export class ClusterRepository extends PostgresAbstractRepository<Cluster> {
  constructor(
    @InjectModel(Cluster) private readonly clusterModel: typeof Cluster,
    private readonly sequelize: Sequelize,
  ) {
    super(clusterModel);
  }

  async findAndCountAllClusters(params: {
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
    } = params;
    const offset = (page - 1) * limit;

    let matchedIds: number[];

    if (search) {
      const nameRows = await this.clusterModel.findAll({
        attributes: ['id'],
        where: {
          [Op.or]: [
            { shortName: { [Op.iLike]: `%${search}%` } },
            { fullName: { [Op.iLike]: `%${search}%` } },
          ],
        },
        raw: true,
        transaction,
      });

      const userRows = await this.clusterModel.findAll({
        attributes: ['id'],
        include: [
          {
            model: RoleAssignment,
            as: 'roleAssignments',
            required: true,
            where: { entityType: EUserAssignment.CLUSTER },
            include: [
              {
                model: UserRole,
                as: 'userRole',
                required: true,
                where: {
                  role: {
                    [Op.in]: [
                      ERole.EXECUTIVE,
                      ERole.PERSONAL_ASSISTANT,
                      ERole.SPECIAL_ASSISTANT,
                      ERole.DELEGATED_AUTHORITY,
                    ],
                  },
                },
                include: [
                  {
                    model: User,
                    as: 'user',
                    required: true,
                    where: {
                      [Op.or]: [
                        { firstName: { [Op.iLike]: `%${search}%` } },
                        { lastName: { [Op.iLike]: `%${search}%` } },
                      ],
                    },
                  },
                ],
              },
            ],
          },
        ],
        raw: true,
        transaction,
      });

      matchedIds = Array.from(
        new Set([...nameRows.map((r) => r.id), ...userRows.map((r) => r.id)]),
      );
    } else if (idsArr?.length && !canGetAllClusters) {
      matchedIds = [...idsArr];
    } else {
      const all = await this.clusterModel.findAll({
        attributes: ['id'],
        raw: true,
        transaction,
      });
      matchedIds = all.map((r) => r.id);
    }

    const total = matchedIds.length;

    // Slice for pagination
    const pageIds = matchedIds.slice(offset, offset + limit);
    if (!pageIds.length) {
      return { rows: [], count: total };
    }

    // Hydrate full clusters + relations
    const rows = await this.clusterModel.findAll({
      where: { id: { [Op.in]: pageIds } },
      order: [['createdAt', 'DESC']],
      transaction,
      include: [
        ...CLUSTER_RELATIONS,
        {
          model: RoleAssignment,
          as: 'roleAssignments',
          required: false,
          where: { entityType: EUserAssignment.CLUSTER },
          include: [
            {
              model: UserRole,
              as: 'userRole',
              required: false,
              include: [
                {
                  model: User,
                  as: 'user',
                  required: false,
                  where: { isActive: true },
                },
              ],
            },
          ],
        },
      ],
    });

    return { rows, count: total };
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
