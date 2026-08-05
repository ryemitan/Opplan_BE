import { Sequelize } from 'sequelize-typescript';
import {
  BadRequestException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserService } from '@modules/user/user.service';
import { ClusterService } from '@modules/cluster/cluster.service';
import { Op, Transaction } from 'sequelize';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { User } from '@common/database/models/user.model';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { SubsidiaryRepository } from './subsidiary.repository';
import {
  IManipulateSubsidiaryRequest,
  ISubsidiaryByShortName,
} from '@common/interfaces/subsidiary.interface';
import { SUBSIDIARY_ERROR_VOCABULARY } from '@common/error-vocabularies/subsidiary.error.vocabulary';
import { SUBSIDIARY_RELATIONS } from './constants/constants';
import { subsidiaryMapper } from '@common/mappers/subsidiary.mapper';
import { GetAllSubsidiariesDto } from './dto/subsidiary.dto';
import { TSubsidiaryResponse } from '@common/types/subsidiary.types';
import { TCreatedResponse } from '@common/types/common.types';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { UserRepository } from '@modules/user/user.repository';
import {
  buildIdToFullNameMap,
  collectNamesByAssignmentRole,
  joinNamesForUserIds,
  subsidiaryPersonnelFromRoleBuckets,
} from '@modules/audit-log/helpers/audit-personnel-snapshot.helper';
import {
  diffLabeledSnapshots,
  formatWorkProgramNames,
  mergeAuditChanges,
  normalizeMultiValueNameList,
  SUBSIDIARY_PERSONNEL_DIFF_FIELDS,
} from '@modules/audit-log/helpers/audit-log-snapshot-diff.helper';
import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';

@Injectable()
export class SubsidiaryService {
  constructor(
    private readonly subsidiaryRepository: SubsidiaryRepository,
    private readonly sequelize: Sequelize,
    private readonly userService: UserService,

    private readonly clusterService: ClusterService,
    private readonly managementUnitService: ManagementUnitService,
    private readonly userRoleService: UserRoleService,
    private readonly assessmentLevelService: AssessmentLevelService,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
    private readonly userRepository: UserRepository,
  ) {}

  private subsidiaryPersonnelSnapshotFromUsers(
    users: User[],
    subsidiaryId: number,
  ): Record<string, unknown> {
    const buckets = collectNamesByAssignmentRole(
      users,
      subsidiaryId,
      EUserAssignment.SUBSIDIARY,
      [ERole.SUBSIDIARY_CEO, ERole.PERSONAL_ASSISTANT, ERole.OFFICE_MANAGER],
    );
    return subsidiaryPersonnelFromRoleBuckets(buckets);
  }

  private async buildSubsidiaryPersonnelSnapshot(
    req: Pick<
      IManipulateSubsidiaryRequest,
      'subsidiaryCeoId' | 'personalAssistant' | 'officeManager'
    >,
  ): Promise<Record<string, unknown>> {
    const ids = [
      ...(req.subsidiaryCeoId ? [req.subsidiaryCeoId] : []),
      ...(req.personalAssistant ?? []),
      ...(req.officeManager ?? []),
    ];
    const map = await buildIdToFullNameMap(this.userService, ids);
    return {
      subsidiaryCeoFullName: req.subsidiaryCeoId
        ? joinNamesForUserIds([req.subsidiaryCeoId], map)
        : '',
      personalAssistantFullNames: joinNamesForUserIds(
        req.personalAssistant ?? [],
        map,
      ),
      officeManagerFullNames: joinNamesForUserIds(req.officeManager ?? [], map),
    };
  }

