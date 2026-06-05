import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

import {
  BadRequestException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { UserService } from '@modules/user/user.service';
import {
  GetAllClustersDto,
  UpdateClusterDto,
} from '@modules/cluster/dto/cluster.dto';
import { GetReportingToOptionsDto } from '@modules/cluster/dto/get-reporting-to-options.dto';
import { ValidateReportingToDto } from '@modules/cluster/dto/validate-reporting-to.dto';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { CLUSTER_RELATIONS } from '@modules/cluster/constants/constants';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { clusterMapper } from '@common/mappers/cluster.mapper';
import {
  IClusterByShortName,
  IManipulateClusterRequest,
} from '@common/interfaces/cluster.interface';
import {
  TClusterReportingToOption,
  TClusterResponse,
  TReportingToValidationResult,
} from '@common/types/cluster.types';
import { TCreatedResponse } from '@common/types/common.types';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { User } from '@common/database/models/user.model';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { UserRepository } from '@modules/user/user.repository';
import {
  buildIdToFullNameMap,
  clusterPersonnelFromRoleBuckets,
  collectNamesByAssignmentRole,
  joinNamesForUserIds,
} from '@modules/audit-log/helpers/audit-personnel-snapshot.helper';
import {
  CLUSTER_PERSONNEL_DIFF_FIELDS,
  diffLabeledSnapshots,
  mergeAuditChanges,
} from '@modules/audit-log/helpers/audit-log-snapshot-diff.helper';
import {
  buildParentMap,
  collectDescendantClusterIds,
  evaluateReportingToSelection,
  resolveReportingToClusterId,
} from '@modules/cluster/helpers/cluster-hierarchy.helper';

@Injectable()
export class ClusterService {
  constructor(
    private readonly clusterRepository: ClusterRepository,
    private readonly managementUnitService: ManagementUnitService,
    private readonly userService: UserService,
    private readonly sequelize: Sequelize,
    private readonly userRoleService: UserRoleService,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
    private readonly userRepository: UserRepository,
  ) {}

  private async buildClusterPersonnelFromRequest(
    req: IManipulateClusterRequest,
  ): Promise<Record<string, unknown>> {
    const ids = [
      req.executive,
      ...(req.personalAssistant ?? []),
      ...(req.specialAssistant ?? []),
      ...(req.delegatedAuthority ?? []),
      ...(req.officeManager ?? []),
    ].filter((x): x is number => typeof x === 'number');
    const map = await buildIdToFullNameMap(this.userService, ids);
    return {
      executiveFullName: map.get(req.executive) ?? '',
      personalAssistantFullNames: joinNamesForUserIds(
        req.personalAssistant ?? [],
        map,
      ),
      specialAssistantFullNames: joinNamesForUserIds(
        req.specialAssistant ?? [],
        map,
      ),
      delegatedAuthorityFullNames: joinNamesForUserIds(
        req.delegatedAuthority ?? [],
        map,
      ),
      officeManagerFullNames: joinNamesForUserIds(req.officeManager ?? [], map),
    };
  }

  private async buildClusterPersonnelFromUpdateDto(
    dto: UpdateClusterDto,
  ): Promise<Record<string, unknown>> {
    const ids: number[] = [];
    if (dto.executive != null) {
      ids.push(dto.executive);
    }
    if (dto.personalAssistant?.length) {
      ids.push(...dto.personalAssistant);
    }
    if (dto.specialAssistant?.length) {
      ids.push(...dto.specialAssistant);
    }
    if (dto.delegatedAuthority?.length) {
      ids.push(...dto.delegatedAuthority);
    }
    if (dto.officeManager?.length) {
      ids.push(...dto.officeManager);
    }
    if (!ids.length) {
      return {};
    }
    const map = await buildIdToFullNameMap(this.userService, ids);
    const out: Record<string, unknown> = {};
    if (dto.executive != null) {
      out.executiveFullName = map.get(dto.executive) ?? '';
    }
    if (dto.personalAssistant?.length) {
      out.personalAssistantFullNames = joinNamesForUserIds(
        dto.personalAssistant,
        map,
      );
    }
    if (dto.specialAssistant?.length) {
      out.specialAssistantFullNames = joinNamesForUserIds(
        dto.specialAssistant,
        map,
      );
    }
    if (dto.delegatedAuthority?.length) {
      out.delegatedAuthorityFullNames = joinNamesForUserIds(
        dto.delegatedAuthority,
        map,
      );
    }
    if (dto.officeManager?.length) {
      out.officeManagerFullNames = joinNamesForUserIds(dto.officeManager, map);
    }
    return out;
  }

  private clusterPersonnelSnapshotFromUsers(
    users: User[],
    clusterId: number,
  ): Record<string, unknown> {
    const buckets = collectNamesByAssignmentRole(
      users,
      clusterId,
      EUserAssignment.CLUSTER,
      [
        ERole.EXECUTIVE,
        ERole.PERSONAL_ASSISTANT,
        ERole.SPECIAL_ASSISTANT,
        ERole.DELEGATED_AUTHORITY,
        ERole.OFFICE_MANAGER,
      ],
    );
    return clusterPersonnelFromRoleBuckets(buckets);
  }

  private resolveEffectiveReportingToClusterId(
    dto: {
      reportsToAnotherCluster?: boolean;
      reportingToClusterId?: number | null;
    },
    current: number | null,
  ): number | null | undefined {
    if (dto.reportsToAnotherCluster === false) {
      return null;
    }
    if (dto.reportsToAnotherCluster === true) {
      if (dto.reportingToClusterId == null) {
        throw new BadRequestException(
          CLUSTER_ERROR_VOCABULARY.INVALID_REPORTING_TO_CONFIGURATION,
        );
      }
      return dto.reportingToClusterId;
    }
    if (dto.reportingToClusterId !== undefined) {
      return dto.reportingToClusterId;
    }
    return current;
  }

  private async evaluateReportingTo(
    clusterId: number | undefined,
    reportingToClusterId: number | null,
    transaction?: Transaction,
  ): Promise<TReportingToValidationResult> {
    if (reportingToClusterId == null) {
      return { isValid: true };
    }

    const links = await this.clusterRepository.findAllParentLinks(transaction);
    const parentByChildId = buildParentMap(links);

    return evaluateReportingToSelection({
      clusterId,
      reportingToClusterId,
      parentByChildId,
      parentExists: parentByChildId.has(reportingToClusterId),
    });
  }

  private async validateReportingToClusterId(
    clusterId: number | undefined,
    reportingToClusterId: number | null,
    transaction?: Transaction,
  ): Promise<void> {
    const result = await this.evaluateReportingTo(
      clusterId,
      reportingToClusterId,
      transaction,
    );

    if (result.isValid === false) {
      throw new BadRequestException({
        error_code: result.errorCode,
        message: result.message,
      });
    }
  }

  async validateReportingTo(
    dto: ValidateReportingToDto,
  ): Promise<TReportingToValidationResult> {
    return this.evaluateReportingTo(dto.clusterId, dto.reportingToClusterId);
  }

  private reportingToAuditSnapshot(
    reportingToClusterId: number | null,
    parent?: { shortName?: string; fullName?: string } | null,
  ): Record<string, unknown> {
    return {
      reportingToClusterId,
      reportingToShortName: parent?.shortName ?? '',
      reportingToFullName: parent?.fullName ?? '',
    };
  }

  private async loadReportingToParent(
    reportingToClusterId: number | null,
    transaction?: Transaction,
  ) {
    if (reportingToClusterId == null) {
      return null;
    }
    return this.clusterRepository.findOne(reportingToClusterId, transaction);
  }

  private assertClusterCanBeDeleted(clusterWithRelations: {
    childClusters?: unknown[];
    subsidiaries?: unknown[];
    departments?: unknown[];
    divisions?: unknown[];
  }): void {
    if (
      clusterWithRelations.childClusters?.length ||
      clusterWithRelations.subsidiaries?.length ||
      clusterWithRelations.departments?.length ||
      clusterWithRelations.divisions?.length
    ) {
      throw new BadRequestException(
        CLUSTER_ERROR_VOCABULARY.CLUSTER_CAN_NOT_BE_DELETED,
      );
    }
  }

  async create(
    createClusterReq: IManipulateClusterRequest,
    sessionUser?: User,
  ): Promise<TCreatedResponse> {
    const {
      executive,
      delegatedAuthority,
      personalAssistant,
      specialAssistant,
      shortName,
      fullName,
      officeManager,
      reportsToAnotherCluster,
      reportingToClusterId,
    } = createClusterReq;

    const resolvedReportingTo = resolveReportingToClusterId({
      reportsToAnotherCluster,
      reportingToClusterId,
    });

    if (reportsToAnotherCluster === true && resolvedReportingTo == null) {
      throw new BadRequestException(
        CLUSTER_ERROR_VOCABULARY.INVALID_REPORTING_TO_CONFIGURATION,
      );
    }

    await this.managementUnitService.checkIfShortNameAlreadyUsed(shortName);

    const transaction = await this.sequelize.transaction();

    try {
      await this.validateReportingToClusterId(
        undefined,
        resolvedReportingTo,
        transaction,
      );

      const cluster = await this.clusterRepository.create(
        {
          shortName,
          fullName,
          reportingToClusterId: resolvedReportingTo,
        },
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        executive ? [executive] : [],
        ERole.EXECUTIVE,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await this.managementUnitService.saveShortName(shortName, transaction);

      await this.userService.addRolesAndAssignment(
        delegatedAuthority,
        ERole.DELEGATED_AUTHORITY,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        personalAssistant,
        ERole.PERSONAL_ASSISTANT,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        specialAssistant,
        ERole.SPECIAL_ASSISTANT,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        officeManager,
        ERole.OFFICE_MANAGER,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const personnel =
          await this.buildClusterPersonnelFromRequest(createClusterReq);
        const parent = await this.loadReportingToParent(resolvedReportingTo);
        this.auditLogService.logCreate({
          entityType: EAuditEntity.CLUSTER,
          entityId: cluster.id,
          entityName: fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: { clusterId: cluster.id },
          snapshot: {
            shortName,
            fullName,
            ...personnel,
            ...this.reportingToAuditSnapshot(resolvedReportingTo, parent),
          },
        });
      }

      return { id: cluster.id };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async findAll(paginationDto: GetAllClustersDto): Promise<{
    rows: TClusterResponse[] | [];
    count: number;
    multipleRootClusters: boolean;
  }> {
    const [result, rootCount] = await Promise.all([
      this.clusterRepository.findAndCountAllClusters(paginationDto),
      this.clusterRepository.countRootClusters(),
    ]);

    return {
      rows: clusterMapper(result.rows),
      count: result.count,
      multipleRootClusters: rootCount > 1,
    };
  }

  async findReportingToOptions(
    dto: GetReportingToOptionsDto,
  ): Promise<{ rows: TClusterReportingToOption[]; count: number }> {
    const links = await this.clusterRepository.findAllParentLinks();
    const parentByChildId = buildParentMap(links);

    const excludeIds: number[] = [];
    if (dto.clusterId != null) {
      excludeIds.push(dto.clusterId);
      const descendants = collectDescendantClusterIds(
        dto.clusterId,
        parentByChildId,
      );
      excludeIds.push(...descendants);
    }

    return this.clusterRepository.findReportingToOptions({
      dto,
      excludeIds,
    });
  }

  async findById(
    id: number,
    throwError = true,
    transaction?: Transaction,
  ): Promise<TClusterResponse> {
    const cluster = await this.clusterRepository.findOne(
      id,
      transaction,
      CLUSTER_RELATIONS,
    );

    if (!cluster && throwError) {
      throw new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND);
    }
    const [mappedCluster] = clusterMapper([cluster]);

    return mappedCluster;
  }

  async deleteById(id: number, sessionUser?: User): Promise<number> {
    const clusterWithRelations =
      await this.clusterRepository.getClusterWithRelations(id);

    if (!clusterWithRelations) {
      throw new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND);
    }

    const hasAssignedUsers =
      await this.userRoleService.checkIsAnyRolesAssignedToEntity(
        id,
        EUserAssignment.CLUSTER,
        undefined,
        false,
      );

    if (hasAssignedUsers) {
      throw new BadRequestException(
        CLUSTER_ERROR_VOCABULARY.CLUSTER_CAN_NOT_BE_DELETED,
      );
    }

    this.assertClusterCanBeDeleted(clusterWithRelations);

    const assignees = await this.userRepository.getUsersByAssignment(
      id,
      EUserAssignment.CLUSTER,
    );
    const personnelSnapshot = this.clusterPersonnelSnapshotFromUsers(
      assignees,
      id,
    );

    const transaction = await this.sequelize.transaction();

    try {
      const result = await this.clusterRepository.delete({
        where: {
          id,
        },
        transaction,
      });

      await this.managementUnitService.deleteByShortName(
        clusterWithRelations.shortName,
        transaction,
      );

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        this.auditLogService.logDelete({
          entityType: EAuditEntity.CLUSTER,
          entityId: id,
          entityName: clusterWithRelations.fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: { clusterId: id },
          snapshot: {
            shortName: clusterWithRelations.shortName,
            fullName: clusterWithRelations.fullName,
            ...personnelSnapshot,
            ...this.reportingToAuditSnapshot(
              clusterWithRelations.reportingToClusterId,
              clusterWithRelations.reportingTo,
            ),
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
    changeClusterReq: UpdateClusterDto,
    sessionUser?: User,
  ) {
    const {
      executive,
      delegatedAuthority,
      personalAssistant,
      specialAssistant,
      shortName,
      fullName,
      officeManager,
      reportsToAnotherCluster,
      reportingToClusterId,
    } = changeClusterReq;
    const cluster = await this.findById(id, true);
    const before = {
      shortName: cluster.shortName,
      fullName: cluster.fullName,
      reportingToClusterId: cluster.reportingToClusterId,
      reportingToShortName: cluster.reportingTo?.shortName ?? '',
      reportingToFullName: cluster.reportingTo?.fullName ?? '',
    };
    const assigneesBefore = await this.userRepository.getUsersByAssignment(
      id,
      EUserAssignment.CLUSTER,
    );
    const personnelBefore = this.clusterPersonnelSnapshotFromUsers(
      assigneesBefore,
      id,
    );
    const transaction = await this.sequelize.transaction();

    try {
      const effectiveReportingTo = this.resolveEffectiveReportingToClusterId(
        { reportsToAnotherCluster, reportingToClusterId },
        cluster.reportingToClusterId,
      );

      const reportingChanged =
        effectiveReportingTo !== undefined &&
        effectiveReportingTo !== cluster.reportingToClusterId;

      if (reportingChanged) {
        await this.validateReportingToClusterId(
          id,
          effectiveReportingTo ?? null,
          transaction,
        );
      }

      const scalarUpdate: Record<string, unknown> = {};
      if (shortName) {
        scalarUpdate.shortName = shortName;
      }
      if (fullName) {
        scalarUpdate.fullName = fullName;
      }
      if (reportingChanged) {
        scalarUpdate.reportingToClusterId = effectiveReportingTo ?? null;
      }

      if (Object.keys(scalarUpdate).length) {
        if (shortName && shortName !== cluster.shortName) {
          await this.managementUnitService.checkIfShortNameAlreadyUsed(
            shortName,
          );

          await Promise.all([
            this.managementUnitService.deleteByShortName(
              cluster.shortName,
              transaction,
            ),
            this.managementUnitService.saveShortName(shortName, transaction),
          ]);
        }

        const updatePayload = reportingChanged
          ? {
              ...removeEmptyValuesFromObject(
                Object.fromEntries(
                  Object.entries(scalarUpdate).filter(
                    ([key]) => key !== 'reportingToClusterId',
                  ),
                ),
              ),
              reportingToClusterId: effectiveReportingTo ?? null,
            }
          : removeEmptyValuesFromObject(scalarUpdate);

        await this.clusterRepository.update(updatePayload, {
          where: { id },
          transaction,
        });
      }

      await this.userService.changeRolesAssignment({
        roles: {
          [EUserAssignment.CLUSTER]: {
            executive,
            delegatedAuthority,
            officeManager,
            specialAssistant,
            personalAssistant,
          },
          [EUserAssignment.DEPARTMENT]: {},
          [EUserAssignment.DIVISION]: {},
          [EUserAssignment.SUBSIDIARY]: {},
        },
        entity: cluster,
        entityType: EUserAssignment.CLUSTER,
        transaction,
      });

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const afterReportingTo =
          reportingChanged && effectiveReportingTo !== undefined
            ? effectiveReportingTo
            : cluster.reportingToClusterId;
        const parent = await this.loadReportingToParent(afterReportingTo);
        const after = {
          shortName: shortName ?? before.shortName,
          fullName: fullName ?? before.fullName,
          reportingToClusterId: afterReportingTo,
          reportingToShortName: parent?.shortName ?? '',
          reportingToFullName: parent?.fullName ?? '',
        };
        const scalarChanges = this.auditLogService.diffChanges(before, after, [
          'shortName',
          'fullName',
          'reportingToClusterId',
          'reportingToShortName',
          'reportingToFullName',
        ]);
        const assigneesAfter = await this.userRepository.getUsersByAssignment(
          id,
          EUserAssignment.CLUSTER,
        );
        const personnel = this.clusterPersonnelSnapshotFromUsers(
          assigneesAfter,
          id,
        );
        const personnelFromDto =
          await this.buildClusterPersonnelFromUpdateDto(changeClusterReq);
        const personnelAfter = { ...personnel, ...personnelFromDto };
        const personnelChanges = diffLabeledSnapshots(
          personnelBefore,
          personnelAfter,
          CLUSTER_PERSONNEL_DIFF_FIELDS,
        );
        const changes = mergeAuditChanges(scalarChanges, personnelChanges);
        this.auditLogService.logUpdate({
          entityType: EAuditEntity.CLUSTER,
          entityId: id,
          entityName: after.fullName,
          actor: actorCtx.actor,
          actorRoles: actorCtx.actorRoles,
          metadata: { clusterId: id },
          changes,
          snapshot: {
            shortName: after.shortName,
            fullName: after.fullName,
            ...personnelAfter,
            ...this.reportingToAuditSnapshot(afterReportingTo, parent),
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
  ): Promise<IClusterByShortName[]> {
    return this.clusterRepository.findAllByShortNames(
      shortNamesArr,
      transaction,
    );
  }
}
