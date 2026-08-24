import { Sequelize } from 'sequelize-typescript';
import {
  BadRequestException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserService } from '@modules/user/user.service';
import { ClusterService } from '@modules/cluster/cluster.service';
import { Op, Transaction } from 'sequelize';
import { DepartmentRepository } from '@modules/department/department.repository';
import { IManipulateDepartmentRequest } from '@modules/department/interfaces/department.interface';
import { DivisionService } from '@modules/division/division.service';
import { GetAllDepartmentsDto } from '@modules/department/dto/department.dto';
import { EDepartmentArchiveFilter } from '@modules/department/enums/department-archive-filter.enum';
import {
  DEPARTMENT_UPGRADE_BLOCK_REASON,
  EXTENDED_DEPARTMENT_RELATIONS,
} from '@modules/department/constants/constants';
import {
  findBlockingConversionPlans,
  groupConversionGatePlansByEntity,
} from '@modules/operation-plan/utils/conversion-approval-gate.util';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { departmentMapper } from '@common/mappers/department.mapper';
import { TDepartmentResponse } from '@common/types/department.types';
import { TCreatedResponse } from '@common/types/common.types';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import { IDepartmentByShortName } from '@common/interfaces/department.interface';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { User } from '@common/database/models/user.model';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import {
  ObjectiveTierResolver,
  tierIdsAtRungFrom,
} from '@modules/assessment-level/objective-tier.resolver';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { ObjectiveRepository } from '@modules/objective/repositories/objective.repository';
import { OBJECTIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/objective.error.vocabulary';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import {
  ENTITY_NAME_UPDATED_EVENT,
  EntityNameUpdatedPayload,
} from '@modules/operation-plan/events/entity-name-updated.event';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { UserRepository } from '@modules/user/user.repository';
import {
  buildIdToFullNameMap,
  collectNamesByAssignmentRole,
  departmentPersonnelFromRoleBuckets,
  joinNamesForUserIds,
} from '@modules/audit-log/helpers/audit-personnel-snapshot.helper';
import {
  buildDepartmentOrgAuditChanges,
  DEPARTMENT_PERSONNEL_DIFF_FIELDS,
  diffLabeledSnapshots,
  formatWorkProgramNames,
  mergeAuditChanges,
  normalizeMultiValueNameList,
} from '@modules/audit-log/helpers/audit-log-snapshot-diff.helper';
import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';

