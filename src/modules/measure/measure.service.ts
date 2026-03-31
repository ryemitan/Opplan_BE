import { Transaction } from 'sequelize';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaginationDto } from '@common/validation/common.dto';
import { MeasureRepository } from '@modules/measure/repositories/measure.repository';
import { MEASURE_ERROR_VOCABULARY } from '@common/error-vocabularies/measure.error.vocabulary';
import { Measure } from '@common/database/models/measure.model';
import { ManipulateMeasureDto } from '@modules/measure/dto/manipulate-measure.dto';
import { TargetTypeService } from '@modules/target-type/target-type.service';
import { OperationPlanToMeasureService } from '@modules/operation-plan-to-measure/operation-plan-to-measure.service';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import {
  TMeasureWithHasOPFlag,
  TMeasureWithOPTitles,
} from '@common/types/measure.types';
import { TCreatedResponse } from '@common/types/common.types';
import { OperationPlanComponentService } from '@modules/operation-plan-components/operation-plan-component.service';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';

@Injectable()
export class MeasureService {
  constructor(
    private readonly measureRepository: MeasureRepository,
    private readonly targetTypeService: TargetTypeService,
    private readonly operationPlanToMeasureService: OperationPlanToMeasureService,
    private readonly operationPlanService: OperationPlanService,
    private readonly operationPlanComponentService: OperationPlanComponentService,
  ) {}

  async findByName(measureName: string, throwError = false): Promise<Measure> {
    const measure = await this.measureRepository.findOneByName(measureName);

    if (measure && throwError) {
      throw new BadRequestException(MEASURE_ERROR_VOCABULARY.DUPLICATE_MEASURE);
    }

    return measure;
  }

  async create(
    createMeasureDto: ManipulateMeasureDto,
  ): Promise<TCreatedResponse> {
    const { targetTypeId, measureName } = createMeasureDto;

    await this.targetTypeService.findById(targetTypeId);
    await this.findByName(measureName, true);

    return this.measureRepository.createMeasure(createMeasureDto);
  }

  async findAll(
    paginationDto: PaginationDto,
  ): Promise<{ rows: TMeasureWithHasOPFlag[]; count: number }> {
    const { rows, count } =
      await this.measureRepository.findAndCountAllMeasures(paginationDto);

    return {
      rows: rows.map((measure) => {
        const { measureToOperationPlan, ...measureRest } = measure.toJSON();
        return {
          ...measureRest,
          hasOpPlan: !!measureToOperationPlan?.length,
        };
      }),
      count,
    };
  }

  async findById(
    id: number,
    throwError = true,
    transaction?: Transaction,
  ): Promise<TMeasureWithOPTitles> {
    const measure = await this.measureRepository.findOne(id, transaction);

    if (!measure && throwError) {
      throw new NotFoundException(MEASURE_ERROR_VOCABULARY.NOT_FOUND);
    }
    const { measureToOperationPlan, ...measureRest } = measure.toJSON();

    const opTitles: string[] = [];
    if (measureToOperationPlan && measureToOperationPlan.length) {
      opTitles.push(
        ...(await this.operationPlanComponentService.getOPTitlesByIds(
          measureToOperationPlan.map(
            (measureWithOP: MeasureToOperationPlan) =>
              measureWithOP.operationPlanId,
          ),
        )),
      );
    }

    return {
      ...measureRest,
      hasOpPlan: !!measureToOperationPlan?.length,
      opTitles,
    };
  }

  async updateById(
    id: number,
    manipulateMeasureDto: ManipulateMeasureDto,
  ): Promise<void> {
    const measureFromDb = await this.findById(id, true);
    const { measureName, targetTypeId } = manipulateMeasureDto;
    const measureToOPArr =
      await this.operationPlanToMeasureService.getAllById(id);

    if (measureToOPArr.length) {
      const opIds = measureToOPArr.map((op) => op.operationPlanId);
      const opNames =
        await this.operationPlanService.findAllOPTitlesByIds(opIds);

      if (measureName !== measureFromDb.measureName) {
        throw new BadRequestException({
          error_code:
            MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.error_code,
          message: `${MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.message} ${opNames.map((op) => op.title).join(', ')}`,
        });
      }

      if (targetTypeId !== measureFromDb.targetTypeId) {
        throw new BadRequestException({
          error_code:
            MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.error_code,
          message: `${MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.message} ${opNames.map((op) => op.title).join(', ')}`,
        });
      }
    }

    if (measureName !== measureFromDb.measureName) {
      await this.findByName(measureName, true);
    }

    await this.targetTypeService.findById(targetTypeId);

    await this.measureRepository.updateMeasure(id, manipulateMeasureDto);
  }

  async deleteById(id: number): Promise<number> {
    await this.findById(id, true);
    const measureToOPArr =
      await this.operationPlanToMeasureService.getAllById(id);

    if (measureToOPArr.length) {
      const opIds = measureToOPArr.map((op) => op.operationPlanId);
      const opNames =
        await this.operationPlanService.findAllOPTitlesByIds(opIds);

      throw new BadRequestException({
        error_code: MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.error_code,
        message: `${MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.message} ${opNames.map((op) => op.title).join(', ')}`,
      });
    }

    return this.measureRepository.deleteById(id);
  }
}
