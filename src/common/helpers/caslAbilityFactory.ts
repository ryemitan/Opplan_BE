import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  ActivityPermissionEntity,
  AssessmentLevelPermissionEntity,
  AuditLogPermissionEntity,
  ClusterPermissionEntity,
  DepartmentPermissionEntity,
  DivisionPermissionEntity,
  JobTitlePermissionEntity,
  MeasurePermissionEntity,
  ObjectivePermissionEntity,
  OperationPlanPermissionEntity,
  OperationPlanReviewPermissionEntity,
  PermissionEntity,
  ProgressReportingPermissionEntity,
  TargetTypePermissionEntity,
  TierPermissionEntity,
  UnitPermissionEntity,
  UserPermissionEntity,
  SystemSettingsPermissionEntity,
  UserGuidePermissionEntity,
  FAQPermissionEntity,
  OPActivityDuplicatePermissionEntity,
  WorkProgramPermissionEntity,
  WorkEntityPermissionEntity,
  CrrPermissionEntity,
  SubsidiaryPermissionEntity,
  OpPlanTemplatePermissionEntity,
} from '@common/permissions/entities';
import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { DepartmentService } from '@modules/department/department.service';
import { InjectModel } from '@nestjs/sequelize';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { Op } from 'sequelize';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import {
  ObjectiveTierResolver,
  tierIdsAtRungFrom,
} from '@modules/assessment-level/objective-tier.resolver';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';

/**
 * The objective tier-id sets the CASL rules scope by, keyed on the org-level
 * rung (AOP-1234 Phase 4). Retired tiers are included — an objective on a
 * retired tier still needs its permission scope resolved.
 *
 * Named by rung rather than by the legacy tiers that used to occupy each one:
 * every tier at a rung lands in its set, so a name like `tier2Ids` misread as a
 * hardcoded id-6 scope when the derivation had long since stopped being one.
 */
interface ObjectiveTierScope {
  /** Tiers at the Division / Standalone-Department rung (legacy: Tier 2). */
  divisionRungTierIds: number[];
  /** Tiers at the Reporting-Department rung (legacy: Tier 2.5). */
  reportingRungTierIds: number[];
}

@Injectable()
export class CaslAbilityFactory {
  constructor(
    private readonly departmentService: DepartmentService,
    @InjectModel(ObjectiveToDepartment)
    private readonly objectiveToDepartment: typeof ObjectiveToDepartment,
    @InjectModel(ObjectiveToDivision)
    private readonly objectiveToDivision: typeof ObjectiveToDivision,
    private readonly objectiveTierResolver: ObjectiveTierResolver,
  ) {}

  /**
   * Both rung views from a single `listObjectiveTiers` read, rather than one
   * query per rung.
   */
  private async resolveObjectiveTierScope(): Promise<ObjectiveTierScope> {
    const tiers = await this.objectiveTierResolver.listObjectiveTiers();
    return {
      divisionRungTierIds: tierIdsAtRungFrom(
        tiers,
        EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        true,
      ),
      reportingRungTierIds: tierIdsAtRungFrom(
        tiers,
        EObjectiveRung.REPORTING_DEPARTMENT,
        true,
      ),
    };
  }

  private async getObjectiveIdsByDepartmentIds(departmentIds: number[]) {
    const objectives = await this.objectiveToDepartment.findAll({
      where: {
        departmentId: {
          [Op.in]: departmentIds,
        },
      },
      attributes: ['objectiveId'],
    });

    return objectives.map((objective) => objective.objectiveId);
  }

  private async getObjectiveIdsByDivisionIds(divisionIds: number[]) {
    const objectives = await this.objectiveToDivision.findAll({
      where: {
        divisionId: {
          [Op.in]: divisionIds,
        },
      },
      attributes: ['objectiveId'],
    });

    return objectives.map((objective) => objective.objectiveId);
  }

  getUserRolesWithAccessToEntity(
    user: User,
    rolesWithAccessToEntityArr: string[],
  ) {
    return user.roles.filter((role) =>
      rolesWithAccessToEntityArr.includes(role.role),
    );
  }

  findPersonalAssistantRole(userRolesWithAccessToEntity: UserRole[]) {
    return userRolesWithAccessToEntity.find(
      (role) => role.role === ERole.PERSONAL_ASSISTANT,
    );
  }

  findPlatformAdministratorOrExecutiveOrDelegatedAuthorityRole(
    userRolesWithAccessToEntity: UserRole[],
  ) {
    return userRolesWithAccessToEntity.find((role) =>
      [
        ERole.PLATFORM_ADMINISTRATOR,
        ERole.EXECUTIVE,
        ERole.DELEGATED_AUTHORITY,
      ].includes(role.role),
    );
  }

  findDivisionAdministratorOrManagingDirectorRole(
    userRolesWithAccessToEntity: UserRole[],
  ) {
    return userRolesWithAccessToEntity.find((role) =>
      [ERole.DIVISION_ADMINISTRATOR, ERole.MANAGING_DIRECTOR].includes(
        role.role,
      ),
    );
  }

  findDepartmentAdministratorOrHeadRole(
    userRolesWithAccessToEntity: UserRole[],
  ) {
    return userRolesWithAccessToEntity.find((role) =>
      [
        ERole.DEPARTMENT_ADMINISTRATOR,
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
      ].includes(role.role),
    );
  }

