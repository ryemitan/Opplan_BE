import { Injectable } from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { User } from '@common/database/models/user.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ERole } from '@modules/user-role/enums/role.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';

@Injectable()
export class ProgressReportingService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
  ) {}

  async getList(user: User) {
    const OPs = await this.operationPlanRepository.findAll();
    const sections = OPs.map((op) => op.sections['section4']);
    const sectionEntities = sections.map((section) => section.entities);

    await this.getPermissionList(user);

    return sectionEntities.filter((entities) => entities.length);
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
    }

    return {
      divisionsIds,
      departmentsIds,
      mainAssignmentId,
      mainAssignmentType,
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
}
