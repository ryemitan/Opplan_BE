import { Sequelize } from 'sequelize-typescript';
import { DIVISION_DOWNGRADE_BLOCK_REASON } from '@modules/division/constants/constants';
import {
  findBlockingConversionPlans,
  groupConversionGatePlansByEntity,
} from '@modules/operation-plan/utils/conversion-approval-gate.util';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { EDivisionArchiveFilter } from '@modules/division/enums/division-archive-filter.enum';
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
import { DivisionRepository } from '@modules/division/division.repository';
import { ClusterService } from '@modules/cluster/cluster.service';
import { GetAllDivisionsDto } from '@modules/division/dto/division.dto';
import { Op, Transaction } from 'sequelize';
import { DIVISION_RELATIONS } from '@modules/division/constants/constants';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { TDivisionResponse } from '@common/types/division.types';
import { TCreatedResponse } from '@common/types/common.types';
import { divisionMapper } from '@common/mappers/division.mapper';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import {
  IDivisionByShortName,
  IManipulateDivisionRequest,
} from '@common/interfaces/division.interface';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { User } from '@common/database/models/user.model';
import { ObjectiveTierResolver } from '@modules/assessment-level/objective-tier.resolver';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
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
  divisionPersonnelFromRoleBuckets,
  joinNamesForUserIds,
} from '@modules/audit-log/helpers/audit-personnel-snapshot.helper';
import {
  buildDivisionOrgAuditChanges,
  diffLabeledSnapshots,
  DIVISION_PERSONNEL_DIFF_FIELDS,
  formatWorkProgramNames,
  mergeAuditChanges,
  normalizeMultiValueNameList,
} from '@modules/audit-log/helpers/audit-log-snapshot-diff.helper';
import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';

@Injectable()
export class DivisionService {
  constructor(
    private readonly userService: UserService,
    private readonly clusterService: ClusterService,
    private readonly divisionRepository: DivisionRepository,
    private readonly sequelize: Sequelize,
    private readonly managementUnitService: ManagementUnitService,
    private readonly userRoleService: UserRoleService,
    private readonly assessmentLevelService: AssessmentLevelService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
    private readonly userRepository: UserRepository,
    private readonly objectiveTierResolver: ObjectiveTierResolver,
    // AOP-7082: the list needs one OP-plan status read for `canDowngrade`. The
    // data-only module is deliberate — importing the full OperationPlanModule
    // forms a module-level cycle that forwardRef cannot fix (see the note on
    // OperationPlanDataModule).
    private readonly operationPlanRepository: OperationPlanRepository,
  ) {}

  private async buildDivisionPersonnelFromCreate(
    req: IManipulateDivisionRequest,
  ): Promise<Record<string, unknown>> {
    const ids = [
      ...(req.managingDirectorId ? [req.managingDirectorId] : []),
      ...(req.personalAssistant ?? []),
      ...(req.officeManager ?? []),
    ].filter((x): x is number => typeof x === 'number');
    const map = await buildIdToFullNameMap(this.userService, ids);
    return {
      managingDirectorFullName: req.managingDirectorId
        ? map.get(req.managingDirectorId) ?? ''
        : '',
      personalAssistantFullNames: joinNamesForUserIds(
        req.personalAssistant ?? [],
        map,
      ),
      officeManagerFullNames: joinNamesForUserIds(req.officeManager ?? [], map),
    };
  }

  private divisionPersonnelSnapshotFromUsers(
    users: User[],
    divisionId: number,
  ): Record<string, unknown> {
    const buckets = collectNamesByAssignmentRole(
      users,
      divisionId,
      EUserAssignment.DIVISION,
      [ERole.MANAGING_DIRECTOR, ERole.PERSONAL_ASSISTANT, ERole.OFFICE_MANAGER],
    );
    return divisionPersonnelFromRoleBuckets(buckets);
  }

