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
import { MeasureToOperationPlansRepository } from '@modules/measure/repositories/measure-to-operation-plan-repository';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';

@Injectable()
export class MeasureService {
  constructor(
    private readonly measureRepository: MeasureRepository,
    private readonly measureToOperationPlansRepository: MeasureToOperationPlansRepository,
    private readonly targetTypeService: TargetTypeService,
    private readonly operationPlanService: OperationPlanService,
  ) {}

  async findByName(measureName: string, throwError = false): Promise<Measure> {
    const measure = await this.measureRepository.findOneByName(measureName);

    if (measure && throwError) {
      throw new BadRequestException(MEASURE_ERROR_VOCABULARY.DUPLICATE_MEASURE);
    }

    return measure;
  }

  async create(createMeasureDto: ManipulateMeasureDto): Promise<void> {
    const { targetTypeId, measureName } = createMeasureDto;

    await this.targetTypeService.findById(targetTypeId);
    await this.findByName(measureName, true);

    await this.measureRepository.createMeasure(createMeasureDto);
  }

  async findAll(
    paginationDto: PaginationDto,
  ): Promise<{ rows: Measure[]; count: number }> {
    return this.measureRepository.findAndCountAllMeasures(paginationDto);
  }

  async findById(
    id: number,
    throwError = true,
    transaction?: Transaction,
  ): Promise<Measure> {
    const measure = await this.measureRepository.findOne(id, transaction);

    if (!measure && throwError) {
      throw new NotFoundException(MEASURE_ERROR_VOCABULARY.NOT_FOUND);
    }

    return measure;
  }

  async updateById(
    id: number,
    manipulateMeasureDto: ManipulateMeasureDto,
  ): Promise<void> {
    const measureFromDb = await this.findById(id, true);
    const { measureName, targetTypeId } = manipulateMeasureDto;

    if (measureName !== measureFromDb.measureName) {
      await this.findByName(measureName, true);
      const measureUsedInOP =
        await this.measureToOperationPlansRepository.findOneById(id);

      if (measureUsedInOP) {
        delete manipulateMeasureDto.measureName;
      }
    }

    await this.targetTypeService.findById(targetTypeId);

    await this.measureRepository.updateMeasure(id, manipulateMeasureDto);
  }

  async deleteById(id: number): Promise<number> {
    await this.findById(id, true);
    const measureUsedInOPs =
      await this.measureToOperationPlansRepository.findAllById(id);

    if (measureUsedInOPs.length) {
      const opIds = measureUsedInOPs.map((op) => op.operationPlanId);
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
