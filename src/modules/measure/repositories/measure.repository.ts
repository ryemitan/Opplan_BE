import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { HttpException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction } from 'sequelize';
import { Measure } from '@common/database/models/measure.model';
import { ManipulateMeasureDto } from '@modules/measure/dto/manipulate-measure.dto';
import { Sequelize } from 'sequelize-typescript';
import { TargetType } from '@common/database/models/target-type.model';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';
import { dottedObjectToNested } from '@common/helpers/dottedObjectToNested';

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

  async createMeasure(createMeasureDto: ManipulateMeasureDto) {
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
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async findAllAndSortByMeasureId(data: {
    page?: number;
    limit?: number;
  }): Promise<{ rows: Measure[]; count: number }> {
    const { page, limit } = data;
    const offset = (page - 1) * limit;

    const [countResult] = await this.sequelize.query(`SELECT 
    count("Measure"."id") AS "count" 
    FROM 
    "measure" AS "Measure" 
    LEFT OUTER JOIN "target_type" AS "targetType" ON "Measure"."targetTypeId" = "targetType"."id" 
    LEFT OUTER JOIN "measure_to_operation_plan" AS "measureToOperationPlan" ON "Measure"."id" = "measureToOperationPlan"."measureId";`);
    const [result] = await this.sequelize.query(`SELECT
    "Measure".*,
    "targetType"."id" AS "targetType.id",
    "targetType"."title" AS "targetType.title",
    "targetType"."dataType" AS "targetType.dataType",
    "targetType"."createdAt" AS "targetType.createdAt",
    "targetType"."updatedAt" AS "targetType.updatedAt",
    "measureToOperationPlan"."id" AS "measureToOperationPlan.id",
    "measureToOperationPlan"."measureId" AS "measureToOperationPlan.measureId",
    "measureToOperationPlan"."operationPlanId" AS "measureToOperationPlan.operationPlanId",
    "measureToOperationPlan"."createdAt" AS "measureToOperationPlan.createdAt",
    "measureToOperationPlan"."updatedAt" AS "measureToOperationPlan.updatedAt"
    FROM
    (
      SELECT
        "Measure"."id",
        "Measure"."targetTypeId",
        "Measure"."measureId",
        "Measure"."measureName",
        "Measure"."description",
        "Measure"."createdAt",
        "Measure"."updatedAt"
      FROM
        "measure" AS "Measure"
      LIMIT
        ${limit} OFFSET ${offset}
    ) AS "Measure"
    LEFT OUTER JOIN "target_type" AS "targetType" ON "Measure"."targetTypeId" = "targetType"."id"
    LEFT OUTER JOIN "measure_to_operation_plan" AS "measureToOperationPlan" ON "Measure"."id" = "measureToOperationPlan"."measureId"
    ORDER BY
    COALESCE(SUBSTRING("Measure"."measureId" FROM '^(\\d+)$')::INTEGER, 99999999999),
    SUBSTRING("Measure"."measureId" FROM '[a-zA-z_-]+'),
    COALESCE(SUBSTRING("Measure"."measureId" FROM '(\\d+)$')::INTEGER, 0),
    "measureId";`);

    const nested = dottedObjectToNested(result as object[]);
    const rows = nested.map((obj) => {
      if (obj['measureToOperationPlan'].id === null) {
        obj['measureToOperationPlan'] = null;
      }

      return obj as Measure;
    });

    return {
      rows,
      count: countResult[0]['count'],
    };
  }

  async findAndCountAllMeasures(data: {
    page?: number;
    limit?: number;
    transaction?: Transaction;
  }): Promise<{ rows: Measure[]; count: number }> {
    const { page, limit, transaction } = data;
    const offset = (page - 1) * limit;

    return this.measureModel.findAndCountAll({
      order: [['measureId', 'ASC']],
      limit,
      offset,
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
