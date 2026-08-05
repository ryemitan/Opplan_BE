import {
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { Transaction } from 'sequelize';
import { User } from '@common/database/models/user.model';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { EDepartmentType } from '@common/enums/department';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ERole } from '@modules/user-role/enums/role.enum';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { TDivisionResponse } from '@common/types/division.types';
import { TDepartmentResponse } from '@common/types/department.types';
import { DivisionRepository } from '@modules/division/division.repository';
import { DivisionService } from '@modules/division/division.service';
import { DepartmentRepository } from '@modules/department/department.repository';
import { DepartmentService } from '@modules/department/department.service';
import { ClusterService } from '@modules/cluster/cluster.service';
import { UserService } from '@modules/user/user.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import {
  buildIdToFullNameMap,
  joinNamesForUserIds,
} from '@modules/audit-log/helpers/audit-personnel-snapshot.helper';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import {
  EntityConversionRepository,
  IEntityRoleAssignment,
} from '@modules/entity-conversion/entity-conversion.repository';
import {
  DOWNGRADE_ROLE_MAP,
  UPGRADE_ROLE_MAP,
} from '@modules/entity-conversion/constants/role-conversion-map';
import { ConvertDivisionToDepartmentDto } from '@modules/entity-conversion/dto/convert-division-to-department.dto';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';

