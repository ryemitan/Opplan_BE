import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { TCreatedResponse } from '@common/types/common.types';
import { DepartmentRepository } from '@modules/department/department.repository';
import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Op, Transaction } from 'sequelize';
import { UpdateObjectiveDto } from './dto/update-objective.dto';
import { UserRole } from '@common/database/models/user-role.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { DivisionService } from '@modules/division/division.service';
import { DivisionRepository } from '@modules/division/division.repository';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { ObjectiveRepository } from '@modules/objective/repositories/objective.repository';
import { CreateObjectiveDto } from '@modules/objective/dto/create-objective.dto';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import {
  ObjectiveBriefDto,
  ObjectiveEntity,
} from '@modules/objective/entities/objective.entity';
import { ObjectiveListOutputEntity } from '@modules/objective/entities/objective-list-output.entity';
import { EObjectiveRetirementStatus } from '@modules/objective/enums/objective-retirement-status.enum';
import {
  buildObjectiveOpUsageFlagsMap,
  DEFAULT_CHILD_RETIREMENT_SUMMARY,
  deriveObjectiveRetireEligibility,
  EMPTY_OBJECTIVE_OP_USAGE_FLAGS,
  TObjectiveOpUsageFlags,
  TOpPlanUsageSnapshot,
} from '@modules/objective/helpers/objective-op-usage.helper';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { ObjectivesFilterDto } from '@modules/objective/dto/objectives-filter.dto';
import { DepartmentService } from '@modules/department/department.service';
import { OBJECTIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/objective.error.vocabulary';
import {
  IDbObjective,
  ObjectiveForObjectivesActivitiesHierarchy,
  ObjectivNameLookupPayload,
} from '@modules/objective/interfaces/db-objective.interface';
import { GetObjectiveListDto } from '@modules/objective/dto/get.objective.list.dto';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { ObjectivesToOperationPlansRepository } from '@modules/objective/repositories/objectives-to-operation-plans.repository';
import { Objective } from '@common/database/models/objective.model';
import { OperationPlanComponentService } from '@modules/operation-plan-components/operation-plan-component.service';
import { EObjectiveAssignmentEntityType } from '@common/enums/objective-enum';
import {
  ICreateObjectiveFromTier1Params,
  ICreateObjectiveFromTier25Params,
  ICreateObjectiveFromTier2DepartmentParams,
  ICreateObjectiveFromTier2DivisionParams,
  ICreateObjectiveParams,
  IGetObjectiveByTier,
  IGetObjectiveEntitiesParams,
  IGetObjectiveEntitiesResult,
  IUpdateObjectiveFromTier1Params,
  IUpdateObjectiveFromTier25Params,
  IUpdateObjectiveFromTier2DepartmentParams,
  IUpdateObjectiveFromTier2DivisionParams,
  IUpdateObjectiveParams,
} from '@modules/objective/interfaces/manipulate-objective.interface';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { normalizeMultiValueNameList } from '@modules/audit-log/helpers/audit-log-snapshot-diff.helper';
import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';
import { User } from '@common/database/models/user.model';

@Injectable()
export class ObjectiveService {
  constructor(
    private objectiveRepository: ObjectiveRepository,
    private divisionService: DivisionService,
    private departmentService: DepartmentService,
    private readonly departmentRepository: DepartmentRepository,
    private readonly divisionRepository: DivisionRepository,
    private readonly objectivesToOperationPlansRepository: ObjectivesToOperationPlansRepository,
    private readonly operationPlanComponentService: OperationPlanComponentService,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
    private readonly clusterRepository: ClusterRepository,
  ) {}

  /**
   * How many objectives are linked to any of the given objective-type
   * `assessment_level` (tier-child) ids. Thin delegate to the repository — the
   * Tier module (AOP-1234) consumes this exported service (not the repository)
   * for its linkage guard/flags. `onlyActive` excludes retired objectives.
   */
  countObjectivesByTierIds(
    tierIds: number[],
    onlyActive = false,
  ): Promise<number> {
    return this.objectiveRepository.countByTierIds(tierIds, onlyActive);
  }

  private buildObjectiveMetadata(params: {
    divisionId?: number;
    departmentId?: number;
  }) {
    return {
      ...(params.divisionId ? { divisionId: params.divisionId } : {}),
      ...(params.departmentId ? { departmentId: params.departmentId } : {}),
    };
  }

  private async buildObjectiveAuditSnapshotExtras(params: {
    divisionId?: number;
    departmentId?: number;
  }): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    if (params.divisionId) {
      const d = await this.divisionRepository.findOne(params.divisionId);
      if (d?.shortName) {
        out.divisionShortName = d.shortName;
      }
    }
    if (params.departmentId) {
      const dep = await this.departmentRepository.findOne(params.departmentId);
      if (dep?.shortName) {
        out.departmentShortName = dep.shortName;
      }
    }
    return out;
  }

  private isTier1Params({ tierId }: ICreateObjectiveParams): boolean {
    return tierId === EAssessmentLevelIdObjective.TIER_1;
  }

  private formatTierName(value: unknown): string | null {
    const tierNames: Record<number, string> = {
      [EAssessmentLevelIdObjective.TIER_1]: 'Tier 1',
      [EAssessmentLevelIdObjective.TIER_2]: 'Tier 2',
      [EAssessmentLevelIdObjective.TIER_2_5]: 'Tier 2.5',
    };
    if (value === null || value === undefined) {
      return null;
    }
    const num = Number(value);
    return tierNames[num] ?? String(value);
  }

  private isTier2DivisionParams({
    tierId,
    divisionId,
    departmentId,
  }: ICreateObjectiveParams): boolean {
    return (
      tierId === EAssessmentLevelIdObjective.TIER_2 &&
      divisionId &&
      !departmentId
    );
  }

  private isTier2DepartmentParams({
    tierId,
    departmentId,
    divisionId,
  }: ICreateObjectiveParams): boolean {
    return (
      tierId === EAssessmentLevelIdObjective.TIER_2 &&
      departmentId &&
      !divisionId
    );
  }

  private isTier25Params({ tierId }: ICreateObjectiveParams): boolean {
    return tierId === EAssessmentLevelIdObjective.TIER_2_5;
  }

  async createObjective(
    createObjectiveParams: ICreateObjectiveParams,
    sessionUser?: User,
  ): Promise<TCreatedResponse> {
    const params: ICreateObjectiveParams = createObjectiveParams;
    let result: TCreatedResponse;

    if (this.isTier1Params(params)) {
      result = await this.createTier1({
        name: params.name,
      });
    } else if (this.isTier2DivisionParams(params)) {
      result = await this.createTier2DivisionObjective({
        name: params.name,
        divisionId: params.divisionId!,
        parentIds: params.parentIds!,
      });
    } else if (this.isTier2DepartmentParams(params)) {
      result = await this.createTier2DepartmentObjective({
        name: params.name,
        departmentId: params.departmentId!,
        parentIds: params.parentIds!,
      });
    } else if (this.isTier25Params(params)) {
      result = await this.createTier25DepartmentObjective({
        name: params.name,
        departmentId: params.departmentId!,
        parentIds: params.parentIds!,
      });
    } else {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
      );
    }

    const snapshotExtras = await this.buildObjectiveAuditSnapshotExtras({
      divisionId: params.divisionId,
      departmentId: params.departmentId,
    });
    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      this.auditLogService.logCreate({
        entityType: EAuditEntity.OBJECTIVE,
        entityId: (result as { id?: number })?.id ?? 0,
        entityName: params.name,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.buildObjectiveMetadata({
          divisionId: params.divisionId,
          departmentId: params.departmentId,
        }),
        snapshot: {
          tierId: params.tierId,
          name: params.name,
          divisionId: params.divisionId,
          departmentId: params.departmentId,
          parentIds: params.parentIds,
          ...snapshotExtras,
        },
      });
    }

    return result;
  }

  async findManyByIds(ids: number[]) {
    return this.objectiveRepository.findAllByIds(ids);
  }

  async findManyByDepartmentId(
    params: IGetObjectiveByTier,
    userRoles: UserRole[],
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    const { entityId: departmentId } = params;
    const isPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    if (isPlatformAdmin) {
      return await this.objectiveRepository
        .findObjectivesByDepartmentId(params)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }

    if (this.checkIfExecutiveOrDelegatedAuthority(userRoles)) {
      const { departmentIds: execDepIds } =
        await this.getExecutiveScopeFilter(userRoles);
      if (!execDepIds.includes(departmentId)) {
        throw new ForbiddenException(
          OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
        );
      }
      return await this.objectiveRepository
        .findObjectivesByDepartmentId(params)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }

    const allowedDepartmentIds = await this.getAllowedDepartmentIds(userRoles);
    if (!allowedDepartmentIds.has(departmentId)) {
      throw new ForbiddenException(
        OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
      );
    }
    return await this.objectiveRepository
      .findObjectivesByDepartmentId(params)
      .then(({ count, rows }) => ({
        count,
        rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
      }));
  }

  async findManyByDivisionId(
    params: IGetObjectiveByTier,
    userRoles: UserRole[],
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    const { entityId: divisionId } = params;
    const isPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    if (isPlatformAdmin) {
      return await this.objectiveRepository
        .findObjectivesByDivisionId(params)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }

    if (this.checkIfExecutiveOrDelegatedAuthority(userRoles)) {
      const { divisionIds: execDivIds } =
        await this.getExecutiveScopeFilter(userRoles);
      if (!execDivIds.includes(divisionId)) {
        throw new ForbiddenException(
          OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
        );
      }
      return await this.objectiveRepository
        .findObjectivesByDivisionId(params)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }

    const directDivs = this.getAllowedDivisionIds(userRoles);
    const deptDivs =
      await this.getAllowedDivisionIdsFromAllowedDepartmentIds(userRoles);
    const allowedDivisionIds = new Set([...directDivs, ...deptDivs]);

    if (!allowedDivisionIds.has(divisionId)) {
      throw new ForbiddenException(
        OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
      );
    }
    return await this.objectiveRepository
      .findObjectivesByDivisionId(params)
      .then(({ count, rows }) => ({
        count,
        rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
      }));
  }

  async findManyByTierId(
    params: IGetObjectiveByTier,
    tierId: EAssessmentLevelIdObjective,
    userRoles: UserRole[],
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    const isPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    if (isPlatformAdmin) {
      return await this.objectiveRepository
        .findManyBrief(tierId, params)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }

    if (this.checkIfExecutiveOrDelegatedAuthority(userRoles)) {
      if (tierId === EAssessmentLevelIdObjective.TIER_1) {
        return await this.objectiveRepository
          .findManyBrief(tierId, params)
          .then(({ count, rows }) => ({
            count,
            rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
          }));
      }
      const { divisionIds: execDivIds, departmentIds: execDepIds } =
        await this.getExecutiveScopeFilter(userRoles);
      if (!execDivIds.length && !execDepIds.length) {
        return { rows: [], count: 0 };
      }
      return await this.objectiveRepository
        .findManyBrief(tierId, params, {
          divisionIds: execDivIds,
          departmentIds: execDepIds,
        })
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }

    let allowedEntities: Set<number>;
    let entityFilter = {} as { [x: string]: number[] };
    switch (tierId) {
      case EAssessmentLevelIdObjective.TIER_2:
        // Tier 2 can be Division OR Department (directly under Cluster)
        const allowedDivisions = this.getAllowedDivisionIds(userRoles);
        const allowedDepartments =
          await this.getAllowedDepartmentIds(userRoles);

        const standaloneDepartmentIds: number[] = [];
        const parentDivisionIds: number[] = [];

        if (allowedDepartments.size > 0) {
          const departments = await this.departmentRepository.findAll(
            undefined,
            { id: { [Op.in]: [...allowedDepartments] } },
          );
          for (const dept of departments) {
            if (dept.divisionId) {
              parentDivisionIds.push(dept.divisionId);
            } else {
              standaloneDepartmentIds.push(dept.id);
            }
          }
        }

        entityFilter = {
          divisionIds: [...allowedDivisions, ...parentDivisionIds],
          departmentIds: standaloneDepartmentIds,
        };
        break;
      case EAssessmentLevelIdObjective.TIER_2_5:
        // Tier 2.5 is for Department → Division → Cluster
        allowedEntities = await this.getAllowedDepartmentIds(userRoles);
        entityFilter = { departmentIds: [...allowedEntities] };
        break;
      case EAssessmentLevelIdObjective.TIER_1: {
        const isDivisionLevelManagement =
          this.checkIfDivisionLevelManagement(userRoles);
        const isDepartmentLevelManagement =
          this.checkIfDepartmentLevelManagement(userRoles);
        const isStandaLoneDepartment =
          await this.checkIfStandaloneDepartmentByUserRole(userRoles);

        if (
          isDivisionLevelManagement ||
          (isDepartmentLevelManagement && isStandaLoneDepartment)
        ) {
          return await this.objectiveRepository
            .findManyBrief(tierId, params)
            .then(({ count, rows }) => ({
              count,
              rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
            }));
        } else {
          return { rows: [], count: 0 };
        }
      }
      default:
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
        );
    }

    return await this.objectiveRepository
      .findManyBrief(tierId, params, entityFilter)
      .then(({ count, rows }) => ({
        count,
        rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
      }));
  }

  async assignObjectiveToOP(
    objectiveIds: number[],
    operationPlanId: string,
    transaction?: Transaction,
  ) {
    if (objectiveIds.length) {
      const objectives = await this.objectiveRepository.findAllByIds(
        objectiveIds,
        transaction,
      );
      const hasRetired = objectives.some((objective) => objective.isRetired);

      if (hasRetired) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_ASSIGN_RETIRED.message,
        );
      }
    }

    const data = objectiveIds.map((objectiveId) => {
      return {
        objectiveId,
        operationPlanId,
      };
    });

    const objectivesInDb = await this.findManyByIds(objectiveIds);
    if (objectivesInDb.length === objectiveIds.length) {
      await this.objectivesToOperationPlansRepository.bulkCreate(
        data,
        transaction,
      );
    } else {
      const objectives =
        await this.objectiveRepository.findAllByIds(objectiveIds);
      const objectivesToAdd = objectives.map((objective) => ({
        operationPlanId,
        objectiveId: objective.id,
      }));

      await this.objectivesToOperationPlansRepository.bulkCreate(
        objectivesToAdd,
        transaction,
      );
    }
  }

  private async validateResponsibleUpdate(
    objective: Objective,
    tierId: EAssessmentLevelIdObjective,
    departmentId?: number,
    divisionId?: number,
  ) {
    if (tierId === EAssessmentLevelIdObjective.TIER_1) {
      return;
    }

    if (!objective.departments.length && !objective.divisions.length) {
      return;
    }

    const hasChildrenOrParent =
      await this.objectiveRepository.hasChildrenOrParent(objective.id);

    if (!hasChildrenOrParent) {
      return;
    }

    if (
      !objective.departments.find((dep) => dep.id === departmentId) &&
      !objective.divisions.find((dep) => dep.id === divisionId)
    ) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_RESPONSIBLE_CAN_NOT_BE_UPDATED_OBJECTIVE_HAS_CHILDREN_OR_PARENT,
      );
    }
  }

  async updateObjective(
    objectiveId: number,
    {
      name,
      departmentId,
      parentIds,
      divisionId,
      tierId,
    }: IUpdateObjectiveParams,
    sessionUser?: User,
  ) {
    const objective = await this.objectiveRepository.findById(objectiveId);

    if (!objective) {
      throw new BadRequestException(OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND);
    }

    if (objective.tierId !== tierId) {
      const hasChildren =
        await this.objectiveRepository.hasChildren(objectiveId);
      if (hasChildren) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CAN_NOT_BE_EDITED_HAS_CHILDREN,
        );
      }
    }

    await this.validateResponsibleUpdate(
      objective,
      tierId,
      departmentId,
      divisionId,
    );

    const objectiveInOPs =
      await this.objectivesToOperationPlansRepository.findAllCombinationsByObjectiveId(
        objectiveId,
      );

    if (objectiveInOPs.length) {
      const objectiveDepartmentIds: number[] = objective.departments.map(
        (department) => department.id,
      );
      const objectiveDivisionIds: number[] = objective.divisions.map(
        (division) => division.id,
      );

      if (
        objective.tierId !== tierId ||
        (objectiveDepartmentIds.length &&
          !objectiveDepartmentIds.every((objectiveId) =>
            [departmentId].includes(objectiveId),
          )) ||
        (objectiveDivisionIds.length &&
          !objectiveDivisionIds.every((objectiveId) =>
            [divisionId].includes(objectiveId),
          ))
      ) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CAN_NOT_BE_UPDATED,
        );
      }
    }

    const before = {
      name: objective.name,
      tierId: objective.tierId,
      divisionId: objective.divisions?.[0]?.id,
      departmentId: objective.departments?.[0]?.id,
    };

    // Tier 1 has no linkage; only capture parent objectives for linked tiers.
    const beforeParentObjectives =
      tierId === EAssessmentLevelIdObjective.TIER_1
        ? []
        : await this.objectiveRepository.getParentObjectives(objectiveId);

    switch (tierId) {
      case EAssessmentLevelIdObjective.TIER_1:
        await this.updateTier1Objective(objectiveId, { name }, objective);
        break;
      case EAssessmentLevelIdObjective.TIER_2:
        if (divisionId && !departmentId) {
          // Division → Cluster
          await this.updateTier2DivisionObjective(
            objectiveId,
            { name, divisionId, parentIds: parentIds! },
            objective,
          );
        } else {
          await this.updateTier2DepartmentObjective(
            objectiveId,
            { name, departmentId, parentIds: parentIds! },
            objective,
          );
        }
        break;
      case EAssessmentLevelIdObjective.TIER_2_5:
        await this.updateTier25DepartmentObjective(
          objectiveId,
          { name, departmentId: departmentId!, parentIds: parentIds! },
          objective,
        );
        break;
      default:
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
        );
    }

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      const after = { name, tierId, divisionId, departmentId };
      const changes = this.auditLogService.diffChanges(before, after, [
        'name',
        'tierId',
        'divisionId',
        'departmentId',
      ]);
      const tierChange = changes.find((change) => change.field === 'tierId');
      if (tierChange) {
        tierChange.field = 'tier';
        tierChange.oldValue = this.formatTierName(tierChange.oldValue);
        tierChange.newValue = this.formatTierName(tierChange.newValue);
      }

      if (tierId !== EAssessmentLevelIdObjective.TIER_1) {
        const beforeLinked = beforeParentObjectives
          .map((parent) => parent.name)
          .join(', ');
        const afterParentObjectives = parentIds?.length
          ? await this.objectiveRepository.findAllByIds(parentIds)
          : [];
        const afterLinked = afterParentObjectives
          .map((parent) => parent.name)
          .join(', ');
        if (
          normalizeMultiValueNameList(beforeLinked) !==
          normalizeMultiValueNameList(afterLinked)
        ) {
          const linkedChange: IAuditLogChange = {
            field: 'linkedTo',
            oldValue: beforeLinked || null,
            newValue: afterLinked || null,
          };
          changes.push(linkedChange);
        }
      }

      const snapIds = {
        divisionId: divisionId ?? before.divisionId,
        departmentId: departmentId ?? before.departmentId,
      };
      const snapshotExtras =
        await this.buildObjectiveAuditSnapshotExtras(snapIds);
      this.auditLogService.logUpdate({
        entityType: EAuditEntity.OBJECTIVE,
        entityId: objectiveId,
        entityName: name ?? before.name,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.buildObjectiveMetadata({ divisionId, departmentId }),
        changes,
        snapshot: {
          tierId,
          name: name ?? before.name,
          divisionId: snapIds.divisionId,
          departmentId: snapIds.departmentId,
          ...snapshotExtras,
        },
      });
    }
  }

  async unAssignObjectiveFromOP(
    operationPlanId: string,
    objectiveIdsArr?: number[],
    transaction?: Transaction,
  ) {
    await this.objectivesToOperationPlansRepository.unassignObjectiveFromOP(
      operationPlanId,
      objectiveIdsArr,
      transaction,
    );
  }

  async checkIsObjectiveAssignedToOP(
    objectiveId: number,
    transaction?: Transaction,
  ) {
    const assignedObjective =
      await this.objectivesToOperationPlansRepository.findOneById(
        objectiveId,
        transaction,
      );

    return !!assignedObjective;
  }

  async createTier1({
    name,
  }: ICreateObjectiveFromTier1Params): Promise<TCreatedResponse> {
    await this.validateNameUniqueForCreate({
      name,
      entityAssessmentLevel: EAssessmentLevelIdObjective.TIER_1,
    });

    return this.objectiveRepository.create(
      CreateObjectiveDto.fromTier1({ name }),
    );
  }

  async createTier2DivisionObjective({
    divisionId,
    name,
    parentIds,
  }: ICreateObjectiveFromTier2DivisionParams): Promise<TCreatedResponse> {
    const objectiveTier = EAssessmentLevelIdObjective.TIER_2;

    await this.validateNameUniqueForCreate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: divisionId,
      entityType: EObjectiveAssignmentEntityType.DIVISION,
    });
    await this.validateDivisionExistence([divisionId]);
    await this.validateParents(parentIds, objectiveTier);

    return this.objectiveRepository.create(
      CreateObjectiveDto.fromTier2Division({ divisionId, name, parentIds }),
    );
  }

  async createTier2DepartmentObjective({
    departmentId,
    parentIds,
    name,
  }: ICreateObjectiveFromTier2DepartmentParams): Promise<TCreatedResponse> {
    const objectiveTier = EAssessmentLevelIdObjective.TIER_2;

    await this.validateNameUniqueForCreate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: departmentId,
      entityType: EObjectiveAssignmentEntityType.DEPARTMENT,
    });

    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, objectiveTier, departmentId);

    return this.objectiveRepository.create(
      CreateObjectiveDto.fromTier2Department({
        departmentId,
        parentIds,
        name,
      }),
    );
  }

  async createTier25DepartmentObjective({
    departmentId,
    name,
    parentIds,
  }: ICreateObjectiveFromTier25Params): Promise<TCreatedResponse> {
    const objectiveTier = EAssessmentLevelIdObjective.TIER_2_5;

    await this.validateNameUniqueForCreate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: departmentId,
      entityType: EObjectiveAssignmentEntityType.DEPARTMENT,
    });

    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, objectiveTier, departmentId);

    return this.objectiveRepository.create(
      CreateObjectiveDto.fromTier25({ departmentId, name, parentIds }),
    );
  }

  async findAllWithoutRestrictions(
    entityFilter: ObjectivesFilterDto,
    assessmentLevelId?: number,
  ): Promise<ObjectiveListOutputEntity> {
    return this.buildObjectiveListOutput(entityFilter, assessmentLevelId);
  }

  private async buildObjectiveListOutput(
    entityFilter: ObjectivesFilterDto,
    assessmentLevelId?: number,
  ): Promise<ObjectiveListOutputEntity> {
    const retirementStatus =
      entityFilter.retirementStatus ?? EObjectiveRetirementStatus.ACTIVE;

    const [listResult, activeCount, retiredCount] = await Promise.all([
      this.objectiveRepository.findMany(
        { ...entityFilter, retirementStatus },
        assessmentLevelId,
      ),
      this.objectiveRepository.countMany(
        {
          ...entityFilter,
          retirementStatus: EObjectiveRetirementStatus.ACTIVE,
        },
        assessmentLevelId,
      ),
      this.objectiveRepository.countMany(
        {
          ...entityFilter,
          retirementStatus: EObjectiveRetirementStatus.RETIRED,
        },
        assessmentLevelId,
      ),
    ]);

    const retireEligibilityByObjectiveId =
      await this.resolveRetireEligibilityForObjectives(
        listResult.rows.map((row) => ({
          id: row.id,
          tierId: row.tier.id,
        })),
      );

    const isRetiredTab =
      retirementStatus === EObjectiveRetirementStatus.RETIRED;

    return {
      count: listResult.count,
      activeCount,
      retiredCount,
      rows: listResult.rows.map((row) => {
        const opUsage =
          retireEligibilityByObjectiveId.get(row.id) ??
          EMPTY_OBJECTIVE_OP_USAGE_FLAGS;

        return ObjectiveEntity.fromDbObjective(
          row,
          isRetiredTab ? { ...opUsage, showRetireInfoIcon: false } : opUsage,
        );
      }),
    };
  }

  private async resolveOpUsageFlagsForObjectives(
    objectiveIds: number[],
  ): Promise<Map<number, TObjectiveOpUsageFlags>> {
    if (!objectiveIds.length) {
      return new Map();
    }

    const junctionRows =
      await this.objectivesToOperationPlansRepository.findAllByObjectiveIds(
        objectiveIds,
      );

    const objectiveToOpPlanIds = new Map<number, string[]>();

    for (const row of junctionRows) {
      const existing = objectiveToOpPlanIds.get(row.objectiveId) ?? [];
      existing.push(row.operationPlanId);
      objectiveToOpPlanIds.set(row.objectiveId, existing);
    }

    const uniqueOpIds = [
      ...new Set(junctionRows.map((row) => row.operationPlanId)),
    ];

    const opSnapshots =
      await this.operationPlanComponentService.getOpPlanUsageSnapshotsByIds(
        uniqueOpIds,
      );

    const opPlansById = new Map<string, TOpPlanUsageSnapshot>();

    for (const op of opSnapshots) {
      opPlansById.set(String(op._id), {
        year: op.year,
        isArchived: op.isArchived,
      });
    }

    const usageMap = buildObjectiveOpUsageFlagsMap(
      objectiveToOpPlanIds,
      opPlansById,
    );

    for (const objectiveId of objectiveIds) {
      if (!usageMap.has(objectiveId)) {
        usageMap.set(objectiveId, EMPTY_OBJECTIVE_OP_USAGE_FLAGS);
      }
    }

    return usageMap;
  }

  private async resolveRetireEligibilityForObjectives(
    objectives: Array<{ id: number; tierId: number }>,
  ): Promise<Map<number, TObjectiveOpUsageFlags>> {
    if (!objectives.length) {
      return new Map();
    }

    const opUsageMap = await this.resolveOpUsageFlagsForObjectives(
      objectives.map((objective) => objective.id),
    );

    const tier1ParentIds = objectives
      .filter(
        (objective) => objective.tierId === EAssessmentLevelIdObjective.TIER_1,
      )
      .map((objective) => objective.id);
    const tier2ParentIds = objectives
      .filter(
        (objective) => objective.tierId === EAssessmentLevelIdObjective.TIER_2,
      )
      .map((objective) => objective.id);

    const [tier1ChildSummary, tier2ChildSummary] = await Promise.all([
      tier1ParentIds.length
        ? this.objectiveRepository.getChildRetirementSummaryByParentIds(
            tier1ParentIds,
            EAssessmentLevelIdObjective.TIER_2,
          )
        : Promise.resolve(
            new Map<
              number,
              { hasChildren: boolean; hasActiveChildren: boolean }
            >(),
          ),
      tier2ParentIds.length
        ? this.objectiveRepository.getChildRetirementSummaryByParentIds(
            tier2ParentIds,
            EAssessmentLevelIdObjective.TIER_2_5,
          )
        : Promise.resolve(
            new Map<
              number,
              { hasChildren: boolean; hasActiveChildren: boolean }
            >(),
          ),
    ]);

    const result = new Map<number, TObjectiveOpUsageFlags>();

    for (const objective of objectives) {
      const opFlags =
        opUsageMap.get(objective.id) ?? EMPTY_OBJECTIVE_OP_USAGE_FLAGS;

      let childSummary = DEFAULT_CHILD_RETIREMENT_SUMMARY;
      if (objective.tierId === EAssessmentLevelIdObjective.TIER_1) {
        childSummary =
          tier1ChildSummary.get(objective.id) ??
          DEFAULT_CHILD_RETIREMENT_SUMMARY;
      } else if (objective.tierId === EAssessmentLevelIdObjective.TIER_2) {
        childSummary =
          tier2ChildSummary.get(objective.id) ??
          DEFAULT_CHILD_RETIREMENT_SUMMARY;
      }

      result.set(
        objective.id,
        deriveObjectiveRetireEligibility({
          tierId: objective.tierId as EAssessmentLevelIdObjective,
          opFlags,
          childSummary,
        }),
      );
    }

    return result;
  }

  private async buildExecutiveFindManyResult(
    filter: GetObjectiveListDto,
    entityFilter: ObjectivesFilterDto,
    userRoles: UserRole[],
  ): Promise<ObjectiveListOutputEntity> {
    const { divisionIds: execDivIds, departmentIds: execDepIds } =
      await this.getExecutiveScopeFilter(userRoles);

    if (filter.entityType) {
      if (filter.entityType === EOperationPlanEntityType.DIVISION) {
        if (!execDivIds.includes(filter.entityId)) {
          return { rows: [], count: 0, activeCount: 0, retiredCount: 0 };
        }
        return this.buildObjectiveListOutput(entityFilter);
      }
      if (filter.entityType === EOperationPlanEntityType.DEPARTMENT) {
        if (!execDepIds.includes(filter.entityId)) {
          return { rows: [], count: 0, activeCount: 0, retiredCount: 0 };
        }
        return this.buildObjectiveListOutput(entityFilter);
      }
    }

    if (filter.tierId === EAssessmentLevelIdObjective.TIER_1) {
      return this.buildObjectiveListOutput({ ...filter });
    }

    if (filter.tierId && filter.tierId !== EAssessmentLevelIdObjective.TIER_1) {
      return this.buildObjectiveListOutput({
        ...filter,
        divisionIds: execDivIds,
        departmentIds: execDepIds,
      });
    }

    const [allTier1Ids, clusterObjectiveIds] = await Promise.all([
      this.objectiveRepository.getAllTier1ObjectiveIds(),
      this.objectiveRepository.getObjectiveIdsByDivisionsAndDepartments(
        execDivIds,
        execDepIds,
      ),
    ]);
    const specificObjectiveIds = [
      ...new Set([...allTier1Ids, ...clusterObjectiveIds]),
    ];
    return this.buildObjectiveListOutput({ ...filter, specificObjectiveIds });
  }

  private async resolveRetireEligibilityForObjective(
    objectiveId: number,
    tierId: number,
  ): Promise<TObjectiveOpUsageFlags> {
    const map = await this.resolveRetireEligibilityForObjectives([
      { id: objectiveId, tierId },
    ]);
    return map.get(objectiveId) ?? EMPTY_OBJECTIVE_OP_USAGE_FLAGS;
  }

  async findMany(
    filter: GetObjectiveListDto,
    userRoles: UserRole[],
  ): Promise<ObjectiveListOutputEntity> {
    const isPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    const entityFilter: ObjectivesFilterDto = { ...filter };

    if (filter.entityType) {
      switch (filter.entityType) {
        case EOperationPlanEntityType.DIVISION:
          entityFilter.divisionIds = [filter.entityId];
          break;
        case EOperationPlanEntityType.DEPARTMENT:
          entityFilter.departmentIds = [filter.entityId];
          break;
        default:
          break;
      }
    }

    if (isPlatformAdmin) {
      return this.buildObjectiveListOutput(entityFilter);
    }

    if (this.checkIfExecutiveOrDelegatedAuthority(userRoles)) {
      return this.buildExecutiveFindManyResult(filter, entityFilter, userRoles);
    }

    let repositoryFilter: ObjectivesFilterDto;
    const personalAssistant = await this.isJustPersonalAssistant(userRoles);

    if (personalAssistant.isPersonalAssistant) {
      repositoryFilter = {
        ...filter,
        divisionIds: [...personalAssistant.divisionIds],
        childDepartmentIds: [...personalAssistant.childDepartmentIds],
        departmentIds: [...personalAssistant.departmentIds],
        isPersonalAssistant: true,
      };
    } else {
      const [allowedDivisionIds, allowedDepartmentIds] = await Promise.all([
        this.getAllowedDivisionIds(userRoles),
        this.getAllowedDepartmentIds(userRoles),
      ]);

      repositoryFilter = {
        ...filter,
        divisionIds: [...allowedDivisionIds],
        departmentIds: [...allowedDepartmentIds],
        isPersonalAssistant: false,
      };
    }

    if (filter.entityType) {
      switch (filter.entityType) {
        case EOperationPlanEntityType.DIVISION:
          if (
            !Array.from(repositoryFilter.divisionIds).includes(filter.entityId)
          ) {
            return {
              rows: [],
              count: 0,
              activeCount: 0,
              retiredCount: 0,
            };
          }
          repositoryFilter.divisionIds = [filter.entityId];
          break;
        case EOperationPlanEntityType.DEPARTMENT:
          if (
            !Array.from(repositoryFilter.departmentIds).includes(
              filter.entityId,
            )
          ) {
            return {
              rows: [],
              count: 0,
              activeCount: 0,
              retiredCount: 0,
            };
          }
          repositoryFilter.departmentIds = [filter.entityId];
          break;
        default:
          break;
      }
    }

    return this.buildObjectiveListOutput(repositoryFilter);
  }

  async retire(
    id: number,
    userRoles: UserRole[],
    sessionUser?: User,
  ): Promise<void> {
    const existing = await this.findOne(id, userRoles);

    if (existing.isRetired) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_ALREADY_RETIRED.message,
      );
    }

    const tierId = existing.tier?.id;
    if (!tierId) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
      );
    }

    const eligibility = await this.resolveRetireEligibilityForObjective(
      id,
      tierId,
    );

    if (!eligibility.canRetire) {
      if (eligibility.retireDisabledReason === 'active') {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_RETIRE_USED_IN_ACTIVE_OP.message,
        );
      }

      if (eligibility.retireDisabledReason === 'active_children') {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_RETIRE_ACTIVE_CHILDREN.message,
        );
      }

      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_RETIRE_NEVER_USED_IN_OP.message,
      );
    }

    await this.objectiveRepository.updateRetirementStatus(id, true);

    const divisionId = existing.divisions?.[0]?.id;
    const departmentId = existing.departments?.[0]?.id;
    const actorCtx = await this.auditActorContext.forUser(sessionUser);

    if (actorCtx) {
      this.auditLogService.logAction({
        actionType: EAuditAction.RETIRE,
        entityType: EAuditEntity.OBJECTIVE,
        entityId: id,
        entityName: existing.name,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.buildObjectiveMetadata({
          divisionId,
          departmentId,
        }),
        snapshot: {
          name: existing.name,
          tierId: existing.tier?.id,
          divisionShortName: existing.divisions?.[0]?.shortName,
          departmentShortName: existing.departments?.[0]?.shortName,
        },
      });
    }
  }

  async reactivate(
    id: number,
    userRoles: UserRole[],
    sessionUser?: User,
  ): Promise<void> {
    const existing = await this.findOne(id, userRoles);

    if (!existing.isRetired) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_NOT_RETIRED.message,
      );
    }

    await this.objectiveRepository.updateRetirementStatus(id, false);

    const divisionId = existing.divisions?.[0]?.id;
    const departmentId = existing.departments?.[0]?.id;
    const actorCtx = await this.auditActorContext.forUser(sessionUser);

    if (actorCtx) {
      this.auditLogService.logAction({
        actionType: EAuditAction.REACTIVATE,
        entityType: EAuditEntity.OBJECTIVE,
        entityId: id,
        entityName: existing.name,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.buildObjectiveMetadata({
          divisionId,
          departmentId,
        }),
        snapshot: {
          name: existing.name,
          tierId: existing.tier?.id,
          divisionShortName: existing.divisions?.[0]?.shortName,
          departmentShortName: existing.departments?.[0]?.shortName,
        },
      });
    }
  }

  async findOne(id: number, userRoles: UserRole[]): Promise<IDbObjective> {
    await this.checkAccessToObjective(id, userRoles);

    const foundObjective = await this.objectiveRepository.findOne(id);

    if (!foundObjective) {
      throw new NotFoundException(OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND.message);
    }

    const opTitles: string[] = [];
    if (foundObjective.objectivesToOperationPlans.length) {
      opTitles.push(
        ...(await this.operationPlanComponentService.getOPTitlesByIds(
          foundObjective.objectivesToOperationPlans.map(
            (objectiveToOP) => objectiveToOP.operationPlanId,
          ),
        )),
      );
    }

    return {
      ...foundObjective,
      hasAnOpPlan: !!opTitles.length,
      opTitles,
    };
  }

  async updateObjectiveInOP(
    params:
      | IUpdateObjectiveFromTier1Params
      | IUpdateObjectiveFromTier25Params
      | IUpdateObjectiveFromTier2DivisionParams,
    objective: Objective,
  ) {
    if (params.name && objective.name !== params.name) {
      const objectiveInOP =
        await this.objectivesToOperationPlansRepository.findAllCombinationsByObjectiveId(
          objective.id,
        );

      if (objectiveInOP.length) {
        const updatedObjective = await this.objectiveRepository.findById(
          objective.id,
        );
        await this.operationPlanComponentService.updateOPObjective(
          objectiveInOP,
          updatedObjective,
        );
      }
    }
  }

  async updateTier1Objective(
    id: number,
    { name }: IUpdateObjectiveFromTier1Params,
    objective: Objective,
  ): Promise<void> {
    await this.validateNameUniqueForUpdate({
      name,
      entityAssessmentLevel: EAssessmentLevelIdObjective.TIER_1,
      id,
    });
    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier1({ name }),
    );

    await this.updateObjectiveInOP({ name }, objective);
  }

  async updateTier2DivisionObjective(
    id: number,
    { divisionId, name, parentIds }: IUpdateObjectiveFromTier2DivisionParams,
    objective: Objective,
  ): Promise<void> {
    const objectiveTier = EAssessmentLevelIdObjective.TIER_2;

    await this.validateNameUniqueForUpdate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: divisionId,
      id,
    });
    await this.validateDivisionExistence([divisionId]);
    await this.validateParents(parentIds, objectiveTier);

    await this.objectiveRepository.update(id, {
      divisionId,
      name,
      parentIds,
      tierId: objectiveTier,
    });

    await this.updateObjectiveInOP({ divisionId, name, parentIds }, objective);
  }

  async updateTier2DepartmentObjective(
    id: number,
    {
      departmentId,
      name,
      parentIds,
    }: IUpdateObjectiveFromTier2DepartmentParams,
    objective: Objective,
  ): Promise<void> {
    const objectiveTier = EAssessmentLevelIdObjective.TIER_2;

    await this.validateNameUniqueForUpdate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: departmentId,
      id,
    });
    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, objectiveTier, departmentId);

    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier2Department({ departmentId, name, parentIds }),
    );

    await this.updateObjectiveInOP(
      { departmentId, name, parentIds },
      objective,
    );
  }

  async updateTier25DepartmentObjective(
    id: number,
    { departmentId, name, parentIds }: IUpdateObjectiveFromTier25Params,
    objective: Objective,
  ): Promise<void> {
    const objectiveTier = EAssessmentLevelIdObjective.TIER_2_5;

    await this.validateNameUniqueForUpdate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: departmentId,
      id,
    });
    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, objectiveTier, departmentId);

    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier25({ departmentId, name, parentIds }),
    );

    await this.updateObjectiveInOP(
      { departmentId, name, parentIds },
      objective,
    );
  }

  async delete(
    id: number,
    userRoles: UserRole[],
    sessionUser?: User,
  ): Promise<void> {
    const existing = await this.findOne(id, userRoles);

    const isAssigned = await this.checkIsObjectiveAssignedToOP(id);
    if (isAssigned) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CAN_NOT_BE_DELETED,
      );
    }

    const hasChildrenOrParent =
      await this.objectiveRepository.hasChildrenOrParent(id);

    if (hasChildrenOrParent) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CAN_NOT_BE_EDITED_HAS_CHILDREN_OR_PARENT,
      );
    }

    await this.objectiveRepository.delete(id);

    const divisionId = existing.divisions?.[0]?.id;
    const departmentId = existing.departments?.[0]?.id;
    const snapshotExtras = await this.buildObjectiveAuditSnapshotExtras({
      divisionId,
      departmentId,
    });
    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      this.auditLogService.logDelete({
        entityType: EAuditEntity.OBJECTIVE,
        entityId: id,
        entityName: existing.name,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.buildObjectiveMetadata({
          divisionId,
          departmentId,
        }),
        snapshot: {
          tierId: existing.tier?.id,
          name: existing.name,
          divisionId,
          departmentId,
          ...snapshotExtras,
        },
      });
    }
  }

  private async checkAccessToObjective(
    id: number,
    userRoles: UserRole[],
  ): Promise<boolean> {
    const isPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    if (isPlatformAdmin) return true;

    if (this.checkIfExecutiveOrDelegatedAuthority(userRoles)) {
      const { divisionIds: execDivIds, departmentIds: execDepIds } =
        await this.getExecutiveScopeFilter(userRoles);
      const [clusterObjectiveIds, allTier1Ids] = await Promise.all([
        this.objectiveRepository.getObjectiveIdsByDivisionsAndDepartments(
          execDivIds,
          execDepIds,
        ),
        this.objectiveRepository.getAllTier1ObjectiveIds(),
      ]);
      if (!clusterObjectiveIds.includes(id) && !allTier1Ids.includes(id)) {
        throw new ForbiddenException(
          OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
        );
      }
      return true;
    }

    const [allowedDivisionIds, allowedDepartmentIds] = await Promise.all([
      this.getAllowedDivisionIds(userRoles),
      this.getAllowedDepartmentIds(userRoles),
    ]);
    const objectiveIds =
      await this.objectiveRepository.getObjectiveIdsByDivisionsAndDepartments(
        [...allowedDivisionIds],
        [...allowedDepartmentIds],
      );

    if (!objectiveIds.includes(id)) {
      throw new ForbiddenException(
        OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
      );
    }

    return true;
  }

  private checkIfExecutiveOrPlatformAdministrator(
    userRoles: UserRole[],
  ): boolean {
    return userRoles.some(({ role }) => role === ERole.PLATFORM_ADMINISTRATOR);
  }

  private checkIfExecutiveOrDelegatedAuthority(userRoles: UserRole[]): boolean {
    return userRoles.some(({ role }) =>
      [ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(role),
    );
  }

  private getClusterIdsForExecutive(userRoles: UserRole[]): number[] {
    const clusterIds = new Set<number>();
    for (const { role, roleAssignments } of userRoles) {
      if ([ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(role)) {
        for (const ra of roleAssignments) {
          if (ra.entityType === EUserAssignment.CLUSTER) {
            clusterIds.add(ra.entityId);
          }
        }
      }
    }
    return Array.from(clusterIds);
  }

  private async getExecutiveScopeFilter(
    userRoles: UserRole[],
  ): Promise<{ divisionIds: number[]; departmentIds: number[] }> {
    const clusterIds = this.getClusterIdsForExecutive(userRoles);
    if (!clusterIds.length) {
      return { divisionIds: [], departmentIds: [] };
    }
    return this.clusterRepository.findDivisionAndDepartmentIdsByClusterIds(
      clusterIds,
    );
  }

  private checkIfDivisionLevelManagement(userRoles: UserRole[]): boolean {
    return userRoles.some(
      ({ role, roleAssignments }) =>
        [ERole.MANAGING_DIRECTOR, ERole.DIVISION_ADMINISTRATOR].includes(
          role,
        ) ||
        (role === ERole.PERSONAL_ASSISTANT &&
          roleAssignments.some(
            (a) => a.entityType === EUserAssignment.DIVISION,
          )),
    );
  }

  private checkIfDepartmentLevelManagement(userRoles: UserRole[]): boolean {
    return userRoles.some(
      ({ role, roleAssignments }) =>
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
        ].includes(role) ||
        (role === ERole.PERSONAL_ASSISTANT &&
          roleAssignments.some(
            (a) => a.entityType === EUserAssignment.DEPARTMENT,
          )),
    );
  }

  private async validateNameUniqueForCreate(
    payload: ObjectivNameLookupPayload,
  ): Promise<boolean> {
    const foundByName = await this.objectiveRepository.findIdByName(payload);

    // Name uniqueness check
    if (foundByName) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.NAME_IS_NOT_UNIQUE.message,
      );
    }

    return true;
  }

  private async validateNameUniqueForUpdate(
    payload: ObjectivNameLookupPayload,
  ): Promise<boolean> {
    const { id } = payload;
    const foundByName = await this.objectiveRepository.findIdByName(payload);

    // Name uniqueness check
    if (foundByName && foundByName.id !== id) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.NAME_IS_NOT_UNIQUE.message,
      );
    }

    return true;
  }

  private async validateDivisionExistence(
    divisionIds: number[],
  ): Promise<boolean> {
    const foundDivisionsCount =
      await this.divisionService.countByIds(divisionIds);

    // Check if all mentioned divisions exist
    if (foundDivisionsCount < divisionIds.length) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.SOME_DIVISIONS_NOT_EXISTS.message,
      );
    }

    return true;
  }

  private async validateDepartmentsExistence(
    departmentIds: number[],
  ): Promise<boolean> {
    const foundDepartmentsCount =
      await this.departmentService.countByIds(departmentIds);

    // Check if all mentioned divisions exist
    if (foundDepartmentsCount < departmentIds.length) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.SOME_DIVISIONS_NOT_EXISTS.message,
      );
    }

    return true;
  }

  private getAllowedDivisionIds(userRoles: UserRole[]): Set<number> {
    const allowedDivisionIds = new Set<number>();

    for (const { role, roleAssignments } of userRoles) {
      if (
        role === ERole.MANAGING_DIRECTOR ||
        role === ERole.DIVISION_ADMINISTRATOR ||
        role === ERole.PERSONAL_ASSISTANT
      ) {
        for (const roleAssignment of roleAssignments) {
          if (roleAssignment.entityType === EUserAssignment.DIVISION) {
            allowedDivisionIds.add(roleAssignment.entityId);
          }
        }
      }
    }

    return allowedDivisionIds;
  }

  private async isJustPersonalAssistant(userRoles: UserRole[]) {
    if (userRoles.length === 2) {
      const personalAssistant = userRoles.find(
        (userRole) => userRole.role === ERole.PERSONAL_ASSISTANT,
      );
      const standardUser = userRoles.find(
        (userRoles) => userRoles.role === ERole.STANDARD_USER,
      );

      if (personalAssistant && standardUser) {
        const divisionIds = personalAssistant.roleAssignments
          .map((assignment) => {
            if (assignment.entityType === EUserAssignment.DIVISION) {
              return assignment.entityId;
            }
          })
          .filter((item) => item);

        const childDepartmentIds: number[] = [];

        if (divisionIds.length) {
          const childDivDepartmentIds =
            await this.departmentService.getDepartmentIdsByDivisionIdsArr(
              divisionIds,
            );

          if (childDivDepartmentIds.length) {
            childDepartmentIds.push(...childDivDepartmentIds);
          }
        }

        return {
          isPersonalAssistant: true,
          divisionIds,
          childDepartmentIds,
          departmentIds: personalAssistant.roleAssignments
            .map((assignment) => {
              if (assignment.entityType === EUserAssignment.DEPARTMENT) {
                return assignment.entityId;
              }
            })
            .filter((item) => item),
        };
      }
    }

    return {
      isPersonalAssistant: false,
      divisionIds: [],
      departmentIds: [],
      childDepartmentIds: [],
    };
  }

  private async getAllowedDepartmentIds(
    userRoles: UserRole[],
  ): Promise<Set<number>> {
    const allowedDepartmentIds = new Set<number>();

    for (const { role, roleAssignments } of userRoles) {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(role)
      ) {
        for (const { entityType, entityId } of roleAssignments) {
          if (entityType === EUserAssignment.DEPARTMENT) {
            allowedDepartmentIds.add(entityId);
          }
        }
      }
    }

    const allowedDivisionIds: number[] = [
      ...this.getAllowedDivisionIds(userRoles),
    ];

    if (allowedDivisionIds.length) {
      await this.getAllowedDepartmentIdsFromAllowedDivisionIds(
        allowedDivisionIds,
      ).then((departmentIds) =>
        departmentIds.forEach((departmentId) =>
          allowedDepartmentIds.add(departmentId),
        ),
      );
    }

    return allowedDepartmentIds;
  }

  private async getAllowedDepartmentIdsFromAllowedDivisionIds(
    divisionIds: number[],
  ): Promise<number[]> {
    return await this.divisionService.findAllDepartmentIdsForDivisions(
      divisionIds,
    );
  }

  private async getAllowedDivisionIdsFromAllowedDepartmentIds(
    userRoles: UserRole[],
  ): Promise<Set<number>> {
    const departmentIds = userRoles.flatMap((r) => {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(r.role)
      ) {
        return r.roleAssignments
          .filter(
            (assignment) =>
              assignment.entityType === EUserAssignment.DEPARTMENT,
          )
          .map((assignment) => assignment.entityId);
      }
      return [];
    });

    const divisionIds =
      await this.departmentService.findAllDivisionIdsForDepartments(
        departmentIds,
      );
    return new Set(divisionIds);
  }

  private async checkIfStandaloneDepartmentByUserRole(
    userRoles: UserRole[],
  ): Promise<boolean> {
    const departmentIds = this.getDepartmentIdsFromUserRoles(userRoles);
    if (!departmentIds.length) {
      return false;
    }

    const departments =
      await this.departmentRepository.findStandAloneDepartmentsByIds(
        departmentIds,
      );

    return departments?.length > 0;
  }

  private getDepartmentIdsFromUserRoles(userRoles: UserRole[]): number[] {
    return userRoles.flatMap((r) => {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(r.role)
      ) {
        return r.roleAssignments
          .filter(
            (assignment) =>
              assignment.entityType === EUserAssignment.DEPARTMENT,
          )
          .map((assignment) => assignment.entityId);
      }
      return [];
    });
  }

  private async validateParents(
    parentIds: number[],
    objectiveTier:
      | EAssessmentLevelIdObjective.TIER_2
      | EAssessmentLevelIdObjective.TIER_2_5,
    departmentId?: number,
  ): Promise<boolean> {
    const newParentObjectives =
      await this.objectiveRepository.findAllByIds(parentIds);

    if (!newParentObjectives?.length) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    }

    // Validate tiers hierarchy
    newParentObjectives.forEach((parentObjective) => {
      if (parentObjective.isRetired) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
        );
      }

      if (parentObjective.tierId >= objectiveTier) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
        );
      }
    });

    // Validation rules for Tier 2 objectives (Division level):
    // can select parent(-s) from Tier 1 Objectives
    if (objectiveTier === EAssessmentLevelIdObjective.TIER_2) {
      newParentObjectives.forEach((parentObjective) => {
        if (parentObjective.tierId !== EAssessmentLevelIdObjective.TIER_1) {
          throw new BadRequestException(
            OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
          );
        }
      });
    }

    // Validation rules for Tier 2.5 objectives (Department via Division):
    // Department reports to a Division - can select parent(-s) from Tier 2 Objectives of parent Division
    if (
      objectiveTier === EAssessmentLevelIdObjective.TIER_2_5 &&
      departmentId
    ) {
      const department = await this.departmentRepository.findOne(departmentId);
      if (department?.divisionId) {
        const divisionObjectives =
          await this.objectiveRepository.findObjectivesIdsByDivisionId(
            department.divisionId,
          );
        newParentObjectives.forEach((parentObjective) => {
          if (!divisionObjectives.includes(parentObjective.id)) {
            throw new BadRequestException(
              OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
            );
          }
        });
      } else {
        throw new BadRequestException(
          'Tier 2.5 objectives require a department that reports to a division',
        );
      }
    }

    // Additional validation for Tier 2 Department objectives (Department directly under Cluster):
    // If Department doesn't report to a Division - can select parent(-s) from Tier 1 Objectives
    if (objectiveTier === EAssessmentLevelIdObjective.TIER_2 && departmentId) {
      const department = await this.departmentRepository.findOne(departmentId);
      if (department?.clusterId && !department?.divisionId) {
        newParentObjectives.forEach((parentObjective) => {
          if (parentObjective.tierId !== EAssessmentLevelIdObjective.TIER_1) {
            throw new BadRequestException(
              OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
            );
          }
        });
      }
    }

    return true;
  }

  public async getObjectivesHierarchyFromBottomToTop(
    objectiveIds: number[],
    transaction?: Transaction,
  ): Promise<ObjectiveForObjectivesActivitiesHierarchy[]> {
    const direction = 'up';
    return this.objectiveRepository.getObjectivesHierarchy(
      objectiveIds,
      direction,
      transaction,
    );
  }

  public async findObjectivesByAssessmentLevel(
    tierId: EAssessmentLevelIdObjective,
    params: IGetObjectiveByTier,
    userRoles: UserRole[],
  ) {
    const { entityId } = params;

    if (!entityId) {
      return this.findManyByTierId(params, tierId, userRoles);
    }

    if (tierId === EAssessmentLevelIdObjective.TIER_2) {
      const [division, department] = await Promise.all([
        this.divisionRepository.findOne(entityId),
        this.departmentRepository.findOne(entityId),
      ]);

      const results: ObjectiveBriefDto[] = [];

      if (division) {
        const divisionObjectives = await this.findManyByDivisionId(
          params,
          userRoles,
        );
        results.push(...divisionObjectives.rows);
      }

      if (department) {
        if (department.divisionId) {
          const divisionParams = { ...params, entityId: department.divisionId };
          const divisionObjectives = await this.findManyByDivisionId(
            divisionParams,
            userRoles,
          );
          results.push(...divisionObjectives.rows);
        } else {
          const departmentObjectives = await this.findManyByDepartmentId(
            params,
            userRoles,
          );
          results.push(...departmentObjectives.rows);
        }
      }

      const uniqueObjectives = Array.from(
        new Map(results.map((obj) => [obj.id, obj])).values(),
      );

      return {
        rows: uniqueObjectives,
        count: uniqueObjectives.length,
      };
    }

    const division = await this.divisionRepository.findOne(entityId);
    if (division) {
      return this.findManyByDivisionId(params, userRoles);
    }

    return this.findManyByDepartmentId(params, userRoles);
  }

  public async findObjectiveEntitiesByTier(
    tierId: EAssessmentLevelIdObjective,
    params: IGetObjectiveEntitiesParams,
    userRoles: UserRole[],
  ): Promise<IGetObjectiveEntitiesResult> {
    const hasAdminAccess =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    const allowedDivisionIds: number[] = [];
    const allowedDepartmentIds: number[] = [];

    if (!hasAdminAccess) {
      if (tierId === EAssessmentLevelIdObjective.TIER_2_5) {
        allowedDepartmentIds.push(
          ...(await this.getAllowedDepartmentIds(userRoles)),
        );
      } else {
        allowedDivisionIds.push(...this.getAllowedDivisionIds(userRoles));

        allowedDepartmentIds.push(
          ...(await this.getAllowedDepartmentIds(userRoles)),
        );
      }
    }

    const page = params.page || 1;
    const limit = params.limit || 10;
    const search = params.search;

    if (
      !allowedDivisionIds.length &&
      !allowedDepartmentIds.length &&
      !hasAdminAccess
    ) {
      return { count: 0, divisions: [], departments: [] };
    }

    const { divisionsCount, departmentsCount, totalCount } =
      await this.getAccessibleCounts({
        search,
        tierId,
        allowedDivisionIds,
        allowedDepartmentIds,
        hasAdminAccess,
      });

    const isTier25 = tierId === EAssessmentLevelIdObjective.TIER_2_5;
    const divLimit = isTier25 ? 0 : Math.ceil(limit / 2);
    const depLimit = isTier25 ? limit : limit - divLimit;

    const [divisionsPage, departmentsPage] = await Promise.all([
      isTier25
        ? Promise.resolve([])
        : this.fetchDivisionsPage({
            page,
            limit: divLimit,
            search,
            allowedDivisionIds,
            divisionsCount,
            hasAdminAccess,
          }),
      this.fetchDepartmentsPage({
        page,
        limit: depLimit,
        search,
        tierId,
        allowedDepartmentIds,
        departmentsCount,
        hasAdminAccess,
      }),
    ]);

    let resultDivisions = divisionsPage;
    let resultDepartments = departmentsPage;

    const got = resultDivisions.length + resultDepartments.length;
    if (got < limit) {
      const needMore = limit - got;

      const divAlreadyFetched = (page - 1) * divLimit + resultDivisions.length;
      const depAlreadyFetched =
        (page - 1) * depLimit + resultDepartments.length;

      const canFetchMoreDivs = !isTier25 && divisionsCount > divAlreadyFetched;
      const canFetchMoreDeps = departmentsCount > depAlreadyFetched;

      if (canFetchMoreDivs) {
        const extraDivs = await this.fetchDivisionsPage({
          page: page + 1,
          limit: needMore,
          search,
          allowedDivisionIds,
          divisionsCount,
          hasAdminAccess,
        });
        resultDivisions = [...resultDivisions, ...extraDivs];
      } else if (canFetchMoreDeps) {
        const extraDeps = await this.fetchDepartmentsPage({
          page: page + 1,
          limit: needMore,
          search,
          tierId,
          allowedDepartmentIds,
          departmentsCount,
          hasAdminAccess,
        });
        resultDepartments = [...resultDepartments, ...extraDeps];
      }
    }

    return {
      count: totalCount,
      divisions: resultDivisions,
      departments: resultDepartments,
    };
  }

  private async getAccessibleCounts(args: {
    search?: string;
    tierId: EAssessmentLevelIdObjective;
    allowedDivisionIds: number[];
    allowedDepartmentIds: number[];
    hasAdminAccess: boolean;
  }): Promise<{
    divisionsCount: number;
    departmentsCount: number;
    totalCount: number;
  }> {
    const {
      search,
      tierId,
      allowedDivisionIds,
      allowedDepartmentIds,
      hasAdminAccess,
    } = args;

    const [divisionsCount, departmentsCount] = await Promise.all([
      // TIER_2_5 is only for Departments, no divisions even with admin access
      tierId === EAssessmentLevelIdObjective.TIER_2_5
        ? Promise.resolve(0)
        : allowedDivisionIds.length || hasAdminAccess
          ? this.divisionService.countAllDivisions(
              search,
              allowedDivisionIds,
              hasAdminAccess,
            )
          : Promise.resolve(0),
      allowedDepartmentIds.length || hasAdminAccess
        ? this.departmentService.countAllDepartments(
            search,
            tierId,
            allowedDepartmentIds,
            hasAdminAccess,
          )
        : Promise.resolve(0),
    ]);

    return {
      divisionsCount,
      departmentsCount,
      totalCount: divisionsCount + departmentsCount,
    };
  }

  private async fetchDivisionsPage(args: {
    page: number;
    limit: number;
    search?: string;
    allowedDivisionIds: number[];
    divisionsCount: number;
    hasAdminAccess: boolean;
  }): Promise<Division[]> {
    const {
      page,
      limit,
      search,
      allowedDivisionIds,
      divisionsCount,
      hasAdminAccess,
    } = args;

    if (
      (!divisionsCount || !allowedDivisionIds.length || !limit) &&
      !hasAdminAccess
    ) {
      return [];
    }

    const res = await this.divisionRepository.findAndCountAllDivisions({
      page,
      limit,
      search,
      idsArr: allowedDivisionIds,
      canGetAllDivisions: hasAdminAccess,
      excludeRelations: true,
    });

    return res.rows;
  }

  private async fetchDepartmentsPage(args: {
    page: number;
    limit: number;
    search?: string;
    tierId: EAssessmentLevelIdObjective;
    allowedDepartmentIds: number[];
    departmentsCount: number;
    hasAdminAccess: boolean;
  }): Promise<Department[]> {
    const {
      page,
      limit,
      search,
      tierId,
      allowedDepartmentIds,
      departmentsCount,
      hasAdminAccess,
    } = args;

    if (
      (!departmentsCount || !allowedDepartmentIds.length || !limit) &&
      !hasAdminAccess
    ) {
      return [];
    }

    const res = await this.departmentRepository.findAndCountAllDepartments({
      page,
      limit,
      search,
      idsArr: allowedDepartmentIds,
      canGetAllDepartments: hasAdminAccess,
      tierId,
      excludeRelations: true,
    });

    return res.rows;
  }
}
