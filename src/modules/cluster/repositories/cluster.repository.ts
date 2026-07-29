import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { IncludeOptions, Op, Transaction, WhereOptions } from 'sequelize';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { Sequelize } from 'sequelize-typescript';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  CLUSTER_DELETE_RELATIONS,
  CLUSTER_RELATIONS,
  CLUSTER_REPORTING_TO_INCLUDE,
} from '../constants/constants';
import {
  buildParentMap,
  collectDescendantClusterIds,
  TClusterParentLink,
} from '@modules/cluster/helpers/cluster-hierarchy.helper';
import { TClusterReportingToOption } from '@common/types/cluster.types';
import { GetReportingToOptionsDto } from '@modules/cluster/dto/get-reporting-to-options.dto';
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

    const and: WhereOptions[] = [];

    if (search) {
      and.push({
        [Op.or]: [
          { shortName: { [Op.iLike]: `%${search}%` } },
          { fullName: { [Op.iLike]: `%${search}%` } },
          {
            '$reportingTo.shortName$': { [Op.iLike]: `%${search}%` },
          },
          {
            '$reportingTo.fullName$': { [Op.iLike]: `%${search}%` },
          },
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
        ],
      });
    }

    if (idsArr?.length && !canGetAllClusters) {
      and.push({ id: { [Op.in]: idsArr } });
    }

    const whereClause = and.length ? { [Op.and]: and } : {};

    const filterIncludes: IncludeOptions[] = search
      ? [
          CLUSTER_REPORTING_TO_INCLUDE,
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
                    required: false,
                    where: { isActive: true },
                  },
                ],
              },
            ],
          },
        ]
      : [];

    const allMatching = await this.clusterModel.findAll({
      attributes: ['id'],
      where: whereClause,
      include: filterIncludes,
      order: [['createdAt', 'DESC']],
      subQuery: false,
      transaction,
    });

    const allIds = allMatching
      .map((r) => r.id)
      .filter((id): id is number => typeof id === 'number');

    const total = allIds.length;
    const pageIds = allIds.slice(offset, offset + limit);

    if (!pageIds.length) {
      return { rows: [], count: 0 };
    }

    const rows = await this.clusterModel.findAll({
      where: { id: { [Op.in]: pageIds } },
      include: [...CLUSTER_RELATIONS, ...filterIncludes],
      order: [['createdAt', 'DESC']],
      transaction,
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
      include: CLUSTER_DELETE_RELATIONS as IncludeOptions[],
      transaction,
    });
  }

  async findAllParentLinks(
    transaction?: Transaction,
  ): Promise<TClusterParentLink[]> {
    return (await this.clusterModel.findAll({
      attributes: ['id', 'reportingToClusterId'],
      transaction,
    })) as TClusterParentLink[];
  }

  async countRootClusters(transaction?: Transaction): Promise<number> {
    return this.clusterModel.count({
      where: { reportingToClusterId: null },
      transaction,
    });
  }

  async findReportingToOptions(params: {
    dto: GetReportingToOptionsDto;
    excludeIds: number[];
    transaction?: Transaction;
  }): Promise<{ rows: TClusterReportingToOption[]; count: number }> {
    const { dto, excludeIds, transaction } = params;
    const { page = 1, limit = 10, search } = dto;
    const offset = (page - 1) * limit;

    const and: WhereOptions[] = [];
    if (excludeIds.length) {
      and.push({ id: { [Op.notIn]: excludeIds } });
    }
    if (search) {
      and.push({
        [Op.or]: [
          { shortName: { [Op.iLike]: `%${search}%` } },
          { fullName: { [Op.iLike]: `%${search}%` } },
        ],
      });
    }

    const whereClause = and.length ? { [Op.and]: and } : {};

    const { rows, count } = await this.clusterModel.findAndCountAll({
      where: whereClause,
      attributes: ['id', 'shortName', 'fullName'],
      order: [['fullName', 'ASC']],
      limit,
      offset,
      transaction,
    });

    return { rows: rows as TClusterReportingToOption[], count };
  }

  async findDivisionAndDepartmentIdsByClusterIds(
    clusterIds: number[],
    transaction?: Transaction,
  ) {
    if (!clusterIds.length) {
      return { divisionIds: [], departmentIds: [] };
    }

    // Expand the requested clusters to include all of their descendant
    // (child) clusters so that divisions/departments belonging to child
    // clusters are also resolved. Without this, Executive / Delegated
    // Authority users only see elements from their directly-assigned cluster.
    const parentByChildId = buildParentMap(
      await this.findAllParentLinks(transaction),
    );
    const expandedClusterIds = new Set<number>(clusterIds);
    for (const clusterId of clusterIds) {
      for (const descendantId of collectDescendantClusterIds(
        clusterId,
        parentByChildId,
      )) {
        expandedClusterIds.add(descendantId);
      }
    }

    const enrichedClusters = await this.clusterModel.findAll({
      where: { id: { [Op.in]: Array.from(expandedClusterIds) } },
      include: [
        {
          model: Division,
          as: 'divisions',
          attributes: ['id'],
          required: false,
          // AOP-4875: archived entities are excluded from live structural scope.
          where: { isArchived: false },
        },
        {
          model: Department,
          as: 'departments',
          attributes: ['id'],
          required: false,
          where: { isArchived: false },
        },
      ],
      transaction,
    });

    return {
      divisionIds: enrichedClusters.flatMap((cluster) =>
        cluster.divisions
          ? cluster.divisions.map((division) => division.id)
          : [],
      ),
      departmentIds: enrichedClusters.flatMap((cluster) =>
        cluster.departments
          ? cluster.departments.map((department) => department.id)
          : [],
      ),
    };
  }
}
