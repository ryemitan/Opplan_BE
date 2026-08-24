import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { IncludeOptions, Op, Transaction, WhereOptions } from 'sequelize';
import {
  ICountAllDepartmentsOptions,
  IDepartmentByShortName,
} from '@common/interfaces/department.interface';
import { DEPARTMENT_RELATIONS } from '@modules/department/constants/constants';
import { buildArchiveStatusFilter } from '@modules/department/utils/archive-status-filter.util';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { User } from '@common/database/models/user.model';
import { IFindAndCountAllDepartmentsOptions } from './interfaces/department.interface';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';

@Injectable()
export class DepartmentRepository extends PostgresAbstractRepository<Department> {
  constructor(
    @InjectModel(Department)
    private readonly departmentModel: typeof Department,
  ) {
    super(departmentModel);
  }

  async findDepartmentByShortNames(
    shortNamesArr: string[],
    transaction?: Transaction,
  ): Promise<IDepartmentByShortName[]> {
    return (await this.departmentModel.findAll({
      where: {
        shortName: {
          [Op.in]: shortNamesArr,
        },
      },
      attributes: ['id', 'shortName'],
      transaction,
    })) as IDepartmentByShortName[];
  }

  async findAllByDivisionIdsArr(divisionIds: number[], tx?: Transaction) {
    return this.departmentModel.findAll({
      where: {
        divisionId: {
          [Op.in]: divisionIds,
        },
        // AOP-4875: archived (converted-away) departments are no longer live
        // children of a division — keep them out of scope/permission resolution.
        isArchived: false,
      },
      attributes: ['id'],
      transaction: tx,
    });
  }

  async countByIds(ids: number[]): Promise<number> {
    return await this.departmentModel.count({
      where: { id: { [Op.in]: ids } },
    });
  }

