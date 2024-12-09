import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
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
import { ActivityRepository } from '@modules/activity/repositories/activity-repository';
import { Activity } from '@common/database/models/activity.model';
import { MarkAsCompleteDto } from '@modules/progress-reporting/dto/mark-as-complete.dto';
import { PROGRESS_REPORTING_ERROR_VOCABULARY } from '@common/error-vocabularies/progress-reporting.error';
import { StepInfoRepository } from '@modules/progress-reporting/step-info.repository';
import { Sequelize } from 'sequelize-typescript';
import { EStepStatus } from '@modules/progress-reporting/enums/step-status.enum';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { UserRepository } from '@modules/user/user.repository';

@Injectable()
export class ProgressReportingService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
    private readonly activityRepository: ActivityRepository,
    private readonly stepInfoRepository: StepInfoRepository,
    private readonly userRepository: UserRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async getList(user: User, data: ProgressReportingListDto) {
    const permissions = await this.getPermissionList(user);
    const allOPs = await this.operationPlanRepository.findAll();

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

    const sections = OPs.map((op) => op.sections['section4']);
    const sectionEntities = sections.map((section) => section.entities);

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

    const activitiesIds = this.getActivityIds(activities);
    const activitiesWithEntities =
      await this.activityRepository.findAllWithEntities(activitiesIds);
    return this.addResponsibleDepDiv(activities, activitiesWithEntities);
  }

  async markAsComplete(user: User, stepId: number, data: MarkAsCompleteDto) {
    const stepSearchResult =
      await this.operationPlanRepository.findDocumentIdByStepId(stepId);

    if (!stepSearchResult.length) {
      throw new BadRequestException(
        PROGRESS_REPORTING_ERROR_VOCABULARY.STEP_NOT_FOUND,
      );
    }

    const [{ step, _id: documentId }] = stepSearchResult;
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
      await this.stepInfoRepository.create(
        {
          stepId,
          status: EStepStatus.COMPLETE,
          ...data,
        },
        transaction,
      );
      const document = await this.operationPlanRepository.findOne(documentId);
      const updatedEntities = this.addInfoToStep(
        document.sections['section4'].entities,
        stepId,
        data,
      );
      document.sections['section4'].entities =
        this.updateActivitiesStatuses(updatedEntities);

      await this.operationPlanRepository.update(documentId, {
        sections: document.sections,
      } as unknown as OperationPlan);

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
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
        const ids = await this.operationPlanRepository.findStepsIdsByUserIds([
          user.id,
        ]);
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
          await this.operationPlanRepository.findStepsIdsByDivisionsIds([
            assignment.entityId,
          ]);
        const childrenDepartmentsIds =
          await this.departmentService.getDepartmentIdsByDivisionIdsArr([
            assignment.entityId,
          ]);
        const departmentStepsIds =
          await this.operationPlanRepository.findStepsIdsByDepartmentsIds(
            childrenDepartmentsIds,
          );
        stepsIds.push(...divisionStepsIds);
        stepsIds.push(...departmentStepsIds);
      } else if (assignment.entityType === EUserAssignment.DEPARTMENT) {
        const departmentStepsId =
          await this.operationPlanRepository.findStepsIdsByDepartmentsIds([
            assignment.entityId,
          ]);
        const usersIds = (
          await this.userRepository.getUsersByAssignment(
            assignment.entityId,
            EUserAssignment.DEPARTMENT,
          )
        ).map((user) => user.id);
        const usersStepsIds =
          await this.operationPlanRepository.findStepsIdsByUserIds(usersIds);
        stepsIds.push(...departmentStepsId);
        stepsIds.push(...usersStepsIds);
      }
    }

    return stepsIds;
  }

  private getActivityIds(entities: IActivityEntity[]) {
    function getEntityIds(entity: IActivityEntity) {
      const ids = [];

      if (entity.type !== 'STEP' && entity.item) {
        ids.push(entity.item.id);
      }

      if (entity.children.length) {
        const childrenIds = [];
        for (const child of entity.children) {
          const childIds = getEntityIds(child);
          childrenIds.push(...childIds);
        }
        ids.push(...childrenIds);
      }

      return ids;
    }
    return entities.map((elem) => getEntityIds(elem)).flat();
  }

  private addResponsibleDepDiv(
    activities: IActivityEntity[],
    depsDivs: Activity[],
  ) {
    function addDepDiv(
      activity: IActivityEntity,
      activitiesWithDivDep: Activity[],
    ) {
      if (activity.type !== 'STEP' && activity.item) {
        const activityWithDivDep = activitiesWithDivDep.find(
          (elem) => elem.id === activity.item.id,
        );
        if (activityWithDivDep) {
          const { responsibleDivisions, responsibleDepartments } =
            activityWithDivDep;
          activity.item['responsibleDivisions'] = responsibleDivisions;
          activity.item['responsibleDepartments'] = responsibleDepartments;
        } else {
          activity.item['responsibleDivisions'] = [];
          activity.item['responsibleDepartments'] = [];
        }
      }

      if (activity.children.length) {
        const modifiedChildren = [];
        for (const child of activity.children) {
          const modifiedChild = addDepDiv(child, activitiesWithDivDep);
          modifiedChildren.push(modifiedChild);
        }
        activity.children = modifiedChildren;
      }

      return activity;
    }
    return activities.map((elem) => addDepDiv(elem, depsDivs)).flat();
  }

  private addInfoToStep(
    entities: IActivityEntity[],
    stepId: number,
    info: MarkAsCompleteDto,
  ) {
    function findStepAndAdd(entity: IActivityEntity) {
      if (entity.type === 'STEP' && entity.item.id == stepId) {
        entity.info = { ...info, status: EStepStatus.COMPLETE };
      }

      if (entity.children.length) {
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
      if (entity.children.length) {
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
    const sections = OPs.map((op) => op.sections['section4']);
    const sectionEntities = sections.map((section) => section.entities);

    const activities = sectionEntities
      .filter((entities) => entities.length)
      .flat();
    function filter(activity: IActivityEntity) {
      let result = false;
      if (activity.children.length) {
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
      if (activity.children.length) {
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

      return activity;
    }

    return filteredActivities
      .map((activity) => removeForbiddenSteps(activity))
      .flat();
  }
}
