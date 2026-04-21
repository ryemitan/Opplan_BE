import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Op, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { Subsidiary } from '@common/database/models/subsidiary.model';
import { SUBSIDIARY_RELATIONS } from './constants/constants';
import { ISubsidiaryByShortName } from '@common/interfaces/subsidiary.interface';

@Injectable()
export class SubsidiaryRepository extends PostgresAbstractRepository<Subsidiary> {
  constructor(
    @InjectModel(Subsidiary)
    private readonly subsidiaryModel: typeof Subsidiary,
    private sequelize: Sequelize,
  ) {
    super(subsidiaryModel);
  }

  async findAndCountAllSubsidiaries(data: {
    page?: number;
    limit?: number;
    transaction?: Transaction;
    search?: string;
    idsArr?: number[];
    clusters?: number[];
    canHasAnOpPlan?: boolean;
  }): Promise<{ rows: Subsidiary[]; count: number }> {
    const {
      page = 1,
      limit = 10,
      transaction,
      search,
      idsArr,
      clusters,
      canHasAnOpPlan,
    } = data;
    const offset = (page - 1) * limit;

    // Build filters
    const and: WhereOptions[] = [];
    if (idsArr?.length) {
      and.push({ id: { [Op.in]: idsArr } });
    }

    const orFilters: WhereOptions[] = [];
    if (clusters?.length) {
      orFilters.push({ clusterId: { [Op.in]: clusters } });
    }
    if (typeof canHasAnOpPlan === 'boolean') {
      orFilters.push({ canHasAnOpPlan });
    }
    if (orFilters.length) {
      and.push({ [Op.or]: orFilters });
    }

    if (search) {
      const additionalSearch = [];
      additionalSearch.push(
        { '$cluster.shortName$': { [Op.iLike]: `%${search}%` } },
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
      );

      and.push({
        [Op.or]: [
          { shortName: { [Op.iLike]: `%${search}%` } },
          { fullName: { [Op.iLike]: `%${search}%` } },
          ...additionalSearch,
        ],
      });
    }

    const whereClause = and.length ? { [Op.and]: and } : {};
    const filterIncludes = [];

    if (search) {
      filterIncludes.push(
        { model: Cluster, as: 'cluster', required: false },
        {
          model: RoleAssignment,
          as: 'roleAssignments',
          required: false,
          where: { entityType: EUserAssignment.SUBSIDIARY },
          include: [
            {
              model: UserRole,
              as: 'userRole',
              required: false,
              where: {
                role: {
                  [Op.in]: [ERole.SUBSIDIARY_CEO, ERole.PERSONAL_ASSISTANT],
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
      );
    }

    // 1. Filter all matching IDs
    const allMatchingIds = await this.subsidiaryModel.findAll({
      attributes: ['id'],
      where: whereClause,
      include: filterIncludes,
      order: [['createdAt', 'DESC']],
      subQuery: false,
      transaction,
    });

    const allIds = allMatchingIds
      .map((r) => r.id)
      .filter((id): id is number => typeof id === 'number');

    // 2. Apply pagination to the list of IDs
    const pageIds = allIds.slice(offset, offset + limit);

    if (!pageIds.length) {
      return { rows: [], count: 0 };
    }

    // 3. Get total count
    const total = allIds.length;

    // 4. Fetch full records for the paginated IDs
    const rows = await this.subsidiaryModel.findAll({
      where: { id: { [Op.in]: pageIds } },
      order: [['createdAt', 'DESC']],
      transaction,
      include: [
        ...SUBSIDIARY_RELATIONS,
        {
          model: RoleAssignment,
          as: 'roleAssignments',
          required: false,
          where: { entityType: EUserAssignment.SUBSIDIARY },
          include: [
            {
              model: UserRole,
              as: 'userRole',
              required: false,
              where: {
                role: {
                  [Op.in]: [
                    ERole.SUBSIDIARY_CEO,
                    ERole.PERSONAL_ASSISTANT,
                    ERole.OFFICE_MANAGER,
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
      ],
    });

    return { rows, count: total };
  }

  async findByShortNames(
    shortNamesArr: string[],
    transaction?: Transaction,
  ): Promise<ISubsidiaryByShortName[]> {
    return (await this.subsidiaryModel.findAll({
      where: {
        shortName: {
          [Op.in]: shortNamesArr,
        },
      },
      attributes: ['id', 'shortName'],
      transaction,
    })) as ISubsidiaryByShortName[];
  }

  async updateHasAnOpPlanColumn(
    id: number,
    hasAnOpPlan = true,
    transaction?: Transaction,
  ) {
    await this.subsidiaryModel.update(
      { hasAnOpPlan },
      { where: { id }, transaction },
    );
  }

  async getHasAnOpPlanColumn(id: number): Promise<{
    hasAnOpPlan: boolean;
    canHasAnOpPlan: boolean;
  }> {
    return this.subsidiaryModel.findOne({
      where: {
        id,
      },
      attributes: ['hasAnOpPlan', 'canHasAnOpPlan'],
    });
  }
}
