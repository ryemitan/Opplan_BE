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
import { IArchivedRoleSnapshot } from '@common/interfaces/department.interface';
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
import { ConvertDepartmentToDivisionDto } from '@modules/entity-conversion/dto/convert-department-to-division.dto';
import { ConversionPreflightEntity } from '@modules/entity-conversion/entities/conversion-preflight.entity';
import { computeMissingOpPlanYears } from '@modules/entity-conversion/utils/conversion-preflight.util';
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

  /**
   * AOP-4875 P4 / AOP-6910 — promote a Department **or Management Unit** to a
   * Division. `dto.clusterId` picks the target cluster (AC 4.c.i) and
   * `dto.keepUnitsOnDepartment` decides whether the Units follow (AC 6).
   */
  async convertDepartmentToDivision(
    id: number,
    dto: ConvertDepartmentToDivisionDto,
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
      // AC 1.d: a Management Unit is a `department` row that shares the exact
      // same personnel roles as a Department (single combined HoD/MU role), so
      // UPGRADE_ROLE_MAP already covers it — only the type guard had to relax.
      // Defensive: an unrecognised type still aborts.
      if (
        department.type !== EDepartmentType.DEPARTMENT &&
        department.type !== EDepartmentType.MANAGEMENT_UNIT
      ) {
        throw new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.SOURCE_ENTITY_NOT_CONVERTIBLE,
        );
      }
      if (department.isArchived) {
        throw new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
        );
      }

      // Approval gate (AOP-4875 OQ-9, widened by AOP-6910 AC 2.b/3.a): block
      // while ANY OP plan — past years included — is not yet Cleared / Executive
      // Review / Approved. Mongo read — not part of the PG transaction, but a
      // throw here rolls back via the catch.
      await this.operationPlanService.assertEntityConvertible(
        EOperationPlanEntityType.DEPARTMENT,
        id,
        true,
      );

      // Missing-plans backstop (AC 4.a). The primary path is the preflight GET;
      // this catches a client that skipped it or raced a plan deletion.
      await this.assertMissingOpPlanYearsAcknowledged(
        EOperationPlanEntityType.DEPARTMENT,
        id,
        department.canHasAnOpPlan,
        dto.acknowledgeMissingPlans,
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

      // AC 12.g — freeze the personnel roles BEFORE `applyRoleRemap` moves them
      // to the division, so the archived row keeps a display-only record of who
      // held which role at archive time.
      const archivedRoleSnapshot =
        await this.buildArchivedRoleSnapshot(assignments);

      const isReporting = typeof department.divisionId === 'number';
      clusterId = await this.resolveTargetClusterId(
        department,
        isReporting,
        transaction,
        dto.clusterId,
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

      // AC 6: the unit placement is a single global choice. When the admin keeps
      // them on the source they stay pointed at the (now-archived) department and
      // stay ACTIVE — no isArchived write on units — so they can be re-homed later.
      if (!dto.keepUnitsOnDepartment) {
        await this.conversionRepository.moveUnitsToDivision(
          id,
          divisionId,
          transaction,
        );
      }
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
        // AC 12.d — the session user is the one performing the upgrade.
        { archivedById: sessionUser?.id ?? null, archivedRoleSnapshot },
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
   * AOP-6910 AC 12.g — freeze `[{ userId, fullName, role }]` from the pre-remap
   * assignments. Names are resolved (and denormalised) here rather than at read
   * time so the snapshot survives a later rename or user deletion; the archived
   * department is immutable afterwards.
   *
   * A user with several roles on the department yields one entry per role, which
   * is what the departments list renders. Returns `null` — not `[]` — when the
   * department had no assignments, so "nothing was captured" and "captured an
   * empty set" stay distinguishable from a row archived before this migration.
   */
  private async buildArchivedRoleSnapshot(
    assignments: IEntityRoleAssignment[],
  ): Promise<IArchivedRoleSnapshot[] | null> {
    if (!assignments.length) {
      return null;
    }

    const idToName = await buildIdToFullNameMap(
      this.userService,
      assignments.map((assignment) => assignment.userId),
    );

    return assignments.map(({ userId, role }) => ({
      userId,
      role,
      fullName: idToName.get(userId) ?? `#${userId}`,
    }));
  }

  /**
   * AOP-6910 AC 4.a — pre-upgrade check for the "Missing Operational Plans"
   * warning. Read-only; the FE calls it when "Upgrade to Division" is clicked
   * and, on proceed, re-calls the convert endpoint with
   * `acknowledgeMissingPlans: true`.
   */
  async getUpgradePreflight(id: number): Promise<ConversionPreflightEntity> {
    const department = await this.departmentRepository.findOne(id);
    if (!department) {
      throw new NotFoundException(
        DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
      );
    }
    // Mirror the convert guard so both halves of the flow agree — otherwise the
    // FE would render the upgrade warning for a source the POST rejects anyway.
    if (department.isArchived) {
      throw new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    }

    return this.resolvePreflight(
      EOperationPlanEntityType.DEPARTMENT,
      department.id,
      department.canHasAnOpPlan,
    );
  }

  /**
   * AOP-7082 AC 4.a — pre-downgrade check, the mirror of `getUpgradePreflight`.
   * Read-only; the FE calls it when "Downgrade to Department" is clicked and, on
   * proceed, re-calls the convert endpoint with `acknowledgeMissingPlans: true`.
   */
  async getDowngradePreflight(id: number): Promise<ConversionPreflightEntity> {
    const division = await this.divisionRepository.findOne(id);
    if (!division) {
      throw new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND);
    }
    // Mirror the convert guard so both halves of the flow agree — otherwise the
    // FE would render the downgrade warning for a source the POST rejects anyway.
    if (division.isArchived) {
      throw new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    }

    return this.resolvePreflight(
      EOperationPlanEntityType.DIVISION,
      division.id,
      division.canHasAnOpPlan,
    );
  }

  /**
   * AC 4.a as two distinct steps — `hasOwnOpPlan` is only true when the source
   * genuinely owns plans, so the field means what its name says:
   *
   *   i.  the "Does this entity have an OP plan?" toggle (`canHasAnOpPlan`)
   *       gates the whole check — off means it contributes to its parent;
   *   ii. only when the source **HAS** at least one plan of its own does the
   *       2024..current gap check run.
   *
   * A toggle-on entity with no plans at all therefore reports
   * `{ hasOwnOpPlan: false, missingYears: [] }`: there is no plan history for a
   * gap to exist in, so no "Missing Operational Plans" warning is raised. Both
   * false cases proceed straight to the confirmation dialog (AC 4.b).
   *
   * Shared by both conversion directions (AOP-7082) — parameterised on entity
   * type rather than taking a `Department`, so the upgrade and the downgrade
   * cannot drift on what "missing years" means.
   */
  private async resolvePreflight(
    entityType: EOperationPlanEntityType,
    entityId: number,
    canHasAnOpPlan: boolean,
  ): Promise<ConversionPreflightEntity> {
    if (!canHasAnOpPlan) {
      return { hasOwnOpPlan: false, missingYears: [] };
    }

    const presentYears =
      await this.operationPlanService.getOpPlanYearsAcrossConversionChain(
        entityType,
        entityId,
      );
    if (!presentYears.length) {
      return { hasOwnOpPlan: false, missingYears: [] };
    }

    return {
      hasOwnOpPlan: true,
      missingYears: computeMissingOpPlanYears(
        presentYears,
        new Date().getFullYear(),
      ),
    };
  }

  /**
   * Server-side backstop for AC 4.a: a conversion may only proceed with missing
   * OP-plan years when the caller explicitly acknowledged them. The missing
   * years ride along in the error body so the FE can render them without a
   * second preflight call.
   *
   * Shared by both directions — the source is passed as
   * `(entityType, entityId, canHasAnOpPlan)` rather than a model instance, since
   * `Department` and `Division` have no common supertype.
   */
  private async assertMissingOpPlanYearsAcknowledged(
    entityType: EOperationPlanEntityType,
    entityId: number,
    canHasAnOpPlan: boolean,
    acknowledgeMissingPlans?: boolean,
  ): Promise<void> {
    if (acknowledgeMissingPlans) {
      return;
    }

    const { missingYears } = await this.resolvePreflight(
      entityType,
      entityId,
      canHasAnOpPlan,
    );
    if (missingYears.length) {
      throw new BadRequestException({
        ...ENTITY_CONVERSION_ERROR_VOCABULARY.MISSING_OP_PLAN_YEARS_NOT_ACKNOWLEDGED,
        missingYears,
      });
    }
  }

  /**
   * AOP-4875 P5 / AOP-7082 — demote a Division to a Department **or Management
   * Unit** (archive + recreate), mirroring `convertDepartmentToDivision` with the
   * role map reversed.
   *
   * `dto.targetType` picks what the successor becomes (AC 4.b.1). Placement is a
   * REQUIRED `clusterId` plus an OPTIONAL `divisionId` (AC 4.b.2): cluster only
   * -> standalone, cluster + division -> reporting to that division. This
   * replaced P5's `clusterId` XOR `divisionId` rule, so a body carrying both is
   * now valid rather than a 400. `dto.keepUnitsOnDivision` decides whether the
   * Units follow (AC 6).
   */
  async convertDivisionToDepartment(
    id: number,
    dto: ConvertDivisionToDepartmentDto,
    sessionUser?: User,
  ): Promise<TDepartmentResponse> {
    // AOP-7082 AC 4.b.2 — `{ clusterId, divisionId }` together is now a VALID
    // "reports to a Division" payload, so the old XOR check is gone. Only
    // self-placement is checkable from the input alone; the other two placement
    // invariants (target active, target in the chosen cluster) need DB reads and
    // are enforced inside the transaction below.
    if (dto.divisionId === id) {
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

      // Approval gate (AOP-4875 OQ-9, widened by AOP-7082 AC 2.b/3.b): block
      // while ANY OP plan — past years included — is not yet Cleared / Executive
      // Review / Approved. AC 3.b.i (a plan approved then reopened/recalled back
      // below Cleared) falls out of this with no separate rule. Mongo read — not
      // part of the PG transaction, but a throw here rolls back via the catch.
      await this.operationPlanService.assertEntityConvertible(
        EOperationPlanEntityType.DIVISION,
        id,
        true,
      );

      // Missing-plans backstop (AC 4.a). The primary path is the preflight GET;
      // this catches a client that skipped it or raced a plan deletion.
      await this.assertMissingOpPlanYearsAcknowledged(
        EOperationPlanEntityType.DIVISION,
        id,
        division.canHasAnOpPlan,
        dto.acknowledgeMissingPlans,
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

      // AC 12.g — freeze the personnel roles BEFORE `applyRoleRemap` moves them
      // to the department, so the archived row keeps a display-only record of who
      // held which role at archive time.
      const archivedRoleSnapshot =
        await this.buildArchivedRoleSnapshot(assignments);

      // Validate the chosen placement target inside the transaction. AC 4.b.2
      // makes the cluster REQUIRED, so it is always checked — no longer only in
      // the standalone branch.
      await this.clusterService.findById(dto.clusterId, true, transaction);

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
        // AC 4.b.2 scopes the Division dropdown to "active Divisions within the
        // selected Cluster", so a parent from another cluster is a placement the
        // UI cannot produce — reject it rather than silently creating a successor
        // whose cluster and parent division disagree.
        if (targetParent.clusterId !== dto.clusterId) {
          throw new BadRequestException(
            ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT,
          );
        }
      }

      department = await this.departmentRepository.create(
        {
          // AC 4.b.1 — the successor is whatever the admin picked, no longer
          // always a Department.
          type: dto.targetType,
          shortName: division.shortName,
          fullName: division.fullName,
          canHasAnOpPlan: division.canHasAnOpPlan,
          clusterId: dto.clusterId,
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

      // AC 6: the unit placement is a single global choice. When the admin keeps
      // them on the source they stay pointed at the (now-archived) division and
      // stay ACTIVE — no isArchived write on units — so they can be re-homed later.
      if (!dto.keepUnitsOnDivision) {
        await this.conversionRepository.moveUnitsToDepartment(
          id,
          departmentId,
          transaction,
        );
      }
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
        // AC 12.d — the session user is the one performing the downgrade.
        { archivedById: sessionUser?.id ?? null, archivedRoleSnapshot },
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

  /**
   * AOP-6910 AC 4.c.i — the admin picks the target cluster, so a supplied
   * `requestedClusterId` wins once it is validated to exist (inside the same
   * transaction, mirroring the demotion path). The auto-derived cluster is kept
   * as the fallback for a caller that supplies none; the HTTP DTO makes
   * `clusterId` required, so over the API the requested branch always runs.
   */
  private async resolveTargetClusterId(
    department: Department,
    isReporting: boolean,
    transaction: Transaction,
    requestedClusterId?: number,
  ): Promise<number> {
    if (requestedClusterId != null) {
      await this.clusterService.findById(requestedClusterId, true, transaction);
      return requestedClusterId;
    }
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

      // Successor placement: always a cluster (`dto.clusterId`), optionally also a
      // parent division (`dto.divisionId`). Resolve the successor's cluster +
      // optional parent-division short names for the snapshot. Since AOP-7082 the
      // parent is required to sit in `dto.clusterId`, so both branches resolve the
      // same cluster — the parent lookup is kept for its short name.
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
