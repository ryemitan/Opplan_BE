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
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { TDivisionResponse } from '@common/types/division.types';
import { DivisionRepository } from '@modules/division/division.repository';
import { DivisionService } from '@modules/division/division.service';
import { UserService } from '@modules/user/user.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import {
  EntityConversionRepository,
  IEntityRoleAssignment,
} from '@modules/entity-conversion/entity-conversion.repository';
import { UPGRADE_ROLE_MAP } from '@modules/entity-conversion/constants/role-conversion-map';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';

@Injectable()
export class EntityConversionService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly conversionRepository: EntityConversionRepository,
    private readonly divisionRepository: DivisionRepository,
    private readonly divisionService: DivisionService,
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

      // Read + validate the role remap before mutating anything.
      const assignments =
        await this.conversionRepository.getEntityRoleAssignments(
          id,
          EUserAssignment.DEPARTMENT,
          transaction,
        );
      const { usersByTargetRole, sourceRolesPresent } =
        this.resolveRoleRemap(assignments);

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
        id,
        divisionId,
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
      divisionId,
      clusterId,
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
   * Group the source assignments by their mapped target role and record which
   * source roles are present. Any role outside `UPGRADE_ROLE_MAP` aborts the
   * conversion (OQ-3 default) rather than being guessed.
   */
  private resolveRoleRemap(assignments: IEntityRoleAssignment[]): {
    usersByTargetRole: Map<ERole, number[]>;
    sourceRolesPresent: Set<ERole>;
  } {
    const usersByTargetRole = new Map<ERole, number[]>();
    const sourceRolesPresent = new Set<ERole>();

    for (const { userId, role } of assignments) {
      const targetRole = UPGRADE_ROLE_MAP[role];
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
    departmentId: number,
    divisionId: number,
    transaction: Transaction,
  ): Promise<void> {
    for (const [targetRole, userIds] of usersByTargetRole) {
      await this.userService.addRolesAndAssignment(
        userIds,
        targetRole,
        EUserAssignment.DIVISION,
        divisionId,
        transaction,
      );
    }
    for (const sourceRole of sourceRolesPresent) {
      await this.userRoleService.removeRoleAssignment(
        departmentId,
        EUserAssignment.DEPARTMENT,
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
   * Post-commit, failure-isolated audit (AOP-4875 Q7 / elicitation E6): a
   * PROMOTED entry for the department carrying the minimum from -> to field
   * set, plus a create entry for the successor division. Audit failure must
   * never undo the committed conversion — matches the org-structure convention.
   */
  private async emitConversionAudit(
    department: Department,
    divisionId: number,
    clusterId: number,
    sessionUser?: User,
  ): Promise<void> {
    try {
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (!actorCtx) {
        return;
      }

      const entityName = department.fullName ?? department.shortName;
      const fromLabel = department.divisionId
        ? `Department (reporting to division #${department.divisionId})`
        : `Department (standalone in cluster #${department.clusterId})`;

      this.auditLogService.logAction({
        actionType: EAuditAction.PROMOTED,
        entityType: EAuditEntity.DEPARTMENT,
        entityId: department.id,
        entityName,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        metadata: { departmentId: department.id, divisionId, clusterId },
        snapshot: {
          shortName: department.shortName,
          fullName: department.fullName,
          from: fromLabel,
          to: `Division (cluster #${clusterId})`,
          convertedToDivisionId: divisionId,
        },
      });

      this.auditLogService.logCreate({
        entityType: EAuditEntity.DIVISION,
        entityId: divisionId,
        entityName,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        metadata: {
          divisionId,
          clusterId,
          convertedFromDepartmentId: department.id,
        },
        snapshot: {
          shortName: department.shortName,
          fullName: department.fullName,
          clusterId,
          convertedFromDepartmentId: department.id,
        },
      });
    } catch (error) {
      this.logger.error(
        'Failed to emit Department->Division conversion audit',
        {
          message: error?.message,
          departmentId: department.id,
          divisionId,
        },
      );
    }
  }
}