@Injectable()
export class EntityConversionService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly conversionRepository: EntityConversionRepository,
    private readonly divisionRepository: DivisionRepository,
    private readonly divisionService: DivisionService,
    private readonly departmentRepository: DepartmentRepository,
    private readonly departmentService: DepartmentService,
    private readonly clusterService: ClusterService,
    private readonly userService: UserService,
    private readonly userRoleService: UserRoleService,
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
    private readonly operationPlanService: OperationPlanService,
    private readonly logger: AppLogger,
  ) {}

  async convertDepartmentToDivision(
    id: number,
    sessionUser?: User,
  ): Promise<TDivisionResponse> {
    const transaction = await this.sequelize.transaction();

    let department: Department;
    let division: Division;
    let divisionId: number;
    let clusterId: number;
    let assignments: IEntityRoleAssignment[] = [];

    try {
      department = await this.conversionRepository.lockDepartmentForUpdate(
        id,
        transaction,
      );

      if (!department) {
        throw new NotFoundException(
          DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
        );
      }
      if (department.type !== EDepartmentType.DEPARTMENT) {
        throw new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.SOURCE_ENTITY_NOT_CONVERTIBLE,
        );
      }
      if (department.isArchived) {
        throw new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
        );
      }

      // Approval gate (AOP-4875 OQ-9): block while any current/future-year OP
      // plan is not yet Cleared / Executive Review / Approved. Mongo read — not
      // part of the PG transaction, but a throw here rolls back via the catch.
      await this.operationPlanService.assertEntityConvertible(
        EOperationPlanEntityType.DEPARTMENT,
        id,
      );

      // Read + validate the role remap before mutating anything. Captured at
      // function scope so the post-commit audit can resolve personnel names from
      // the pre-remap assignments (they are moved off the department by the remap).
      assignments = await this.conversionRepository.getEntityRoleAssignments(
        id,
        EUserAssignment.DEPARTMENT,
        transaction,
      );
      const { usersByTargetRole, sourceRolesPresent } = this.resolveRoleRemap(
        assignments,
        UPGRADE_ROLE_MAP,
      );

      const isReporting = typeof department.divisionId === 'number';
      clusterId = await this.resolveTargetClusterId(
        department,
        isReporting,
        transaction,
      );

      division = await this.divisionRepository.create(
        {
          clusterId,
          shortName: department.shortName,
          fullName: department.fullName,
          canHasAnOpPlan: department.canHasAnOpPlan,
        },
        transaction,
      );
      divisionId = division.id;

      await this.applyRoleRemap(
        usersByTargetRole,
        sourceRolesPresent,
        { entityType: EUserAssignment.DEPARTMENT, entityId: id },
        { entityType: EUserAssignment.DIVISION, entityId: divisionId },
        transaction,
      );

      await this.conversionRepository.moveUnitsToDivision(
        id,
        divisionId,
        transaction,
      );
      await this.conversionRepository.moveWorkEntitiesToDivision(
        id,
        divisionId,
        transaction,
      );
      await this.conversionRepository.moveWorkProgramsToDivision(
        id,
        divisionId,
        transaction,
      );

      // Objectives move to the division but stay unchanged (tiers/edges frozen,
      // per BA 28 Jul 2026) — content is preserved as historical.
      await this.conversionRepository.moveObjectivesToDivision(
        id,
        divisionId,
        transaction,
      );

      await this.conversionRepository.archiveDepartment(
        id,
        divisionId,
        transaction,
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      this.logger.error('Department->Division conversion failed', {
        message: error?.message,
        departmentId: id,
      });

      if (error instanceof HttpException) {
        throw error;
      }
      throw new InternalServerErrorException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_FAILED,
      );
    }

    // Post-commit: the conversion is durable. These reads/writes must not be
    // guarded by the rollback above — a throw here would roll back a finished
    // transaction and mask a successful conversion.
    await this.emitConversionAudit(
      department,
      division,
      clusterId,
      assignments,
      sessionUser,
    );

    try {
      return await this.divisionService.findById(divisionId);
    } catch (error) {
      this.logger.error(
        'Conversion committed but reloading the new division failed',
        { message: error?.message, divisionId },
      );
      return division.toJSON() as unknown as TDivisionResponse;
    }
  }

  /**
   * AOP-4875 P5 — demote a Division to a Department (archive + recreate),
   * mirroring `convertDepartmentToDivision` with the role map reversed. The
   * caller picks the target placement: `{ clusterId }` -> standalone
   * department, `{ divisionId }` -> department reporting to that division.
   */
  async convertDivisionToDepartment(
    id: number,
    dto: ConvertDivisionToDepartmentDto,
    sessionUser?: User,
  ): Promise<TDepartmentResponse> {
    // Pure input XOR — the DTO's @ValidateIf pair catches "neither"; the
    // "both" case (and self-placement) is only expressible here.
    if (
      (dto.clusterId != null && dto.divisionId != null) ||
      dto.divisionId === id
    ) {
      throw new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT,
      );
    }

    const transaction = await this.sequelize.transaction();

    let division: Division;
    let department: Department;
    let departmentId: number;
    let assignments: IEntityRoleAssignment[] = [];

    try {
      division = await this.conversionRepository.lockDivisionForUpdate(
        id,
        transaction,
      );

      if (!division) {
        throw new NotFoundException(
          DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
        );
      }
      if (division.isArchived) {
        throw new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
        );
      }

      // Live reporting departments must be re-homed before the demotion —
      // mirrors the division delete guard, with a conversion-specific code.
      const childCount =
        await this.conversionRepository.countActiveChildDepartments(
          id,
          transaction,
        );
      if (childCount > 0) {
        throw new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.DIVISION_HAS_CHILD_DEPARTMENTS,
        );
      }

      // Approval gate (AOP-4875 OQ-9) — same rule as the upgrade direction.
      await this.operationPlanService.assertEntityConvertible(
        EOperationPlanEntityType.DIVISION,
        id,
      );

      // Captured at function scope for the post-commit audit (see the upgrade path).
      assignments = await this.conversionRepository.getEntityRoleAssignments(
        id,
        EUserAssignment.DIVISION,
        transaction,
      );
      const { usersByTargetRole, sourceRolesPresent } = this.resolveRoleRemap(
        assignments,
        DOWNGRADE_ROLE_MAP,
      );

      // Validate the chosen placement target inside the transaction.
      if (dto.divisionId != null) {
        const targetParent = await this.divisionRepository.findOne(
          dto.divisionId,
          transaction,
        );
        if (!targetParent) {
          throw new NotFoundException(
            DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
          );
        }
        if (targetParent.isArchived) {
          throw new BadRequestException(
            ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT,
          );
        }
      } else {
        await this.clusterService.findById(dto.clusterId, true, transaction);
      }

      department = await this.departmentRepository.create(
        {
          type: EDepartmentType.DEPARTMENT,
          shortName: division.shortName,
          fullName: division.fullName,
          canHasAnOpPlan: division.canHasAnOpPlan,
          clusterId: dto.clusterId ?? null,
          divisionId: dto.divisionId ?? null,
        },
        transaction,
      );
      departmentId = department.id;

      await this.applyRoleRemap(
        usersByTargetRole,
        sourceRolesPresent,
        { entityType: EUserAssignment.DIVISION, entityId: id },
        { entityType: EUserAssignment.DEPARTMENT, entityId: departmentId },
        transaction,
      );

      await this.conversionRepository.moveUnitsToDepartment(
        id,
        departmentId,
        transaction,
      );
      await this.conversionRepository.moveWorkEntitiesToDepartment(
        id,
        departmentId,
        transaction,
      );
      await this.conversionRepository.moveWorkProgramsToDepartment(
        id,
        departmentId,
        transaction,
      );

      // Objectives move to the department but stay unchanged (tiers/edges
      // frozen, per BA 28 Jul 2026) — content is preserved as historical.
      await this.conversionRepository.moveObjectivesToDepartment(
        id,
        departmentId,
        transaction,
      );

      await this.conversionRepository.archiveDivision(
        id,
        departmentId,
        transaction,
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      this.logger.error('Division->Department conversion failed', {
        message: error?.message,
        divisionId: id,
      });

      if (error instanceof HttpException) {
        throw error;
      }
      throw new InternalServerErrorException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_FAILED,
      );
    }

    // Post-commit: durable — mirrors the upgrade direction.
    await this.emitDemotionAudit(
      division,
      departmentId,
      dto,
      assignments,
      sessionUser,
    );

    try {
      return await this.departmentService.findById(departmentId, true);
    } catch (error) {
      this.logger.error(
        'Conversion committed but reloading the new department failed',
        { message: error?.message, departmentId },
      );
      return department.toJSON() as unknown as TDepartmentResponse;
    }
  }

  /**
   * Group the source assignments by their mapped target role and record which
   * source roles are present. Any role outside the direction's map aborts the
   * conversion (OQ-3 default) rather than being guessed.
   */
  private resolveRoleRemap(
    assignments: IEntityRoleAssignment[],
    roleMap: Partial<Record<ERole, ERole>>,
  ): {
    usersByTargetRole: Map<ERole, number[]>;
    sourceRolesPresent: Set<ERole>;
  } {
    const usersByTargetRole = new Map<ERole, number[]>();
    const sourceRolesPresent = new Set<ERole>();

    for (const { userId, role } of assignments) {
      const targetRole = roleMap[role];
      if (!targetRole) {
        throw new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.UNMAPPED_ROLE_ON_CONVERSION,
        );
      }
      sourceRolesPresent.add(role);
      const userIds = usersByTargetRole.get(targetRole) ?? [];
      if (!userIds.includes(userId)) {
        userIds.push(userId);
      }
      usersByTargetRole.set(targetRole, userIds);
    }

    return { usersByTargetRole, sourceRolesPresent };
  }

  private async applyRoleRemap(
    usersByTargetRole: Map<ERole, number[]>,
    sourceRolesPresent: Set<ERole>,
    source: { entityType: EUserAssignment; entityId: number },
    target: { entityType: EUserAssignment; entityId: number },
    transaction: Transaction,
  ): Promise<void> {
    for (const [targetRole, userIds] of usersByTargetRole) {
      await this.userService.addRolesAndAssignment(
        userIds,
        targetRole,
        target.entityType,
        target.entityId,
        transaction,
      );
    }
    for (const sourceRole of sourceRolesPresent) {
      await this.userRoleService.removeRoleAssignment(
        source.entityId,
        source.entityType,
        sourceRole,
        transaction,
      );
    }
  }

  private async resolveTargetClusterId(
    department: Department,
    isReporting: boolean,
    transaction: Transaction,
  ): Promise<number> {
    if (!isReporting) {
      return department.clusterId;
    }
    const parentDivision = await this.divisionRepository.findOne(
      department.divisionId,
      transaction,
    );
    return parentDivision?.clusterId ?? department.clusterId;
  }

  /**
   * Resolve pre-remap role assignments (`{ userId, role }`) to a map of source
   * role -> comma-joined full names, for the enriched conversion audit snapshot.
   */
  private async resolvePersonnelNames(
    assignments: IEntityRoleAssignment[],
  ): Promise<Map<ERole, string>> {
    const idToName = await buildIdToFullNameMap(
      this.userService,
      assignments.map((a) => a.userId),
    );
    const idsByRole = new Map<ERole, number[]>();
    for (const { userId, role } of assignments) {
      const ids = idsByRole.get(role) ?? [];
      if (!ids.includes(userId)) {
        ids.push(userId);
      }
      idsByRole.set(role, ids);
    }
    const namesByRole = new Map<ERole, string>();
    for (const [role, ids] of idsByRole) {
      namesByRole.set(role, joinNamesForUserIds(ids, idToName));
    }
    return namesByRole;
  }

  private async clusterShortNameById(
    clusterId?: number | null,
  ): Promise<string | undefined> {
    if (clusterId == null) {
      return undefined;
    }
    const cluster = await this.clusterService.findById(clusterId, false);
    return cluster?.shortName;
  }

  /**
   * Post-commit, failure-isolated audit (AOP-4875 Q7 / elicitation E6, enriched
   * for AOP-6760): an `upgrade_to_division` entry for the department carrying the
   * resolved short names + department personnel, plus a `Division` create entry for
   * the successor carrying the "Converted from Department" line. Audit failure must
   * never undo the committed conversion — matches the org-structure convention.
   */
  private async emitConversionAudit(
    department: Department,
    division: Division,
    clusterId: number,
    assignments: IEntityRoleAssignment[],
    sessionUser?: User,
  ): Promise<void> {
    try {
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (!actorCtx) {
        return;
      }

      const entityName = department.fullName ?? department.shortName;
      const clusterShortName = await this.clusterShortNameById(clusterId);
      const personnel = await this.resolvePersonnelNames(assignments);

      // Former parent division (optional): only when the department reported to one.
      let formerParentDivisionShortName: string | undefined;
      if (typeof department.divisionId === 'number') {
        const parent = await this.divisionRepository.findOne(
          department.divisionId,
        );
        formerParentDivisionShortName = parent?.shortName;
      }

      this.auditLogService.logAction({
        actionType: EAuditAction.UPGRADE_TO_DIVISION,
        entityType: EAuditEntity.DEPARTMENT,
        entityId: department.id,
        entityName,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        metadata: {
          departmentId: department.id,
          divisionId: division.id,
          relatedDivisionId: department.divisionId ?? undefined,
          clusterId,
        },
        snapshot: {
          shortName: department.shortName,
          fullName: department.fullName,
          clusterShortName,
          divisionShortName: formerParentDivisionShortName,
          headOfDepartmentFullName: personnel.get(
            ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ),
          personalAssistantFullNames: personnel.get(ERole.PERSONAL_ASSISTANT),
          officeManagerFullNames: personnel.get(ERole.OFFICE_MANAGER),
          departmentAdministratorFullNames: personnel.get(
            ERole.DEPARTMENT_ADMINISTRATOR,
          ),
          upgradedToDivisionShortName: division.shortName,
        },
      });

      // Companion Division create log (carries the "Converted from Department" line
      // and the remapped division personnel: Head of Department -> Managing Director).
      this.auditLogService.logCreate({
        entityType: EAuditEntity.DIVISION,
        entityId: division.id,
        entityName,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        metadata: {
          divisionId: division.id,
          clusterId,
          convertedFromDepartmentId: department.id,
        },
        snapshot: {
          shortName: division.shortName,
          fullName: division.fullName,
          clusterShortName,
          convertedFromDepartmentShortName: department.shortName,
          managingDirectorFullName: personnel.get(
            ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ),
          personalAssistantFullNames: personnel.get(ERole.PERSONAL_ASSISTANT),
          officeManagerFullNames: personnel.get(ERole.OFFICE_MANAGER),
          convertedFromDepartmentId: department.id,
        },
      });
    } catch (error) {
      this.logger.error(
        'Failed to emit Department->Division conversion audit',
        {
          message: error?.message,
          departmentId: department.id,
          divisionId: division.id,
        },
      );
    }
  }

  /**
   * Post-commit, failure-isolated audit for the downgrade direction (enriched for
   * AOP-6760): a `downgrade_to_department` entry for the division carrying resolved
   * short names + division personnel, plus a `Department` create entry for the
   * successor carrying the "Converted from Division" line.
   */
  private async emitDemotionAudit(
    division: Division,
    departmentId: number,
    dto: ConvertDivisionToDepartmentDto,
    assignments: IEntityRoleAssignment[],
    sessionUser?: User,
  ): Promise<void> {
    try {
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (!actorCtx) {
        return;
      }

      const entityName = division.fullName ?? division.shortName;
      const divisionClusterShortName = await this.clusterShortNameById(
        division.clusterId,
      );
      const personnel = await this.resolvePersonnelNames(assignments);

      // Successor department placement: standalone (`dto.clusterId`) or reporting to
      // a division (`dto.divisionId`). Resolve the department's cluster + optional
      // parent-division short names for the snapshot.
      let departmentClusterShortName: string | undefined;
      let departmentDivisionShortName: string | undefined;
      if (dto.divisionId != null) {
        const parent = await this.divisionRepository.findOne(dto.divisionId);
        departmentDivisionShortName = parent?.shortName;
        departmentClusterShortName = await this.clusterShortNameById(
          parent?.clusterId,
        );
      } else {
        departmentClusterShortName = await this.clusterShortNameById(
          dto.clusterId,
        );
      }

      this.auditLogService.logAction({
        actionType: EAuditAction.DOWNGRADE_TO_DEPARTMENT,
        entityType: EAuditEntity.DIVISION,
        entityId: division.id,
        entityName,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        metadata: {
          divisionId: division.id,
          departmentId,
          clusterId: division.clusterId,
        },
        snapshot: {
          shortName: division.shortName,
          fullName: division.fullName,
          clusterShortName: divisionClusterShortName,
          managingDirectorFullName: personnel.get(ERole.MANAGING_DIRECTOR),
          personalAssistantFullNames: personnel.get(ERole.PERSONAL_ASSISTANT),
          officeManagerFullNames: personnel.get(ERole.OFFICE_MANAGER),
          divisionAdministratorFullNames: personnel.get(
            ERole.DIVISION_ADMINISTRATOR,
          ),
          downgradedToDepartmentShortName: division.shortName,
          departmentClusterShortName,
          departmentDivisionShortName,
        },
      });

      // Companion Department create log (carries the "Converted from Division" line
      // and the remapped department personnel: Managing Director -> Head of Department).
      this.auditLogService.logCreate({
        entityType: EAuditEntity.DEPARTMENT,
        entityId: departmentId,
        entityName,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        metadata: {
          departmentId,
          divisionId: dto.divisionId ?? undefined,
          clusterId: dto.clusterId ?? undefined,
          convertedFromDivisionId: division.id,
        },
        snapshot: {
          shortName: division.shortName,
          fullName: division.fullName,
          clusterShortName: departmentClusterShortName,
          divisionShortName: departmentDivisionShortName,
          convertedFromDivisionShortName: division.shortName,
          headOfDepartmentFullName: personnel.get(ERole.MANAGING_DIRECTOR),
          personalAssistantFullNames: personnel.get(ERole.PERSONAL_ASSISTANT),
          officeManagerFullNames: personnel.get(ERole.OFFICE_MANAGER),
          convertedFromDivisionId: division.id,
        },
      });
    } catch (error) {
      this.logger.error(
        'Failed to emit Division->Department conversion audit',
        {
          message: error?.message,
          divisionId: division.id,
          departmentId,
        },
      );
    }
  }
}