  async updateHasAnOpPlanColumn(
    id: number,
    hasAnOpPlan = true,
    transaction?: Transaction,
  ) {
    await this.departmentModel.update(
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

  async getHasAnOpPlanColumn(id: number): Promise<{
    hasAnOpPlan: boolean;
    canHasAnOpPlan: boolean;
    divisionId: number;
  }> {
    return this.departmentModel.findOne({
      where: {
        id,
      },
      attributes: ['hasAnOpPlan', 'divisionId', 'canHasAnOpPlan'],
    });
  }

  async findAndCountAllDepartments(
    params: IFindAndCountAllDepartmentsOptions,
  ): Promise<{ rows: Department[]; count: number }> {
    const {
      page,
      limit,
      search,
      transaction,
      idsArr,
      divisionId,
      canGetAllDepartments,
      clusters,
      divisions,
      canHasAnOpPlan,
      objectiveRung,
      excludeRelations,
      archiveStatus,
    } = params;
    const offset = (page - 1) * limit;
    const and: WhereOptions[] = [];
    const orFilters: WhereOptions[] = [];

    const archiveFilter = buildArchiveStatusFilter(archiveStatus);
    if (archiveFilter) {
      and.push(archiveFilter);
    }

    if (search) {
      const additionalSearch = [];

      if (!excludeRelations) {
        additionalSearch.push(
          { '$division.shortName$': { [Op.iLike]: `%${search}%` } },
          { '$cluster.shortName$': { [Op.iLike]: `%${search}%` } },
          {
            '$roleAssignmentsSearch.userRoleSearch.userSearch.firstName$': {
              [Op.iLike]: `%${search}%`,
            },
          },
          {
            '$roleAssignmentsSearch.userRoleSearch.userSearch.lastName$': {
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

    // Which departments an objective at this rung may be assigned to. Keyed on
    // the rung, not the legacy tier ids 6/7: an admin-created tier matched
    // neither, so no filter was applied and the caller got every department
    // regardless of layer (AOP-7083).
    if (objectiveRung) {
      if (objectiveRung === EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT) {
        // Directly under a Cluster — standalone departments only.
        and.push({ divisionId: { [Op.is]: null } });
      } else if (objectiveRung === EObjectiveRung.REPORTING_DEPARTMENT) {
        // Reports to a Division — departments that have one.
        and.push({ divisionId: { [Op.ne]: null } });
      }
    }

    if (idsArr && idsArr.length && !canGetAllDepartments) {
      and.push({ id: { [Op.in]: idsArr } });
    }
    if (divisionId) {
      and.push({ divisionId, canHasAnOpPlan: false });
    }
    if (clusters?.length) {
      orFilters.push({ clusterId: { [Op.in]: clusters } });
    }
    if (divisions?.length) {
      orFilters.push({ divisionId: { [Op.in]: divisions } });
    }
    if (typeof canHasAnOpPlan === 'boolean') {
      orFilters.push({ canHasAnOpPlan });
    }
    if (orFilters.length) {
      and.push({ [Op.or]: orFilters });
    }

    const whereClause: WhereOptions = and.length ? { [Op.and]: and } : {};

    const roleAssignmentRelation = search
      ? this.buildRoleAssignmentIncludeForSearch(search)
      : null;

    const include: object[] = [
      ...DEPARTMENT_RELATIONS,
      roleAssignmentRelation,
    ].filter(Boolean);

    const departments = await this.departmentModel.findAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
      ...(search ? { subQuery: false } : {}),
      transaction,
      include: excludeRelations ? [] : include,
    });

    // @TDOD: Move pagination logic to sequelize if possible
    const depMap = new Map<number, Department>();
    for (const department of departments) {
      if (!depMap.has(department.id)) depMap.set(department.id, department);
    }
    const uniqueDepartments = Array.from(depMap.values());
    const pagedDepartments = uniqueDepartments.slice(offset, offset + limit);

    return {
      rows: pagedDepartments,
      count: uniqueDepartments.length,
    };
  }

  async countAllDepartments(
    params: ICountAllDepartmentsOptions,
  ): Promise<number> {
    const {
      search,
      transaction,
      idsArr,
      objectiveRung,
      canGetAllDepartments,
      archiveStatus,
    } = params;
    const and: WhereOptions[] = [];
    const orFilters: WhereOptions[] = [];

    // AOP-6910: honour the same 3-way filter as the rows query. This previously
    // hardcoded `isArchived: false`, so the count disagreed with the rows
    // whenever archived departments were listed.
    const archiveFilter = buildArchiveStatusFilter(archiveStatus);
    if (archiveFilter) {
      and.push(archiveFilter);
    }

    if (search) {
      and.push({
        [Op.or]: [
          { shortName: { [Op.iLike]: `%${search}%` } },
          { fullName: { [Op.iLike]: `%${search}%` } },
        ],
      });
    }

    // See the rung note in `findAndCountAllDepartments`.
    if (objectiveRung) {
      if (objectiveRung === EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT) {
        and.push({ divisionId: { [Op.is]: null } });
      } else if (objectiveRung === EObjectiveRung.REPORTING_DEPARTMENT) {
        and.push({ divisionId: { [Op.ne]: null } });
      }
    }

    if (idsArr && idsArr.length && !canGetAllDepartments) {
      and.push({ id: { [Op.in]: idsArr } });
    }

    if (orFilters.length) {
      and.push({ [Op.or]: orFilters });
    }

    const whereClause: WhereOptions = and.length ? { [Op.and]: and } : {};

    return this.departmentModel.count({
      where: whereClause,
      ...(search ? { subQuery: false } : {}),
      transaction,
    });
  }

  private buildRoleAssignmentIncludeForSearch(
    search?: string,
  ): IncludeOptions | null {
    if (!search) return null;

    return {
      model: RoleAssignment,
      as: 'roleAssignmentsSearch',
      required: false,
      attributes: [],
      where: { entityType: EUserAssignment.DEPARTMENT },
      include: [
        {
          model: UserRole,
          as: 'userRoleSearch',
          required: false,
          attributes: [],
          where: {
            role: {
              [Op.in]: [
                ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
                ERole.PERSONAL_ASSISTANT,
              ],
            },
          },
          include: [
            {
              model: User,
              as: 'userSearch',
              required: false,
              attributes: [],
              where: { isActive: true },
            },
          ],
        },
      ],
    };
  }

  async getAllIds(divisionId?: number, tx?: Transaction): Promise<number[]> {
    return (
      await this.departmentModel.findAll({
        attributes: ['id'],
        where: {
          divisionId,
        },
        transaction: tx,
      })
    ).map((department) => department.id);
  }

  async findAllDivisionIdsForDepartments(
    departmentIds: number[],
    tx?: Transaction,
  ): Promise<number[]> {
    const result = await this.departmentModel.findAll({
      attributes: ['divisionId'],
      where: {
        id: {
          [Op.in]: departmentIds,
        },
      },
      transaction: tx,
    });
    return result.map((item) => item.divisionId);
  }

  /**
   * Archived departments that carry a conversion link to a successor division
   * (AOP-4875 §2.6). Deliberately archived-inclusive — bypasses the default
   * list filter so the OP permission expansion can follow the link.
   */
  async findArchivedConversionLinks(
    transaction?: Transaction,
  ): Promise<Array<{ id: number; convertedToDivisionId: number }>> {
    return (await this.departmentModel.findAll({
      where: {
        isArchived: true,
        convertedToDivisionId: { [Op.ne]: null },
      },
      attributes: ['id', 'convertedToDivisionId'],
      transaction,
    })) as unknown as Array<{ id: number; convertedToDivisionId: number }>;
  }

  /** Cheap archived-flag read for the OP view-only guard (AOP-4875). */
  async isArchivedById(id: number): Promise<boolean> {
    const row = await this.departmentModel.findByPk(id, {
      attributes: ['isArchived'],
    });
    return Boolean(row?.isArchived);
  }

  /**
   * AOP-7082 AC 10.d — was this department created by downgrading a Division?
   *
   * Answered by a **reverse** lookup: the predecessor is the division whose
   * `convertedToDepartmentId` points here. Reading `department.convertedToDivisionId`
   * instead would always be NULL for a downgrade successor — that column belongs
   * to the promotion direction — which would silently disable this whole
   * restriction. `required: true` makes the join an INNER JOIN, so no row ⇒ not
   * converted. Indexed by `division_converted_to_department_id`.
   */
  async isConvertedFromDivisionById(id: number): Promise<boolean> {
    const row = await this.departmentModel.findByPk(id, {
      attributes: ['id'],
      include: [
        {
          model: Division,
          as: 'convertedFromDivision',
          required: true,
          attributes: ['id'],
        },
      ],
    });
    return row !== null;
  }

  async findStandAloneDepartmentsByIds(ids: number[]): Promise<Department[]> {
    return await this.departmentModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
        divisionId: {
          [Op.is]: null,
        },
      },
      attributes: ['id'],
    });
  }
}