  /**
   * Grants for the two bodyless objective lifecycle actions (AOP-1234 follow-up
   * bug fix). Scoped by **objective id only**, deliberately carrying no `tierId`
   * condition:
   *
   *  - the guard cannot supply a `tierId` for these routes (no request body), and
   *    a condition on a field the subject never has can never match — that is the
   *    bug being fixed;
   *  - the `tierId` on the UPDATE grants is the *target* rung from the payload,
   *    so it exists to police rung CHANGES. Retiring never changes an objective's
   *    rung, so there is nothing here for it to guard.
   *
   * Org scoping is the same as `DELETE`: you may act on an objective linked to a
   * division or department you hold. Cluster-rung objectives have no such linkage
   * and so stay out of reach for everyone but Platform Admin — matching the
   * authoring scope these roles already have.
   *
   * One implementation for both actions on purpose: the surrounding switch grew
   * to ~900 lines by copy-pasting near-identical blocks per action, and two more
   * copies would make the next change worse.
   */
  private async grantObjectiveRetirementAbility(
    action:
      | EPermissionAction.RETIRE_OBJECTIVE
      | EPermissionAction.REACTIVATE_OBJECTIVE,
    userRolesWithAccess: UserRole[],
    can: any,
  ): Promise<void> {
    if (
      userRolesWithAccess.some(
        (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
      )
    ) {
      can(action, ObjectivePermissionEntity);
      return;
    }

    const scopeToObjectiveIds = (objectiveIds: number[]) =>
      can(action, ObjectivePermissionEntity, {
        objectiveIds: { $in: objectiveIds },
      });

    // MD / Division Administrator — their division, plus the departments under it
    // (which is where reporting-rung objectives hang).
    const divisionLevelRole =
      this.findDivisionAdministratorOrManagingDirectorRole(userRolesWithAccess);

    if (divisionLevelRole) {
      const divisionIds = divisionLevelRole.roleAssignments.map(
        (assignment) => assignment.entityId,
      );
      const departmentIds =
        await this.departmentService.getDepartmentIdsByDivisionIdsArr(
          divisionIds,
        );

      scopeToObjectiveIds(await this.getObjectiveIdsByDivisionIds(divisionIds));
      scopeToObjectiveIds(
        await this.getObjectiveIdsByDepartmentIds(departmentIds),
      );
    }

    // HoD / Department Administrator — their own department.
    const departmentLevelRole =
      this.findDepartmentAdministratorOrHeadRole(userRolesWithAccess);

    if (departmentLevelRole) {
      scopeToObjectiveIds(
        await this.getObjectiveIdsByDepartmentIds(
          departmentLevelRole.roleAssignments.map(
            (assignment) => assignment.entityId,
          ),
        ),
      );
    }

    // Personal Assistant — scoped by whichever entity type they are assigned to.
    // NOTE this intentionally does NOT mirror the DELETE case, whose DEPARTMENT
    // arm grants `CREATE` inside the DELETE branch (a copy-paste slip that makes
    // it dead code, so a department-assigned PA silently cannot delete). Carrying
    // that across would ship a grant that can never be checked; the slip itself
    // is left alone as a separate pre-existing issue.
    const personalAssistantRole =
      this.findPersonalAssistantRole(userRolesWithAccess);

    if (personalAssistantRole) {
      const paDivisionIds = personalAssistantRole.roleAssignments
        .filter(
          (assignment) => assignment.entityType === EUserAssignment.DIVISION,
        )
        .map((assignment) => assignment.entityId);
      const paDepartmentIds = personalAssistantRole.roleAssignments
        .filter(
          (assignment) => assignment.entityType === EUserAssignment.DEPARTMENT,
        )
        .map((assignment) => assignment.entityId);

      if (paDivisionIds.length) {
        scopeToObjectiveIds(
          await this.getObjectiveIdsByDivisionIds(paDivisionIds),
        );
        scopeToObjectiveIds(
          await this.getObjectiveIdsByDepartmentIds(
            await this.departmentService.getDepartmentIdsByDivisionIdsArr(
              paDivisionIds,
            ),
          ),
        );
      }
      if (paDepartmentIds.length) {
        scopeToObjectiveIds(
          await this.getObjectiveIdsByDepartmentIds(paDepartmentIds),
        );
      }
    }
  }

  // ERole.MANAGING_DIRECTOR && DIVISION_ADMINISTRATOR
  async defineRoleGroupTwoAbilityToObjective(
    userRole: UserRole,
    can: any,
    tierScope: ObjectiveTierScope,
  ) {
    const divisionIds = userRole.roleAssignments.map(
      (assignment) => assignment.entityId,
    );

    can(EPermissionAction.CREATE, ObjectivePermissionEntity, {
      tierId: { $in: tierScope.divisionRungTierIds },
      divisionIds: { $in: divisionIds },
    });

    // Departments under divisions can create Tier 2.5 objectives
    can(EPermissionAction.CREATE, ObjectivePermissionEntity, {
      tierId: { $in: tierScope.reportingRungTierIds },
      departmentIds: {
        $in: await this.departmentService.getDepartmentIdsByDivisionIdsArr(
          divisionIds,
        ),
      },
    });
  }

  // ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT && DEPARTMENT_ADMINISTRATOR
  async defineRoleGroupOneAbilityToObjective(
    userRole: UserRole,
    can: any,
    tierScope: ObjectiveTierScope,
  ) {
    const departmentIds = userRole.roleAssignments.map(
      (assignment) => assignment.entityId,
    );

    // Departments can create Tier 2 objectives (if directly under cluster)
    can(EPermissionAction.CREATE, ObjectivePermissionEntity, {
      tierId: { $in: tierScope.divisionRungTierIds },
      departmentIds: { $in: departmentIds },
    });

    // Departments can create Tier 2.5 objectives (if under division)
    can(EPermissionAction.CREATE, ObjectivePermissionEntity, {
      tierId: { $in: tierScope.reportingRungTierIds },
      departmentIds: { $in: departmentIds },
    });
  }

  definePlatformAdminPermissionsIfAdmin(
    user: User,
    can: any,
    action: EPermissionAction,
    entity: PermissionEntity,
  ) {
    if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
      can(action, entity);
    }
  }

