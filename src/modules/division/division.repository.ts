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
import { Objective } from '@common/database/models/objective.model';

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
    search?: string;
    transaction?: Transaction;
    idsArr?: number[];
    tierId?: number;
  }): Promise<{ rows: Division[]; count: number }> {
    const { page, limit, search, idsArr, tierId, transaction } = data;
    const offset = (page - 1) * limit;

    const where: {
      shortName?: string;
      fullName?: string;
      id?: object;
      tierId?: number;
    } = {};

    if (search) {
      where[Op.or] = [
        { shortName: { [Op.iLike]: `%${search}%` } },
        { fullName: { [Op.iLike]: `%${search}%` } },
      ];
    }

    if (idsArr && idsArr.length) {
      where.id = {
        [Op.in]: idsArr,
      };
    }

    const include: object[] = [...DIVISION_RELATIONS];

    if (tierId) {
      include.push({
        model: Objective,
        as: 'objectives',
        required: true,
        where: {
          tierId,
        },
      });
    }

    return this.divisionModel.findAndCountAll({
      where: where ? where : {},
      order: [['createdAt', 'DESC']],
      distinct: true,
      limit,
      offset,
      transaction,
      include,
    });
  }
}
