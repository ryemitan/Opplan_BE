import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/operation-plan.repository';
import { ManipulateOperationPlanDto } from '@modules/operation-plan/dto/manipulate-operation-plan.dto';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { PaginationDto } from '@common/validation/common.dto';
import { TDepartmentResponse } from '@common/types/department.types';
import { TDivisionResponse } from '@common/types/division.types';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { removeDuplicatesFromObjectArrays } from '@common/helpers/object.helper';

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
  ): Promise<TDepartmentResponse | TDivisionResponse> {
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        return this.departmentService.findById(entityId, true);
      case EOperationPlanEntityType.DIVISION:
        return this.divisionService.findById(entityId, true);
      default:
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WRONG_OPERATION_PLAN_ENTITY_TYPE,
        );
    }
  }

  async create(data: ManipulateOperationPlanDto) {
    const { entityType, entityId } = data;
    await this.getOpPlanEntity(entityType, entityId);

    return this.operationPlanRepository.create(data);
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
      [String(operationPlan.entityType).toLowerCase()]: operationPlanEntity,
    };
  }

  async findAll(paginationDto: PaginationDto) {
    const { limit, page } = paginationDto;
    const operationPlan = await this.operationPlanRepository.findAndCountAll(
      null,
      {
        page,
        limit,
        sort: { createdAt: -1 },
      },
    );

    if (!operationPlan.count) {
      return operationPlan;
    }

    const opPlanWithRelations = [];

    for (const opPlan of operationPlan.rows) {
      const operationPlanEntity = await this.getOpPlanEntity(
        opPlan.entityType,
        opPlan.entityId,
      );

      opPlanWithRelations.push({
        ...opPlan,
        id: opPlan._id,
        [String(opPlan.entityType).toLowerCase()]: operationPlanEntity,
      });
    }

    return {
      rows: opPlanWithRelations,
      count: operationPlan.count,
    };
  }

  async updateOpPlan(id: string, data: ManipulateOperationPlanDto) {
    const { entityType, entityId } = data;
    await this.getOpPlanEntity(entityType, entityId);

    await this.findOne(id);

    const operationPlanFields = data as unknown as OperationPlan;
    return this.operationPlanRepository.update(id, operationPlanFields);
  }

  async getOpPermissions(sessionUser: User) {
    const opPlanPermissions: {
      [key in EOperationPlanEntityType]: {
        [key in EPermissionAction]?: number[];
      };
    } = {
      [EOperationPlanEntityType.DEPARTMENT]: {
        [EPermissionAction.CREATE]: [],
      },
      [EOperationPlanEntityType.DIVISION]: {
        [EPermissionAction.CREATE]: [],
      },
    };

    if (!sessionUser.roles.length) {
      return opPlanPermissions;
    }

    sessionUser.roles.forEach((userRole) => {
      const { role, roleAssignments } = userRole;
      switch (role) {
        case ERole.STANDARD_USER:
        case ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT:
        case ERole.DEPARTMENT_ADMINISTRATOR:
        case ERole.MANAGING_DIRECTOR:
        case ERole.DIVISION_ADMINISTRATOR:
        case ERole.PLATFORM_ADMINISTRATOR:
          if (roleAssignments.length) {
            roleAssignments.forEach((roleAssignment) => {
              const { entityType, entityId } = roleAssignment;
              switch (entityType) {
                case EUserAssignment.DEPARTMENT:
                  opPlanPermissions[EOperationPlanEntityType.DEPARTMENT][
                    EPermissionAction.CREATE
                  ].push(entityId);
                  break;

                case EUserAssignment.DIVISION:
                  opPlanPermissions[EOperationPlanEntityType.DIVISION][
                    EPermissionAction.CREATE
                  ].push(entityId);
                  break;
                default:
                  break;
              }
            });
          }
          break;
        case ERole.EXECUTIVE:
          break;
        default:
          break;
      }
    });

    return removeDuplicatesFromObjectArrays(opPlanPermissions);
  }
}