  async create(
    createClusterReq: IManipulateDivisionRequest,
    sessionUser?: User,
  ): Promise<TCreatedResponse> {
    const {
      clusterId,
      managingDirectorId,
      canHasAnOpPlan,
      personalAssistant,
      shortName,
      fullName,
      officeManager,
      workProgramIds,
    } = createClusterReq;
    await this.managementUnitService.checkIfShortNameAlreadyUsed(shortName);
    const transaction = await this.sequelize.transaction();

    try {
      await this.clusterService.findById(clusterId, true, transaction);

      const division = await this.divisionRepository.create(
        {
          clusterId,
          shortName,
          fullName,
          canHasAnOpPlan,
        },
        transaction,
      );
      await this.managementUnitService.saveShortName(shortName, transaction);

      await this.userService.addRolesAndAssignment(
        managingDirectorId ? [managingDirectorId] : [],
        ERole.MANAGING_DIRECTOR,
        EUserAssignment.DIVISION,
        division.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        personalAssistant,
        ERole.PERSONAL_ASSISTANT,
        EUserAssignment.DIVISION,
        division.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        officeManager,
        ERole.OFFICE_MANAGER,
        EUserAssignment.DIVISION,
        division.id,
        transaction,
      );

      // upsert WPs
      if (workProgramIds?.length) {
        await division.$set('workPrograms', workProgramIds, {
          transaction,
        });
      } else {
        await division.$set('workPrograms', [], { transaction });
      }

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const clusterMeta = await this.clusterService.findById(clusterId);
        const personnel =
          await this.buildDivisionPersonnelFromCreate(createClusterReq);
        this.auditLogService.logCreate({
          entityType: EAuditEntity.DIVISION,
          entityId: division.id,
          entityName: fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: { divisionId: division.id, clusterId },
          snapshot: {
            shortName,
            fullName,
            clusterId,
            clusterShortName: clusterMeta.shortName,
            canHasAnOpPlan,
            ...personnel,
          },
        });
      }

      return { id: division.id };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async getDivisionViewPermissionsByTierId(tierId: number, user: User) {
    const divisionIds: number[] = [];
    let canGetAllDivisions: boolean = false;

    if (tierId) {
      const assessmentLevel = await this.assessmentLevelService.findOneById(
        tierId,
        true,
      );

      // Any tier at the Division/Standalone-Department rung, not the hardcoded
      // id 6 (AOP-1234 Phase 4). includeRetired: objectives on a retired tier
      // still resolve their scope.
      const divisionRungTierIds =
        await this.objectiveTierResolver.tierIdsAtRung(
          EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
          true,
        );

      for (const role of user.roles) {
        if (
          [
            ERole.EXECUTIVE,
            ERole.PLATFORM_ADMINISTRATOR,
            ERole.DELEGATED_AUTHORITY,
          ].includes(role.role)
        ) {
          canGetAllDivisions = true;
          break;
        }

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
                if (divisionRungTierIds.includes(assessmentLevel.id)) {
                  divisionIds.push(assignment.entityId);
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
      divisionIds,
      canGetAllDivisions,
    };
  }

  async findAll(
    paginationDto: GetAllDivisionsDto,
    user: User,
  ): Promise<{ rows: TDivisionResponse[]; count: number }> {
    const { tierId } = paginationDto;

    if (tierId) {
      const { divisionIds, canGetAllDivisions } =
        await this.getDivisionViewPermissionsByTierId(tierId, user);

      if (!divisionIds.length && !canGetAllDivisions) {
        return {
          rows: [],
          count: 0,
        };
      }

      const result = await this.divisionRepository.findAndCountAllDivisions({
        ...paginationDto,
        idsArr: divisionIds,
        canGetAllDivisions,
      });

      return {
        rows: await this.withDowngradeEligibility(divisionMapper(result.rows)),
        count: result.count,
      };
    }

    const result =
      await this.divisionRepository.findAndCountAllDivisions(paginationDto);

    return {
      rows: await this.withDowngradeEligibility(divisionMapper(result.rows)),
      count: result.count,
    };
  }

  /**
   * AOP-7082 AC 3 — stamp `canDowngrade` / `downgradeBlockReason` on a page of
   * divisions so the FE can disable the "Downgrade to Department" menu item and
   * show a tooltip without probing each row.
   *
   * One batched Mongo read for the whole page (not one per row), and the check is
   * the non-throwing `findBlockingConversionPlans` with `includePastYears` — the
   * same rule the convert endpoint enforces, so the flag and the 400 cannot
   * disagree. `assertEntityConvertible` is deliberately not reused: it throws,
   * which is wrong for a render-time flag.
   *
   * Reason precedence mirrors the service guard order in
   * `EntityConversionService.convertDivisionToDepartment`: archived, then live
   * child departments, then the plan gate.
   */
  private async withDowngradeEligibility(
    rows: TDivisionResponse[],
  ): Promise<TDivisionResponse[]> {
    if (!rows.length) {
      return rows;
    }

    const plansByEntity = groupConversionGatePlansByEntity(
      await this.operationPlanRepository.getPlanYearStatusesByEntities(
        EOperationPlanEntityType.DIVISION,
        rows.map((row) => row.id),
      ),
    );
    const currentYear = new Date().getFullYear();

    return rows.map((row) => {
      // An archived division is already converted — it can never be downgraded
      // again, and that takes precedence over any other reason.
      if (row.isArchived) {
        return {
          ...row,
          canDowngrade: false,
          downgradeBlockReason:
            DIVISION_DOWNGRADE_BLOCK_REASON.ALREADY_ARCHIVED,
        };
      }

      // `departments` (not `allDepartments`) — the association is already scoped
      // to live rows, which is exactly what `countActiveChildDepartments` counts.
      // Using the unfiltered set would block a downgrade on archived children,
      // which the service guard permits.
      if (row.departments?.length) {
        return {
          ...row,
          canDowngrade: false,
          downgradeBlockReason:
            DIVISION_DOWNGRADE_BLOCK_REASON.HAS_CHILD_DEPARTMENTS,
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
            canDowngrade: false,
            downgradeBlockReason:
              DIVISION_DOWNGRADE_BLOCK_REASON.UNAPPROVED_OP_PLANS,
          }
        : { ...row, canDowngrade: true };
    });
  }

  /**
   * Batch-resolves `{ id, shortName }` for the given division ids (AOP-6181) —
   * used to render the assigned-entities variable on Work Programmes pillar
   * tables at OP-plan materialization. Returns only the ids that exist.
   */
  async findByIds(
    ids: number[],
  ): Promise<Array<{ id: number; shortName: string }>> {
    if (!ids.length) {
      return [];
    }
    const rows = await this.divisionRepository.findAll(undefined, {
      id: { [Op.in]: ids },
    });
    return rows.map((row) => ({ id: row.id, shortName: row.shortName }));
  }

  async findById(id: number, throwError = true, transaction?: Transaction) {
    const division = await this.divisionRepository.findOne(
      id,
      transaction,
      DIVISION_RELATIONS,
    );

    if (!division && throwError) {
      throw new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND);
    }

    const [mappedDivision] = divisionMapper([division]);

    return mappedDivision;
  }

  async deleteById(id: number, sessionUser?: User): Promise<number> {
    const divisionWithDepartments =
      await this.divisionRepository.getDivisionWithRelations(id);

    if (!divisionWithDepartments) {
      throw new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND);
    }
    if (divisionWithDepartments.isArchived) {
      throw new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    }
    await this.userRoleService.checkIsAnyRolesAssignedToEntity(
      id,
      EUserAssignment.DIVISION,
    );
    if (
      divisionWithDepartments &&
      (divisionWithDepartments?.departments?.length ||
        divisionWithDepartments?.units?.length)
    ) {
      throw new BadRequestException(
        DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
      );
    }
    if (divisionWithDepartments?.hasAnOpPlan) {
      throw new BadRequestException(
        DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
      );
    }
    // AOP-6910 AC 13 — a division created by upgrading a Department inherits
    // responsibility for that department's historical OP plans. Deleting it
    // would leave those plans reachable only through an archived row whose
    // successor no longer exists.
    if (divisionWithDepartments.convertedFromDepartment?.hasAnOpPlan) {
      throw new BadRequestException(
        DIVISION_ERROR_VOCABULARY.DIVISION_LINKED_TO_ARCHIVED_DEPARTMENT_CANNOT_DELETE,
      );
    }

    const assignees = await this.userRepository.getUsersByAssignment(
      id,
      EUserAssignment.DIVISION,
    );
    const personnelSnapshot = this.divisionPersonnelSnapshotFromUsers(
      assignees,
      id,
    );

    const transaction = await this.sequelize.transaction();

    try {
      const result = await this.divisionRepository.delete({
        where: {
          id,
        },
        transaction,
      });

      await this.managementUnitService.deleteByShortName(
        divisionWithDepartments.shortName,
        transaction,
      );

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const clusterMeta = await this.clusterService.findById(
          divisionWithDepartments.clusterId,
        );
        this.auditLogService.logDelete({
          entityType: EAuditEntity.DIVISION,
          entityId: id,
          entityName: divisionWithDepartments.fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: {
            divisionId: id,
            clusterId: divisionWithDepartments.clusterId,
          },
          snapshot: {
            shortName: divisionWithDepartments.shortName,
            fullName: divisionWithDepartments.fullName,
            clusterId: divisionWithDepartments.clusterId,
            clusterShortName: clusterMeta.shortName,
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
    changeDivisionReq: IManipulateDivisionRequest,
    sessionUser?: User,
  ) {
    const {
      personalAssistant,
      officeManager,
      shortName,
      fullName,
      canHasAnOpPlan,
      managingDirectorId,
      clusterId,
      workProgramIds,
    } = changeDivisionReq;
    const division = await this.findById(id, true);
    if (division?.isArchived) {
      throw new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    }
    const before = {
      shortName: division.shortName,
      fullName: division.fullName,
      clusterId: division.clusterId,
      canHasAnOpPlan: division.canHasAnOpPlan,
    };
    const assigneesBefore = await this.userRepository.getUsersByAssignment(
      id,
      EUserAssignment.DIVISION,
    );
    const personnelBefore = this.divisionPersonnelSnapshotFromUsers(
      assigneesBefore,
      id,
    );
    const transaction = await this.sequelize.transaction();

    try {
      if (shortName || fullName || canHasAnOpPlan || clusterId) {
        if (shortName && shortName !== division.shortName) {
          await this.managementUnitService.checkIfShortNameAlreadyUsed(
            shortName,
          );
          await Promise.all([
            await this.managementUnitService.saveShortName(
              shortName,
              transaction,
            ),
            this.managementUnitService.deleteByShortName(
              division.shortName,
              transaction,
            ),
          ]);
        }

        if (clusterId && clusterId !== division.clusterId) {
          await this.clusterService.findById(clusterId, true, transaction);
        }

        const divisionInstance = await this.divisionRepository.update(
          removeEmptyValuesFromObject({
            canHasAnOpPlan,
            shortName,
            fullName,
            clusterId,
          }),
          {
            where: {
              id,
            },
            transaction,
          },
          true,
        );

        // upsert WPs
        if (workProgramIds?.length) {
          await divisionInstance.$set('workPrograms', workProgramIds, {
            transaction,
          });
        } else {
          await divisionInstance.$set('workPrograms', [], { transaction });
        }
      }

      await this.userService.changeRolesAssignment({
        roles: {
          [EUserAssignment.DIVISION]: {
            managingDirectorId,
            officeManager,
            personalAssistant,
          },
          [EUserAssignment.DEPARTMENT]: {},
          [EUserAssignment.CLUSTER]: {},
          [EUserAssignment.SUBSIDIARY]: {},
        },
        entity: division,
        entityType: EUserAssignment.DIVISION,
        transaction,
      });

      await transaction.commit();

      const nameChanged =
        (shortName && shortName !== division.shortName) ||
        (fullName && fullName !== division.fullName);
      if (nameChanged) {
        const updatedDivision = await this.findById(id);
        this.eventEmitter.emit(ENTITY_NAME_UPDATED_EVENT, {
          entityId: id,
          entityType: EOperationPlanEntityType.DIVISION,
          shortName: updatedDivision.shortName,
          fullName: updatedDivision.fullName,
        } as EntityNameUpdatedPayload);
      }

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const after = {
          shortName: shortName ?? before.shortName,
          fullName: fullName ?? before.fullName,
          clusterId:
            clusterId !== undefined ? clusterId ?? null : before.clusterId,
          canHasAnOpPlan: canHasAnOpPlan ?? before.canHasAnOpPlan,
        };
        const scalarChanges = this.auditLogService.diffChanges(before, after, [
          'shortName',
          'fullName',
          'clusterId',
          'canHasAnOpPlan',
        ]);
        const assigneesAfter = await this.userRepository.getUsersByAssignment(
          id,
          EUserAssignment.DIVISION,
        );
        const personnel = this.divisionPersonnelSnapshotFromUsers(
          assigneesAfter,
          id,
        );
        let beforeClusterShortName: string | null = null;
        if (before.clusterId) {
          const beforeCluster = await this.clusterService.findById(
            before.clusterId,
          );
          beforeClusterShortName = beforeCluster.shortName;
        }
        let afterClusterShortName: string | null = null;
        if (after.clusterId) {
          const clusterMeta = await this.clusterService.findById(
            after.clusterId,
          );
          afterClusterShortName = clusterMeta.shortName;
        }
        const orgChanges = buildDivisionOrgAuditChanges({
          extrasBefore: { clusterShortName: beforeClusterShortName },
          extrasAfter: { clusterShortName: afterClusterShortName },
        });
        const dtoPersonnel: Record<string, unknown> = {};
        if (managingDirectorId != null) {
          const map = await buildIdToFullNameMap(this.userService, [
            managingDirectorId,
          ]);
          dtoPersonnel.managingDirectorFullName =
            map.get(managingDirectorId) ?? '';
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
          DIVISION_PERSONNEL_DIFF_FIELDS,
        );
        const workProgramChanges: IAuditLogChange[] = [];
        const beforeWorkPrograms = formatWorkProgramNames(
          division.workPrograms,
        );
        const refreshedDivision = await this.findById(id);
        const afterWorkPrograms = formatWorkProgramNames(
          refreshedDivision.workPrograms,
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
          entityType: EAuditEntity.DIVISION,
          entityId: id,
          entityName: after.fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: { divisionId: id, clusterId: after.clusterId },
          changes,
          snapshot: {
            shortName: after.shortName,
            fullName: after.fullName,
            clusterShortName: afterClusterShortName,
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
  ): Promise<IDivisionByShortName[]> {
    return this.divisionRepository.findByShortNames(shortNamesArr, transaction);
  }

  async findAllDepartmentIdsForDivisions(
    divisionIds: number[],
  ): Promise<number[]> {
    return this.divisionRepository.findAllDepartmentIdsForDivisions(
      divisionIds,
    );
  }

  async countByIds(ids: number[]): Promise<number> {
    return await this.divisionRepository.countByIds(ids);
  }

  async changeHasAnOpPlanValue(
    id: number,
    value = true,
    transaction?: Transaction,
  ) {
    await this.divisionRepository.updateHasAnOpPlanColumn(
      id,
      value,
      transaction,
    );
  }

  async getHasAnOpPlanColumnValue(id: number) {
    const result = await this.divisionRepository.getHasAnOpPlanColumn(id);
    if (!result) {
      return {
        hasAnOpPlan: false,
        canHasAnOpPlan: true,
        departments: [],
      };
    }

    return result;
  }

  async getAllByIds(ids: number[], transaction?: Transaction) {
    return this.divisionRepository.findAll(transaction, {
      id: {
        [Op.in]: ids,
      },
    });
  }

  /**
   * Archived divisions linked to a successor department (AOP-4875 §2.6),
   * for the OP historical-visibility permission expansion.
   */
  async findArchivedConversionLinks(transaction?: Transaction) {
    return this.divisionRepository.findArchivedConversionLinks(transaction);
  }

  /** Whether a division is archived (AOP-4875 OP view-only guard). */
  /**
   * AOP-6910 AC 10.a.vi — a division upgraded from a Department is *restricted*:
   * it cannot create past-year OP plans (those years belong to the archived
   * predecessor's history). A manually-created division is unaffected.
   */
  async isConvertedFromDepartment(id: number): Promise<boolean> {
    return this.divisionRepository.isConvertedFromDepartmentById(id);
  }

  async isArchivedById(id: number): Promise<boolean> {
    return this.divisionRepository.isArchivedById(id);
  }

  async countAllDivisions(
    search: string,
    idsArr: number[],
    canGetAllDivisions: boolean,
  ): Promise<number> {
    return this.divisionRepository.countAllDivisions({
      search,
      idsArr,
      canGetAllDivisions,
      // AOP-7082: this count backs the objectives picker, which must stay
      // live-only. The repository now honours the filter (it used to hardcode
      // `isArchived: false`), so the intent is stated here rather than implied.
      archiveStatus: EDivisionArchiveFilter.ACTIVE,
    });
  }
}