  async defineAbility(
    user: User,
    entity: PermissionEntity,
    action: EPermissionAction,
  ) {
    const { can, cannot, build } = new AbilityBuilder(createMongoAbility);

    switch (entity) {
      case ActivityPermissionEntity:
        const rolesWithAccessToActivity = [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.MANAGING_DIRECTOR,
          ERole.DIVISION_ADMINISTRATOR,
          ERole.EXECUTIVE,
          ERole.DELEGATED_AUTHORITY,
          ERole.PERSONAL_ASSISTANT,
          ERole.PLATFORM_ADMINISTRATOR,
        ];

        const usersRolesWithAccessToActivity =
          this.getUserRolesWithAccessToEntity(user, rolesWithAccessToActivity);

        const personalAssistantRole = this.findPersonalAssistantRole(
          usersRolesWithAccessToActivity,
        );

        if (
          usersRolesWithAccessToActivity.length === 1 &&
          personalAssistantRole
        ) {
          const personalAssistantInDivision =
            personalAssistantRole.roleAssignments.find(
              (roleAssignment) =>
                roleAssignment.entityType === EUserAssignment.DIVISION,
            );

          const personalAssistantInDepartment =
            personalAssistantRole.roleAssignments.find(
              (roleAssignment) =>
                roleAssignment.entityType === EUserAssignment.DEPARTMENT,
            );

          if (!personalAssistantInDivision && !personalAssistantInDepartment) {
            throw new ForbiddenException();
          }
        }

        const nonExecutiveActivityRoles = usersRolesWithAccessToActivity.filter(
          (role) =>
            ![ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(role.role),
        );
        if (nonExecutiveActivityRoles.length) {
          this.assignAllActions(can, [ActivityPermissionEntity]);
        }
        if (
          usersRolesWithAccessToActivity.some((role) =>
            [ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(role.role),
          )
        ) {
          can(EPermissionAction.VIEW, ActivityPermissionEntity);
        }
        const adminRoles = this.getUserRolesWithAccessToEntity(user, [
          ERole.EXECUTIVE,
          ERole.PLATFORM_ADMINISTRATOR,
          ERole.DELEGATED_AUTHORITY,
        ]);
        if (adminRoles.length) {
          can(
            EPermissionAction.CAN_GET_ENTITIES_FOR_ACTIVITIES,
            ActivityPermissionEntity,
          );
        }
        break;
      case AssessmentLevelPermissionEntity:
        if (
          user.roles.some((el) =>
            [
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.EXECUTIVE,
              ERole.DELEGATED_AUTHORITY,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(
            EPermissionAction.MANIPULATE_ASSESSMENT_LEVEL,
            AssessmentLevelPermissionEntity,
          );
        }
        break;
      case TierPermissionEntity:
        // Managed Tiers (AOP-1234) are Platform-Admin only for every action —
        // deliberately NOT the broad MANIPULATE_ASSESSMENT_LEVEL grant above.
        [
          EPermissionAction.VIEW_TIER,
          EPermissionAction.CREATE_TIER,
          EPermissionAction.UPDATE_TIER,
          EPermissionAction.DELETE_TIER,
          EPermissionAction.RETIRE_TIER,
          EPermissionAction.REACTIVATE_TIER,
        ].forEach((action) =>
          this.definePlatformAdminPermissionsIfAdmin(
            user,
            can,
            action,
            TierPermissionEntity,
          ),
        );
        break;
      case ClusterPermissionEntity:
        this.definePlatformAdminPermissionsIfAdmin(
          user,
          can,
          EPermissionAction.MANIPULATE_CLUSTER,
          ClusterPermissionEntity,
        );
        break;
      case DepartmentPermissionEntity:
        this.definePlatformAdminPermissionsIfAdmin(
          user,
          can,
          EPermissionAction.MANIPULATE_DEPARTMENT,
          DepartmentPermissionEntity,
        );

        // AOP-4875 P4: promote Department -> Division is Platform-Admin only.
        this.definePlatformAdminPermissionsIfAdmin(
          user,
          can,
          EPermissionAction.CONVERT,
          DepartmentPermissionEntity,
        );

        if (
          user.roles.some((el) =>
            [
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.EXECUTIVE,
              ERole.DELEGATED_AUTHORITY,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.VIEW_DEPARTMENT, DepartmentPermissionEntity);
        }
        break;
      case DivisionPermissionEntity:
        this.definePlatformAdminPermissionsIfAdmin(
          user,
          can,
          EPermissionAction.MANIPULATE_DIVISION,
          DivisionPermissionEntity,
        );

        // AOP-4875 — demote Division -> Department (Platform Admin only).
        this.definePlatformAdminPermissionsIfAdmin(
          user,
          can,
          EPermissionAction.CONVERT,
          DivisionPermissionEntity,
        );

        if (
          user.roles.some((el) =>
            [
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.EXECUTIVE,
              ERole.DELEGATED_AUTHORITY,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.VIEW_DIVISION, DivisionPermissionEntity);
        }

        break;

      case SubsidiaryPermissionEntity:
        if (
          user.roles.some((el) =>
            [ERole.PLATFORM_ADMINISTRATOR].includes(el.role),
          )
        ) {
          can(EPermissionAction.VIEW, SubsidiaryPermissionEntity);
          can(
            EPermissionAction.MANIPULATE_SUBSIDIARY,
            SubsidiaryPermissionEntity,
          );
        }

        break;
      case JobTitlePermissionEntity:
        if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
          can(EPermissionAction.MANIPULATE_JOB_TILE, JobTitlePermissionEntity);
          can(EPermissionAction.VIEW_JOB_TILE, JobTitlePermissionEntity);
        }

        if (
          user.roles.some((el) =>
            [
              ERole.STANDARD_USER,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.VIEW_JOB_TILE, JobTitlePermissionEntity);
        }

        break;
      case MeasurePermissionEntity:
        if (
          user.roles.some((el) =>
            [
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.MANIPULATE_MEASURE, MeasurePermissionEntity);
          can(EPermissionAction.VIEW, MeasurePermissionEntity);
        }
        if (
          user.roles.some((el) =>
            [ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(el.role),
          )
        ) {
          can(EPermissionAction.VIEW, MeasurePermissionEntity);
        }
        break;
      case ObjectivePermissionEntity:
        const rolesWithAccessToObjective = [
          ERole.MANAGING_DIRECTOR,
          ERole.DIVISION_ADMINISTRATOR,
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.EXECUTIVE,
          ERole.PLATFORM_ADMINISTRATOR,
          ERole.DELEGATED_AUTHORITY,
          ERole.PERSONAL_ASSISTANT,
        ];

        const usersRolesWithAccessToObjective =
          this.getUserRolesWithAccessToEntity(user, rolesWithAccessToObjective);

        const personalAssistant = this.findPersonalAssistantRole(
          usersRolesWithAccessToObjective,
        );

        if (usersRolesWithAccessToObjective.length === 1 && personalAssistant) {
          const divisionPersonalAssistant =
            personalAssistant.roleAssignments.find(
              (roleAssignment) =>
                roleAssignment.entityType === EUserAssignment.DIVISION,
            );

          const departmentPersonalAssistant =
            personalAssistant.roleAssignments.find(
              (roleAssignment) =>
                roleAssignment.entityType === EUserAssignment.DEPARTMENT,
            );

          if (!divisionPersonalAssistant && !departmentPersonalAssistant) {
            throw new ForbiddenException();
          }
        }

        if (usersRolesWithAccessToObjective.length) {
          // AOP-1234 Phase 4: the mutating rules below are keyed on the org-level
          // → objective-assessment-level-id sets instead of the hardcoded legacy
          // ids (5/6/7), so a new tier at a given rung inherits the same role
          // scope. VIEW grants all objectives unconditionally, so skip the lookup
          // on that hot path.
          const tierScope: ObjectiveTierScope =
            action === EPermissionAction.VIEW
              ? { divisionRungTierIds: [], reportingRungTierIds: [] }
              : await this.resolveObjectiveTierScope();

          switch (action) {
            case EPermissionAction.CREATE:
              if (
                usersRolesWithAccessToObjective.some(
                  (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
                )
              ) {
                can(EPermissionAction.CREATE, entity);
                break;
              }

              const roleGroupTwoRole =
                this.findDivisionAdministratorOrManagingDirectorRole(
                  usersRolesWithAccessToObjective,
                );

              if (roleGroupTwoRole) {
                await this.defineRoleGroupTwoAbilityToObjective(
                  roleGroupTwoRole,
                  can,
                  tierScope,
                );
              }

              const roleGroupOneRole =
                this.findDepartmentAdministratorOrHeadRole(
                  usersRolesWithAccessToObjective,
                );

              if (roleGroupOneRole) {
                await this.defineRoleGroupOneAbilityToObjective(
                  roleGroupOneRole,
                  can,
                  tierScope,
                );
              }

              const personalAssistantRole = this.findPersonalAssistantRole(
                usersRolesWithAccessToObjective,
              );

              if (personalAssistantRole) {
                for (const assignment of personalAssistantRole.roleAssignments) {
                  switch (assignment.entityType) {
                    case EUserAssignment.DIVISION:
                      await this.defineRoleGroupTwoAbilityToObjective(
                        personalAssistantRole,
                        can,
                        tierScope,
                      );
                      break;
                    case EUserAssignment.DEPARTMENT:
                      await this.defineRoleGroupOneAbilityToObjective(
                        personalAssistantRole,
                        can,
                        tierScope,
                      );
                      break;
                    default:
                      break;
                  }
                }
              }

              break;
            case EPermissionAction.UPDATE:
              if (
                usersRolesWithAccessToObjective.some(
                  (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
                )
              ) {
                can(EPermissionAction.UPDATE, entity);
                break;
              }

              const roleGroupTwoForUpdateRole =
                this.findDivisionAdministratorOrManagingDirectorRole(
                  usersRolesWithAccessToObjective,
                );

              if (roleGroupTwoForUpdateRole) {
                const divisionIds =
                  roleGroupTwoForUpdateRole.roleAssignments.map(
                    (assignment) => assignment.entityId,
                  );

                const departmentIds =
                  await this.departmentService.getDepartmentIdsByDivisionIdsArr(
                    divisionIds,
                  );

                can(EPermissionAction.UPDATE, ObjectivePermissionEntity, {
                  tierId: { $in: tierScope.divisionRungTierIds },
                  objectiveIds: {
                    $in: await this.getObjectiveIdsByDivisionIds(divisionIds),
                  },
                });

                // Departments under divisions can update Tier 2.5 objectives
                can(EPermissionAction.UPDATE, ObjectivePermissionEntity, {
                  tierId: { $in: tierScope.reportingRungTierIds },
                  objectiveIds: {
                    $in: await this.getObjectiveIdsByDepartmentIds(
                      departmentIds,
                    ),
                  },
                });
              }

              const roleGroupOneRoleUpdate =
                this.findDepartmentAdministratorOrHeadRole(
                  usersRolesWithAccessToObjective,
                );

              if (roleGroupOneRoleUpdate) {
                const roleGroupOneDepartmentIds =
                  roleGroupOneRoleUpdate.roleAssignments.map(
                    (assignment) => assignment.entityId,
                  );
                const roleGroupOneObjectiveIds =
                  await this.getObjectiveIdsByDepartmentIds(
                    roleGroupOneDepartmentIds,
                  );

                // Departments can update Tier 2 objectives (if directly under cluster)
                can(EPermissionAction.UPDATE, ObjectivePermissionEntity, {
                  tierId: { $in: tierScope.divisionRungTierIds },
                  objectiveIds: { $in: roleGroupOneObjectiveIds },
                });

                // Departments can update Tier 2.5 objectives (if under division).
                // This companion grant was missing: CREATE has covered both rungs
                // since AOP-1234 P4 (see the pair in
                // `defineRoleGroupOneAbilityToObjective`), so a Head of Department
                // could create a reporting-rung objective and then get a 403
                // editing it. The objective-id scope is identical — only the
                // permitted target rung differs.
                can(EPermissionAction.UPDATE, ObjectivePermissionEntity, {
                  tierId: { $in: tierScope.reportingRungTierIds },
                  objectiveIds: { $in: roleGroupOneObjectiveIds },
                });
              }

              const personalAssistantRoleUpdate =
                this.findPersonalAssistantRole(usersRolesWithAccessToObjective);

              if (personalAssistantRoleUpdate) {
                for (const assignment of personalAssistantRoleUpdate.roleAssignments) {
                  switch (assignment.entityType) {
                    case EUserAssignment.DIVISION:
                      const divisionIds =
                        roleGroupTwoForUpdateRole.roleAssignments.map(
                          (assignment) => assignment.entityId,
                        );

                      const departmentIds =
                        await this.departmentService.getDepartmentIdsByDivisionIdsArr(
                          divisionIds,
                        );

                      can(EPermissionAction.UPDATE, ObjectivePermissionEntity, {
                        tierId: { $in: tierScope.divisionRungTierIds },
                        objectiveIds: {
                          $in: await this.getObjectiveIdsByDivisionIds(
                            divisionIds,
                          ),
                        },
                      });

                      // Departments under divisions can update Tier 2.5 objectives
                      can(EPermissionAction.UPDATE, ObjectivePermissionEntity, {
                        tierId: { $in: tierScope.reportingRungTierIds },
                        objectiveIds: {
                          $in: await this.getObjectiveIdsByDepartmentIds(
                            departmentIds,
                          ),
                        },
                      });
                      break;
                    case EUserAssignment.DEPARTMENT:
                      const departmentIdsPA =
                        personalAssistantRoleUpdate.roleAssignments.map(
                          (assignment) => assignment.entityId,
                        );

                      // Departments can create Tier 2 objectives (if directly under cluster)
                      can(EPermissionAction.CREATE, ObjectivePermissionEntity, {
                        tierId: { $in: tierScope.divisionRungTierIds },
                        departmentIds: { $in: departmentIdsPA },
                      });

                      // Departments can create Tier 2.5 objectives (if under division)
                      can(EPermissionAction.CREATE, ObjectivePermissionEntity, {
                        tierId: { $in: tierScope.reportingRungTierIds },
                        departmentIds: { $in: departmentIdsPA },
                      });
                      break;
                    default:
                      break;
                  }
                }
              }
              break;
            case EPermissionAction.DELETE:
              if (
                usersRolesWithAccessToObjective.some(
                  (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
                )
              ) {
                can(EPermissionAction.DELETE, entity);
                break;
              }

              const roleGroupTwoForRoleDelete =
                this.findDivisionAdministratorOrManagingDirectorRole(
                  usersRolesWithAccessToObjective,
                );

              if (roleGroupTwoForRoleDelete) {
                const divisionIds =
                  roleGroupTwoForRoleDelete.roleAssignments.map(
                    (assignment) => assignment.entityId,
                  );

                const departmentIds =
                  await this.departmentService.getDepartmentIdsByDivisionIdsArr(
                    divisionIds,
                  );

                can(EPermissionAction.DELETE, ObjectivePermissionEntity, {
                  objectiveIds: {
                    $in: await this.getObjectiveIdsByDepartmentIds(
                      departmentIds,
                    ),
                  },
                });

                can(EPermissionAction.DELETE, ObjectivePermissionEntity, {
                  objectiveIds: {
                    $in: await this.getObjectiveIdsByDivisionIds(divisionIds),
                  },
                });
              }

              const roleGroupOneRoleDelete =
                this.findDepartmentAdministratorOrHeadRole(
                  usersRolesWithAccessToObjective,
                );

              if (roleGroupOneRoleDelete) {
                can(EPermissionAction.DELETE, ObjectivePermissionEntity, {
                  objectiveIds: {
                    $in: await this.getObjectiveIdsByDepartmentIds(
                      roleGroupOneRoleDelete.roleAssignments.map(
                        (assignment) => assignment.entityId,
                      ),
                    ),
                  },
                });
              }

              const personalAssistantRoleDelete =
                this.findPersonalAssistantRole(usersRolesWithAccessToObjective);

              if (personalAssistantRoleDelete) {
                for (const assignment of personalAssistantRoleDelete.roleAssignments) {
                  switch (assignment.entityType) {
                    case EUserAssignment.DIVISION:
                      const divisionIds =
                        personalAssistantRoleDelete.roleAssignments.map(
                          (assignment) => assignment.entityId,
                        );

                      const departmentIds =
                        await this.departmentService.getDepartmentIdsByDivisionIdsArr(
                          divisionIds,
                        );

                      const objectiveIdsForDelete: number[] = [
                        ...(await this.getObjectiveIdsByDepartmentIds(
                          departmentIds,
                        )),
                        ...(await this.getObjectiveIdsByDivisionIds(
                          divisionIds,
                        )),
                      ];

                      can(EPermissionAction.DELETE, ObjectivePermissionEntity, {
                        objectiveIds: {
                          $in: objectiveIdsForDelete,
                        },
                      });
                      break;
                    case EUserAssignment.DEPARTMENT:
                      const departmentIdsPADelete =
                        personalAssistantRoleDelete.roleAssignments.map(
                          (assignment) => assignment.entityId,
                        );

                      // Departments can create Tier 2 objectives (if directly under cluster)
                      can(EPermissionAction.CREATE, ObjectivePermissionEntity, {
                        tierId: { $in: tierScope.divisionRungTierIds },
                        departmentIds: { $in: departmentIdsPADelete },
                      });

                      // Departments can create Tier 2.5 objectives (if under division)
                      can(EPermissionAction.CREATE, ObjectivePermissionEntity, {
                        tierId: { $in: tierScope.reportingRungTierIds },
                        departmentIds: { $in: departmentIdsPADelete },
                      });
                      break;
                    default:
                      break;
                  }
                }
              }
              break;
            // AOP-1234 follow-up. Braced on purpose: the arms above declare
            // `const`s without a block, which leaks them across the whole switch.
            case EPermissionAction.RETIRE_OBJECTIVE:
            case EPermissionAction.REACTIVATE_OBJECTIVE: {
              await this.grantObjectiveRetirementAbility(
                action,
                usersRolesWithAccessToObjective,
                can,
              );
              break;
            }
            case EPermissionAction.VIEW:
              this.assignAllActions(can, [ObjectivePermissionEntity]);
              break;
            default:
              break;
          }
        }

        break;
      case OperationPlanPermissionEntity:
        if (
          user.roles.some((el) =>
            [
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.STANDARD_USER,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.EXECUTIVE,
              ERole.PERSONAL_ASSISTANT,
              ERole.DELEGATED_AUTHORITY,
              ERole.SUBSIDIARY_CEO,
              ERole.SUBSIDIARY_ADMINISTRATOR,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.VIEW_OP_PLAN, OperationPlanPermissionEntity);
          can(
            EPermissionAction.GENERATE_OP_PLAN_PDF,
            OperationPlanPermissionEntity,
          );
          can(EPermissionAction.GET_YEAR_FILTER, OperationPlanPermissionEntity);
        }

        if (
          user.roles.some((el) =>
            [
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
              ERole.SUBSIDIARY_CEO,
              ERole.SUBSIDIARY_ADMINISTRATOR,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.UPDATE_OP_PLAN, OperationPlanPermissionEntity);
          can(EPermissionAction.COMMENT_OP_PLAN, OperationPlanPermissionEntity);
        }

        if (
          user.roles.some((el) =>
            [
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
              ERole.SUBSIDIARY_CEO,
              ERole.SUBSIDIARY_ADMINISTRATOR,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.CREATE_OP_PLAN, OperationPlanPermissionEntity);
        }

        if (
          user.roles.some((el) =>
            [ERole.PLATFORM_ADMINISTRATOR].includes(el.role),
          )
        ) {
          can(EPermissionAction.DELETE_OP_PLAN, OperationPlanPermissionEntity);
          can(EPermissionAction.ARCHIVE_OP_PLAN, OperationPlanPermissionEntity);
          can(
            EPermissionAction.UNARCHIVE_OP_PLAN,
            OperationPlanPermissionEntity,
          );
        }
        break;
      case OPActivityDuplicatePermissionEntity:
        can(
          EPermissionAction.CAN_RESOLVE_DUPLICATES,
          OPActivityDuplicatePermissionEntity,
        );
      case OperationPlanReviewPermissionEntity:
        if (
          user.roles.some((el) =>
            [
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.EXECUTIVE,
              ERole.DELEGATED_AUTHORITY,
              ERole.SUBSIDIARY_CEO,
            ].includes(el.role),
          )
        ) {
          can(
            EPermissionAction.CAN_APPROVE_DOCUMENT_REVIEW,
            OperationPlanReviewPermissionEntity,
          );
          can(
            EPermissionAction.CAN_REJECT_DOCUMENT_REVIEW,
            OperationPlanReviewPermissionEntity,
          );
        }
        if (
          user.roles.some((el) =>
            [
              ERole.MANAGING_DIRECTOR,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.SUBSIDIARY_CEO,
              ERole.SUBSIDIARY_ADMINISTRATOR,
            ].includes(el.role),
          )
        ) {
          can(
            EPermissionAction.REQUEST_EXECUTIVE_REVIEW,
            OperationPlanReviewPermissionEntity,
          );
        }

        if (
          user.roles.some((el) =>
            [ERole.PLATFORM_ADMINISTRATOR].includes(el.role),
          )
        ) {
          can(
            EPermissionAction.CAN_REOPEN_DOCUMENT,
            OperationPlanReviewPermissionEntity,
          );
          can(
            EPermissionAction.CAN_RESOLVE_DUPLICATES,
            OperationPlanReviewPermissionEntity,
          );
        }

        can(
          EPermissionAction.CAN_ADD_FEEDBACK_RESPONSE,
          OperationPlanReviewPermissionEntity,
        );

        const personalAssistantForReview = user.roles.find(
          (role) => role.role === ERole.PERSONAL_ASSISTANT,
        );

        if (personalAssistantForReview) {
          const personalAssistantAssignment =
            personalAssistantForReview.roleAssignments.filter(
              (assignment) =>
                assignment.entityType === EUserAssignment.DEPARTMENT ||
                assignment.entityType === EUserAssignment.DIVISION ||
                assignment.entityType === EUserAssignment.SUBSIDIARY,
            );

          if (personalAssistantAssignment.length) {
            can(
              EPermissionAction.REQUEST_EXECUTIVE_REVIEW,
              OperationPlanReviewPermissionEntity,
            );
          }
        }

        const canRequestDocumentReview = user.roles.some((r) =>
          [
            ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
            ERole.DEPARTMENT_ADMINISTRATOR,
            ERole.MANAGING_DIRECTOR,
            ERole.DIVISION_ADMINISTRATOR,
            ERole.SUBSIDIARY_CEO,
            ERole.SUBSIDIARY_ADMINISTRATOR,
            ERole.PERSONAL_ASSISTANT,
            ERole.PLATFORM_ADMINISTRATOR,
          ].includes(r.role),
        );
        if (canRequestDocumentReview) {
          can(
            EPermissionAction.REQUEST_DOCUMENT_REVIEW,
            OperationPlanReviewPermissionEntity,
          );
        }
        can(
          EPermissionAction.CAN_VIEW_FEEDBACKS,
          OperationPlanReviewPermissionEntity,
        );

        const isForbiddenRole = user.roles.some((userRole) =>
          [ERole.PERSONAL_ASSISTANT, ERole.SPECIAL_ASSISTANT].includes(
            userRole.role,
          ),
        );

        if (isForbiddenRole) {
          cannot(
            EPermissionAction.CAN_ADD_FEEDBACK_RESPONSE,
            OperationPlanReviewPermissionEntity,
          );
        }
        break;
      case TargetTypePermissionEntity:
        if (
          user.roles.some((el) =>
            [
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.EXECUTIVE,
              ERole.DELEGATED_AUTHORITY,
              ERole.PLATFORM_ADMINISTRATOR,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.VIEW_TARGET_TYPE, TargetTypePermissionEntity);
        }
        break;
      case UnitPermissionEntity:
        if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
          can(EPermissionAction.MANIPULATE_UNIT, UnitPermissionEntity);
        }
        break;
      case UserPermissionEntity:
        if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
          can(EPermissionAction.MANIPULATE_USER, UserPermissionEntity);
          can(EPermissionAction.READ_USER, UserPermissionEntity);
        }

        if (
          user.roles.some(
            (el) =>
              el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
              el.role === ERole.MANAGING_DIRECTOR,
          )
        ) {
          can(EPermissionAction.READ_USER, UserPermissionEntity);
        }

        if (
          user.roles.some((el) =>
            [
              ERole.STANDARD_USER,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.GET_MAN_POWER, UserPermissionEntity);
        }
        break;
      case ProgressReportingPermissionEntity:
        if (
          user.roles.some((el) =>
            [
              ERole.STANDARD_USER,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(
            EPermissionAction.GET_PROGRESS_REPORTING_LIST,
            ProgressReportingPermissionEntity,
          );
        }
        break;
      case SystemSettingsPermissionEntity:
        this.definePlatformAdminPermissionsIfAdmin(
          user,
          can,
          EPermissionAction.MANIPULATE_SYSTEM_SETTINGS,
          SystemSettingsPermissionEntity,
        );

        if (
          user.roles.some((el) =>
            [
              ERole.STANDARD_USER,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.READ, SystemSettingsPermissionEntity);
        }
        break;
      case UserGuidePermissionEntity:
        this.definePlatformAdminPermissionsIfAdmin(
          user,
          can,
          EPermissionAction.MANIPULATE_USER_GUIDE,
          UserGuidePermissionEntity,
        );

        if (
          user.roles.some((el) =>
            [
              ERole.STANDARD_USER,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.READ, UserGuidePermissionEntity);
        }
        break;
      case FAQPermissionEntity:
        if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
          can(EPermissionAction.VIEW_FAQ, FAQPermissionEntity);
        }
        break;
      case WorkProgramPermissionEntity:
        if (
          user.roles.some((el) =>
            [
              ERole.STANDARD_USER,
              ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.MANAGING_DIRECTOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.PERSONAL_ASSISTANT,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.VIEW, WorkProgramPermissionEntity);
        }
        break;
      case WorkEntityPermissionEntity:
        const rolesWithAccessToWorkEntity = [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.MANAGING_DIRECTOR,
          ERole.DIVISION_ADMINISTRATOR,
          ERole.EXECUTIVE,
          ERole.DELEGATED_AUTHORITY,
          ERole.PERSONAL_ASSISTANT,
          ERole.PLATFORM_ADMINISTRATOR,
        ];

        const usersRolesWithAccessToWorkEntity =
          this.getUserRolesWithAccessToEntity(
            user,
            rolesWithAccessToWorkEntity,
          );

        const personalAssistantRoleWorkEntity = this.findPersonalAssistantRole(
          usersRolesWithAccessToWorkEntity,
        );

        if (
          usersRolesWithAccessToWorkEntity.length === 1 &&
          personalAssistantRoleWorkEntity
        ) {
          const personalAssistantInDivision =
            personalAssistantRoleWorkEntity.roleAssignments.find(
              (roleAssignment) =>
                roleAssignment.entityType === EUserAssignment.DIVISION,
            );

          const personalAssistantInDepartment =
            personalAssistantRoleWorkEntity.roleAssignments.find(
              (roleAssignment) =>
                roleAssignment.entityType === EUserAssignment.DEPARTMENT,
            );

          if (!personalAssistantInDivision && !personalAssistantInDepartment) {
            throw new ForbiddenException();
          }
        }

        if (usersRolesWithAccessToWorkEntity.length) {
          can(EPermissionAction.VIEW, WorkEntityPermissionEntity);
          can(
            EPermissionAction.CAN_GET_OPS_FOR_WORK_ENTITIES,
            WorkEntityPermissionEntity,
          );
        }
        const nonExecutiveWorkEntityRoles =
          usersRolesWithAccessToWorkEntity.filter(
            (role) =>
              ![ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(role.role),
          );
        if (nonExecutiveWorkEntityRoles.length) {
          can(EPermissionAction.CREATE, WorkEntityPermissionEntity);
          can(EPermissionAction.UPDATE, WorkEntityPermissionEntity);
          can(EPermissionAction.DELETE, WorkEntityPermissionEntity);
        }

        const hasStandardUser = user.roles.some(
          (r) => r.role === ERole.STANDARD_USER,
        );
        if (hasStandardUser) {
          can(EPermissionAction.VIEW, WorkEntityPermissionEntity);
        }

        const adminRolesWorkEntities = this.getUserRolesWithAccessToEntity(
          user,
          [
            ERole.EXECUTIVE,
            ERole.PLATFORM_ADMINISTRATOR,
            ERole.DELEGATED_AUTHORITY,
          ],
        );
        if (adminRolesWorkEntities.length) {
          can(
            EPermissionAction.CAN_GET_ENTITIES_FOR_WORK_ENTITIES,
            WorkEntityPermissionEntity,
          );
        }

        break;
      case CrrPermissionEntity:
        can(EPermissionAction.VIEW, CrrPermissionEntity);
        if (user.roles.some((el) => el.role === ERole.CRR_ADMINISTRATOR)) {
          can(EPermissionAction.CREATE, CrrPermissionEntity);
          can(EPermissionAction.DELETE, CrrPermissionEntity);
        }
        break;
      case AuditLogPermissionEntity:
        if (
          user.roles.some((el) =>
            [
              ERole.PLATFORM_ADMINISTRATOR,
              ERole.DIVISION_ADMINISTRATOR,
              ERole.DEPARTMENT_ADMINISTRATOR,
              ERole.SUBSIDIARY_ADMINISTRATOR,
              ERole.CRR_ADMINISTRATOR,
            ].includes(el.role),
          )
        ) {
          can(EPermissionAction.READ, AuditLogPermissionEntity);
        }
        break;
      case OpPlanTemplatePermissionEntity:
        if (
          user.roles.some((el) =>
            [ERole.PLATFORM_ADMINISTRATOR, ERole.CRR_ADMINISTRATOR].includes(
              el.role,
            ),
          )
        ) {
          can(
            EPermissionAction.VIEW_OP_PLAN_TEMPLATE,
            OpPlanTemplatePermissionEntity,
          );
          can(
            EPermissionAction.CREATE_OP_PLAN_TEMPLATE,
            OpPlanTemplatePermissionEntity,
          );
        }
        if (
          user.roles.some((el) =>
            [ERole.PLATFORM_ADMINISTRATOR, ERole.CRR_ADMINISTRATOR].includes(
              el.role,
            ),
          )
        ) {
          can(
            EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
            OpPlanTemplatePermissionEntity,
          );
          can(
            EPermissionAction.DUPLICATE_OP_PLAN_TEMPLATE,
            OpPlanTemplatePermissionEntity,
          );
          can(
            EPermissionAction.DELETE_OP_PLAN_TEMPLATE,
            OpPlanTemplatePermissionEntity,
          );
          can(
            EPermissionAction.PUBLISH_OP_PLAN_TEMPLATE,
            OpPlanTemplatePermissionEntity,
          );
        }
        break;
      default:
        // Documents
        can(EPermissionAction.CREATE, 'Document');
        can(EPermissionAction.READ, 'Document');
        can(EPermissionAction.UPDATE, 'Document');
        if (user) can(EPermissionAction.DELETE, 'Document');
    }

    return build();
  }

  private assignAllActions = (can, entities: Array<any>, conditions = null) => {
    entities.forEach((entity) => {
      can(EPermissionAction.CREATE, entity, conditions);
      can(EPermissionAction.UPDATE, entity, conditions);
      can(EPermissionAction.READ, entity, conditions);
      can(EPermissionAction.DELETE, entity, conditions);
      can(EPermissionAction.VIEW, entity, conditions);
      can(EPermissionAction.MANIPULATE, entity, conditions);
    });
  };
}
