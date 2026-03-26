import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { TCreatedResponse } from '@common/types/common.types';
import { HttpException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction, literal } from 'sequelize';
import { Measure } from '@common/database/models/measure.model';
import { ManipulateMeasureDto } from '@modules/measure/dto/manipulate-measure.dto';
import { Sequelize } from 'sequelize-typescript';
import { TargetType } from '@common/database/models/target-type.model';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';

@Injectable()
export class MeasureRepository extends PostgresAbstractRepository<Measure> {
  constructor(
    @InjectModel(Measure)
    private readonly measureModel: typeof Measure,
    private readonly sequelize: Sequelize,
  ) {
    super(measureModel);
  }

  async findOne(
    id: string | number,
    transaction?: Transaction,
  ): Promise<Measure | null> {
    return this.measureModel.findByPk(id, {
      transaction,
      include: [
        {
          model: TargetType,
          as: 'targetType',
        },
        {
          model: MeasureToOperationPlan,
          as: 'measureToOperationPlan',
        },
      ],
    });
  }

  async createMeasure(
    createMeasureDto: ManipulateMeasureDto,
  ): Promise<TCreatedResponse> {
    const transaction = await this.sequelize.transaction();

    try {
      const newMeasure = await this.measureModel.create(
        {
          ...createMeasureDto,
          measureId: new Date().toISOString(),
        },
        {
          transaction,
        },
      );

      await this.measureModel.update(
        {
          measureId: `AFB-KPI-${newMeasure.id}`,
        },
        {
          where: {
            id: newMeasure.id,
          },
          transaction,
        },
      );
      await transaction.commit();

      return { id: newMeasure.id };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async findAndCountAllMeasures(data: {
    page?: number;
    limit?: number;
    transaction?: Transaction;
  }): Promise<{ rows: Measure[]; count: number }> {
    const { page, limit, transaction } = data;
    const offset = (page - 1) * limit;

    return this.measureModel.findAndCountAll({
      order: [
        [
          literal(
            `(regexp_matches("Measure"."measureId", '^([A-Z]+-[A-Z]+)'))[1]`,
          ),
          'ASC',
        ],
        [
          literal(
            `(regexp_matches("Measure"."measureId", '-(\\d+)$'))[1]::int`,
          ),
          'ASC',
        ],
      ],
      limit,
      offset,
      distinct: true,
      include: [
        {
          model: TargetType,
          as: 'targetType',
        },
        {
          model: MeasureToOperationPlan,
          as: 'measureToOperationPlan',
        },
      ],
      transaction,
    });
  }

  async findOneByName(measureName: string) {
    return this.measureModel.findOne({
      where: {
        measureName: {
          [Op.iLike]: measureName,
        },
      },
    });
  }

  async updateMeasure(
    id: number,
    manipulateMeasureDto: ManipulateMeasureDto,
    transaction?: Transaction,
  ) {
    await this.measureModel.update(manipulateMeasureDto, {
      where: {
        id,
      },
      transaction,
    });
  }

  async deleteById(id: number, transaction?: Transaction): Promise<number> {
    return this.measureModel.destroy({ where: { id }, transaction });
  }
}
