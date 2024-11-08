import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { ManipulateOperationPlanDto } from '@modules/operation-plan/dto/manipulate-operation-plan.dto';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import {
  EOperationPlanEntityType,
  EOperationPlanSubsectionEntityType,
  ESectionContentType,
} from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { TDepartmentResponse } from '@common/types/department.types';
import { TDivisionResponse } from '@common/types/division.types';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { UserService } from '@modules/user/user.service';
import { GetOperationPlanListDto } from '@modules/operation-plan/dto/get-operation-plan-list.dto';
import { FileService } from '@modules/file/file.service';
import { OperationPlanImageRepository } from '@modules/operation-plan/repositories/operation-plan-image.repository';
import { OperationPlanImage } from '@common/database/schemas/operation-plan-image.schema';
import { Table } from '@common/database/schemas/table.schema';
import {
  createDescriptionObject,
  createIncludedChildrenStyles,
  createSubsectionObject,
} from '@common/helpers/op.helper';
import { IOPEntityIds } from '@common/interfaces/operation-plan.interface';
import { UserRole } from '@common/database/models/user-role.model';
import { Cron } from '@nestjs/schedule';
import { cloneDeep } from 'lodash';
import { EDepartmentType } from '@common/enums/department';
import { GetObjectivesByOpDto } from '@modules/operation-plan/dto/get-objectives-by-op.dto';
import { ObjectiveService } from '@modules/objective/objective.service';
import { ObjectiveEntity } from '@modules/objective/entities/objective.entity';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import {
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { GetActivitiesByOpDto } from '@modules/operation-plan/dto/get-activities-by-op.dto';
import { ActivityService } from '@modules/activity/activity.service';
import { ActivityEntity } from '@modules/activity/entities/activity.entity';
import {
  EActivityType,
  EResponsibleEntityType,
} from '@common/enums/activity-type.enum';
import { GetAllDepartmentsDto } from '@modules/department/dto/department.dto';
import { GetOpUnitsDto } from '@modules/operation-plan/dto/get-op-units.dto';
import { UnitService } from '@modules/unit/unit.service';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { Unit } from '@common/database/models/unit.model';
import { Sequelize } from 'sequelize-typescript';
import { InjectModel } from '@nestjs/sequelize';
import { Measure } from '@common/database/models/measure.model';
import { TargetType } from '@common/database/models/target-type.model';
import { OperationPlanToMeasureService } from '@modules/operation-plan-to-measure/operation-plan-to-measure.service';
import { IUserRoleAssignment } from '@common/interfaces/role-assingment.interface';
import { Op, Transaction } from 'sequelize';
import { GetAvailableMeasureDto } from '@modules/operation-plan/dto/get-available-measure.dto';
import { DashboardDataRepository } from '@modules/operation-plan/repositories/dashboard-data.repository';
import { OperationalPlanVersionService } from '@modules/operational-plan-version/operational-plan-version.service';
import { PdfService } from '@modules/pdf/pdf.service';
import { EPdfType } from '@modules/pdf/enums/pdf-type.enum';
import { ActivityStepRepository } from '@modules/activity/repositories/activity-step.repository';
import { IActivityEntity } from '@modules/operation-plan/interfaces/activity-entity.interface';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Injectable()
export class OperationPlanService {
  constructor(
    private readonly logger: AppLogger,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly operationPlanImageRepository: OperationPlanImageRepository,
    private readonly dashboardDataRepository: DashboardDataRepository,
    private readonly activityStepRepository: ActivityStepRepository,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
    private readonly userService: UserService,
    private readonly fileService: FileService,
    private readonly objectiveService: ObjectiveService,
    private readonly assessmentLevelService: AssessmentLevelService,
    private readonly activityService: ActivityService,
    private readonly unitService: UnitService,
    private readonly pdfService: PdfService,
    private readonly sequelize: Sequelize,
    private readonly operationPlanToMeasureService: OperationPlanToMeasureService,
    private readonly operationalPlanVersionService: OperationalPlanVersionService,
    @InjectModel(Measure) private readonly measureModel: typeof Measure,
  ) {}

  async getOPByStatusAndEntityId(
    status: EOperationPlanStatus,
    entityId: number,
    entityType: EOperationPlanEntityType,
  ) {
    return this.operationPlanRepository.getOPStatusAndId(
      status,
      entityId,
      entityType,
    );
  }

  async standardUserCreateOPLogic(role: UserRole) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT:
          const { hasAnOpPlan, divisionId, canHasAnOpPlan } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (!hasAnOpPlan && canHasAnOpPlan) {
            departmentIds.push(assignment.entityId);
          } else {
            const {
              hasAnOpPlan: divisionHasOP,
              canHasAnOpPlan: divisionCanHasAnOpPlan,
            } =
              await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

            if (!divisionHasOP && divisionCanHasAnOpPlan) {
              divisionIds.push(divisionId);
            }
          }
          break;
        case EUserAssignment.DIVISION:
          const {
            hasAnOpPlan: divisionHasOP,
            canHasAnOpPlan: divisionCanHasOP,
          } = await this.divisionService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );

          if (!divisionHasOP && divisionCanHasOP) {
            divisionIds.push(assignment.entityId);
          }
          break;
        case EUserAssignment.CLUSTER:
          break;
      }
    }

    return {
      canManipulateDiv: divisionIds,
      canManipulateDep: departmentIds,
    };
  }

  async standardUserSendOPToReviewLogic(role: UserRole) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT:
          const { hasAnOpPlan, divisionId } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (hasAnOpPlan) {
            const op = await this.getOPByStatusAndEntityId(
              EOperationPlanStatus.DRAFT,
              assignment.entityId,
              EOperationPlanEntityType.DEPARTMENT,
            );

            if (op) {
              departmentIds.push(assignment.entityId);
            }
          } else {
            const { hasAnOpPlan: divisionHasOP } =
              await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

            if (divisionHasOP) {
              const op = await this.getOPByStatusAndEntityId(
                EOperationPlanStatus.DRAFT,
                divisionId,
                EOperationPlanEntityType.DIVISION,
              );

              if (op) {
                divisionIds.push(divisionId);
              }
            }
          }
          break;
        case EUserAssignment.DIVISION:
          const { hasAnOpPlan: divisionHasOP } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (divisionHasOP) {
            const op = await this.getOPByStatusAndEntityId(
              EOperationPlanStatus.DRAFT,
              assignment.entityId,
              EOperationPlanEntityType.DIVISION,
            );

            if (op) {
              divisionIds.push(assignment.entityId);
            }
          }
          break;
      }
    }

    return {
      canSendToReviewDiv: divisionIds,
      canSendToReviewDep: departmentIds,
    };
  }

  async sendExecutiveReviewLogic(role: UserRole) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT:
          const { hasAnOpPlan, divisionId } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (hasAnOpPlan) {
            const op = await this.getOPByStatusAndEntityId(
              EOperationPlanStatus.CLEARED,
              assignment.entityId,
              EOperationPlanEntityType.DEPARTMENT,
            );

            if (op) {
              departmentIds.push(assignment.entityId);
            }
          } else {
            const { hasAnOpPlan: divisionHasOP } =
              await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

            if (divisionHasOP) {
              const op = await this.getOPByStatusAndEntityId(
                EOperationPlanStatus.CLEARED,
                divisionId,
                EOperationPlanEntityType.DIVISION,
              );

              if (op) {
                divisionIds.push(divisionId);
              }
            }
          }
          break;
        case EUserAssignment.DIVISION:
          const { hasAnOpPlan: divisionHasOP } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (divisionHasOP) {
            const op = await this.getOPByStatusAndEntityId(
              EOperationPlanStatus.CLEARED,
              assignment.entityId,
              EOperationPlanEntityType.DIVISION,
            );

            if (op) {
              divisionIds.push(assignment.entityId);
            }
          }

          const childrenDepartments =
            await this.departmentService.getDepartmentIdsByDivisionIdsArr([
              assignment.entityId,
            ]);
          await Promise.all(
            childrenDepartments.map(async (departmentId) => {
              const { hasAnOpPlan } =
                await this.departmentService.getHasAnOpPlanColumnValue(
                  departmentId,
                );

              if (hasAnOpPlan) {
                const op = await this.getOPByStatusAndEntityId(
                  EOperationPlanStatus.CLEARED,
                  departmentId,
                  EOperationPlanEntityType.DEPARTMENT,
                );

                if (op) {
                  departmentIds.push(departmentId);
                }
              }
            }),
          );
          break;
      }
    }

    return {
      canSendToReviewDiv: divisionIds,
      canSendToReviewDep: departmentIds,
    };
  }

  async standardUserUpdateOPLogic(
    role: UserRole,
    hasOpFlacCheckNeeded: boolean,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT:
          const { hasAnOpPlan, divisionId } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          let hasDivisionOP = false;

          if (hasAnOpPlan) {
            const draftDepartmentOP =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                [assignment.entityId],
                EOperationPlanEntityType.DEPARTMENT,
                [EOperationPlanStatus.DRAFT],
              );

            if (draftDepartmentOP && draftDepartmentOP.length) {
              departmentIds.push(assignment.entityId);
            }
          } else {
            const draftDivisionOP =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                [divisionId],
                EOperationPlanEntityType.DIVISION,
                [EOperationPlanStatus.DRAFT],
              );

            if (draftDivisionOP && draftDivisionOP.length) {
              hasDivisionOP = true;
              divisionIds.push(divisionId);
            }
          }

          if (!hasOpFlacCheckNeeded && !hasAnOpPlan) {
            departmentIds.push(assignment.entityId);
          }

          if (!hasOpFlacCheckNeeded && !hasDivisionOP) {
            divisionIds.push(divisionId);
          }

          break;
        case EUserAssignment.DIVISION:
          const { hasAnOpPlan: divisionHasAnOpPlan } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (divisionHasAnOpPlan) {
            const draftDivisionOP =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                [assignment.entityId],
                EOperationPlanEntityType.DIVISION,
                [EOperationPlanStatus.DRAFT],
              );

            if (draftDivisionOP && draftDivisionOP.length) {
              divisionIds.push(assignment.entityId);
            }
          }
          break;
        default:
          break;
      }
    }

    return {
      canUpdateDiv: divisionIds,
      canUpdateDep: departmentIds,
    };
  }

  // HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT && DEPARTMENT_ADMINISTRATOR && PERSONAL_ASSISTANT_IN_DEPARTMENT
  async roleGroupOnePermissions(
    action: EPermissionAction,
    role: UserRole,
    hasOpFlacCheckNeeded = true,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    switch (action) {
      case EPermissionAction.REQUEST_DOCUMENT_REVIEW:
        const { canSendToReviewDiv, canSendToReviewDep } =
          await this.standardUserSendOPToReviewLogic(role);

        if (canSendToReviewDiv.length) {
          divisionIds.push(...canSendToReviewDiv);
        }

        if (canSendToReviewDep.length) {
          departmentIds.push(...canSendToReviewDep);
        }

        break;
      case EPermissionAction.REQUEST_EXECUTIVE_REVIEW:
        const {
          canSendToReviewDiv: canRequestExecutiveDiv,
          canSendToReviewDep: canRequestExecutiveDep,
        } = await this.sendExecutiveReviewLogic(role);

        if (canRequestExecutiveDiv.length) {
          divisionIds.push(...canRequestExecutiveDiv);
        }

        if (canRequestExecutiveDep.length) {
          departmentIds.push(...canRequestExecutiveDep);
        }

        break;

      case EPermissionAction.CREATE_OP_PLAN:
        const { canManipulateDiv, canManipulateDep } =
          await this.standardUserCreateOPLogic(role);

        if (canManipulateDiv.length) {
          divisionIds.push(...canManipulateDiv);
        }

        if (canManipulateDep.length) {
          departmentIds.push(...canManipulateDep);
        }
        break;
      case EPermissionAction.VIEW_OP_PLAN:
        for (const assignment of role.roleAssignments) {
          switch (assignment.entityType) {
            case EUserAssignment.DEPARTMENT:
              const { hasAnOpPlan, divisionId, canHasAnOpPlan } =
                await this.departmentService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              if (hasAnOpPlan || canHasAnOpPlan) {
                departmentIds.push(assignment.entityId);
              } else {
                divisionIds.push(divisionId);
              }
              break;
            default:
              break;
          }
        }
        break;
      case EPermissionAction.UPDATE_OP_PLAN:
        const opPlanStatuses =
          role.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT
            ? [
                EOperationPlanStatus.DRAFT,
                EOperationPlanStatus.DEPARTMENT_REVIEW,
              ]
            : [EOperationPlanStatus.DRAFT];

        for (const assignment of role.roleAssignments) {
          switch (assignment.entityType) {
            case EUserAssignment.DEPARTMENT:
              const { hasAnOpPlan, divisionId } =
                await this.departmentService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              let hasDivisionOP = false;

              if (hasAnOpPlan) {
                const draftDepartmentOP =
                  await this.operationPlanRepository.getOPbyEntityEndStatuses(
                    [assignment.entityId],
                    EOperationPlanEntityType.DEPARTMENT,
                    opPlanStatuses,
                  );

                if (draftDepartmentOP && draftDepartmentOP.length) {
                  departmentIds.push(assignment.entityId);
                }
              } else {
                const draftDivisionOP =
                  await this.operationPlanRepository.getOPbyEntityEndStatuses(
                    [divisionId],
                    EOperationPlanEntityType.DIVISION,
                    opPlanStatuses,
                  );

                if (draftDivisionOP && draftDivisionOP.length) {
                  hasDivisionOP = true;
                  divisionIds.push(divisionId);
                }
              }

              if (!hasOpFlacCheckNeeded && !hasAnOpPlan) {
                departmentIds.push(assignment.entityId);
              }

              if (!hasOpFlacCheckNeeded && !hasDivisionOP) {
                divisionIds.push(divisionId);
              }

              break;
            default:
              break;
          }
        }
        break;
    }

    return {
      divisionIds,
      departmentIds,
    };
  }

  // ERole.MANAGING_DIRECTOR && DIVISION_ADMINISTRATOR
  async roleGroupTwoUpdatePermissions(
    role: UserRole,
    hasOpFlacCheckNeeded = true,
  ) {
    const updateDivisionIds: number[] = [];
    const updateDepartmentIds: number[] = [];

    const opPlanStatuses =
      role.role === ERole.MANAGING_DIRECTOR
        ? [EOperationPlanStatus.DRAFT, EOperationPlanStatus.DIVISION_REVIEW]
        : [EOperationPlanStatus.DRAFT];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DIVISION:
          const { departments } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );
          const draftDivisionOP =
            await this.operationPlanRepository.getOPbyEntityEndStatuses(
              [assignment.entityId],
              EOperationPlanEntityType.DIVISION,
              opPlanStatuses,
            );

          if (
            (draftDivisionOP && draftDivisionOP.length) ||
            !hasOpFlacCheckNeeded
          ) {
            updateDivisionIds.push(assignment.entityId);
          }

          if (
            departments &&
            departments.length &&
            role.role !== ERole.DEPARTMENT_ADMINISTRATOR
          ) {
            const departmentIdsFromDb = departments.map(
              (department) => department.id,
            );

            const draftDepartmentOPs =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                departmentIdsFromDb,
                EOperationPlanEntityType.DEPARTMENT,
                role.role === ERole.MANAGING_DIRECTOR
                  ? [EOperationPlanStatus.DIVISION_REVIEW]
                  : [EOperationPlanStatus.DRAFT],
              );

            if (!hasOpFlacCheckNeeded) {
              updateDepartmentIds.push(...departmentIdsFromDb);
            }

            if (draftDepartmentOPs && draftDepartmentOPs.length) {
              draftDepartmentOPs.forEach((op) =>
                updateDepartmentIds.push(op.entityId),
              );
            }
          }
          break;
        default:
          break;
      }
    }

    return {
      updateDivisionIds,
      updateDepartmentIds,
    };
  }

  // ERole.MANAGING_DIRECTOR && DIVISION_ADMINISTRATOR && PERSONAL_ASSISTANT_IN_DIVISION
  async roleGroupTwoPermissions(
    action: EPermissionAction,
    role: UserRole,
    hasOpFlacCheckNeeded = true,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    switch (action) {
      case EPermissionAction.REQUEST_DOCUMENT_REVIEW:
        const {
          canSendToReviewDiv: canSendDivReview,
          canSendToReviewDep: canSendDepReview,
        } = await this.standardUserSendOPToReviewLogic(role);

        if (canSendDivReview.length) {
          divisionIds.push(...canSendDivReview);
        }

        if (canSendDepReview.length) {
          departmentIds.push(...canSendDepReview);
        }

        break;
      case EPermissionAction.CREATE_OP_PLAN:
        const { canManipulateDiv, canManipulateDep } =
          await this.standardUserCreateOPLogic(role);

        if (canManipulateDiv.length) {
          divisionIds.push(...canManipulateDiv);
        }

        if (canManipulateDep.length) {
          departmentIds.push(...canManipulateDep);
        }

        break;

      case EPermissionAction.REQUEST_EXECUTIVE_REVIEW:
        const { canSendToReviewDiv, canSendToReviewDep } =
          await this.sendExecutiveReviewLogic(role);

        if (canSendToReviewDiv.length) {
          divisionIds.push(...canSendToReviewDiv);
        }

        if (canSendToReviewDep.length) {
          departmentIds.push(...canSendToReviewDep);
        }

        break;
      case EPermissionAction.VIEW_OP_PLAN:
        for (const assignment of role.roleAssignments) {
          switch (assignment.entityType) {
            case EUserAssignment.DIVISION:
              const { departments } =
                await this.divisionService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );
              divisionIds.push(assignment.entityId);

              if (departments && departments.length) {
                departments.forEach((department) => {
                  departmentIds.push(department.id);
                });
              }
              break;
            default:
              break;
          }
        }
        break;
      case EPermissionAction.UPDATE_OP_PLAN:
        const { updateDivisionIds, updateDepartmentIds } =
          await this.roleGroupTwoUpdatePermissions(role, hasOpFlacCheckNeeded);

        departmentIds.push(...updateDepartmentIds);
        divisionIds.push(...updateDivisionIds);
        break;
    }

    return {
      divisionIds,
      departmentIds,
    };
  }

  // ERole.PLATFORM_ADMINISTRATOR && ERole.EXECUTIVE && ERole.DELEGATED_AUTHORITY
  async roleGroupThreePermissions(
    action: EPermissionAction,
    role: UserRole,
    hasOpFlacCheckNeeded = true,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    switch (action) {
      case EPermissionAction.VIEW_OP_PLAN:
        const { divisionIds: opDivisionIds, departmentIds: opDepartmentIds } =
          await this.getOPEntityIds();

        if (opDivisionIds && opDivisionIds.length) {
          divisionIds.push(...opDivisionIds);
        }

        if (opDepartmentIds && opDepartmentIds.length) {
          departmentIds.push(...opDepartmentIds);
        }
        break;
      case EPermissionAction.UPDATE_OP_PLAN:
        if (role.role !== ERole.PLATFORM_ADMINISTRATOR) {
          break;
        }

        const { canUpdateDep, canUpdateDiv } =
          await this.standardUserUpdateOPLogic(role, hasOpFlacCheckNeeded);

        if (canUpdateDiv.length) {
          divisionIds.push(...canUpdateDiv);
        }

        if (canUpdateDep.length) {
          departmentIds.push(...canUpdateDep);
        }

        const platformAdminReviewOP =
          await this.operationPlanRepository.getOPByStatuses([
            EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
          ]);

        if (platformAdminReviewOP && platformAdminReviewOP.length) {
          platformAdminReviewOP.forEach((op) => {
            switch (op.entityType) {
              case EOperationPlanEntityType.DIVISION:
                divisionIds.push(op.entityId);
                break;
              case EOperationPlanEntityType.DEPARTMENT:
                departmentIds.push(op.entityId);
                break;
              default:
                break;
            }
          });
        }

        break;
      case EPermissionAction.CREATE_OP_PLAN:
        if (role.role !== ERole.PLATFORM_ADMINISTRATOR) {
          break;
        }

        const { canManipulateDiv, canManipulateDep } =
          await this.standardUserCreateOPLogic(role);

        if (canManipulateDiv.length) {
          divisionIds.push(...canManipulateDiv);
        }

        if (canManipulateDep.length) {
          departmentIds.push(...canManipulateDep);
        }

        break;
      case EPermissionAction.REQUEST_EXECUTIVE_REVIEW:
        if (role.role !== ERole.PLATFORM_ADMINISTRATOR) {
          break;
        }
        const {
          divisionIds: allDivisionsIds,
          departmentIds: allDepartmentsIds,
        } = await this.getOPEntityIds();

        if (allDivisionsIds.length) {
          divisionIds.push(...allDivisionsIds);
        }

        if (allDepartmentsIds.length) {
          departmentIds.push(...allDepartmentsIds);
        }

        break;
      default:
        break;
    }

    return {
      divisionIds,
      departmentIds,
    };
  }

  // ERole.STANDARD_USER
  async roleGroupFourPermissions(
    action: EPermissionAction,
    role: UserRole,
    hasOpFlacCheckNeeded = true,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    switch (action) {
      case EPermissionAction.REQUEST_DOCUMENT_REVIEW:
        const { canSendToReviewDiv, canSendToReviewDep } =
          await this.standardUserSendOPToReviewLogic(role);

        if (canSendToReviewDiv.length) {
          divisionIds.push(...canSendToReviewDiv);
        }

        if (canSendToReviewDep.length) {
          departmentIds.push(...canSendToReviewDep);
        }

        break;
      case EPermissionAction.VIEW_OP_PLAN:
        for (const assignment of role.roleAssignments) {
          switch (assignment.entityType) {
            case EUserAssignment.DEPARTMENT:
              const { hasAnOpPlan, divisionId, canHasAnOpPlan } =
                await this.departmentService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              if (hasAnOpPlan || canHasAnOpPlan) {
                departmentIds.push(assignment.entityId);
              } else {
                const { hasAnOpPlan: divisionHasOP } =
                  await this.divisionService.getHasAnOpPlanColumnValue(
                    divisionId,
                  );

                if (divisionHasOP) {
                  divisionIds.push(divisionId);
                }
              }
              break;
            case EUserAssignment.DIVISION:
              const { hasAnOpPlan: divisionHasOP } =
                await this.divisionService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              if (divisionHasOP) {
                divisionIds.push(assignment.entityId);
              }
              break;
            case EUserAssignment.CLUSTER:
              break;
          }
        }
        break;
      case EPermissionAction.CREATE_OP_PLAN:
        const { canManipulateDiv, canManipulateDep } =
          await this.standardUserCreateOPLogic(role);

        if (canManipulateDiv.length) {
          divisionIds.push(...canManipulateDiv);
        }

        if (canManipulateDep.length) {
          departmentIds.push(...canManipulateDep);
        }

        break;
      case EPermissionAction.UPDATE_OP_PLAN:
        const { canUpdateDep, canUpdateDiv } =
          await this.standardUserUpdateOPLogic(role, hasOpFlacCheckNeeded);

        if (canUpdateDiv.length) {
          divisionIds.push(...canUpdateDiv);
        }

        if (canUpdateDep.length) {
          departmentIds.push(...canUpdateDep);
        }
        break;
    }

    return {
      divisionIds,
      departmentIds,
    };
  }

  async getOPEntityIds() {
    const divisionIds: number[] = [];
    const departmentIds: number[] = [];
    const opEntities = await this.operationPlanRepository.getAllOPEntities();

    opEntities.forEach((entity) => {
      switch (entity.entityType) {
        case EOperationPlanEntityType.DEPARTMENT:
          departmentIds.push(entity.entityId);
          break;
        case EOperationPlanEntityType.DIVISION:
          divisionIds.push(entity.entityId);
          break;
        default:
          break;
      }
    });

    return {
      divisionIds,
      departmentIds,
    };
  }

  async getUserOPPermissions(
    user: User,
    action: EPermissionAction,
  ): Promise<IOPEntityIds> {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    for (const role of user.roles) {
      if (
        [
          ERole.PLATFORM_ADMINISTRATOR,
          ERole.EXECUTIVE,
          ERole.DELEGATED_AUTHORITY,
        ].includes(role.role)
      ) {
        const result = await this.roleGroupThreePermissions(action, role);
        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
        // break;
      }

      const groupPermissions = {
        [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]:
          this.roleGroupOnePermissions,
        [ERole.DEPARTMENT_ADMINISTRATOR]: this.roleGroupOnePermissions,
        [ERole.MANAGING_DIRECTOR]: this.roleGroupTwoPermissions,
        [ERole.DIVISION_ADMINISTRATOR]: this.roleGroupTwoPermissions,
        [ERole.STANDARD_USER]: this.roleGroupFourPermissions,
      };

      if (role.role === ERole.PERSONAL_ASSISTANT) {
        if (
          role.roleAssignments.find(
            (assignment) =>
              assignment.entityType === EUserAssignment.DEPARTMENT,
          )
        ) {
          const personalAssistantAccess = await this.roleGroupOnePermissions(
            action,
            role,
          );

          departmentIds.push(...personalAssistantAccess.departmentIds);
          divisionIds.push(...personalAssistantAccess.divisionIds);
        }

        if (
          role.roleAssignments.find(
            (assignment) => assignment.entityType === EUserAssignment.DIVISION,
          )
        ) {
          const personalAssistantAccess = await this.roleGroupTwoPermissions(
            action,
            role,
          );

          departmentIds.push(...personalAssistantAccess.departmentIds);
          divisionIds.push(...personalAssistantAccess.divisionIds);
        }
      }

      const getPermissions = groupPermissions[role.role];
      if (getPermissions) {
        const result = await getPermissions.call(this, action, role);

        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
      }
    }

    return {
      departmentIds: Array.from(new Set(departmentIds)).filter((item) => item),
      divisionIds: Array.from(new Set(divisionIds)).filter((item) => item),
    };
  }

  async getUserOPUpdatePermissions(
    user: User,
    assignment?: EUserAssignment,
  ): Promise<number[] | IOPEntityIds> {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    for (const role of user.roles) {
      if ([ERole.PLATFORM_ADMINISTRATOR, ERole.EXECUTIVE].includes(role.role)) {
        const result = await this.roleGroupThreePermissions(
          EPermissionAction.UPDATE_OP_PLAN,
          role,
          false,
        );
        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
      }

      const groupPermissions = {
        [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]:
          this.roleGroupOnePermissions,
        [ERole.DEPARTMENT_ADMINISTRATOR]: this.roleGroupOnePermissions,
        [ERole.MANAGING_DIRECTOR]: this.roleGroupTwoPermissions,
        [ERole.DIVISION_ADMINISTRATOR]: this.roleGroupTwoPermissions,
        [ERole.STANDARD_USER]: this.roleGroupFourPermissions,
      };

      const getPermissions = groupPermissions[role.role];
      if (getPermissions) {
        const result = await getPermissions.call(
          this,
          EPermissionAction.UPDATE_OP_PLAN,
          role,
          false,
        );

        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
      }
    }

    if (!assignment) {
      return {
        divisionIds: Array.from(new Set(divisionIds)).filter((item) => item),
        departmentIds: Array.from(new Set(departmentIds)).filter(
          (item) => item,
        ),
      };
    }

    switch (assignment) {
      case EUserAssignment.DIVISION:
        return Array.from(new Set(divisionIds)).filter((item) => item);
      case EUserAssignment.DEPARTMENT:
        return Array.from(new Set(departmentIds)).filter((item) => item);
      default:
        return [];
    }
  }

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

  async changeHasOpFlag(
    entityType: EOperationPlanEntityType,
    entityId: number,
    hasOpPlan = true,
  ) {
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        return this.departmentService.changeHasAnOpPlanValue(
          entityId,
          hasOpPlan,
        );
      case EOperationPlanEntityType.DIVISION:
        return this.divisionService.changeHasAnOpPlanValue(entityId, hasOpPlan);
      default:
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WRONG_OPERATION_PLAN_ENTITY_TYPE,
        );
    }
  }

  getOpPlanPreFilledFields(
    opPlanEntity: TDepartmentResponse | TDivisionResponse,
    opPlanYear: number,
    entityType: EOperationPlanEntityType,
  ) {
    let title: string;
    let sectionOneTitle: string;
    let sectionTwoTitle: string;
    let sectionThreeTitle: string;
    let sectionStrategicObjectiveTitle: string;
    const sectionThreeTable: Table = {
      columns: [
        {
          header: 'Key Processes',
          accessorKey: 'keyProcesses',
          size: 319.5,
        },
        { header: 'Outcomes', accessorKey: 'outcomes', size: 319.5 },
        { header: 'Deliverables', accessorKey: 'deliverables', size: 319.5 },
        {
          header: 'Primary Customers',
          accessorKey: 'primaryCustomers',
          size: 319.5,
        },
      ],
      data: [],
    };

    let sectionFourTitle: string;
    let sectionManPowerResourcesTitle: string;
    const sectionManPowerResourcesTable: Table = {
      columns: [
        {
          header: `${opPlanEntity.shortName}`,
          accessorKey: 'shortName',
          size: 400,
        },
        {
          header: `Current Staff ${new Date().getFullYear()}`,
          accessorKey: 'currentStaff',
          size: 219.5,
        },
        {
          header: `Total ${new Date().getFullYear()}`,
          accessorKey: 'total',
          size: 219.5,
        },
        {
          header: `Required Additional ${opPlanYear}`,
          accessorKey: 'requiredAdditional',
          size: 219.5,
        },
        {
          header: `Total ${opPlanYear}`,
          accessorKey: 'totalNext',
          size: 219.5,
        },
      ],
      data: [
        {
          shortName: `Total Number of ${opPlanEntity.shortName} STAFF`,
          currentStaff: '',
          total: '',
          requiredAdditional: '',
          totalNext: '',
          totalNumberOfSTAFF: '',
          nonEditableKeys: ['shortName'],
        },
      ],
    };

    const sectionRisksTable: Table = {
      columns: [
        {
          header: 'Risks',
          accessorKey: 'risks',
          size: 639,
        },
        {
          header: 'Mitigants',
          accessorKey: 'mitigants',
          size: 639,
        },
      ],
      data: [],
    };

    const includedChildrenStyles = createIncludedChildrenStyles();

    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        const { shortName, fullName, type } =
          opPlanEntity as TDepartmentResponse;

        title =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? `${fullName} Unit (${shortName}) ${opPlanYear} Operational Plan`
            : `${fullName} Department (${shortName}) ${opPlanYear} Operational Plan`;

        sectionOneTitle =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? `Overview of the ${shortName} Unit`
            : `Overview of the ${shortName} Department`;

        sectionTwoTitle =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? 'Management Unit Goal'
            : 'Departmental Goal';
        sectionThreeTitle = `${shortName} Collaboration and Synergies across the Bank`;
        sectionFourTitle = `${shortName}'s Operational Plan for ${opPlanYear}`;
        sectionManPowerResourcesTitle = `Manpower Resources needed to support ${shortName}'s ${opPlanYear} Operational Plan`;
        sectionStrategicObjectiveTitle =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? 'Alignment (Mapping) of Enterprise Strategic Objective, Management Unit Strategic Objectives and Operational Level Action Plan'
            : 'Alignment (Mapping) of Enterprise Strategic Objective, Departmental Strategic Objectives and Operational Level Action Plan';
        break;
      case EOperationPlanEntityType.DIVISION:
        const { shortName: divisionShortName, fullName: divisionFullName } =
          opPlanEntity as TDivisionResponse;
        title = `${divisionFullName} Division (${divisionShortName}) ${opPlanYear} Operational Plan`;

        sectionOneTitle = `Overview of the ${divisionShortName} Division`;
        sectionTwoTitle = 'Division Goal';
        sectionThreeTitle = `${divisionShortName} Collaboration and Synergies across the Bank`;
        sectionFourTitle = `${divisionShortName}'s Operational Plan for ${opPlanYear}`;
        sectionManPowerResourcesTitle = `Manpower Resources needed to support ${divisionShortName}'s ${opPlanYear} Operational Plan`;
        sectionStrategicObjectiveTitle =
          'Alignment (Mapping) of Enterprise Strategic Objective, Divisional Strategic Objectives and Operational Level Action Plan';
        break;
      default:
        break;
    }

    return {
      title,
      sections: {
        section1: {
          title: sectionOneTitle,
          content: [
            {
              type: ESectionContentType.SUBSECTION,
              value: createSubsectionObject({
                ...includedChildrenStyles,
                text: `${opPlanEntity.shortName} Mission`,
              }),
            },
            {
              type: ESectionContentType.DESCRIPTION,
              value: createDescriptionObject(),
            },
            {
              type: ESectionContentType.SUBSECTION,
              value: createSubsectionObject({
                ...includedChildrenStyles,
                text: `${opPlanEntity.shortName} Structure and Governance`,
              }),
            },
            {
              type: ESectionContentType.DESCRIPTION,
              value: createDescriptionObject(),
            },
          ],
          entities: null,
          objectives: null,
        },
        section2: {
          title: sectionTwoTitle,
          entities: null,
          objectives: null,
        },
        section3: {
          title: sectionThreeTitle,
          table: sectionThreeTable,
          entities: null,
          objectives: null,
        },
        section4: {
          title: sectionFourTitle,
          entities: [],
          objectives: null,
        },
        section5: {
          title: sectionStrategicObjectiveTitle,
          entities: null,
          objectives: [],
        },
        section6: {
          title: sectionManPowerResourcesTitle,
          table: sectionManPowerResourcesTable,
          manpower: [],
          entities: null,
          content: [
            {
              type: ESectionContentType.SUBSECTION,
              value: createSubsectionObject({
                ...includedChildrenStyles,
                text: 'Required Manpower',
              }),
            },
            {
              type: ESectionContentType.DESCRIPTION,
              value: createDescriptionObject(),
            },
          ],
          objectives: null,
        },
        section7: {
          title: 'Budget',
          content: [],
          budget: '',
          budgetData: {
            revenue: {
              interest: null,
              fees: null,
              other: null,
            },
            expenditure: {
              capital: {
                vehicle: null,
                it: null,
                equipment: null,
                software: null,
              },
              operating: {
                salaries: null,
                pension: null,
                education: null,
                insurance: null,
                recruitment: null,
                housing: null,
                leave: null,
                staff: null,
                other: null,
              },
              serviceFee: {
                subscription: null,
                audit: null,
                itMaintenance: null,
                itSoftware: null,
                translation: null,
                legal: null,
                launching: null,
                consulting: null,
              },
              general: {
                office: null,
                books: null,
                printing: null,
                contingencies: null,
                other: null,
                transportation: null,
              },
              travel: {
                conferences: null,
                business: null,
                forums: null,
              },
            },
          },
          entities: null,
          objectives: null,
        },
        section8: {
          title: 'Risks and mitigants',
          table: sectionRisksTable,
          entities: null,
          objectives: null,
        },
      },
    };
  }

  async checkOPermissions(
    user: User,
    entityId: number,
    entityType: EOperationPlanEntityType,
    action: EPermissionAction,
  ) {
    const opPlanEntityIds = await this.getUserOPPermissions(user, action);

    switch (entityType) {
      case EOperationPlanEntityType.DIVISION:
        if (!opPlanEntityIds.divisionIds.includes(entityId)) {
          throw new ForbiddenException(
            OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ACCESS_DENIED,
          );
        }
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        if (!opPlanEntityIds.departmentIds.includes(entityId)) {
          throw new ForbiddenException(
            OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ACCESS_DENIED,
          );
        }
        break;
      default:
        break;
    }
  }

  async create(data: CreateOperationPlanDto, user: User) {
    const { entityType, entityId } = data;
    const opPlanEntity = await this.getOpPlanEntity(entityType, entityId);

    if (opPlanEntity.hasAnOpPlan) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS,
      );
    }

    if (!opPlanEntity.canHasAnOpPlan) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_CAN_NOT_BE_CREATED,
      );
    }

    await this.checkOPermissions(
      user,
      entityId,
      entityType,
      EPermissionAction.CREATE_OP_PLAN,
    );

    const currentYear = new Date().getFullYear();
    const nextYear = currentYear + 1;

    const opPlanPreFieldData = this.getOpPlanPreFilledFields(
      opPlanEntity,
      nextYear,
      entityType,
    );

    const result = await this.operationPlanRepository.create({
      entityType,
      entityId,
      year: nextYear,
      status: EOperationPlanStatus.DRAFT,
      createdByUser: user.id,
      ...opPlanPreFieldData,
    });

    const stringifyResult = JSON.stringify(result);
    const lexicalDocument = this.transformOpToLexicalJSON(stringifyResult, {
      entityShortName: opPlanEntity.shortName,
      entityFullName: opPlanEntity.fullName,
    });
    await this.operationPlanRepository.update(result._id, {
      lexicalDocument,
    } as unknown as OperationPlan);

    await this.changeHasOpFlag(entityType, entityId, true);
    await this.updateDashBoardData();

    return {
      ...result,
      lexicalDocument,
      id: result._id,
    };
  }

  async getOPById(id: string, throwError = true): Promise<OperationPlan> {
    const op = await this.operationPlanRepository.findOne(id);
    if (!op && throwError) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    return op;
  }

  async findOne(id: string, user: User) {
    const operationPlan = await this.getOPById(id, true);
    const opPlanEntityIds = await this.getUserOPPermissions(
      user,
      EPermissionAction.VIEW_OP_PLAN,
    );

    switch (operationPlan.entityType) {
      case EOperationPlanEntityType.DIVISION:
        if (!opPlanEntityIds.divisionIds.includes(operationPlan.entityId)) {
          return {};
        }
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        if (!opPlanEntityIds.departmentIds.includes(operationPlan.entityId)) {
          return {};
        }
        break;
      default:
        break;
    }

    const operationPlanEntity = await this.getOpPlanEntity(
      operationPlan.entityType,
      operationPlan.entityId,
    );

    const createdByUser = await this.userService.getUserNameById(
      operationPlan.createdByUser,
    );

    const changedByUser = operationPlan.changedByUser
      ? await this.userService.getUserNameById(operationPlan.changedByUser)
      : null;

    const [opWithVersion] =
      await this.operationalPlanVersionService.addPreviousVersionsToOpPlans([
        operationPlan,
      ]);

    return {
      id: operationPlan._id,
      ...operationPlan,
      changedByUser,
      createdByUser,
      previousVersions: opWithVersion.previousVersions,
      [String(operationPlan.entityType).toLowerCase()]: operationPlanEntity,
    };
  }

  sortByPriority(
    records: OperationPlan[],
    priorityList: IUserRoleAssignment[],
    operationalPlanListDto: GetOperationPlanListDto,
  ): OperationPlan[] {
    const { limit, page } = operationalPlanListDto;
    const startIndex = (page - 1) * limit;

    return records
      .sort((a, b) => {
        const aInPriority = priorityList.some(
          (p) =>
            p.entityType.toLowerCase() === a.entityType.toLowerCase() &&
            p.entityId === a.entityId,
        );
        const bInPriority = priorityList.some(
          (p) =>
            p.entityType.toLowerCase() === b.entityType.toLowerCase() &&
            p.entityId === b.entityId,
        );

        if (aInPriority === bInPriority) {
          return 0;
        }

        if (aInPriority) return -1;

        return 1;
      })
      .slice(startIndex, startIndex + limit);
  }

  async findAll(operationalPlanListDto: GetOperationPlanListDto, user: User) {
    const { opPlanFilter } = operationalPlanListDto;

    const opPlanEntityIds = await this.getUserOPPermissions(
      user,
      EPermissionAction.VIEW_OP_PLAN,
    );

    if (
      !opPlanEntityIds.divisionIds.length &&
      !opPlanEntityIds.departmentIds.length
    ) {
      return {
        count: 0,
        rows: [],
      };
    }
    this.logger.log('GET_OP_FILTER_DATA', opPlanFilter);

    const { rows, count } =
      await this.operationPlanRepository.findAndCountAllOpPlans(
        opPlanFilter,
        opPlanEntityIds,
        {
          sort: { title: 1 },
        },
      );
    this.logger.log('AFTER_ERROR_LOG');

    if (!count) {
      return rows;
    }

    const opPlansWithVersions =
      await this.operationalPlanVersionService.addPreviousVersionsToOpPlans(
        rows as unknown as OperationPlan[],
      );
    this.logger.log('AFTER_VERSION_LOG');

    const sortedOP = this.sortByPriority(
      opPlansWithVersions as unknown as OperationPlan[],
      this.userService.getUserAssignmentsForOp(user),
      operationalPlanListDto,
    );
    const opPlanWithRelations = [];

    for (const opPlan of sortedOP) {
      const operationPlanEntity = await this.getOpPlanEntity(
        opPlan.entityType,
        opPlan.entityId,
      );

      const createdByUser = await this.userService.getUserNameById(
        opPlan.createdByUser,
      );

      const changedByUser = opPlan.changedByUser
        ? await this.userService.getUserNameById(opPlan.changedByUser)
        : null;

      opPlanWithRelations.push({
        ...opPlan,
        id: opPlan._id,
        changedByUser,
        createdByUser,
        [String(opPlan.entityType).toLowerCase()]: operationPlanEntity,
      });
    }
    this.logger.log('THE_END_LOG');

    return {
      rows: opPlanWithRelations,
      count,
    };
  }

  async findAllOPTitlesByIds(opIds: string[]) {
    return this.operationPlanRepository.getAllOPTitlesByIds(opIds);
  }

  async findAllByIds(opIdsArr: string[]) {
    return this.operationPlanRepository.findAllByIdsArr(opIdsArr);
  }

  async getAvailableObjectivesByOP(
    opId: string,
    getObjectivesByOpDto: GetObjectivesByOpDto,
    user: User,
  ): Promise<{ rows: ObjectiveEntity[]; count: number }> {
    const { showMainTierObjectives, ...filters } = getObjectivesByOpDto;
    const op = await this.getOPById(opId, true);

    if (showMainTierObjectives) {
      const { id: assessmentLevelId } =
        await this.assessmentLevelService.findOneByTypeAndTitle(
          EAssessmentLevelType.OBJECTIVE,
          EAssessmentLevelOP.TIER_1,
        );
      return this.objectiveService.findAllWithoutRestrictions(
        filters,
        assessmentLevelId,
      );
    }
    const { divisionIds, departmentIds } =
      (await this.getUserOPUpdatePermissions(user)) as IOPEntityIds;

    switch (op.entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        if (!departmentIds.length) {
          return {
            count: 0,
            rows: [],
          };
        }
        return this.objectiveService.findAllWithoutRestrictions({
          departmentIds,
          ...filters,
        });
      case EOperationPlanEntityType.DIVISION:
        if (!divisionIds.length) {
          return {
            count: 0,
            rows: [],
          };
        }
        return this.objectiveService.findAllWithoutRestrictions({
          divisionIds,
          ...filters,
        });
      default:
        break;
    }
  }

  async getAvailableActivitiesByOP(
    opId: string,
    getActivitiesByOpDto: GetActivitiesByOpDto,
    user: User,
  ): Promise<{ rows: ActivityEntity[]; count: number }> {
    const op = await this.getOPById(opId, true);
    const { divisionIds, departmentIds } =
      (await this.getUserOPUpdatePermissions(user)) as IOPEntityIds;

    switch (op.entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        if (!departmentIds.length || !departmentIds.includes(op.entityId)) {
          return {
            count: 0,
            rows: [],
          };
        }

        return this.activityService.findManyByOP({
          responsibleEntityType: EResponsibleEntityType.DEPARTMENT,
          responsibleEntityId: op.entityId,
          ...getActivitiesByOpDto,
        });
      case EOperationPlanEntityType.DIVISION:
        if (!divisionIds.length || !divisionIds.includes(op.entityId)) {
          return {
            count: 0,
            rows: [],
          };
        }

        return this.activityService.findManyByOP({
          responsibleEntityType: EResponsibleEntityType.DIVISION,
          responsibleEntityId: op.entityId,
          ...getActivitiesByOpDto,
        });
      default:
        break;
    }
  }

  async getAvailableDepartmentsByOP(
    opId: string,
    paginationDto: GetAllDepartmentsDto,
    user: User,
  ): Promise<{ rows: TDepartmentResponse[]; count: number }> {
    const op = await this.getOPById(opId, true);

    if (op.entityType !== EOperationPlanEntityType.DIVISION) {
      return {
        rows: [],
        count: 0,
      };
    }

    const isPlatformAdmin = user.roles.some(
      (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
    );

    const entityIdsArr = isPlatformAdmin
      ? []
      : ((await this.getUserOPUpdatePermissions(
          user,
          EUserAssignment.DEPARTMENT,
        )) as number[]);

    if (!entityIdsArr.length && !isPlatformAdmin) {
      return {
        rows: [],
        count: 0,
      };
    }

    return this.departmentService.findAllByIdsArrAndDivision(
      paginationDto,
      entityIdsArr,
      op.entityId,
    );
  }

  async getAvailableAssessmentLevels(user: User) {
    const { divisionIds, departmentIds } =
      (await this.getUserOPUpdatePermissions(user)) as IOPEntityIds;

    if (!divisionIds.length && !departmentIds.length) {
      return {
        rows: [],
        count: 0,
      };
    }

    return this.assessmentLevelService.findAllByTypeOP(EAssessmentLevelType.OP);
  }

  async getMeasuresList(paginationDto: GetAvailableMeasureDto) {
    const { page, limit, search } = paginationDto;
    const offset = (page - 1) * limit;
    const where = {};

    if (search) {
      where['measureName'] = { [Op.iLike]: `%${search}%` };
    }

    return this.measureModel.findAndCountAll({
      order: [['measureName', 'ASC']],
      limit,
      offset,
      where,
      include: [
        {
          model: TargetType,
          as: 'targetType',
        },
      ],
    });
  }

  async getAvailableUnits(
    getOpUnitsDto: GetOpUnitsDto,
    user: User,
  ): Promise<PaginationOutputEntity<Unit>> {
    const { entityId, ...filter } = getOpUnitsDto;

    const isPlatformAdmin = user.roles.some(
      (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
    );

    if (!isPlatformAdmin) {
      const { divisionIds, departmentIds } =
        (await this.getUserOPUpdatePermissions(user)) as IOPEntityIds;

      switch (getOpUnitsDto.entityType) {
        case EOperationPlanEntityType.DIVISION:
          if (!divisionIds.includes(entityId)) {
            return {
              rows: [],
              count: 0,
            };
          }
          break;
        case EOperationPlanEntityType.DEPARTMENT:
          if (!departmentIds.includes(entityId)) {
            return {
              rows: [],
              count: 0,
            };
          }
          break;
        default:
          break;
      }
    }

    return this.unitService.findManyByEntityType(filter, entityId);
  }

  async removeUnusedOpPlanImages(
    newImageUrls: string[],
    opPlanId: string,
  ): Promise<void> {
    const oldImageLinks =
      await this.operationPlanImageRepository.findAllImagesToRemove(
        opPlanId,
        newImageUrls,
      );

    for (const oldLink of oldImageLinks) {
      if (!newImageUrls.includes(oldLink.url)) {
        await this.operationPlanImageRepository.delete(String(oldLink._id));
        await this.fileService.deleteImageFromS3(oldLink.url);
      }
    }
  }

  findEntityIds(
    data: ManipulateOperationPlanDto,
    entityType: EOperationPlanSubsectionEntityType,
  ): number[] {
    const activityIds = [];

    function recurse(obj) {
      if (Array.isArray(obj)) {
        obj.forEach((item) => recurse(item));
      } else if (typeof obj === 'object' && obj !== null) {
        if (obj.type === entityType && obj.item && obj.item.id) {
          activityIds.push(obj.item.id);
        }

        Object.keys(obj).forEach((key) => {
          recurse(obj[key]);
        });
      }
    }

    recurse(data);
    return activityIds;
  }

  getObjectiveItemsId(data: ManipulateOperationPlanDto) {
    const ids: number[] = [];

    function recurse(obj) {
      if (Array.isArray(obj)) {
        obj.forEach((item) => recurse(item));
      } else if (typeof obj === 'object' && obj !== null) {
        if (obj.objectives && Array.isArray(obj.objectives)) {
          obj.objectives.forEach((objective) => {
            if (objective.item && objective.item.id) {
              ids.push(objective.item.id);
            }
            if (objective.children && Array.isArray(objective.children)) {
              objective.children.forEach((child) => {
                if (child && child.item && child.item.id) {
                  ids.push(child.item.id);
                }
              });
            }
            recurse(objective.children);
          });
        }

        Object.keys(obj).forEach((key) => {
          recurse(obj[key]);
        });
      }
    }

    recurse(data);
    return ids;
  }

  collectMeasureIds(obj) {
    const ids = new Set();

    function recursiveCollect(o) {
      if (o && typeof o === 'object') {
        if (o.measure && o.measure.id) {
          ids.add(o.measure.id);
        }

        if (Array.isArray(o)) {
          o.forEach((item) => recursiveCollect(item));
        } else {
          for (const key in o) {
            if (o.hasOwnProperty(key)) {
              recursiveCollect(o[key]);
            }
          }
        }
      }
    }

    recursiveCollect(obj);

    return Array.from(ids) as number[];
  }

  async updateOpAndRelatedEntity(
    id: string,
    updatedOpPlan: Partial<OperationPlan> | OperationPlan,
    changedByUser: number,
  ): Promise<OperationPlan> {
    const opEntity = await this.getOpPlanEntity(
      updatedOpPlan.entityType,
      updatedOpPlan.entityId,
    );

    const operationPlanFields = {
      ...updatedOpPlan,
      changedByUser,
    } as unknown as OperationPlan;

    const result = await this.operationPlanRepository.update(
      id,
      operationPlanFields,
    );
    const inputForTransform = JSON.stringify(result);
    const lexicalDocument = this.transformOpToLexicalJSON(inputForTransform, {
      entityShortName: opEntity.shortName,
      entityFullName: opEntity.fullName,
    });
    const updatedSections = await this.createAndAddStepsToOp(result);

    await this.operationPlanRepository.update(id, {
      lexicalDocument,
      sections: updatedSections,
    } as unknown as OperationPlan);

    return this.operationPlanRepository.findOne(id);
  }

  async updateOpPlan(id: string, data: ManipulateOperationPlanDto, user: User) {
    const transaction = await this.sequelize.transaction();
    try {
      const { entityType, entityId } = data;
      await this.findOne(id, user);

      await this.checkOPermissions(
        user,
        entityId,
        entityType,
        EPermissionAction.UPDATE_OP_PLAN,
      );

      const { updatedOpPlan, newImageUrls } =
        await this.fileService.processObjectAndUploadImages(
          data as unknown as Partial<OperationPlan>,
        );

      await this.removeUnusedOpPlanImages(newImageUrls, id);
      await this.operationPlanImageRepository.insertMany(
        newImageUrls.map((url) => {
          return {
            url,
            operationPlanId: id,
          } as OperationPlanImage;
        }),
      );

      const updatedOP = await this.updateOpAndRelatedEntity(
        id,
        updatedOpPlan,
        user.id,
      );

      await this.activityService.unAssignActivitiesFromOP(
        id,
        null,
        transaction,
      );

      const usedActivities = this.findEntityIds(
        data,
        EOperationPlanSubsectionEntityType.ACTIVITY,
      );

      if (usedActivities.length) {
        await this.activityService.assignActivityToOP(
          usedActivities,
          updatedOP._id.toString(),
          transaction,
        );
      }

      await this.objectiveService.unAssignObjectiveFromOP(
        id,
        null,
        transaction,
      );

      const usedObjectives = this.getObjectiveItemsId(data);

      if (usedObjectives.length) {
        await this.objectiveService.assignObjectiveToOP(
          usedObjectives,
          updatedOP._id.toString(),
          transaction,
        );
      }

      await this.operationPlanToMeasureService.unassignMeasureFromOP(
        id,
        null,
        transaction,
      );
      const usedMeasures = this.collectMeasureIds(data);

      if (usedMeasures.length) {
        await this.operationPlanToMeasureService.assignMeasureToOP(
          usedMeasures,
          updatedOP._id.toString(),
          transaction,
        );
      }

      await this.operationPlanRepository.update(id, {
        pdfFilename: 'generating',
      } as unknown as OperationPlan);

      await this.updateDashBoardData();
      await transaction.commit();
      return {
        id: updatedOP._id,
        ...updatedOpPlan,
      };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async saveOpPdf(documentId: string, token: string) {
    const document = await this.operationPlanRepository.findOne(documentId);
    await this.pdfService.generatePDF(
      {
        documentId,
        filename: document.title,
        type: EPdfType.OPERATIONAL_PLAN,
      },
      token,
    );
  }

  async createAndAddStepsToOp(
    operationPlan: OperationPlan,
    transaction?: Transaction,
  ) {
    const existedStepsIds = (
      await this.activityStepRepository.findAll(transaction, {
        documentId: operationPlan._id.toString(),
      })
    ).map((step) => step.id);

    if (existedStepsIds.length) {
      const stepsFromOp = operationPlan.sections
        .get('section4')
        .entities.map((entity) => this.findStepsIds(entity))
        .flat();
      const stepsToDelete = existedStepsIds.filter(
        (stepId) => !stepsFromOp.includes(stepId),
      );

      await this.activityStepRepository.delete(
        {
          where: {
            id: {
              [Op.in]: stepsToDelete,
            },
          },
        },
        transaction,
      );
    }

    const modifiedEntities = [];
    for (const entity of operationPlan.sections.get('section4').entities) {
      const modifiedEntity = await this.mapActivities(
        entity,
        operationPlan._id.toString(),
        transaction,
      );
      modifiedEntities.push(modifiedEntity);
    }
    operationPlan.sections.get('section4').entities =
      modifiedEntities as unknown as any;

    return operationPlan.sections;
  }

  private PREVIOUS_ACTIVITY: IActivityEntity;

  private async mapActivities(
    entity: any,
    documentId: string,
    transaction: Transaction,
  ) {
    if (entity.type === 'STEP' && !entity.item) {
      const step = await this.activityStepRepository.create(
        {
          documentId,
          activityId: this.PREVIOUS_ACTIVITY.item.id,
        },
        transaction,
      );
      entity.item = { id: step.id };
    }

    if (entity.type === EActivityType.ACTIVITY) {
      this.PREVIOUS_ACTIVITY = entity;
    }

    if (entity.children.length) {
      const modifiedChildren = [];
      for (const child of entity.children) {
        const modifiedChild = await this.mapActivities(
          child,
          documentId,
          transaction,
        );
        modifiedChildren.push(modifiedChild);
      }
      entity.children = modifiedChildren;
    }

    return entity;
  }

  private findStepsIds(entity: any) {
    const ids = [];

    if (entity.type === 'STEP' && entity.item) {
      ids.push(entity.item.id);
    }

    if (entity.children.length) {
      const childrenIds = [];
      for (const child of entity.children) {
        const childIds = this.findStepsIds(child);
        childrenIds.push(...childIds);
      }
      ids.push(...childrenIds);
    }

    return ids;
  }

  async getOpPermissions(sessionUser: User, action: EPermissionAction) {
    const opPlanPermissions: {
      [key in EOperationPlanEntityType]: {
        [key in EPermissionAction]?: number[];
      };
    } = {
      [EOperationPlanEntityType.DEPARTMENT]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
      [EOperationPlanEntityType.DIVISION]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
    };

    if (!sessionUser.roles?.length) {
      return opPlanPermissions;
    }

    const opPlanEntityIds = await this.getUserOPPermissions(
      sessionUser,
      action,
    );

    if (
      !opPlanEntityIds.divisionIds.length &&
      !opPlanEntityIds.departmentIds.length
    ) {
      return opPlanPermissions;
    }

    opPlanPermissions.Department[action].push(...opPlanEntityIds.departmentIds);

    opPlanPermissions.Division[action].push(...opPlanEntityIds.divisionIds);

    return opPlanPermissions;
  }

  async getOPPermissionsByActionsArray(
    sessionUser: User,
    actions: EPermissionAction[],
  ) {
    const opPlanPermissions: {
      [key in EOperationPlanEntityType]: {
        [key in EPermissionAction]?: number[];
      };
    } = {
      [EOperationPlanEntityType.DEPARTMENT]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
      [EOperationPlanEntityType.DIVISION]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
    };

    for (const action of actions) {
      const result = await this.getOpPermissions(sessionUser, action);
      opPlanPermissions.Division[action].push(...result.Division[action]);
      opPlanPermissions.Department[action].push(...result.Department[action]);
    }

    return opPlanPermissions;
  }

  async updateOnEditFlag(
    id: string,
    onEdit: boolean,
    userId: number,
  ): Promise<void> {
    await this.operationPlanRepository.updateOnEditFlag(id, onEdit, userId);
  }

  // Temporary logic, will be removed after the implementation of multi-collaboration mode
  @Cron('*/10 * * * *')
  async handleNotActiveEditCron() {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    await this.operationPlanRepository.updateOnEditFlagWhereEditNotActive(
      tenMinutesAgo,
    );
  }

  private parseTable(table: Table) {
    const lexicalTable = {
      children: [],
      direction: null,
      format: '',
      indent: 0,
      type: 'table',
      version: 1,
    };
    const tableCellExample = {
      children: [],
      direction: null,
      format: '',
      indent: 0,
      type: 'tablecell',
      version: 1,
      backgroundColor: null,
      colSpan: 1,
      headerState: 3,
      rowSpan: 1,
    };
    const tableRowExample = {
      children: [],
      direction: null,
      format: '',
      indent: 0,
      type: 'tablerow',
      version: 1,
    };

    const tableHeader = cloneDeep(tableRowExample);
    table.columns.forEach((column) => {
      const cell = cloneDeep(tableCellExample);
      cell.children.push({
        children: [
          {
            detail: 0,
            format: 0,
            mode: 'normal',
            style: '',
            text: column.header,
            type: 'text',
            version: 1,
          },
        ],
        direction: null,
        format: '',
        indent: 0,
        type: 'paragraph',
        version: 1,
        textFormat: 0,
        textStyle: '',
      });
      tableHeader.children.push(cell);
    });
    lexicalTable.children.push(tableHeader);

    table.data.forEach((row) => {
      const tableRaw = cloneDeep(tableRowExample);
      Object.keys(row).forEach((key) => {
        const cell = cloneDeep(tableCellExample);
        cell.children.push({
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: row[key],
              type: 'text',
              version: 1,
            },
          ],
          direction: null,
          format: '',
          indent: 0,
          type: 'paragraph',
          version: 1,
          textFormat: 0,
          textStyle: '',
        });
        tableRaw.children.push(cell);
      });
      lexicalTable.children.push(tableRaw);
    });

    return lexicalTable;
  }

  private transformOpToLexicalJSON(
    input: string,
    data: {
      entityFullName: string;
      entityShortName: string;
    },
  ) {
    const document = JSON.parse(input) as OperationPlan;
    const lexicalDocument = {
      editorState: {
        root: {
          children: [],
          direction: null,
          format: '',
          indent: 0,
          type: 'root',
          version: 1,
        },
      },
      version: 1,
    };
    const divExample = {
      children: [],
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'heading',
      version: 1,
      className: 'some',
      tag: 'div',
    };
    const mainDiv = cloneDeep(divExample);

    const firstPageDiv = cloneDeep(divExample);
    const titleDiv = cloneDeep(divExample);
    const bankNameDiv = cloneDeep(divExample);
    bankNameDiv.children.push({
      altText: 'Logo',
      caption: {
        editorState: {
          root: {
            children: [],
            direction: null,
            format: '',
            indent: 0,
            type: 'root',
            version: 1,
          },
        },
      },
      height: 0,
      maxWidth: 500,
      showCaption: false,
      src: 'https://www-op-plan.develop.inpd.afreximbank.net/assets/AfLogo-Og8Ow9kX.png',
      type: 'image',
      version: 1,
      width: 0,
    });
    bankNameDiv.children.push({
      children: [
        {
          detail: 0,
          format: 0,
          mode: 'normal',
          style: '',
          text: "AFRICAN EXPORT-IMPORT BANK BANQUE AFRICAINE D'IMPORT-EXPORT (AFREXIMBANK)",
          type: 'text',
          version: 1,
        },
      ],
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'paragraph',
      version: 1,
      textFormat: 0,
      textStyle: '',
    });
    firstPageDiv.children.push(bankNameDiv);
    titleDiv.children.push({
      children: [
        {
          detail: 0,
          format: 0,
          mode: 'normal',
          style: '',
          text: document.title,
          type: 'text',
          version: 1,
        },
      ],
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'paragraph',
      version: 1,
      textFormat: 0,
      textStyle: '',
    });
    firstPageDiv.children.push(titleDiv);
    mainDiv.children.push(firstPageDiv);

    const secondPageDiv = cloneDeep(divExample);
    const entityTypeDiv = cloneDeep(divExample);
    const entityNameDiv = cloneDeep(divExample);
    const entityType =
      document.entityType === EOperationPlanEntityType.DEPARTMENT
        ? 'Departmental Operational Plan'
        : ' Divisional Operational Plan';
    entityTypeDiv.children.push({
      children: [
        {
          detail: 0,
          format: 0,
          mode: 'normal',
          style: '',
          text: entityType,
          type: 'text',
          version: 1,
        },
      ],
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'paragraph',
      version: 1,
      textFormat: 0,
      textStyle: '',
    });
    secondPageDiv.children.push(entityTypeDiv);
    entityNameDiv.children.push({
      children: [
        {
          detail: 0,
          format: 0,
          mode: 'normal',
          style: '',
          text: `${data.entityFullName} ${document.entityType} (${data.entityShortName})`,
          type: 'text',
          version: 1,
        },
      ],
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'paragraph',
      version: 1,
      textFormat: 0,
      textStyle: '',
    });
    secondPageDiv.children.push(entityNameDiv);
    mainDiv.children.push(secondPageDiv);

    const sectionsNames = Object.keys(document.sections);

    sectionsNames.forEach((sectionName, sectionIndex) => {
      const sectionDiv = cloneDeep(divExample);
      const section = document.sections[sectionName];

      if (section['title']) {
        sectionDiv.children.push({
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: `${sectionIndex + 1}. ${section['title']}`,
              type: 'text',
              version: 1,
            },
          ],
          direction: 'ltr',
          format: '',
          indent: 0,
          type: 'heading',
          version: 1,
          tag: 'h1',
        });
      }

      if (section.content) {
        let counter = 1;
        const subSectionsNames = Object.keys(section.content);
        subSectionsNames
          .map((subSectionName) => {
            if (Object.keys(section.content[subSectionName]).length === 0) {
              return [
                {
                  children: [],
                  direction: 'ltr',
                  format: '',
                  indent: 0,
                  type: 'paragraph',
                  version: 1,
                  textFormat: 0,
                  textStyle: '',
                },
              ];
            }

            if (section.content[subSectionName].type === 'subsection') {
              const subSection =
                typeof section.content[subSectionName].value === 'string'
                  ? JSON.parse(section.content[subSectionName].value)
                  : section.content[subSectionName].value;

              if (!subSection.root.children[0].children.length) {
                return subSection.root.children;
              }

              const subSectionTitle =
                subSection.root.children[0].children[0].text;
              subSection.root.children[0].children[0].text = `${sectionIndex + 1}.${counter}. ${subSectionTitle}`;

              counter += 1;

              return subSection.root.children;
            }

            if (typeof section.content[subSectionName].value === 'string') {
              return JSON.parse(section.content[subSectionName].value).root
                .children;
            }

            return section.content[subSectionName].value.root.children;
          })
          .flat()
          .forEach((el) => sectionDiv.children.push(el));

        counter = 1;
      }

      if (section.table) {
        sectionDiv.children.push(this.parseTable(section.table));
      }

      sectionDiv.children.push({
        children: [],
        direction: 'ltr',
        format: '',
        indent: 0,
        type: 'paragraph',
        version: 1,
        textFormat: 0,
        textStyle: '',
      });

      mainDiv.children.push(sectionDiv);
    });

    lexicalDocument.editorState.root.children.push(mainDiv);

    return JSON.stringify(lexicalDocument);
  }

  async getOPTitlesArr(opIds: string[]) {
    const opPlans = await this.operationPlanRepository.getOPTitles(opIds);
    return opPlans.map((op) => op.title);
  }

  private async updateDashBoardData() {
    const data = await this.operationPlanRepository.collectDashboardData();
    await this.dashboardDataRepository.clearCollection();
    await this.dashboardDataRepository.bulkCreate(data);
  }

  async getYearsForFilter() {
    const opPlans = await this.operationPlanRepository.findAll();
    const years = opPlans.map((op) => op.year);

    return [...new Set(years)].sort();
  }
}
