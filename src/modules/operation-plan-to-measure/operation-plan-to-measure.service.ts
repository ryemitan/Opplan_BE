import { Injectable } from '@nestjs/common';
import { MeasureToOperationPlansRepository } from '@modules/operation-plan-to-measure/operation-plan-to-measure.repository';
import { Transaction } from 'sequelize/types';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';
import { Op } from 'sequelize';
import { InjectModel } from '@nestjs/sequelize';
import { Measure } from '@common/database/models/measure.model';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Injectable()
export class OperationPlanToMeasureService {
  constructor(
    private readonly measureToOperationPlansRepository: MeasureToOperationPlansRepository,
    @InjectModel(Measure) private readonly measureModel: typeof Measure,
    private logger: AppLogger,
  ) {}

  async getAllById(id: number): Promise<MeasureToOperationPlan[]> {
    return this.measureToOperationPlansRepository.findAllById(id);
  }

  async findAllByIds(ids: number[], transaction?: Transaction) {
    return this.measureModel.findAll({
      where: {
        id: {
          [Op.in]: Array.from(new Set(ids)),
        },
      },
      attributes: ['id', 'measureName'],
      transaction,
    });
  }

  async getById(measureId: number, transaction?: Transaction) {
    return this.measureToOperationPlansRepository.findOneById(
      measureId,
      transaction,
    );
  }

  async unassignMeasureFromOP(
    operationPlanId: string,
    measureIdsArr?: number[],
    transaction?: Transaction,
  ) {
    return this.measureToOperationPlansRepository.unassignMeasureFromOP(
      operationPlanId,
      measureIdsArr,
      transaction,
    );
  }

  async assignMeasureToOP(
    measureIdsArr: number[],
    operationPlanId: string,
    transaction?: Transaction,
  ) {
    const data = measureIdsArr.map((measureId) => {
      return {
        measureId,
        operationPlanId,
      };
    });

    const measuresInDb = await this.findAllByIds(measureIdsArr);
    if (measuresInDb.length === measureIdsArr.length) {
      await this.measureToOperationPlansRepository.bulkCreate(
        data,
        transaction,
      );
    } else {
      this.logger.error('Failed to assign measure', {
        measureIdsArr,
        operationPlanId,
      });
    }
  }
}
