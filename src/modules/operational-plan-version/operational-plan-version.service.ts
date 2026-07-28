import {
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
} from '@nestjs/common';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { User } from '@common/database/models/user.model';
import { PaginationDto } from '@common/validation/common.dto';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { UserService } from '@modules/user/user.service';

@Injectable()
export class OperationalPlanVersionService {
  constructor(
    private readonly operationalPlanVersionRepository: OperationalPlanVersionRepository,
    @Inject(forwardRef(() => OperationPlanService))
    private readonly operationPlanService: OperationPlanService,
    private readonly userService: UserService,
  ) {}

  async createNewVersion(document: OperationPlan, user: User) {
    const previousVersion =
      await this.operationalPlanVersionRepository.findPreviousVersionByDocumentId(
        document._id as unknown as string,
      );

    let version: string;

    if (!previousVersion) {
      version = 'version 1';
    } else {
      const previousVersionNumber = +previousVersion.version.split(' ')[1];
      version = `version ${previousVersionNumber + 1}`;
    }

    const {
      _id: documentId,
      entityType,
      entityId,
      year,
      title,
      status,
      sections,
      changedByUser,
      createdByUser,
      templateId,
      legacyOpPlan,
    } = document;

    await this.operationalPlanVersionRepository.create({
      entityType,
      entityId,
      year,
      title,
      status,
      sections,
      changedByUser,
      createdByUser,
      version,
      documentId,
      templateId,
      legacyOpPlan,
      versionCreatedBy: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });
  }

  async getPreviousVersionsList(documentId: string, data: PaginationDto) {
    return this.operationalPlanVersionRepository.findAllAndCount(
      documentId,
      data,
    );
  }

  async getPreviousVersionById(id: string, user: User) {
    const result = await this.operationalPlanVersionRepository.findOne(id);
    const { departmentIds, divisionIds } =
      await this.operationPlanService.getUserOPPermissions(
        user,
        EPermissionAction.VIEW_OP_PLAN,
      );

    if (
      result.entityType === EOperationPlanEntityType.DIVISION &&
      !divisionIds.includes(result.entityId)
    ) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.CAN_NOT_ACCESS_PREVIOUS_VERSION,
      );
    }

    if (
      result.entityType === EOperationPlanEntityType.DEPARTMENT &&
      !departmentIds.includes(result.entityId)
    ) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.CAN_NOT_ACCESS_PREVIOUS_VERSION,
      );
    }

    const operationPlanEntity = await this.operationPlanService.getOpPlanEntity(
      result.entityType,
      result.entityId,
    );

    const createdByUser = await this.userService.getUserNameById(
      result.createdByUser,
    );

    const changedByUser = result.changedByUser
      ? await this.userService.getUserNameById(result.changedByUser)
      : null;

    return {
      ...result,
      changedByUser,
      createdByUser,
      [String(result.entityType).toLowerCase()]: operationPlanEntity,
    };
  }

  async addPreviousVersionsToOpPlans(operationalPlans: OperationPlan[]) {
    const opIds = operationalPlans.map((operationalPlan) =>
      operationalPlan._id.toString(),
    );
    const versions =
      await this.operationalPlanVersionRepository.findVersionsByDocumentId(
        opIds,
      );

    return operationalPlans.map((operationalPlanVersion) => ({
      ...operationalPlanVersion,
      previousVersions: versions[operationalPlanVersion._id.toString()],
    }));
  }
}
