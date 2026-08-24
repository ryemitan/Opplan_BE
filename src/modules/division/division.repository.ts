import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Division } from '@common/database/models/division.model';
import {
  IncludeOptions,
  Op,
  QueryTypes,
  Transaction,
  WhereOptions,
} from 'sequelize';
import {
  ICountAllDivisionsOptions,
  IDivisionByShortName,
  IGetDivisionOPPlanColumnResponse,
} from '@common/interfaces/division.interface';
import { Department } from '@common/database/models/department.model';
import { Sequelize } from 'sequelize-typescript';
import { DIVISION_RELATIONS } from '@modules/division/constants/constants';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { Unit } from '@common/database/models/unit.model';
import { EDivisionArchiveFilter } from '@modules/division/enums/division-archive-filter.enum';
import { buildArchiveStatusFilter } from '@modules/division/utils/archive-status-filter.util';

@Injectable()
export class DivisionRepository extends PostgresAbstractRepository<Division> {
  constructor(
    @InjectModel(Division) private readonly divisionModel: typeof Division,
    private sequelize: Sequelize,
  ) {
    super(divisionModel);
  }

  async findByShortNames(
    shortNamesArr: string[],
    transaction?: Transaction,
  ): Promise<IDivisionByShortName[]> {
    return (await this.divisionModel.findAll({
      where: {
        shortName: {
          [Op.in]: shortNamesArr,
        },
      },
      attributes: ['id', 'shortName'],
      transaction,
    })) as IDivisionByShortName[];
  }

  async getDivisionWithRelations(id: number, transaction?: Transaction) {
    return this.divisionModel.findOne({
      where: { id },
      include: [
        {
          model: Department,
          as: 'departments',
          required: false,
        },
        {
          model: Unit,
          as: 'units',
          required: false,
        },
        // AOP-6910 AC 13 — the archived Department this division was upgraded
        // FROM, reached via its `convertedToDivisionId` (the upgrade never writes
        // `division.convertedToDepartmentId` — that is the demotion's column).
        // Eager-loaded rather than injecting a Department service into
        // DivisionService, which would be a circular module dependency.
        {
          model: Department,
          as: 'convertedFromDepartment',
          required: false,
          attributes: ['id', 'hasAnOpPlan'] satisfies (keyof Department)[],
        },
      ],
      transaction,
    });
  }

  async updateHasAnOpPlanColumn(
    id: number,
    hasAnOpPlan = true,
    transaction?: Transaction,
  ) {
    await this.divisionModel.update(
      {
        hasAnOpPlan,
      },
      {
        where: {
          id,
        },
        transaction,
      },
    );
  }

  async getHasAnOpPlanColumn(
    id: number,
  ): Promise<IGetDivisionOPPlanColumnResponse> {
    return (await this.divisionModel.findOne({
      where: {
        id,
      },
      attributes: ['hasAnOpPlan', 'canHasAnOpPlan'],
      include: [
        {
          model: Department,
          as: 'departments',
          required: false,
          // AOP-4875: exclude archived (converted-away) departments — they are
          // no longer live children of the division and must not re-enter live
          // OP scope through this VIEW resolver (their historical plans are
          // reached via the conversion-link expansion instead).
          where: { isArchived: false },
          attributes: ['id'],
        },
      ],
    })) as IGetDivisionOPPlanColumnResponse;
  }

  async findAllDepartmentIdsForDivisions(
    divisionIds: number[],
  ): Promise<number[]> {
    // AOP-4875: exclude archived (converted-away) departments — they are no
    // longer live children of the division.
    const result: { departmentId: number }[] = await this.sequelize.query(
      `select d.id as "departmentId" from division right join department d on division.id = d."divisionId" where division.id in (${divisionIds.join(', ')}) and d."isArchived" = false`,
      { type: QueryTypes.SELECT },
    );

    return result.map((item) => item.departmentId);
  }

  async countByIds(ids: number[]): Promise<number> {
    return await this.divisionModel.count({
      where: { id: { [Op.in]: ids } },
    });
  }

