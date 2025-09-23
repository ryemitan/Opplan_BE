import { Injectable } from '@nestjs/common';
import { Unit } from '@common/database/models/unit.model';
import { InjectModel } from '@nestjs/sequelize';
import {
  IDbUnit,
  IFindManyDbUnitsOptions,
} from '@modules/unit/interfaces/db-unit.interface';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { User } from '@common/database/models/user.model';
import { ICreateDbUnitInput } from '@modules/unit/interfaces/create-db-unit-input.interface';
import { IUpdateDbUnitInput } from '@modules/unit/interfaces/update-db-unit-input.interface';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { Attributes, Op, Transaction, WhereOptions } from 'sequelize';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

@Injectable()
export class UnitRepository {
  constructor(
    @InjectModel(Unit)
    private unitModel: typeof Unit,
    @InjectModel(Department)
    private departmentModel: typeof Department,
  ) {}

  async create(dto: ICreateDbUnitInput): Promise<void> {
    await this.unitModel.create(dto);
  }

  async update(
    id: number,
    dto: IUpdateDbUnitInput,
    transaction: Transaction,
  ): Promise<void> {
    await this.unitModel.update(dto, { where: { id }, transaction });
  }

  async findMany(
    opts: IFindManyDbUnitsOptions,
  ): Promise<IPaginationOutput<IDbUnit>> {
    const { search, pagination, departments, divisions } = opts;
    const { page, limit } = pagination;
    const and: WhereOptions[] = [];
    const orFilters: WhereOptions[] = [];

    if (search) {
      const pattern = `%${search}%`;
      const searchCols = [
        'fullName',
        'shortName',
        '$headOfUnit.firstName$',
        '$headOfUnit.lastName$',
        '$department.shortName$',
        '$division.shortName$',
      ];
      and.push({
        [Op.or]: searchCols.map((col) => ({
          [col]: { [Op.iLike]: pattern },
        })),
      });
    }

    if (departments?.length) {
      orFilters.push({
        '$department.id$': {
          [Op.in]: departments,
        },
      });
    }
    if (divisions?.length) {
      orFilters.push({
        '$division.id$': {
          [Op.in]: divisions,
        },
      });
    }
    if (orFilters.length) {
      and.push({ [Op.or]: orFilters });
    }

    const whereClause: WhereOptions = and.length ? { [Op.and]: and } : {};

    return (await this.unitModel.findAndCountAll({
      where: whereClause,
      attributes: [
        'id',
        'shortName',
        'fullName',
        'createdAt',
        'updatedAt',
      ] satisfies (keyof Unit)[],
      include: [
        {
          model: Division,
          as: 'division',
          required: false,
          attributes: [
            'id',
            'shortName',
            'fullName',
          ] satisfies (keyof Division)[],
        },
        {
          model: Department,
          as: 'department',
          required: false,
          attributes: [
            'id',
            'shortName',
            'fullName',
          ] satisfies (keyof Department)[],
        },
        {
          model: User,
          as: 'headOfUnit',
          required: false,
          attributes: ['id', 'firstName', 'lastName'] satisfies (keyof User)[],
        },
      ],
      offset: (page - 1) * limit,
      limit,
      order: [['createdAt', 'DESC']],
    })) as IPaginationOutput<IDbUnit>;
  }

  async findOne(id: number): Promise<IDbUnit | null> {
    return (await this.unitModel.findOne({
      attributes: [
        'id',
        'shortName',
        'fullName',
        'createdAt',
        'updatedAt',
      ] satisfies (keyof Unit)[],
      include: [
        {
          model: Division,
          as: 'division',
          required: false,
          attributes: [
            'id',
            'shortName',
            'fullName',
          ] satisfies (keyof Division)[],
        },
        {
          model: Department,
          as: 'department',
          required: false,
          attributes: [
            'id',
            'shortName',
            'fullName',
          ] satisfies (keyof Department)[],
        },
        {
          model: User,
          as: 'headOfUnit',
          required: false,
          attributes: ['id', 'firstName', 'lastName'] satisfies (keyof User)[],
        },
      ],
      where: { id },
    })) as IDbUnit | null;
  }

  async findOneWithConditions(
    transaction?: Transaction,
    where?: WhereOptions<Attributes<Unit>>,
    include?: object[],
  ): Promise<Unit> {
    return this.unitModel.findOne({ where, transaction, include });
  }

  async delete(id: number, transaction: Transaction): Promise<void> {
    await this.unitModel.destroy({ where: { id }, transaction });
  }

  async findAllByRelatedEntity(requestData: {
    entityId: number;
    page: number;
    limit: number;
    entityType: EOperationPlanEntityType;
    search: string;
  }): Promise<{
    count: number;
    rows: IDbUnit[];
  }> {
    const { entityType, entityId, page, limit, search } = requestData;
    const offset = (page - 1) * limit;

    const where: {
      divisionId?: number;
      departmentId?: number;
      shortName?: string;
      fullName?: string;
    } = {};

    if (search) {
      where[Op.or] = [
        { shortName: { [Op.iLike]: `%${search}%` } },
        { fullName: { [Op.iLike]: `%${search}%` } },
      ];
    }

    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        where.departmentId = entityId;
        break;
      case EOperationPlanEntityType.DIVISION:
        const childrenDepartmentsIds = (
          await this.departmentModel.findAll({
            where: {
              divisionId: entityId,
            },
          })
        ).map((department) => department.id);
        where[Op.or] = {
          divisionId: entityId,
          departmentId: {
            [Op.in]: childrenDepartmentsIds,
          },
        };
        break;
      default:
        break;
    }

    return (await this.unitModel.findAndCountAll({
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
      attributes: [
        'id',
        'shortName',
        'fullName',
        'createdAt',
        'updatedAt',
      ] satisfies (keyof Unit)[],
      include: [
        {
          model: Division,
          as: 'division',
          required: false,
          attributes: [
            'id',
            'shortName',
            'fullName',
          ] satisfies (keyof Division)[],
        },
        {
          model: Department,
          as: 'department',
          required: false,
          attributes: [
            'id',
            'shortName',
            'fullName',
          ] satisfies (keyof Department)[],
        },
        {
          model: User,
          as: 'headOfUnit',
          required: false,
          attributes: ['id', 'firstName', 'lastName'] satisfies (keyof User)[],
        },
      ],
    })) as {
      count: number;
      rows: IDbUnit[];
    };
  }
}
