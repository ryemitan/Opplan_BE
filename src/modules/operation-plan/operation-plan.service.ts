import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/operation-plan.repository';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

@Injectable()
export class OperationPlanService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
  ) {}

  async getOpPlanEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<Department | Division> {
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        return this.departmentService.findById(entityId, true);
      case EOperationPlanEntityType.Division:
        return this.divisionService.findById(entityId, true);
      default:
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WRONG_OPERATION_PLAN_ENTITY_TYPE,
        );
    }
  }

  async create(data: CreateOperationPlanDto, imageUrl: string) {
    const { entityType, entityId } = data;
    await this.getOpPlanEntity(entityType, entityId);

    return this.operationPlanRepository.create({ ...data, image: imageUrl });
  }

  async findOne(id: string) {
    const operationPlan = await this.operationPlanRepository.findOne(id);

    if (!operationPlan) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    const operationPlanEntity = await this.getOpPlanEntity(
      operationPlan.entityType,
      operationPlan.entityId,
    );

    return {
      ...operationPlan,
      [operationPlan.entityType]: operationPlanEntity,
    };
  }
}
