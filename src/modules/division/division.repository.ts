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
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { CLUSTER_RELATIONS } from '@modules/cluster/constants/constants';
import { Cluster } from '@common/database/models/cluster.model';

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
      transaction,
      search,
      idsArr,
      clusterId,
      canGetAllDivisions,
    } = data;

    const offset = (page - 1) * limit;
    const whereClause: any = {};
    let matchedDivisionIds: number[] | undefined;

    if (search) {
      const nameMatchedIdsRaw = await this.divisionModel.findAll({
        attributes: ['id'],
        include: [
          {
            model: Cluster,
            as: 'cluster',
            required: true,
            where: {
              [Op.or]: [
                { shortName: { [Op.iLike]: `%${search}%` } },
                { fullName: { [Op.iLike]: `%${search}%` } },
              ],
            },
          },
        ],
      });

      const divisionNameMatchedIdsRaw = await this.divisionModel.findAll({
        attributes: ['id'],
        where: {
          [Op.or]: [
            { shortName: { [Op.iLike]: `%${search}%` } },
            { fullName: { [Op.iLike]: `%${search}%` } },
          ],
        },
      });

      const nameMatchedIds = [
        ...divisionNameMatchedIdsRaw.map((r) => r.id),
        ...nameMatchedIdsRaw.map((r) => r.id),
      ];

      const userMatchedIdsRaw = await this.divisionModel.findAll({
        attributes: ['id'],
        include: [
          {
            model: RoleAssignment,
            as: 'roleAssignments',
            required: true,
            where: { entityType: EUserAssignment.DIVISION },
            include: [
              {
                model: UserRole,
                as: 'userRole',
                required: true,
                where: {
                  role: {
                    [Op.in]: [
                      ERole.MANAGING_DIRECTOR,
                      ERole.PERSONAL_ASSISTANT,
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
      });

      const userMatchedIds = userMatchedIdsRaw.map((r) => r.id);

      matchedDivisionIds = [...new Set([...nameMatchedIds, ...userMatchedIds])];

      if (!matchedDivisionIds.length) {
        return { rows: [], count: 0 };
      }

      whereClause.id = { [Op.in]: matchedDivisionIds };
    } else if (idsArr && idsArr.length && !canGetAllDivisions) {
      whereClause.id = { [Op.in]: idsArr };
    }

    if (clusterId) {
      whereClause.clusterId = clusterId;
    }

    const include: object[] = [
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
    ];

    return this.divisionModel.findAndCountAll({
      where: whereClause,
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
