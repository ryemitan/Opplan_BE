import { Injectable } from '@nestjs/common';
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

@Injectable()
export class ProgressReportingService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
  ) {}

  async getList(user: User, data: ProgressReportingListDto) {
    const permissions = await this.getPermissionList(user);
    const allOPs = await this.operationPlanRepository.findAll();

    const divisionsOps = allOPs.filter(
      (OP) =>
        OP.entityType === EOperationPlanEntityType.DIVISION &&
        permissions.divisionsIds.includes(OP.entityId),
    );
    const departmentsOps = allOPs.filter(
      (OP) =>
        OP.entityType === EOperationPlanEntityType.DEPARTMENT &&
        permissions.departmentsIds.includes(OP.entityId),
    );

    let OPs = [...divisionsOps, ...departmentsOps];

    if (data.year) {
      OPs = OPs.filter((OP) => OP.year === data.year);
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

    return sectionEntities.filter((entities) => entities.length).flat();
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

    return {
      mainAssignmentId,
      mainAssignmentType,
      divisionsIds: [...new Set(divisionsIds)],
      departmentsIds: [...new Set(departmentsIds)],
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
        }

        const { hasAnOpPlan: divisionHasOP } =
          await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

        if (divisionHasOP) {
          divisionIds.push(divisionId);
        }
      }
    }

    return {
      divisionIds,
      departmentIds,
    };
  }
}
