import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Division } from '@common/database/models/division.model';
import { Op, QueryTypes, Transaction } from 'sequelize';
import {
  IDivisionByShortName,
  IGetDivisionOPPlanColumnResponse,
} from '@common/interfaces/division.interface';
import { Department } from '@common/database/models/department.model';
import { Sequelize } from 'sequelize-typescript';
import { DIVISION_RELATIONS } from '@modules/division/constants/constants';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { buildRoleAssignmentIncludeForSearch } from '@common/helpers/search-role-per-entity';
import { ERole } from '@modules/user-role/enums/role.enum';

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
          attributes: ['id'],
        },
      ],
    })) as IGetDivisionOPPlanColumnResponse;
  }

  async findAllDepartmentIdsForDivisions(
    divisionIds: number[],
  ): Promise<number[]> {
    const result: { departmentId: number }[] = await this.sequelize.query(
      `select d.id as "departmentId" from division right join department d on division.id = d."divisionId" where division.id in (${divisionIds.join(', ')})`,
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
  }): Promise<{ rows: Division[]; count: number }> {
    const {
      page = 1,
      limit = 10,
      search,
      transaction,
      idsArr,
      clusterId,
      canGetAllDivisions,
    } = data;
    const offset = (page - 1) * limit;

    const where: any = {};

    if (search) {
      where[Op.or] = [
        { shortName: { [Op.iLike]: `%${search}%` } },
        { fullName: { [Op.iLike]: `%${search}%` } },
        { '$cluster.shortName$': { [Op.iLike]: `%${search}%` } },
        { '$cluster.fullName$': { [Op.iLike]: `%${search}%` } },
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
      ];
    }

    if (idsArr?.length && !canGetAllDivisions) {
      where.id = { [Op.in]: idsArr };
    }

    if (clusterId) {
      where.clusterId = clusterId;
    }

    const roleAssignmentRelation = search
      ? buildRoleAssignmentIncludeForSearch(search, EUserAssignment.DIVISION, [
          ERole.MANAGING_DIRECTOR,
          ERole.PERSONAL_ASSISTANT,
        ])
      : null;

    const include = [...DIVISION_RELATIONS, roleAssignmentRelation].filter(
      Boolean,
    );

    return await this.divisionModel.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      distinct: true,
      ...(search ? { subQuery: false } : {}),
      limit,
      offset,
      transaction,
      include,
    });
  }

  async getAllIds(): Promise<number[]> {
    return (await this.divisionModel.findAll({ attributes: ['id'] })).map(
      (division) => division.id,
    );
  }
}
