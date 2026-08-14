import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { User } from '@common/database/models/user.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ERole } from '@modules/user-role/enums/role.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import { ProgressReportingListDto } from '@modules/progress-reporting/dto/progress-reporting-list.dto';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EProgressReportingType } from '@modules/progress-reporting/enums/progress-reporting-type.enum';
import { IActivityEntity } from '@modules/operation-plan/interfaces/activity-entity.interface';
import { getEntitiesSection } from '@modules/operation-plan/utils/section-access.util';
import {
  resolveDashboardOrgIds,
  collectDashboardDepartmentIds,
} from '@modules/operation-plan/utils/dashboard-org-ids.util';
import { MarkAsCompleteDto } from '@modules/progress-reporting/dto/mark-as-complete.dto';
import { PROGRESS_REPORTING_ERROR_VOCABULARY } from '@common/error-vocabularies/progress-reporting.error';
import { PROGRESS_REPORTING_ALLOWED_STATUSES } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { Sequelize } from 'sequelize-typescript';
import { EStepStatus } from '@modules/progress-reporting/enums/step-status.enum';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { UserRepository } from '@modules/user/user.repository';
import { DashboardDataRepository } from '@modules/operation-plan/repositories/dashboard-data.repository';
import { DashboardItemsDataRepository } from '@modules/operation-plan/repositories/dashboard-items-data.repository';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { EAssessmentLevelOP } from '@common/enums/assessment-level.enum';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { resolveTierId } from '@modules/operation-plan/utils/resolve-tier-id.util';
import { StuUserActivitiesRepository } from '@modules/operation-plan/repositories/stu-user-activities.repository';
import { StuTableInfoRepository } from '@modules/operation-plan/repositories/stu-table-info.repository';
import { StuInternalActivitiesRepository } from '@modules/operation-plan/repositories/stu-internal-activities.repository';
import { StuExternalActivitiesRepository } from '@modules/operation-plan/repositories/stu-external-activities.repository';
import { HdExternalActivitiesRepository } from '@modules/operation-plan/repositories/hd-external-activities.repository';
import { HdItemsDataRepository } from '@modules/operation-plan/repositories/hd-items-data.repository';
import { HdOtherActivitiesRepository } from '@modules/operation-plan/repositories/hd-other-activities.repository';
import { HdTopInfoRepository } from '@modules/operation-plan/repositories/hd-top-info.repository';
import { HdTotalActivitiesRepository } from '@modules/operation-plan/repositories/hd-total-activities.repository';
import { HdTableInfoRepository } from '@modules/operation-plan/repositories/hd-table-info.repository';
import { MdExternalActivitiesRepository } from '@modules/operation-plan/repositories/md-external-activities.repository';
import { MdOtherActivitiesRepository } from '@modules/operation-plan/repositories/md-other-activities.repository';
import { MdTotalActivitiesRepository } from '@modules/operation-plan/repositories/md-total-activities.repository';
import { MdItemsDataRepository } from '@modules/operation-plan/repositories/md-items-data.repository';
import { MdTableInfoRepository } from '@modules/operation-plan/repositories/md-table-info.repository';
import { MdTopInfoRepository } from '@modules/operation-plan/repositories/md-top-info.repository';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { resolveStepActivityContext } from '@modules/progress-reporting/helpers/progress-reporting-audit.helper';
import { ExItemsDataRepository } from '@modules/operation-plan/repositories/ex-items-data.repository';
import { ExGeneralMetricsRepository } from '@modules/operation-plan/repositories/ex-general-metrics.repository';
import { ExTopInfoRepository } from '@modules/operation-plan/repositories/ex-top-info.repository';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { buildOpAuditMetadata } from '@modules/audit-log/helpers/op-audit-metadata.helper';
import { WorkEntityStepInfoRepository } from './work-entity-step-info.repository';
// stub
@Injectable()
export class ProgressReportingService {
  constructor(
    private readonly logger: AppLogger,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
    private readonly userRepository: UserRepository,
    private readonly sequelize: Sequelize,
    private readonly dashboardDataRepository: DashboardDataRepository,
    private readonly dashboardItemsDataRepository: DashboardItemsDataRepository,
    private readonly stuUserActivitiesRepository: StuUserActivitiesRepository,
    private readonly stuTableInfoRepository: StuTableInfoRepository,
    private readonly stuInternalActivitiesRepository: StuInternalActivitiesRepository,
    private readonly stuExternalActivitiesRepository: StuExternalActivitiesRepository,
    private readonly hdExternalActivitiesRepository: HdExternalActivitiesRepository,
    private readonly hdItemsDataRepository: HdItemsDataRepository,
    private readonly hdOtherActivitiesRepository: HdOtherActivitiesRepository,
    private readonly hdTopInfoRepository: HdTopInfoRepository,
    private readonly hdTotalActivitiesRepository: HdTotalActivitiesRepository,
    private readonly hdTableInfoRepository: HdTableInfoRepository,
    private readonly mdExternalActivitiesRepository: MdExternalActivitiesRepository,
    private readonly mdOtherActivitiesRepository: MdOtherActivitiesRepository,
    private readonly mdTotalActivitiesRepository: MdTotalActivitiesRepository,
    private readonly mdItemsDataRepository: MdItemsDataRepository,
    private readonly mdTableInfoRepository: MdTableInfoRepository,
    private readonly mdTopInfoRepository: MdTopInfoRepository,
    private readonly exItemsDataRepository: ExItemsDataRepository,
    private readonly exGeneralMetricsRepository: ExGeneralMetricsRepository,
    private readonly exTopInfoRepository: ExTopInfoRepository,
    private readonly workEntityStepInfoRepository: WorkEntityStepInfoRepository,
    private readonly assessmentLevelService: AssessmentLevelService,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  async getList(user: User, data: ProgressReportingListDto) {
    const permissions = await this.getPermissionList(user);
    const allOPs = await this.operationPlanRepository.findAllWithStatuses(
      PROGRESS_REPORTING_ALLOWED_STATUSES,
    );

    let OPs = allOPs.filter(
      (OP) =>
        (OP.entityType === EOperationPlanEntityType.DIVISION &&
          permissions.divisionsIds.includes(OP.entityId)) ||
        (OP.entityType === EOperationPlanEntityType.DEPARTMENT &&
          permissions.departmentsIds.includes(OP.entityId)),
    );
    let externalOPs = allOPs.filter(
      (OP) =>
        (OP.entityType === EOperationPlanEntityType.DIVISION &&
          permissions.externalDivisionsIds.includes(OP.entityId)) ||
        (OP.entityType === EOperationPlanEntityType.DEPARTMENT &&
          permissions.externalDepartmentsIds.includes(OP.entityId)),
    );

    if (data.year) {
      OPs = OPs.filter((OP) => OP.year === data.year);
      externalOPs = externalOPs.filter((OP) => OP.year === data.year);
    }

    if (
      data.type &&
      permissions.mainAssignmentType !== EUserAssignment.CLUSTER
    ) {
      const assignmentType =
        permissions.mainAssignmentType === EUserAssignment.DIVISION
          ? 'Division'
          : 'Department';

      if (data.type === EProgressReportingType.INTERVAL) {
        OPs = OPs.filter(
          (OP) =>
            OP.entityType === assignmentType &&
            OP.entityId === permissions.mainAssignmentId,
        );
        externalOPs = [];
      }

      if (data.type === EProgressReportingType.EXTERNAL) {
        OPs = OPs.filter(
          (OP) =>
            OP.entityType !== assignmentType &&
            OP.entityId !== permissions.mainAssignmentId,
        );
      }
    }

    const sections = OPs.map((op) => {
      try {
        const entitiesSection: any = getEntitiesSection(op.sections)?.section;
        if (!op.sections || !entitiesSection || !entitiesSection.entities) {
          this.logger.warn(
            `OperationPlan ${op._id || op.id} is missing its entities section. Skipping.`,
          );
          return null;
        }
        return {
          sections: entitiesSection,
          entityId: op.entityId,
          entityType: op.entityType,
        };
      } catch (err) {
        this.logger.error(
          `Error accessing the entities section for OP ${op._id || op.id}:`,
          err,
        );
        return null;
      }
    }).filter(Boolean);
    const sectionEntities = sections.map((elem) => {
      return elem.sections.entities.map((entity: object) => ({
        ...entity,
        opEntityId: elem.entityId,
        opEntityType: elem.entityType,
      }));
    });

    let activities = [
      ...sectionEntities.filter((entities) => entities.length).flat(),
      ...this.filterActivitiesByUserId(externalOPs, user.id),
    ];

    if (data.status) {
      if (data.status === EStepStatus.COMPLETE) {
        activities = activities.filter(
          (activity) =>
            activity.info && activity.info.status === EStepStatus.COMPLETE,
        );
      } else {
        activities = this.filterInactiveActivities(activities);
      }
    }

    const departmentsIds = activities
      .map((activity) => {
        if (activity.type === 'DEPARTMENT') {
          return activity.id;
        }

        if (activity.opEntityType === EOperationPlanEntityType.DEPARTMENT) {
          return activity.opEntityId;
        }

        return null;
      })
      .filter((id) => !!id);
    const divisionsIds = activities
      .map((activity) =>
        activity.opEntityType === EOperationPlanEntityType.DIVISION
          ? activity.opEntityId
          : null,
      )
      .filter((id) => !!id);
    const departments =
      await this.departmentService.getAllByIds(departmentsIds);
    const divisions = await this.divisionService.getAllByIds(divisionsIds);

    const divisionsDepartments = { departments, divisions };
    return this.addResponsibleDepDiv(activities, divisionsDepartments);
  }

  async markAsComplete(user: User, stepId: number, data: MarkAsCompleteDto) {
    const stepSearchResult =
      await this.operationPlanRepository.findDocumentIdByStepId(stepId);

    if (!stepSearchResult.length) {
      throw new BadRequestException(
        PROGRESS_REPORTING_ERROR_VOCABULARY.STEP_NOT_FOUND,
      );
    }

    const [{ step, _id: documentIdRaw }] = stepSearchResult;
    const documentId = documentIdRaw.toString();
    if (step.info && step.info.status === EStepStatus.COMPLETE) {
      throw new BadRequestException(
        PROGRESS_REPORTING_ERROR_VOCABULARY.STEP_ALREADY_COMPLETED,
      );
    }

    const allowedStepsIds = await this.userCompletePermissions(user);
    if (!allowedStepsIds.includes(stepId)) {
      throw new ForbiddenException(
        PROGRESS_REPORTING_ERROR_VOCABULARY.ACCESS_TO_STEP_DENIED,
      );
    }

    const transaction = await this.sequelize.transaction();
    try {
      await this.workEntityStepInfoRepository.create(
        {
          stepId,
          status: EStepStatus.COMPLETE,
          ...data,
        },
        transaction,
      );
      const document = await this.operationPlanRepository.findOne(documentId);
      const entitiesSection: any = getEntitiesSection(
        document?.sections,
      )?.section;
      if (!document || !document.sections || !entitiesSection?.entities) {
        this.logger.error(
          `Document ${documentId} is missing its entities section. Cannot mark as complete.`,
        );
        throw new InternalServerErrorException('Document structure is invalid');
      }
      const updatedEntities = this.addInfoToStep(
        entitiesSection.entities,
        stepId,
        data,
      );
      entitiesSection.entities = this.updateActivitiesStatuses(updatedEntities);

      await this.operationPlanRepository.update(documentId, {
        sections: document.sections,
      } as unknown as OperationPlan);

      try {
        await this.updateDashBoardData();
      } catch (dashboardError) {
        this.logger.error('Error updating dashboard data', dashboardError);
      }

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(user);
      if (actorCtx) {
        const opEntityType = document.entityType;
        const opEntityId = document.entityId;
        const metadata = buildOpAuditMetadata({
          entityType: opEntityType,
          entityId: opEntityId,
          _id: documentId,
        });

        let divisionShortName: string | undefined;
        let departmentShortName: string | undefined;
        if (opEntityType === EOperationPlanEntityType.DIVISION) {
          const d = await this.divisionService.findById(opEntityId, false);
          divisionShortName = d?.shortName;
        } else if (opEntityType === EOperationPlanEntityType.DEPARTMENT) {
          const dep = await this.departmentService.findById(opEntityId, false);
          departmentShortName = dep?.shortName;
          if (dep?.divisionId) {
            metadata.divisionId = dep.divisionId;
          }
        }

        const stepContext = resolveStepActivityContext(document, stepId);

        this.auditLogService.logAction({
          entityType: EAuditEntity.PROGRESS_REPORTING,
          entityId: stepId,
          entityName: stepContext.activityName,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata,
          actionType: EAuditAction.COMPLETE_ACTIVITY,
          snapshot: {
            opPlanId: documentId,
            opPlanTitle: document.title,
            entityType: opEntityType,
            entityId: opEntityId,
            activityName: stepContext.activityName,
            ...(stepContext.parentActivityName
              ? { parentActivityName: stepContext.parentActivityName }
              : {}),
            ...(divisionShortName ? { divisionShortName } : {}),
            ...(departmentShortName ? { departmentShortName } : {}),
          },
          extra: {
            opPlanId: documentId,
            opPlanTitle: document.title,
            description: data.description,
            timeSpent: data.timeSpent,
            timeSpentUnit: data.timeSpentUnit,
            budgetSpent: data.budgetSpent,
          },
        });
      }
    } catch (error) {
      await transaction.rollback();

      this.logger.error('Failed to mark step as complete', error);

      if (error instanceof HttpException) {
        throw error;
      }

      throw new InternalServerErrorException(
        'Unexpected error occurred while completing the step',
      );
    }
  }

  private async getPermissionList(user: User) {
    let mainAssignmentId: number;
    let mainAssignmentType: EUserAssignment;

    user.roles.forEach((userRole) =>
      userRole.roleAssignments.forEach((roleAssignment) => {
        if (roleAssignment.isMainAssignment) {
          mainAssignmentId = roleAssignment.entityId;
          mainAssignmentType = roleAssignment.entityType;
        }
      }),
    );

    const isForbiddenRole =
      user.roles.length > 1 &&
      user.roles.every((userRole) => {
        if (userRole.role === ERole.PERSONAL_ASSISTANT) {
          const isPersonalAssistantInCluster = userRole.roleAssignments.some(
            (roleAssignment) =>
              roleAssignment.entityType === EUserAssignment.CLUSTER,
          );
          if (isPersonalAssistantInCluster) {
            return true;
          }
        }

        return [
          ERole.STANDARD_USER,
          ERole.EXECUTIVE,
          ERole.DELEGATED_AUTHORITY,
          ERole.SPECIAL_ASSISTANT,
        ].includes(userRole.role);
      });

    if (isForbiddenRole) {
      return {
        mainAssignmentId,
        mainAssignmentType,
        divisionsIds: [],
        departmentsIds: [],
        externalDivisionsIds: [],
        externalDepartmentsIds: [],
      };
    }

    const departmentsIds: number[] = [];
    const divisionsIds: number[] = [];

    for (const userRole of user.roles) {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.MANAGING_DIRECTOR,
          ERole.DIVISION_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(userRole.role)
      ) {
        const { divisionIds, departmentIds } =
          await this.permissionsForManagers(userRole);
        departmentsIds.push(...departmentIds);
        divisionsIds.push(...divisionIds);
      }

      if (
        [ERole.STANDARD_USER, ERole.PLATFORM_ADMINISTRATOR].includes(
          userRole.role,
        )
      ) {
        const { divisionIds, departmentIds } =
          await this.standardUserPermissions(userRole);
        departmentsIds.push(...departmentIds);
        divisionsIds.push(...divisionIds);
      }
    }

    const {
      allDivisionIdsWhereUserHasActivity,
      allDepartmentIdsWhereUserHasActivity,
    } = await this.operationPlanRepository.findAllEntitiesWhereUserHasActivity(
      user.id,
      PROGRESS_REPORTING_ALLOWED_STATUSES,
    );

    const finalExternalDivisions = allDivisionIdsWhereUserHasActivity.filter(
      (id) => !divisionsIds.includes(id),
    );
    const finalExternalDepartments =
      allDepartmentIdsWhereUserHasActivity.filter(
        (id) => !divisionsIds.includes(id),
      );

    return {
      mainAssignmentId,
      mainAssignmentType,
      divisionsIds: [...new Set(divisionsIds)],
      departmentsIds: [...new Set(departmentsIds)],
      externalDivisionsIds: [...new Set(finalExternalDivisions)].filter(
        (id) => !divisionsIds.includes(id),
      ),
      externalDepartmentsIds: [...new Set(finalExternalDepartments)].filter(
        (id) => !departmentsIds.includes(id),
      ),
    };
  }