  async findAndCountAllDivisions(data: {
    page?: number;
    limit?: number;
    transaction?: Transaction;
    search?: string;
    idsArr?: number[];
    clusterId?: number;
    canGetAllDivisions?: boolean;
    clusters?: number[];
    canHasAnOpPlan?: boolean;
    excludeRelations?: boolean;
    archiveStatus?: EDivisionArchiveFilter;
  }): Promise<{ rows: Division[]; count: number }> {
    const {
      page = 1,
      limit = 10,
      transaction,
      search,
      idsArr,
      clusterId,
      canGetAllDivisions,
      clusters,
      canHasAnOpPlan,
      excludeRelations,
      archiveStatus,
    } = data;
    const offset = (page - 1) * limit;

    // Build filters
    const and: WhereOptions[] = [];
    // AOP-7082 AC 12.e/12.f: archived divisions are visible by DEFAULT now; the
    // caller narrows with `archiveStatus`. Shared with the count below so the two
    // cannot disagree about which rows exist.
    const archiveFilter = buildArchiveStatusFilter(archiveStatus);
    if (archiveFilter) {
      and.push(archiveFilter);
    }
    if (idsArr?.length && !canGetAllDivisions) {
      and.push({ id: { [Op.in]: idsArr } });
    }

    const orFilters: WhereOptions[] = [];
    if (clusterId) {
      orFilters.push({ clusterId });
    }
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

      if (!excludeRelations) {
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
      }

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

    if (search && !excludeRelations) {
      filterIncludes.push(
        { model: Cluster, as: 'cluster', required: false },
        {
          model: RoleAssignment,
          as: 'roleAssignments',
          required: false,
          where: { entityType: EUserAssignment.DIVISION },
          include: [
            {
              model: UserRole,
              as: 'userRole',
              required: false,
              where: {
                role: {
                  [Op.in]: [ERole.MANAGING_DIRECTOR, ERole.PERSONAL_ASSISTANT],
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
    const allMatchingIds = await this.divisionModel.findAll({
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
    const rows = await this.divisionModel.findAll({
      where: { id: { [Op.in]: pageIds } },
      order: [['createdAt', 'DESC']],
      transaction,
      include: excludeRelations
        ? []
        : [
            ...DIVISION_RELATIONS,
            {
              model: RoleAssignment,
              as: 'roleAssignments',
              required: false,
              where: { entityType: EUserAssignment.DIVISION },
              include: [
                {
                  model: UserRole,
                  as: 'userRole',
                  required: false,
                  where: {
                    role: {
                      [Op.in]: [
                        ERole.MANAGING_DIRECTOR,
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

  /**
   * Archived divisions that carry a conversion link to a successor department
   * (AOP-4875 §2.6). Deliberately archived-inclusive — bypasses the default
   * list filter so the OP permission expansion can follow the link.
   */
  async findArchivedConversionLinks(
    transaction?: Transaction,
  ): Promise<Array<{ id: number; convertedToDepartmentId: number }>> {
    return (await this.divisionModel.findAll({
      where: {
        isArchived: true,
        convertedToDepartmentId: { [Op.ne]: null },
      },
      attributes: ['id', 'convertedToDepartmentId'],
      transaction,
    })) as unknown as Array<{ id: number; convertedToDepartmentId: number }>;
  }

  /** Cheap archived-flag read for the OP view-only guard (AOP-4875). */
  async isArchivedById(id: number): Promise<boolean> {
    const row = await this.divisionModel.findByPk(id, {
      attributes: ['isArchived'],
    });
    return Boolean(row?.isArchived);
  }

  /**
   * AOP-6910 AC 10.a.vi — was this division created by upgrading a Department?
   *
   * Answered by a **reverse** lookup: the predecessor is the department whose
   * `convertedToDivisionId` points here. Reading `division.convertedToDepartmentId`
   * instead would always be NULL for an upgrade successor — that column belongs
   * to the demotion direction — which silently disabled this whole restriction.
   * `required: true` makes the join an INNER JOIN, so no row ⇒ not converted.
   * Indexed by `department_converted_to_division_id`.
   */
  async isConvertedFromDepartmentById(id: number): Promise<boolean> {
    const row = await this.divisionModel.findByPk(id, {
      attributes: ['id'],
      include: [
        {
          model: Department,
          as: 'convertedFromDepartment',
          required: true,
          attributes: ['id'],
        },
      ],
    });
    return row !== null;
  }

  async countAllDivisions(params: ICountAllDivisionsOptions): Promise<number> {
    const { transaction, search, idsArr, canGetAllDivisions, archiveStatus } =
      params;

    const and: WhereOptions[] = [];
    // AOP-7082 AC 12.e/12.f: honour the same filter as `findAndCountAllDivisions`.
    // This previously hardcoded `isArchived: false` and ignored the flag, so with
    // archived rows now shown by default the total would disagree with the rows
    // and paginate wrongly — the same latent bug AOP-6910 fixed for departments.
    const archiveFilter = buildArchiveStatusFilter(archiveStatus);
    if (archiveFilter) {
      and.push(archiveFilter);
    }
    if (idsArr?.length && !canGetAllDivisions) {
      and.push({ id: { [Op.in]: idsArr } });
    }

    const orFilters: WhereOptions[] = [];

    if (orFilters.length) {
      and.push({ [Op.or]: orFilters });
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

    return this.divisionModel.count({
      where: whereClause,
      transaction,
    });
  }
}