  async create(
    createSubsidiaryReq: IManipulateSubsidiaryRequest,
    sessionUser?: User,
  ): Promise<TCreatedResponse> {
    const {
      clusterId,
      canHasAnOpPlan,
      shortName,
      fullName,
      workProgramIds,
      subsidiaryCeoId,
      personalAssistant,
      officeManager,
    } = createSubsidiaryReq;
    await this.managementUnitService.checkIfShortNameAlreadyUsed(shortName);

    const transaction = await this.sequelize.transaction();
    try {
      await this.clusterService.findById(clusterId, true, transaction);

      const subsidiary = await this.subsidiaryRepository.create(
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
        subsidiaryCeoId ? [subsidiaryCeoId] : [],
        ERole.SUBSIDIARY_CEO,
        EUserAssignment.SUBSIDIARY,
        subsidiary.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        personalAssistant,
        ERole.PERSONAL_ASSISTANT,
        EUserAssignment.SUBSIDIARY,
        subsidiary.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        officeManager,
        ERole.OFFICE_MANAGER,
        EUserAssignment.SUBSIDIARY,
        subsidiary.id,
        transaction,
      );

      // upsert WPs
      if (workProgramIds?.length) {
        await subsidiary.$set('workPrograms', workProgramIds, {
          transaction,
        });
      } else {
        await subsidiary.$set('workPrograms', [], { transaction });
      }

      await transaction.commit();

      const cluster = await this.clusterService.findById(clusterId, true);
      const personnel = await this.buildSubsidiaryPersonnelSnapshot({
        subsidiaryCeoId,
        personalAssistant,
        officeManager,
      });
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        this.auditLogService.logCreate({
          entityType: EAuditEntity.SUBSIDIARY,
          entityId: subsidiary.id,
          entityName: fullName,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: { subsidiaryId: subsidiary.id, clusterId },
          snapshot: {
            shortName,
            fullName,
            clusterId,
            clusterShortName: cluster.shortName,
            canHasAnOpPlan,
            ...personnel,
          },
        });
      }

      return { id: subsidiary.id };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async findAll(
    paginationDto: GetAllSubsidiariesDto,
    user: User,
  ): Promise<{ rows: TSubsidiaryResponse[]; count: number }> {
    const result =
      await this.subsidiaryRepository.findAndCountAllSubsidiaries(
        paginationDto,
      );

    return {
      rows: subsidiaryMapper(result.rows),
      count: result.count,
    };
  }

  /**
   * Batch-resolves `{ id, shortName }` for the given subsidiary ids (AOP-6181) —
   * used to render the assigned-entities variable on Work Programmes pillar
   * tables at OP-plan materialization. Returns only the ids that exist.
   */
  async findByIds(
    ids: number[],
  ): Promise<Array<{ id: number; shortName: string }>> {
    if (!ids.length) {
      return [];
    }
    const rows = await this.subsidiaryRepository.findAll(undefined, {
      id: { [Op.in]: ids },
    });
    return rows.map((row) => ({ id: row.id, shortName: row.shortName }));
  }

  async findById(id: number, throwError = true, transaction?: Transaction) {
    const subsidiary = await this.subsidiaryRepository.findOne(
      id,
      transaction,
      SUBSIDIARY_RELATIONS,
    );

    if (!subsidiary && throwError) {
      throw new NotFoundException(
        SUBSIDIARY_ERROR_VOCABULARY.SUBSIDIARY_NOT_FOUND,
      );
    }

    const [mappedSubsidiary] = subsidiaryMapper([subsidiary]);

    return mappedSubsidiary;
  }

  async deleteById(id: number, sessionUser?: User): Promise<number> {
    const subsidiary = await this.findById(id, true);
    if (subsidiary?.hasAnOpPlan) {
      throw new BadRequestException(
        SUBSIDIARY_ERROR_VOCABULARY.SUBSIDIARY_CAN_NOT_BE_DELETED,
      );
    }
    await this.userRoleService.checkIsAnyRolesAssignedToEntity(
      id,
      EUserAssignment.SUBSIDIARY,
    );

    const transaction = await this.sequelize.transaction();
    try {
      const result = await this.subsidiaryRepository.delete({
        where: {
          id,
        },
        transaction,
      });

      await this.managementUnitService.deleteByShortName(
        subsidiary.shortName,
        transaction,
      );

      await transaction.commit();

      const cluster = await this.clusterService.findById(subsidiary.clusterId);
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        this.auditLogService.logDelete({
          entityType: EAuditEntity.SUBSIDIARY,
          entityId: id,
          entityName: subsidiary.fullName,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: { subsidiaryId: id, clusterId: subsidiary.clusterId },
          snapshot: {
            shortName: subsidiary.shortName,
            fullName: subsidiary.fullName,
            clusterId: subsidiary.clusterId,
            clusterShortName: cluster.shortName,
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
    updateSubsidiaryReq: IManipulateSubsidiaryRequest,
    sessionUser?: User,
  ) {
    const {
      shortName,
      fullName,
      canHasAnOpPlan,
      clusterId,
      workProgramIds,
      subsidiaryCeoId,
      personalAssistant,
      officeManager,
    } = updateSubsidiaryReq;
    const subsidiary = await this.findById(id, true);
    const before = {
      shortName: subsidiary.shortName,
      fullName: subsidiary.fullName,
      clusterId: subsidiary.clusterId,
      canHasAnOpPlan: subsidiary.canHasAnOpPlan,
    };
    const assigneesBefore = await this.userRepository.getUsersByAssignment(
      id,
      EUserAssignment.SUBSIDIARY,
    );
    const personnelBefore = this.subsidiaryPersonnelSnapshotFromUsers(
      assigneesBefore,
      id,
    );
    const transaction = await this.sequelize.transaction();

    try {
      if (shortName || fullName || canHasAnOpPlan || clusterId) {
        if (shortName && shortName !== subsidiary.shortName) {
          await this.managementUnitService.checkIfShortNameAlreadyUsed(
            shortName,
          );
          await Promise.all([
            await this.managementUnitService.saveShortName(
              shortName,
              transaction,
            ),
            this.managementUnitService.deleteByShortName(
              subsidiary.shortName,
              transaction,
            ),
          ]);
        }

        if (clusterId && clusterId !== subsidiary.clusterId) {
          await this.clusterService.findById(clusterId, true, transaction);
        }

        const subsidiaryInstance = await this.subsidiaryRepository.update(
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
          await subsidiaryInstance.$set('workPrograms', workProgramIds, {
            transaction,
          });
        } else {
          await subsidiaryInstance.$set('workPrograms', [], { transaction });
        }
      }

      await this.userService.changeRolesAssignment({
        roles: {
          [EUserAssignment.SUBSIDIARY]: {
            subsidiaryCeoId,
            personalAssistant,
            officeManager,
          },
          [EUserAssignment.DIVISION]: {},
          [EUserAssignment.DEPARTMENT]: {},
          [EUserAssignment.CLUSTER]: {},
        },
        entity: subsidiary,
        entityType: EUserAssignment.SUBSIDIARY,
        transaction,
      });

      await transaction.commit();

      const after = {
        shortName: shortName ?? before.shortName,
        fullName: fullName ?? before.fullName,
        clusterId: clusterId ?? before.clusterId,
        canHasAnOpPlan: canHasAnOpPlan ?? before.canHasAnOpPlan,
      };
      const cluster = await this.clusterService.findById(after.clusterId, true);
      const personnelAfter = await this.buildSubsidiaryPersonnelSnapshot({
        subsidiaryCeoId,
        personalAssistant,
        officeManager,
      });
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const scalarChanges = this.auditLogService.diffChanges(before, after, [
          'shortName',
          'fullName',
          'clusterId',
          'canHasAnOpPlan',
        ]);
        const personnelChanges = diffLabeledSnapshots(
          personnelBefore,
          personnelAfter,
          SUBSIDIARY_PERSONNEL_DIFF_FIELDS,
        );
        const workProgramChanges: IAuditLogChange[] = [];
        const beforeWorkPrograms = formatWorkProgramNames(
          subsidiary.workPrograms,
        );
        const refreshedSubsidiary = await this.findById(id);
        const afterWorkPrograms = formatWorkProgramNames(
          refreshedSubsidiary.workPrograms,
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
          personnelChanges,
          workProgramChanges,
        );
        this.auditLogService.logUpdate({
          entityType: EAuditEntity.SUBSIDIARY,
          entityId: id,
          entityName: after.fullName,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: { subsidiaryId: id, clusterId: after.clusterId },
          changes,
          snapshot: {
            shortName: after.shortName,
            fullName: after.fullName,
            clusterId: after.clusterId,
            clusterShortName: cluster.shortName,
            canHasAnOpPlan: after.canHasAnOpPlan,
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
  ): Promise<ISubsidiaryByShortName[]> {
    return this.subsidiaryRepository.findByShortNames(
      shortNamesArr,
      transaction,
    );
  }

  async changeHasAnOpPlanValue(
    id: number,
    value = true,
    transaction?: Transaction,
  ) {
    await this.subsidiaryRepository.updateHasAnOpPlanColumn(
      id,
      value,
      transaction,
    );
  }

  async getHasAnOpPlanColumnValue(id: number) {
    const result = await this.subsidiaryRepository.getHasAnOpPlanColumn(id);
    if (!result) {
      return {
        hasAnOpPlan: false,
        canHasAnOpPlan: true,
      };
    }

    return result;
  }
}