  private async permissionsForManagers(role: UserRole) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      if (assignment.entityType === EUserAssignment.DEPARTMENT) {
        const { hasAnOpPlan, divisionId } =
          await this.departmentService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );

        if (hasAnOpPlan) {
          departmentIds.push(assignment.entityId);
        } else {
          const { hasAnOpPlan: divisionHasOP } =
            await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

          if (divisionHasOP) {
            divisionIds.push(divisionId);
          }
        }
      } else if (assignment.entityType === EUserAssignment.DIVISION) {
        const { hasAnOpPlan: divisionHasOP } =
          await this.divisionService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );

        if (divisionHasOP) {
          divisionIds.push(assignment.entityId);
        }

        const childrenDepartmentsIds =
          await this.departmentService.getDepartmentIdsByDivisionIdsArr([
            assignment.entityId,
          ]);
        for (const childDepartmentId of childrenDepartmentsIds) {
          const { hasAnOpPlan } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              childDepartmentId,
            );

          if (hasAnOpPlan) {
            departmentIds.push(childDepartmentId);
          }
        }
      }
    }

    return {
      divisionIds,
      departmentIds,
    };
  }

  private async standardUserPermissions(role: UserRole) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      if (assignment.entityType === EUserAssignment.DIVISION) {
        const { hasAnOpPlan: divisionHasOP } =
          await this.divisionService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );

        if (divisionHasOP) {
          divisionIds.push(assignment.entityId);
        }
      }

      if (assignment.entityType === EUserAssignment.DEPARTMENT) {
        const { hasAnOpPlan, divisionId } =
          await this.departmentService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );

        if (hasAnOpPlan) {
          departmentIds.push(assignment.entityId);
        } else {
          const { hasAnOpPlan: divisionHasOP } =
            await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

          if (divisionHasOP) {
            divisionIds.push(divisionId);
          }
        }
      }
    }

    return {
      divisionIds,
      departmentIds,
    };
  }

  async userCompletePermissions(user: User) {
    const stepsIds: number[] = [];

    for (const userRole of user.roles) {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.MANAGING_DIRECTOR,
          ERole.DIVISION_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(userRole.role)
      ) {
        const ids = await this.managersCompletePermissions(userRole);
        stepsIds.push(...ids);
      }

      if (
        [ERole.STANDARD_USER, ERole.PLATFORM_ADMINISTRATOR].includes(
          userRole.role,
        )
      ) {
        const ids = await this.operationPlanRepository.findStepsIdsByUserIds(
          [user.id],
          PROGRESS_REPORTING_ALLOWED_STATUSES,
        );
        stepsIds.push(...ids);
      }
    }

    return stepsIds;
  }

  private async managersCompletePermissions(userRole: UserRole) {
    const stepsIds: number[] = [];

    for (const assignment of userRole.roleAssignments) {
      if (assignment.entityType === EUserAssignment.DIVISION) {
        const divisionStepsIds =
          await this.operationPlanRepository.findStepsIdsByDivisionsIds(
            [assignment.entityId],
            PROGRESS_REPORTING_ALLOWED_STATUSES,
          );
        const childrenDepartmentsIds =
          await this.departmentService.getDepartmentIdsByDivisionIdsArr([
            assignment.entityId,
          ]);
        const departmentStepsIds =
          await this.operationPlanRepository.findStepsIdsByDepartmentsIds(
            childrenDepartmentsIds,
            PROGRESS_REPORTING_ALLOWED_STATUSES,
          );
        stepsIds.push(...divisionStepsIds);
        stepsIds.push(...departmentStepsIds);
      } else if (assignment.entityType === EUserAssignment.DEPARTMENT) {
        const departmentStepsId =
          await this.operationPlanRepository.findStepsIdsByDepartmentsIds(
            [assignment.entityId],
            PROGRESS_REPORTING_ALLOWED_STATUSES,
          );
        const usersIds = (
          await this.userRepository.getUsersByAssignment(
            assignment.entityId,
            EUserAssignment.DEPARTMENT,
          )
        ).map((user) => user.id);
        const usersStepsIds =
          await this.operationPlanRepository.findStepsIdsByUserIds(
            usersIds,
            PROGRESS_REPORTING_ALLOWED_STATUSES,
          );
        stepsIds.push(...departmentStepsId);
        stepsIds.push(...usersStepsIds);
      }
    }

    return stepsIds;
  }

  private addResponsibleDepDiv(
    activities: IActivityEntity[],
    depsDivs: { divisions: Division[]; departments: Department[] },
  ) {
    let responsibleDivision: Partial<Division> | null;
    let responsibleDepartment: Partial<Department> | null;

    function addDepDiv(activity: IActivityEntity) {
      if (activity && activity.item) {
        activity.item['responsibleDivision'] = responsibleDivision;
        activity.item['responsibleDepartment'] = responsibleDepartment;
      }

      if (activity && activity.children && activity.children.length) {
        const modifiedChildren = [];
        for (const child of activity.children) {
          const modifiedChild = addDepDiv(child);
          modifiedChildren.push(modifiedChild);
        }
        activity.children = modifiedChildren;
      }

      return activity;
    }

    return activities
      .map((elem) => {
        responsibleDivision = null;
        responsibleDepartment = null;

        if ((elem.type as string) === 'DEPARTMENT') {
          const dep = depsDivs.departments.find(
            (department) => department.id === elem['id'],
          );
          if (dep) {
            responsibleDepartment = {
              id: dep.id,
              shortName: dep.shortName,
              fullName: dep.fullName,
            };
          }
        } else {
          if (elem['opEntityType'] === EOperationPlanEntityType.DIVISION) {
            const div = depsDivs.divisions.find(
              (division) => division.id === elem['opEntityId'],
            );
            if (div) {
              responsibleDivision = {
                id: div.id,
                shortName: div.shortName,
                fullName: div.fullName,
              };
            }
          }

          if (elem['opEntityType'] === EOperationPlanEntityType.DEPARTMENT) {
            const dep = depsDivs.departments.find(
              (department) => department.id === elem['opEntityId'],
            );
            if (dep) {
              responsibleDepartment = {
                id: dep.id,
                shortName: dep.shortName,
                fullName: dep.fullName,
              };
            }
          }
        }

        return addDepDiv(elem);
      })
      .flat();
  }

  private addInfoToStep(
    entities: IActivityEntity[],
    stepId: number,
    info: MarkAsCompleteDto,
  ) {
    function findStepAndAdd(entity: IActivityEntity) {
      if (entity.type === 'STEP' && entity.item && entity.item.id == stepId) {
        entity.info = { ...info, status: EStepStatus.COMPLETE };
      }

      if (entity.children?.length) {
        const modifiedChildren = [];
        for (const child of entity.children) {
          const modifiedChild = findStepAndAdd(child);
          modifiedChildren.push(modifiedChild);
        }
        entity.children = modifiedChildren;
      }

      return entity;
    }

    return entities.map((entity) => findStepAndAdd(entity)).flat();
  }

  updateActivitiesStatuses(entities: IActivityEntity[]) {
    function updateStatus(entity: IActivityEntity) {
      if (entity.children?.length) {
        const modifiedChildren = [];
        for (const child of entity.children) {
          const modifiedChild = updateStatus(child);
          modifiedChildren.push(modifiedChild);
        }
        entity.children = modifiedChildren;
      }

      if (entity.type !== 'STEP' && entity.children.length) {
        const completedAll = entity.children.every(
          (child) => child.info && child.info.status === EStepStatus.COMPLETE,
        );

        if (completedAll) {
          entity.info = { status: EStepStatus.COMPLETE };
        } else {
          entity.info = { status: EStepStatus.INCOMPLETE };
        }
      }

      return entity;
    }

    return entities.map((entity) => updateStatus(entity)).flat();
  }

  private filterInactiveActivities(activities: IActivityEntity[]) {
    function filterInactive(activity: IActivityEntity) {
      if (activity.children.length) {
        activity.children = activity.children.filter(
          (child) =>
            !child.info ||
            !child.info.status ||
            child.info.status === EStepStatus.INCOMPLETE,
        );
        const modifiedChildren = [];
        for (const child of activity.children) {
          const modifiedChild = filterInactive(child);
          modifiedChildren.push(modifiedChild);
        }
        activity.children = modifiedChildren;
      }

      return activity;
    }

    return activities
      .map((activity) => filterInactive(activity))
      .filter(
        (activity) =>
          !activity.info ||
          !activity.info.status ||
          activity.info.status === EStepStatus.INCOMPLETE,
      )
      .flat();
  }

  private filterActivitiesByUserId(OPs: OperationPlan[], userId: number) {
    const sections = OPs.map((op) => ({
      sections: getEntitiesSection(op.sections)?.section as any,
      entityId: op.entityId,
      entityType: op.entityType,
    }));
    const sectionEntities = sections.map((elem) => {
      return (elem.sections?.entities ?? []).map((entity: object) => ({
        ...entity,
        opEntityId: elem.entityId,
        opEntityType: elem.entityType,
      }));
    });

    const activities = sectionEntities
      .filter((entities) => entities.length)
      .flat();
    function filter(activity: IActivityEntity) {
      let result = false;
      if (activity.children && activity.children.length) {
        const containUser = activity.children.some(
          (child) =>
            child.manpower && child.manpower.some((el) => el.id === userId),
        );
        if (containUser) {
          result = true;
        }

        for (const child of activity.children) {
          const childResult = filter(child);
          if (childResult) {
            result = true;
          }
        }
      }

      return result;
    }

    const filteredActivities = activities.filter(filter).flat();

    function removeForbiddenSteps(activity: IActivityEntity) {
      if (activity?.children?.length) {
        const childrenIsStep = activity.children.every(
          (child) => child.type === 'STEP',
        );
        if (childrenIsStep) {
          activity.children = activity.children.filter(
            (child) =>
              child.manpower && child.manpower.some((el) => el.id === userId),
          );
        }

        const modifiedChildren = [];
        for (const child of activity.children) {
          const modifiedChild = removeForbiddenSteps(child);
          modifiedChildren.push(modifiedChild);
        }
        activity.children = modifiedChildren;
      }

      if (activity?.type !== 'STEP' && !activity.children?.length) {
        return null;
      }

      return activity;
    }

    return filteredActivities
      .map((activity) => removeForbiddenSteps(activity))
      .flat()
      .map((activity) => {
        if (activity['children']) {
          activity['children'] = activity['children'].filter((child) => child);
        }
        return activity;
      });
  }

  /**
   * Fetches the `departmentId → divisionId` map for the department-scoped rows
   * across the collected dashboard datasets, in a single query, to backfill the
   * parent `division_id` on department rows (AOP-6797). Departments missing a
   * division (or absent from the DB) are omitted.
   */
  private async buildDepartmentDivisionMap(
    rows: {
      entity_type?: string;
      entity_id?: number;
      department_id?: number | null;
    }[],
  ): Promise<Map<number, number>> {
    const departmentIds = collectDashboardDepartmentIds(rows);
    if (!departmentIds.length) {
      return new Map();
    }
    const departments = await this.departmentService.getAllByIds(departmentIds);
    return new Map(
      departments
        .filter((d) => typeof d.divisionId === 'number')
        .map((d) => [d.id, d.divisionId]),
    );
  }

  private async updateDashBoardData() {
    const data = await this.operationPlanRepository.collectDashboardData();
    const itemsData =
      await this.operationPlanRepository.collectDashboardItemsData();
    const deptDivisionMap = await this.buildDepartmentDivisionMap([
      ...data,
      ...itemsData,
    ]);
    // Op-title → tier.id map for the BI rollup dual-write (AOP-6963): tier_id is
    // written alongside the four booleans, resolved once for the whole batch.
    const tierIdByTitle =
      await this.assessmentLevelService.getOpTitleToTierIdMap();

    await this.dashboardDataRepository.clearCollection();
    await this.dashboardDataRepository.bulkCreate(
      data.map((d) => {
        const tiers = d.tier ?? [];
        const manPower =
          d.manpower?.map((m) => m.id)?.filter((m) => typeof m === 'number') ??
          [];

        const { departmentId, divisionId } = resolveDashboardOrgIds(
          d.entity_type,
          d.entity_id,
          d.department_id,
          deptDivisionMap,
        );
        return {
          opplan_id: d.opplan_id.toString(),
          created_at: d.created_at ? new Date(d.created_at) : undefined,
          status: d.status,
          title: d.title,
          year: d.year,
          entity_type: d.entity_type,
          entity_id: d.entity_id,
          division_id: divisionId,
          department_id: departmentId,
          activity_id: d.activity_id,
          step_id: d.step_id,
          step_name: d.step_name,
          step_budget: d.step_budget,
          budget_spent: d.budget_spent,
          step_status: d.step_status,
          manpower_ids: manPower,
          tier_1: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_1),
          tier_25: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_2_5),
          tier_2: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_2),
          tier_3: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_3),
          tier_id: resolveTierId(tiers, tierIdByTitle),
          target_date: d.target_date ? new Date(d.target_date) : undefined,
          timeline: d.timeline,
          total_expenses: d.total_expenses,
        };
      }),
    );

    await this.dashboardItemsDataRepository.clearCollection();
    await this.dashboardItemsDataRepository.bulkCreate(
      itemsData.map((i) => {
        const tiers = i.tier ?? [];

        const { departmentId, divisionId } = resolveDashboardOrgIds(
          i.entity_type,
          i.entity_id,
          i.department_id,
          deptDivisionMap,
        );

        return {
          status: i.status,
          opplan_id: i.opplan_id.toString(),
          title: i.title,
          year: i.year,
          entity_type: i.entity_type,
          entity_id: i.entity_id,
          division_id: divisionId,
          department_id: departmentId,
          parent_object_id: i.parent_object_id,
          object_id: i.object_id,
          object_name: i.object_name,
          object_budget: i.object_budget,
          object_status: i.object_status,
          step_count: i.step_count,
          type: i.type,
          tier_1: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_1),
          tier_25: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_2_5),
          tier_2: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_2),
          tier_3: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_3),
          tier_id: resolveTierId(tiers, tierIdByTitle),
        };
      }),
    );

    await this.stuUserActivitiesRepository.clearCollection();
    await this.stuUserActivitiesRepository.fillData();

    await this.stuTableInfoRepository.clearCollection();
    await this.stuTableInfoRepository.fillData();

    await this.stuInternalActivitiesRepository.clearCollection();
    await this.stuInternalActivitiesRepository.fillData();

    await this.stuExternalActivitiesRepository.clearCollection();
    await this.stuExternalActivitiesRepository.fillData();

    await this.hdExternalActivitiesRepository.clearCollection();
    await this.hdExternalActivitiesRepository.fillData();

    await this.hdItemsDataRepository.clearCollection();
    await this.hdItemsDataRepository.fillData();

    await this.hdOtherActivitiesRepository.clearCollection();
    await this.hdOtherActivitiesRepository.fillData();

    await this.hdTopInfoRepository.clearCollection();
    await this.hdTopInfoRepository.fillData();

    await this.hdTotalActivitiesRepository.clearCollection();
    await this.hdTotalActivitiesRepository.fillData();

    await this.hdTableInfoRepository.clearCollection();
    await this.hdTableInfoRepository.fillData();

    await this.mdExternalActivitiesRepository.clearCollection();
    await this.mdExternalActivitiesRepository.fillData();

    await this.mdOtherActivitiesRepository.clearCollection();
    await this.mdOtherActivitiesRepository.fillData();

    await this.mdTotalActivitiesRepository.clearCollection();
    await this.mdTotalActivitiesRepository.fillData();

    await this.mdItemsDataRepository.clearCollection();
    await this.mdItemsDataRepository.fillData();

    await this.mdTableInfoRepository.clearCollection();
    await this.mdTableInfoRepository.fillData();

    await this.mdTopInfoRepository.clearCollection();
    await this.mdTopInfoRepository.fillData();

    await this.exItemsDataRepository.clearCollection();
    await this.exItemsDataRepository.fillData();

    await this.exGeneralMetricsRepository.clearCollection();
    await this.exGeneralMetricsRepository.fillData();

    await this.exTopInfoRepository.clearCollection();
    await this.exTopInfoRepository.fillData();
  }
}