@Injectable()
export class DepartmentService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly userService: UserService,
    private readonly clusterService: ClusterService,
    private readonly divisionService: DivisionService,
    private readonly departmentRepository: DepartmentRepository,
    private readonly managementUnitService: ManagementUnitService,
    private readonly userRoleService: UserRoleService,
    private readonly assessmentLevelService: AssessmentLevelService,
    private objectiveRepository: ObjectiveRepository,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
    private readonly userRepository: UserRepository,
    private readonly objectiveTierResolver: ObjectiveTierResolver,
    // AOP-6910: one batched OP-plan status read backs the list's `canUpgrade`
    // flag. Injected from OperationPlanDataModule, not OperationPlanService —
    // the full module would form a cycle through FileModule.
    private readonly operationPlanRepository: OperationPlanRepository,
  ) {}

  private async buildDepartmentPersonnelFromCreate(
    req: IManipulateDepartmentRequest,
  ): Promise<Record<string, unknown>> {
    const ids = [
      ...(req.headOfDepartmentOrManagementUnitId
        ? [req.headOfDepartmentOrManagementUnitId]
        : []),
      ...(req.personalAssistant ?? []),
      ...(req.officeManager ?? []),
    ].filter((x): x is number => typeof x === 'number');
    const map = await buildIdToFullNameMap(this.userService, ids);
    return {
      headOfDepartmentFullName: req.headOfDepartmentOrManagementUnitId
        ? map.get(req.headOfDepartmentOrManagementUnitId) ?? ''
        : '',
      personalAssistantFullNames: joinNamesForUserIds(
        req.personalAssistant ?? [],
        map,
      ),
      officeManagerFullNames: joinNamesForUserIds(req.officeManager ?? [], map),
    };
  }

  private departmentPersonnelSnapshotFromUsers(
    users: User[],
    departmentId: number,
  ): Record<string, unknown> {
    const buckets = collectNamesByAssignmentRole(
      users,
      departmentId,
      EUserAssignment.DEPARTMENT,
      [
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ERole.PERSONAL_ASSISTANT,
        ERole.OFFICE_MANAGER,
      ],
    );
    return departmentPersonnelFromRoleBuckets(buckets);
  }

  async create(
    createClusterReq: IManipulateDepartmentRequest,
    sessionUser?: User,
  ): Promise<TCreatedResponse> {
    const {
      clusterId,
      canHasAnOpPlan,
      personalAssistant,
      shortName,
      fullName,
      divisionId,
      headOfDepartmentOrManagementUnitId,
      type,
      officeManager,
      workProgramIds,
    } = createClusterReq;
    await this.managementUnitService.checkIfShortNameAlreadyUsed(shortName);
    const transaction = await this.sequelize.transaction();

    try {
      if (clusterId) {
        await this.clusterService.findById(clusterId, true, transaction);
      }

      if (divisionId) {
        await this.divisionService.findById(divisionId, true, transaction);
      }

      const department = await this.departmentRepository.create(
        {
          type,
          shortName,
          fullName,
          clusterId,
          divisionId,
          canHasAnOpPlan,
        },
        transaction,
      );
      await this.managementUnitService.saveShortName(shortName, transaction);

      await this.userService.addRolesAndAssignment(
        headOfDepartmentOrManagementUnitId
          ? [headOfDepartmentOrManagementUnitId]
          : [],
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        EUserAssignment.DEPARTMENT,
        department.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        personalAssistant,
        ERole.PERSONAL_ASSISTANT,
        EUserAssignment.DEPARTMENT,
        department.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        officeManager,
        ERole.OFFICE_MANAGER,
        EUserAssignment.DEPARTMENT,
        department.id,
        transaction,
      );

      // upsert WPs
      if (workProgramIds?.length) {
        await department.$set('workPrograms', workProgramIds, {
          transaction,
        });
      }

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const personnel =
          await this.buildDepartmentPersonnelFromCreate(createClusterReq);
        let clusterShortName: string | undefined;
        let divisionShortName: string | undefined;
        if (clusterId) {
          const c = await this.clusterService.findById(clusterId);
          clusterShortName = c.shortName;
        }
        if (divisionId) {
          const d = await this.divisionService.findById(divisionId);
          divisionShortName = d.shortName;
        }
        this.auditLogService.logCreate({
          entityType: EAuditEntity.DEPARTMENT,
          entityId: department.id,
          entityName: fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: {
            departmentId: department.id,
            divisionId,
            clusterId,
          },
          snapshot: {
            shortName,
            fullName,
            type,
            clusterId,
            divisionId,
            canHasAnOpPlan,
            ...(clusterShortName !== undefined ? { clusterShortName } : {}),
            ...(divisionShortName !== undefined ? { divisionShortName } : {}),
            ...personnel,
          },
        });
      }

      return { id: department.id };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async getDepartmentViewPermissionsByTierId(tierId: number, user: User) {
    const departmentIds: number[] = [];
    let canGetAllDepartments: boolean = false;
    // Returned alongside the ids so callers can filter departments by rung
    // instead of by the legacy tier id (AOP-7083).
    let objectiveRung: EObjectiveRung | undefined;

    if (tierId) {
      const assessmentLevel = await this.assessmentLevelService.findOneById(
        tierId,
        true,
      );

      // AOP-1234 Phase 4: resolve the org-level rungs so any tier mapped to the
      // Division/Standalone-Dept rung (Tier-2 semantics) or the Reporting-Dept
      // rung (Tier-2.5 semantics) scopes like its legacy counterpart. One tier
      // read, both rung views derived; includeRetired so a retired tier's
      // objectives still resolve their scope.
      const tiers = await this.objectiveTierResolver.listObjectiveTiers();
      const isTier2Rung = tierIdsAtRungFrom(
        tiers,
        EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        true,
      ).includes(assessmentLevel.id);
      const isTier25Rung = tierIdsAtRungFrom(
        tiers,
        EObjectiveRung.REPORTING_DEPARTMENT,
        true,
      ).includes(assessmentLevel.id);

      objectiveRung = isTier2Rung
        ? EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT
        : isTier25Rung
          ? EObjectiveRung.REPORTING_DEPARTMENT
          : undefined;

      for (const role of user.roles) {
        // Executive roles can see all departments for Tier 2 and Tier 2.5
        if (
          [
            ERole.EXECUTIVE,
            ERole.DELEGATED_AUTHORITY,
            ERole.PLATFORM_ADMINISTRATOR,
          ].includes(role.role) &&
          (isTier2Rung || isTier25Rung)
        ) {
          canGetAllDepartments = true;
          break;
        }

        // Department roles - can see their departments
        if (
          [
            ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
            ERole.DEPARTMENT_ADMINISTRATOR,
            ERole.PERSONAL_ASSISTANT,
          ].includes(role.role)
        ) {
          if (isTier2Rung || isTier25Rung) {
            role.roleAssignments.forEach((assignment) => {
              switch (assignment.entityType) {
                case EUserAssignment.DEPARTMENT:
                  departmentIds.push(assignment.entityId);
                  break;
                default:
                  break;
              }
            });
          }
        }

        // Division roles - can see departments under their divisions
        // For Tier 2: Division roles don't see departments (Tier 2 is for standalone departments)
        // For Tier 2.5: Division roles see departments under their divisions
        if (
          [
            ERole.MANAGING_DIRECTOR,
            ERole.DIVISION_ADMINISTRATOR,
            ERole.PERSONAL_ASSISTANT,
          ].includes(role.role)
        ) {
          for (const assignment of role.roleAssignments) {
            switch (assignment.entityType) {
              case EUserAssignment.DIVISION:
                // Only for Tier 2.5: show departments under division
                if (isTier25Rung) {
                  const childDepartmentIds =
                    await this.divisionService.findAllDepartmentIdsForDivisions(
                      [assignment.entityId],
                    );

                  if (childDepartmentIds.length) {
                    departmentIds.push(...childDepartmentIds);
                  }
                }
                break;
              default:
                break;
            }
          }
        }
      }
    }

    return {
      departmentIds,
      canGetAllDepartments,
      objectiveRung,
    };
  }

  async findAll(
    paginationDto: GetAllDepartmentsDto,
    user: User,
  ): Promise<{ rows: TDepartmentResponse[]; count: number }> {
    const { tierId } = paginationDto;

    if (tierId) {
      const { departmentIds, canGetAllDepartments, objectiveRung } =
        await this.getDepartmentViewPermissionsByTierId(tierId, user);

      if (!departmentIds.length && !canGetAllDepartments) {
        return {
          rows: [],
          count: 0,
        };
      }

      const result = await this.departmentRepository.findAndCountAllDepartments(
        {
          ...paginationDto,
          idsArr: departmentIds,
          canGetAllDepartments,
          objectiveRung,
        },
      );

      return {
        rows: await this.withUpgradeEligibility(departmentMapper(result.rows)),
        count: result.count,
      };
    }

    const result =
      await this.departmentRepository.findAndCountAllDepartments(paginationDto);

    return {
      rows: await this.withUpgradeEligibility(departmentMapper(result.rows)),
      count: result.count,
    };
  }

  /**
   * AOP-6910 AC 3.a — stamp `canUpgrade` / `upgradeBlockReason` on a page of
   * departments so the FE can disable the "Upgrade to Division" menu item and
   * show a tooltip without probing each row.
   *
   * One batched Mongo read for the whole page (not one per row), and the check
   * is the non-throwing `findBlockingConversionPlans` with `includePastYears`
   * — the same rule the convert endpoint enforces, so the flag and the 400
   * cannot disagree. `assertEntityConvertible` is deliberately not reused: it
   * throws, which is wrong for a render-time flag.
   */
  private async withUpgradeEligibility(
    rows: TDepartmentResponse[],
  ): Promise<TDepartmentResponse[]> {
    if (!rows.length) {
      return rows;
    }

    const plansByEntity = groupConversionGatePlansByEntity(
      await this.operationPlanRepository.getPlanYearStatusesByEntities(
        EOperationPlanEntityType.DEPARTMENT,
        rows.map((row) => row.id),
      ),
    );
    const currentYear = new Date().getFullYear();

    return rows.map((row) => {
      // An archived department is already converted — it can never be upgraded
      // again, and that takes precedence over any plan-status reason.
      if (row.isArchived) {
        return {
          ...row,
          canUpgrade: false,
          upgradeBlockReason: DEPARTMENT_UPGRADE_BLOCK_REASON.ALREADY_ARCHIVED,
        };
      }

      const blocking = findBlockingConversionPlans(
        plansByEntity.get(row.id) ?? [],
        currentYear,
        true,
      );

      return blocking.length
        ? {
            ...row,
            canUpgrade: false,
            upgradeBlockReason:
              DEPARTMENT_UPGRADE_BLOCK_REASON.UNAPPROVED_OP_PLANS,
          }
        : { ...row, canUpgrade: true };
    });
  }

  async findAllByIdsArrAndDivision(
    paginationDto: GetAllDepartmentsDto,
    idsArr: number[],
    divisionId: number,
  ): Promise<{ rows: TDepartmentResponse[]; count: number }> {
    const result = await this.departmentRepository.findAndCountAllDepartments({
      ...paginationDto,
      idsArr,
      divisionId,
      // AOP-6910: this backs the OP-plan contributing-departments picker, which
      // must stay live-only now that the list default is ALL. Overrides any
      // `archiveStatus` the caller passed through — an archived department can
      // never be a live contributor.
      archiveStatus: EDepartmentArchiveFilter.ACTIVE,
    });

    return {
      rows: departmentMapper(result.rows),
      count: result.count,
    };
  }

  /**
   * Batch-resolves `{ id, shortName }` for the given department ids (AOP-6181) —
   * used to render the assigned-entities variable on Work Programmes pillar
   * tables at OP-plan materialization. Returns only the ids that exist.
   */
  async findByIds(
    ids: number[],
  ): Promise<Array<{ id: number; shortName: string }>> {
    if (!ids.length) {
      return [];
    }
    const rows = await this.departmentRepository.findAll(undefined, {
      id: { [Op.in]: ids },
    });
    return rows.map((row) => ({ id: row.id, shortName: row.shortName }));
  }

  async findById(id: number, throwError = false, transaction?: Transaction) {
    const department = await this.departmentRepository.findOne(
      id,
      transaction,
      EXTENDED_DEPARTMENT_RELATIONS,
    );

    if (!department && throwError) {
      throw new NotFoundException(
        DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
      );
    }

    const [mappedDepartment] = departmentMapper([department]);

    return mappedDepartment;
  }

  async deleteById(id: number, sessionUser?: User): Promise<number> {
    const department = await this.findById(id, true);
    if (department?.isArchived) {
      throw new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    }
    await this.userRoleService.checkIsAnyRolesAssignedToEntity(
      id,
      EUserAssignment.DEPARTMENT,
    );
    if (department?.units?.length) {
      throw new BadRequestException(
        DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_CAN_NOT_BE_DELETED,
      );
    }
    if (department?.hasAnOpPlan) {
      throw new BadRequestException(
        DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_CAN_NOT_BE_DELETED,
      );
    }
    // AOP-7082 AC 13 — a department created by downgrading a Division inherits
    // responsibility for that division's historical OP plans. Deleting it would
    // leave those plans reachable only through an archived row whose successor no
    // longer exists. Mirrors the division-side guard (AOP-6910 AC 13).
    if (department?.convertedFromDivision?.hasAnOpPlan) {
      throw new BadRequestException(
        DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_LINKED_TO_ARCHIVED_DIVISION_CANNOT_DELETE,
      );
    }

    const assignees = await this.userRepository.getUsersByAssignment(
      id,
      EUserAssignment.DEPARTMENT,
    );
    const personnelSnapshot = this.departmentPersonnelSnapshotFromUsers(
      assignees,
      id,
    );

    const transaction = await this.sequelize.transaction();

    try {
      const result = await this.departmentRepository.delete({
        where: {
          id,
        },
      });

      await this.managementUnitService.deleteByShortName(
        department.shortName,
        transaction,
      );

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        let clusterShortName: string | undefined;
        let divisionShortName: string | undefined;
        if (department.clusterId) {
          const c = await this.clusterService.findById(department.clusterId);
          clusterShortName = c.shortName;
        }
        if (department.divisionId) {
          const d = await this.divisionService.findById(department.divisionId);
          divisionShortName = d.shortName;
        }
        this.auditLogService.logDelete({
          entityType: EAuditEntity.DEPARTMENT,
          entityId: id,
          entityName: department.fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: {
            departmentId: id,
            divisionId: department.divisionId,
            clusterId: department.clusterId,
          },
          snapshot: {
            shortName: department.shortName,
            fullName: department.fullName,
            type: department.type,
            clusterId: department.clusterId,
            divisionId: department.divisionId,
            ...(clusterShortName !== undefined ? { clusterShortName } : {}),
            ...(divisionShortName !== undefined ? { divisionShortName } : {}),
            ...personnelSnapshot,
          },
        });
      }

      return result;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  async updateById(
    id: number,
    changeDepartmentReq: IManipulateDepartmentRequest,
    sessionUser?: User,
  ) {
    const {
      personalAssistant,
      officeManager,
      headOfDepartmentOrManagementUnitId,
      ...departmentRest
    } = changeDepartmentReq;
    const department = await this.findById(id, true);
    if (department?.isArchived) {
      throw new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    }
    const before = {
      shortName: department.shortName,
      fullName: department.fullName,
      type: department.type,
      clusterId: department.clusterId,
      divisionId: department.divisionId,
      canHasAnOpPlan: department.canHasAnOpPlan,
    };
    const assigneesBefore = await this.userRepository.getUsersByAssignment(
      id,
      EUserAssignment.DEPARTMENT,
    );
    const personnelBefore = this.departmentPersonnelSnapshotFromUsers(
      assigneesBefore,
      id,
    );
    const transaction = await this.sequelize.transaction();

    try {
      const { divisionId, clusterId } = changeDepartmentReq;
      if (Object.keys(departmentRest).length) {
        if (
          changeDepartmentReq.shortName &&
          changeDepartmentReq.shortName !== department.shortName
        ) {
          await this.managementUnitService.checkIfShortNameAlreadyUsed(
            changeDepartmentReq.shortName,
          );

          await Promise.all([
            this.managementUnitService.saveShortName(
              changeDepartmentReq.shortName,
              transaction,
            ),
            this.managementUnitService.deleteByShortName(
              department.shortName,
              transaction,
            ),
          ]);
        }

        if (clusterId && clusterId !== department.clusterId) {
          await this.clusterService.findById(clusterId, true, transaction);
        }

        if (divisionId && divisionId !== department.divisionId) {
          await this.divisionService.findById(divisionId, true, transaction);
        }

        const departmentInstance = await this.departmentRepository.update(
          {
            ...removeEmptyValuesFromObject(departmentRest),
            divisionId: divisionId ?? null,
          },
          {
            where: {
              id,
            },
            transaction,
          },
          true,
        );

        // upsert WPs
        if (changeDepartmentReq.workProgramIds?.length) {
          await departmentInstance.$set(
            'workPrograms',
            changeDepartmentReq.workProgramIds,
            {
              transaction,
            },
          );
        } else {
          await departmentInstance.$set('workPrograms', [], { transaction });
        }

        // reassign  objectives
        await this.reassignObjectives(id, changeDepartmentReq, transaction);
      }

      await this.userService.changeRolesAssignment({
        roles: {
          [EUserAssignment.DIVISION]: {},
          [EUserAssignment.DEPARTMENT]: {
            officeManager,
            personalAssistant,
            headOfDepartmentOrManagementUnitId,
          },
          [EUserAssignment.CLUSTER]: {},
          [EUserAssignment.SUBSIDIARY]: {},
        },
        entity: department,
        entityType: EUserAssignment.DEPARTMENT,
        transaction,
      });

      await transaction.commit();

      const nameChanged =
        (changeDepartmentReq.shortName &&
          changeDepartmentReq.shortName !== department.shortName) ||
        (changeDepartmentReq.fullName &&
          changeDepartmentReq.fullName !== department.fullName);
      if (nameChanged) {
        const updatedDepartment = await this.findById(id);
        this.eventEmitter.emit(ENTITY_NAME_UPDATED_EVENT, {
          entityId: id,
          entityType: EOperationPlanEntityType.DEPARTMENT,
          shortName: updatedDepartment.shortName,
          fullName: updatedDepartment.fullName,
          departmentType: updatedDepartment.type,
        } as EntityNameUpdatedPayload);
      }

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const after = {
          shortName: changeDepartmentReq.shortName ?? before.shortName,
          fullName: changeDepartmentReq.fullName ?? before.fullName,
          type: changeDepartmentReq.type ?? before.type,
          clusterId:
            'clusterId' in changeDepartmentReq
              ? changeDepartmentReq.clusterId ?? null
              : before.clusterId,
          divisionId:
            'divisionId' in changeDepartmentReq
              ? changeDepartmentReq.divisionId ?? null
              : before.divisionId,
          canHasAnOpPlan:
            changeDepartmentReq.canHasAnOpPlan ?? before.canHasAnOpPlan,
        };
        const scalarChanges = this.auditLogService.diffChanges(before, after, [
          'shortName',
          'fullName',
          'type',
          'clusterId',
          'divisionId',
          'canHasAnOpPlan',
        ]);
        const assigneesAfter = await this.userRepository.getUsersByAssignment(
          id,
          EUserAssignment.DEPARTMENT,
        );
        const personnel = this.departmentPersonnelSnapshotFromUsers(
          assigneesAfter,
          id,
        );
        let beforeClusterShortName: string | null = null;
        let beforeDivisionShortName: string | null = null;
        if (before.clusterId) {
          const c = await this.clusterService.findById(before.clusterId);
          beforeClusterShortName = c.shortName;
        }
        if (before.divisionId) {
          const d = await this.divisionService.findById(before.divisionId);
          beforeDivisionShortName = d.shortName;
        }
        let afterClusterShortName: string | null = null;
        let afterDivisionShortName: string | null = null;
        if (after.clusterId) {
          const c = await this.clusterService.findById(after.clusterId);
          afterClusterShortName = c.shortName;
        }
        if (after.divisionId) {
          const d = await this.divisionService.findById(after.divisionId);
          afterDivisionShortName = d.shortName;
        }
        const orgChanges = buildDepartmentOrgAuditChanges({
          extrasBefore: {
            clusterShortName: beforeClusterShortName,
            divisionShortName: beforeDivisionShortName,
          },
          extrasAfter: {
            clusterShortName: afterClusterShortName,
            divisionShortName: afterDivisionShortName,
          },
        });
        const dtoPersonnel: Record<string, unknown> = {};
        if (headOfDepartmentOrManagementUnitId != null) {
          const map = await buildIdToFullNameMap(this.userService, [
            headOfDepartmentOrManagementUnitId,
          ]);
          dtoPersonnel.headOfDepartmentFullName =
            map.get(headOfDepartmentOrManagementUnitId) ?? '';
        }
        if (personalAssistant?.length) {
          const map = await buildIdToFullNameMap(
            this.userService,
            personalAssistant,
          );
          dtoPersonnel.personalAssistantFullNames = joinNamesForUserIds(
            personalAssistant,
            map,
          );
        }
        if (officeManager?.length) {
          const map = await buildIdToFullNameMap(
            this.userService,
            officeManager,
          );
          dtoPersonnel.officeManagerFullNames = joinNamesForUserIds(
            officeManager,
            map,
          );
        }
        const personnelAfter = { ...personnel, ...dtoPersonnel };
        const personnelChanges = diffLabeledSnapshots(
          personnelBefore,
          personnelAfter,
          DEPARTMENT_PERSONNEL_DIFF_FIELDS,
        );
        const workProgramChanges: IAuditLogChange[] = [];
        const beforeWorkPrograms = formatWorkProgramNames(
          department.workPrograms,
        );
        const refreshedDepartment = await this.findById(id);
        const afterWorkPrograms = formatWorkProgramNames(
          refreshedDepartment.workPrograms,
        );
        if (
          normalizeMultiValueNameList(beforeWorkPrograms) !==
          normalizeMultiValueNameList(afterWorkPrograms)
        ) {
          workProgramChanges.push({
            field: 'workProgramContribution',
            oldValue: beforeWorkPrograms || null,
            newValue: afterWorkPrograms || null,
          });
        }
        const changes = mergeAuditChanges(
          scalarChanges,
          orgChanges,
          personnelChanges,
          workProgramChanges,
        );
        this.auditLogService.logUpdate({
          entityType: EAuditEntity.DEPARTMENT,
          entityId: id,
          entityName: after.fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: {
            departmentId: id,
            divisionId: after.divisionId,
            clusterId: after.clusterId,
          },
          changes,
          snapshot: {
            shortName: after.shortName,
            fullName: after.fullName,
            type: after.type,
            ...(afterClusterShortName != null
              ? { clusterShortName: afterClusterShortName }
              : {}),
            ...(afterDivisionShortName != null
              ? { divisionShortName: afterDivisionShortName }
              : {}),
            ...personnelAfter,
          },
        });
      }
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  async findByShortNamesArr(
    shortNamesArr: string[],
    transaction?: Transaction,
  ): Promise<IDepartmentByShortName[]> {
    return this.departmentRepository.findDepartmentByShortNames(
      shortNamesArr,
      transaction,
    );
  }

  async countByIds(ids: number[]): Promise<number> {
    return await this.departmentRepository.countByIds(ids);
  }

  async changeHasAnOpPlanValue(
    id: number,
    value = true,
    transaction?: Transaction,
  ) {
    await this.departmentRepository.updateHasAnOpPlanColumn(
      id,
      value,
      transaction,
    );
  }

  async getHasAnOpPlanColumnValue(id: number) {
    return this.departmentRepository.getHasAnOpPlanColumn(id);
  }

  async getDepartmentIdsByDivisionIdsArr(divisionIdsArr: number[]) {
    const departments =
      await this.departmentRepository.findAllByDivisionIdsArr(divisionIdsArr);

    return departments.map((department) => department.id);
  }

  async getAllByIds(ids: number[], transaction?: Transaction) {
    return this.departmentRepository.findAll(transaction, {
      id: {
        [Op.in]: ids,
      },
    });
  }

  /**
   * Archived departments linked to a successor division (AOP-4875 §2.6),
   * for the OP historical-visibility permission expansion.
   */
  async findArchivedConversionLinks(transaction?: Transaction) {
    return this.departmentRepository.findArchivedConversionLinks(transaction);
  }

  /** Whether a department is archived (AOP-4875 OP view-only guard). */
  async isArchivedById(id: number): Promise<boolean> {
    return this.departmentRepository.isArchivedById(id);
  }

  /**
   * AOP-7082 AC 10.d — whether this department is a downgrade successor, i.e.
   * whether an archived Division points at it. Consumed by
   * `OperationPlanService.isPastYearRestrictedEntity`; see the repository method
   * for why this cannot be answered from a column on `Department`.
   */
  async isConvertedFromDivision(id: number): Promise<boolean> {
    return this.departmentRepository.isConvertedFromDivisionById(id);
  }

  private async reassignObjectives(
    id: number,
    changeDepartmentReq: IManipulateDepartmentRequest,
    transaction?: Transaction,
  ) {
    const { objectivesMap, clusterId, divisionId } = changeDepartmentReq;
    if (
      !objectivesMap ||
      !objectivesMap.length ||
      (!clusterId && !divisionId)
    ) {
      return;
    }

    // Validate objectives in dto
    const objectiveIdsFromMap = objectivesMap.map((obj) => obj.objectiveId);
    const existingObjectives =
      await this.objectiveRepository.findAllByIds(objectiveIdsFromMap);
    const existingObjectiveIds: number[] = existingObjectives.map(
      (obj) => obj.id,
    );

    const nonExistentObjectiveIds = objectiveIdsFromMap.filter(
      (id) => !existingObjectiveIds.includes(id),
    );

    if (nonExistentObjectiveIds.length) {
      throw new BadRequestException(OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND);
    }

    // @TODO: Add additional validation for parents - confirm parent obejctives correspond to the tierId of department's parent

    // Determine the correct tierId based on department structure:
    // - Tier 2: standalone Department (no divisionId) → Cluster
    // - Tier 2.5: Department → Division → Cluster
    const tierId = divisionId
      ? EAssessmentLevelIdObjective.TIER_2_5
      : EAssessmentLevelIdObjective.TIER_2;

    // Reassign each objective in the map
    for (const objective of objectivesMap) {
      const existingObjective = existingObjectives.find(
        (obj) => obj.id === objective.objectiveId,
      );
      if (!existingObjective?.name) {
        throw new NotFoundException(OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND);
      }

      await this.objectiveRepository.update(
        objective.objectiveId,
        {
          tierId,
          name: existingObjective.name,
          departmentId: id,
          parentIds: objective.parentIds,
        },
        transaction,
      );
    }

    return;
  }

  async findAllDivisionIdsForDepartments(
    departmentIds: number[],
  ): Promise<number[]> {
    return this.departmentRepository.findAllDivisionIdsForDepartments(
      departmentIds,
    );
  }

  async countAllDepartments(
    search: string,
    objectiveRung: EObjectiveRung | undefined,
    idsArr: number[],
    canGetAllDepartments: boolean,
  ): Promise<number> {
    return this.departmentRepository.countAllDepartments({
      search,
      idsArr,
      canGetAllDepartments,
      objectiveRung,
      // AOP-6910: this count backs the objectives picker, which must stay
      // live-only. The repository now honours the filter (it used to hardcode
      // `isArchived: false`), so the intent is stated here rather than implied.
      archiveStatus: EDepartmentArchiveFilter.ACTIVE,
    });
  }
}
