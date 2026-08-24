import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { EDepartmentArchiveFilter } from '@modules/department/enums/department-archive-filter.enum';
import { EDivisionArchiveFilter } from '@modules/division/enums/division-archive-filter.enum';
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
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';
import {
  isValidOrgEntityShapeForRung,
  layerToRung,
  parentRungFor,
  parentMustBeInOwnDivision,
} from '@common/helpers/objective-hierarchy.helper';
import {
  ObjectiveTierResolver,
  tierIdsAtRungFrom,
} from '@modules/assessment-level/objective-tier.resolver';

/**
 * Validation messages moved out of the DTO layer in AOP-6922 (phase 3.4).
 *
 * Both are reproduced **verbatim** from the pieces they replace — the deleted
 * `IsTier2Valid` decorator's `defaultMessage` and the `parentIds` `@IsNotEmpty`
 * message on `CreateObjectiveDto`. The FE matches on these strings, so the
 * wording must not drift even though it still names the legacy tiers; making
 * them rung-generic error-vocabulary entries is tracked with the other
 * bare-string cleanup.
 */
const OBJECTIVE_ORG_ENTITY_SHAPE_MESSAGE =
  'For Tier 2 objectives, provide either divisionId OR departmentId, not both';
const OBJECTIVE_PARENT_IDS_REQUIRED_MESSAGE =
  'parentIds are required for Tier 2 and Tier 2.5 objectives';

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
    private readonly objectiveTierResolver: ObjectiveTierResolver,
  ) {}

  /**
   * The hierarchy rung for an objective tier id, rejecting anything that cannot
   * carry a new objective (AOP-6922).
   *
   * Replaces the old `tierId === EAssessmentLevelIdObjective.TIER_x` dispatch:
   * unknown ids, tiers that aren't objective-usable (Unit-only) and retired
   * tiers all fail here, so create/update never branch on a literal id again.
   * All three cases share `UNKNOWN_TIER_ID` — the FE only ever offers active
   * objective-usable tiers, so reaching this is a stale-client case.
   */
  private async resolveRungForWrite(tierId: number): Promise<EObjectiveRung> {
    const info = await this.objectiveTierResolver.resolve(tierId);

    if (!info || info.isRetired) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
      );
    }

    return info.rung;
  }

  /**
   * Rejects a tier id that is not an objective tier (AOP-6922, phase 3.4).
   *
   * The read endpoints keyed on `:tierId` used to get this for free from
   * `@IsEnum(EAssessmentLevelIdObjective)` on the param DTO. That decorator is
   * gone so admin-created tiers work, which means the "is this a real objective
   * tier" check has to happen here — otherwise an unknown id silently returns an
   * empty list instead of a 400. Retired tiers are allowed: their objectives
   * remain readable.
   */
  private async assertObjectiveTierExists(tierId: number): Promise<void> {
    const info = await this.objectiveTierResolver.resolve(tierId);

    if (!info) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
      );
    }
  }

  /**
   * The rung an objective tier sits at, or `UNKNOWN_TIER_ID` if it has none.
   *
   * Callers that have already run `assertObjectiveTierExists` still go through
   * this: existence and objective-usability are different questions, and a tier
   * with no rung must not reach the rung-keyed scoping below.
   */
  private async resolveObjectiveTierRung(
    tierId: number,
  ): Promise<EObjectiveRung> {
    const info = await this.objectiveTierResolver.resolve(tierId);

    if (!info) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
      );
    }

    return info.rung;
  }

  /**
   * Candidate parent objectives for a child at `childLayer` (AOP-7083
   * AC-4.4.1 / AC-5.4.1).
   *
   * Spans **every active tier** at the parent layer, which is the whole point:
   * the previous per-tier lookup could only ask about one tier id, so a second
   * tier sharing that layer had its objectives silently omitted.
   *
   * `parentDivisionId` applies the AC-5.4.1 constraint — a Reporting-Department
   * objective may only parent to objectives of its department's parent Division.
   * Retired objectives are always excluded: the AC asks for active ones.
   */
  public async findParentObjectiveCandidates(
    childLayer: EOrganizationalLayer,
    params: IGetObjectiveByTier,
    userRoles: UserRole[],
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    const childRung = layerToRung(childLayer);

    if (childRung === null) {
      // An Individual-Contributor tier carries no objectives, so it has no
      // parent layer to look up.
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
      );
    }

    const parentRung = parentRungFor(childRung);

    if (parentRung === null) {
      // Cluster-rung objectives are the top of the ladder.
      return { rows: [], count: 0 };
    }

    const { entityId: parentDivisionId, ...rest } = params;

    const parentTierIds = await this.objectiveTierResolver.tierIdsAtRung(
      parentRung,
      false,
    );

    return this.findManyByTierIds(
      { ...rest, excludeRetired: true },
      parentTierIds,
      parentRung,
      userRoles,
      parentDivisionId ? [parentDivisionId] : undefined,
    );
  }

  /**
   * Ids of every objective on a Cluster-rung tier (AOP-6922) — the generic
   * replacement for the former `getAllTier1ObjectiveIds()`. Retired tiers are
   * included: their objectives still exist and still need access decisions.
   */
  private async getClusterRungObjectiveIds(): Promise<number[]> {
    const tierIds = await this.objectiveTierResolver.tierIdsAtRung(
      EObjectiveRung.CLUSTER,
      true,
    );
    return this.objectiveRepository.getObjectiveIdsByTierIds(tierIds);
  }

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

  /**
   * The human-readable label for a tier id in an audit-log change entry
   * (AOP-6922).
   *
   * Reads the managed tier's stored `name` instead of the former hardcoded
   * `{5:'Tier 1',6:'Tier 2',7:'Tier 2.5'}` map, so an admin-created tier shows
   * its real name. Anything unresolvable falls back to the raw value rather than
   * throwing: audit logging is best-effort and must never break the write it is
   * describing (the callers already treat it that way — see `createObjective`).
   */
  private async formatTierNames(values: unknown[]): Promise<(string | null)[]> {
    const numeric = values
      .map((value) => Number(value))
      .filter((num) => Number.isFinite(num));

    // One read for every value in the change entry rather than one per value.
    const infoByTierId = await this.objectiveTierResolver.resolveMany(numeric);

    return values.map((value) => {
      if (value === null || value === undefined) {
        return null;
      }

      const num = Number(value);
      if (!Number.isFinite(num)) {
        return String(value);
      }

      return infoByTierId.get(num)?.tierName ?? String(value);
    });
  }

  async createObjective(
    createObjectiveParams: ICreateObjectiveParams,
    sessionUser?: User,
  ): Promise<TCreatedResponse> {
    const params: ICreateObjectiveParams = createObjectiveParams;
    // Rung, not tier id: an admin-created tier dispatches like whichever legacy
    // tier shares its organizational level (AOP-6922).
    const rung = await this.resolveRungForWrite(params.tierId);
    // Emitted into the audit snapshot below. The projection prefers a name over
    // an id; without it the detail view falls back to a map of the legacy ids
    // 5/6/7 and renders nothing at all for an admin-created tier.
    const [tierName] = await this.formatTierNames([params.tierId]);

    // Every rung below Cluster needs a parent. Formerly a DTO `@IsNotEmpty`
    // gated by a fixed-tier-id `@ValidateIf`; now derived from the rung so
    // admin-created tiers inherit it. Message preserved verbatim.
    if (parentRungFor(rung) !== null && !params.parentIds?.length) {
      throw new BadRequestException(OBJECTIVE_PARENT_IDS_REQUIRED_MESSAGE);
    }

    let result: TCreatedResponse;

    switch (rung) {
      case EObjectiveRung.CLUSTER:
        result = await this.createTier1({
          name: params.name,
          tierId: params.tierId,
        });
        break;
      case EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT: {
        // This rung spans Division and Standalone Department, so the payload's
        // org entity picks the path — and must name exactly one of them. This is
        // the rule the deleted `IsTier2Valid` decorator used to enforce; the
        // message is preserved verbatim so the FE's handling still matches.
        if (
          !isValidOrgEntityShapeForRung(
            rung,
            !!params.divisionId,
            !!params.departmentId,
          )
        ) {
          throw new BadRequestException(OBJECTIVE_ORG_ENTITY_SHAPE_MESSAGE);
        }

        result = params.divisionId
          ? await this.createTier2DivisionObjective({
              name: params.name,
              divisionId: params.divisionId,
              parentIds: params.parentIds!,
              tierId: params.tierId,
            })
          : await this.createTier2DepartmentObjective({
              name: params.name,
              departmentId: params.departmentId!,
              parentIds: params.parentIds!,
              tierId: params.tierId,
            });
        break;
      }
      case EObjectiveRung.REPORTING_DEPARTMENT:
        result = await this.createTier25DepartmentObjective({
          name: params.name,
          departmentId: params.departmentId!,
          parentIds: params.parentIds!,
          tierId: params.tierId,
        });
        break;
      default:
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
          tierName,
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

  /**
   * Brief objectives across a set of objective tiers that all sit at `rung`,
   * scoped to what `userRoles` may read (AOP-7083).
   *
   * Keyed on the **rung**, not on tier ids. The previous `switch (tierId)` over
   * the legacy 5/6/7 ended in `default: throw UNKNOWN_TIER_ID`, so a non-admin
   * asking for an admin-created tier got a 400 — while a Platform Admin, who
   * short-circuits above, saw it work. Rungs are exhaustive, so that whole class
   * of failure disappears.
   *
   * Takes a tier *set* because a parent-objective lookup is by organizational
   * layer, and several tiers can share a layer (AC-4.4.1).
   *
   * `restrictToDivisionIds` narrows the result to objectives assigned to those
   * divisions, intersected with the caller's own scope. It backs AC-5.4.1: a
   * Reporting-Department objective may only parent to objectives of its
   * department's parent Division.
   */
  async findManyByTierIds(
    params: IGetObjectiveByTier,
    tierIds: number[],
    rung: EObjectiveRung,
    userRoles: UserRole[],
    restrictToDivisionIds?: number[],
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    if (!tierIds.length) {
      return { rows: [], count: 0 };
    }

    const toOutput = ({
      count,
      rows,
    }: {
      count: number;
      rows: IDbObjective[];
    }) => ({
      count,
      rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
    });

    /** A role-derived division scope, intersected with an explicit restriction. */
    const narrowDivisions = (divisionIds: number[]): number[] =>
      restrictToDivisionIds
        ? divisionIds.filter((id) => restrictToDivisionIds.includes(id))
        : divisionIds;

    /** The filter for callers whose role imposes no scope of its own. */
    const unscopedFilter = restrictToDivisionIds
      ? { divisionIds: restrictToDivisionIds, departmentIds: [] }
      : undefined;

    if (this.checkIfExecutiveOrPlatformAdministrator(userRoles)) {
      return await this.objectiveRepository
        .findManyBrief(tierIds, params, unscopedFilter)
        .then(toOutput);
    }

    if (this.checkIfExecutiveOrDelegatedAuthority(userRoles)) {
      if (rung === EObjectiveRung.CLUSTER) {
        return await this.objectiveRepository
          .findManyBrief(tierIds, params, unscopedFilter)
          .then(toOutput);
      }

      const { divisionIds: execDivIds, departmentIds: execDepIds } =
        await this.getExecutiveScopeFilter(userRoles);
      const divisionIds = narrowDivisions(execDivIds);
      const departmentIds = restrictToDivisionIds ? [] : execDepIds;

      if (!divisionIds.length && !departmentIds.length) {
        return { rows: [], count: 0 };
      }

      return await this.objectiveRepository
        .findManyBrief(tierIds, params, { divisionIds, departmentIds })
        .then(toOutput);
    }

    let entityFilter: { divisionIds: number[]; departmentIds: number[] };

    switch (rung) {
      case EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT: {
        // This rung covers a Division and a Department directly under a Cluster
        // alike, so a department's objectives are reached through its parent
        // division wherever it has one.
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
          divisionIds: narrowDivisions([
            ...allowedDivisions,
            ...parentDivisionIds,
          ]),
          departmentIds: restrictToDivisionIds ? [] : standaloneDepartmentIds,
        };
        break;
      }
      case EObjectiveRung.REPORTING_DEPARTMENT: {
        const allowedEntities = await this.getAllowedDepartmentIds(userRoles);
        entityFilter = {
          divisionIds: [],
          departmentIds: [...allowedEntities],
        };
        break;
      }
      case EObjectiveRung.CLUSTER: {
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
            .findManyBrief(tierIds, params)
            .then(toOutput);
        }
        return { rows: [], count: 0 };
      }
      default:
        // Defensive: the cases above are exhaustive over EObjectiveRung, so this
        // only fires on a tier that resolved to no rung at all.
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
        );
    }

    if (
      !entityFilter.divisionIds.length &&
      !entityFilter.departmentIds.length
    ) {
      return { rows: [], count: 0 };
    }

    return await this.objectiveRepository
      .findManyBrief(tierIds, params, entityFilter)
      .then(toOutput);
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
    rung: EObjectiveRung | null,
    departmentId?: number,
    divisionId?: number,
  ) {
    // Cluster-rung objectives carry no org entity, so there is nothing to guard.
    if (rung === EObjectiveRung.CLUSTER) {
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

    // Resolved without throwing: the unknown-tier rejection stays in the dispatch
    // `default` below, so the existing error precedence (children / OP-usage
    // errors first) is unchanged.
    const tierInfo = await this.objectiveTierResolver.resolve(tierId);

    // An objective may not be *moved onto* a retired tier — the mirror of the
    // create-time rejection in `resolveRungForWrite` (AOP-6922). Scoped to an
    // actual tier change on purpose: a tier can be retired while objectives
    // still reference it, and renaming one of those must stay possible.
    if (objective.tierId !== tierId && tierInfo?.isRetired) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
      );
    }

    const rung = tierInfo?.rung ?? null;

    await this.validateResponsibleUpdate(
      objective,
      rung,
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

    // Cluster-rung objectives have no linkage; only capture parent objectives
    // for the rungs that have one.
    const beforeParentObjectives =
      rung === EObjectiveRung.CLUSTER
        ? []
        : await this.objectiveRepository.getParentObjectives(objectiveId);

    switch (rung) {
      case EObjectiveRung.CLUSTER:
        await this.updateTier1Objective(
          objectiveId,
          { name, tierId },
          objective,
        );
        break;
      case EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT:
        // Deliberately laxer than `createObjective`, which rejects a payload
        // naming both a division and a department: update has always routed
        // that case to the department path. Preserved on purpose — do not
        // "fix" it into a rejection without an FE contract change.
        if (divisionId && !departmentId) {
          // Division → Cluster
          await this.updateTier2DivisionObjective(
            objectiveId,
            { name, divisionId, parentIds: parentIds!, tierId },
            objective,
          );
        } else {
          await this.updateTier2DepartmentObjective(
            objectiveId,
            { name, departmentId, parentIds: parentIds!, tierId },
            objective,
          );
        }
        break;
      case EObjectiveRung.REPORTING_DEPARTMENT:
        await this.updateTier25DepartmentObjective(
          objectiveId,
          { name, departmentId: departmentId!, parentIds: parentIds!, tierId },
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
        // Awaited: `oldValue`/`newValue` are typed `unknown`, so a forgotten
        // await would silently serialise a Promise into the audit entry.
        const [oldLabel, newLabel] = await this.formatTierNames([
          tierChange.oldValue,
          tierChange.newValue,
        ]);
        tierChange.oldValue = oldLabel;
        tierChange.newValue = newLabel;
      }

      if (rung !== EObjectiveRung.CLUSTER) {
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
          tierName: tierInfo?.tierName,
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

  /**
   * Builds the name-uniqueness lookup payload for a tier (AOP-6922).
   *
   * The repository scopes uniqueness by org entity at the lower rungs and by the
   * Cluster rung itself at the top, so it needs the rung — and, for the Cluster
   * rung, every tier id sharing it. Retired tiers are included: their objectives
   * still exist, so a name they hold is still taken.
   */
  private async buildNameLookupPayload(params: {
    name: string;
    tierId: number;
    rung: EObjectiveRung;
    entityId?: number;
    entityType?: EObjectiveAssignmentEntityType;
    id?: number;
  }): Promise<ObjectivNameLookupPayload> {
    const { name, tierId, rung, entityId, entityType, id } = params;

    return {
      name,
      entityAssessmentLevel: tierId,
      rung,
      ...(rung === EObjectiveRung.CLUSTER
        ? {
            clusterRungTierIds: await this.objectiveTierResolver.tierIdsAtRung(
              EObjectiveRung.CLUSTER,
              true,
            ),
          }
        : {}),
      ...(entityId !== undefined ? { entityId } : {}),
      ...(entityType !== undefined ? { entityType } : {}),
      ...(id !== undefined ? { id } : {}),
    };
  }

  async createTier1({
    name,
    tierId,
  }: ICreateObjectiveFromTier1Params): Promise<TCreatedResponse> {
    await this.validateNameUniqueForCreate(
      await this.buildNameLookupPayload({
        name,
        tierId,
        rung: EObjectiveRung.CLUSTER,
      }),
    );

    return this.objectiveRepository.create(
      CreateObjectiveDto.fromTier1({ name, tierId }),
    );
  }

  async createTier2DivisionObjective({
    divisionId,
    name,
    parentIds,
    tierId,
  }: ICreateObjectiveFromTier2DivisionParams): Promise<TCreatedResponse> {
    const rung = EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT;

    await this.validateNameUniqueForCreate(
      await this.buildNameLookupPayload({
        name,
        tierId,
        rung,
        entityId: divisionId,
        entityType: EObjectiveAssignmentEntityType.DIVISION,
      }),
    );
    await this.validateDivisionExistence([divisionId]);
    await this.validateParents(parentIds, rung);

    return this.objectiveRepository.create(
      CreateObjectiveDto.fromTier2Division({
        divisionId,
        name,
        parentIds,
        tierId,
      }),
    );
  }

  async createTier2DepartmentObjective({
    departmentId,
    parentIds,
    name,
    tierId,
  }: ICreateObjectiveFromTier2DepartmentParams): Promise<TCreatedResponse> {
    const rung = EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT;

    await this.validateNameUniqueForCreate(
      await this.buildNameLookupPayload({
        name,
        tierId,
        rung,
        entityId: departmentId,
        entityType: EObjectiveAssignmentEntityType.DEPARTMENT,
      }),
    );

    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, rung, departmentId);

    return this.objectiveRepository.create(
      CreateObjectiveDto.fromTier2Department({
        departmentId,
        parentIds,
        name,
        tierId,
      }),
    );
  }

  async createTier25DepartmentObjective({
    departmentId,
    name,
    parentIds,
    tierId,
  }: ICreateObjectiveFromTier25Params): Promise<TCreatedResponse> {
    const rung = EObjectiveRung.REPORTING_DEPARTMENT;

    await this.validateNameUniqueForCreate(
      await this.buildNameLookupPayload({
        name,
        tierId,
        rung,
        entityId: departmentId,
        entityType: EObjectiveAssignmentEntityType.DEPARTMENT,
      }),
    );

    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, rung, departmentId);

    return this.objectiveRepository.create(
      CreateObjectiveDto.fromTier25({ departmentId, name, parentIds, tierId }),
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

    // Group by rung, not tier id, and resolve the *child* rung's tier id set the
    // same way — a rung may hold several tiers once admins create them.
    //
    // All three views come from ONE read: this runs on the objective list and on
    // the OP-authoring objective dropdown, so calling the resolver once per view
    // would triple the queries on a hot path.
    const objectiveTiers =
      await this.objectiveTierResolver.listObjectiveTiers();
    const rungByTierId = new Map(
      objectiveTiers.map((info) => [info.tierId, info.rung]),
    );
    const divisionRungTierIds = tierIdsAtRungFrom(
      objectiveTiers,
      EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      true,
    );
    const reportingRungTierIds = tierIdsAtRungFrom(
      objectiveTiers,
      EObjectiveRung.REPORTING_DEPARTMENT,
      true,
    );

    const rungOf = (tierId: number): EObjectiveRung | null =>
      rungByTierId.get(tierId) ?? null;

    const clusterRungParentIds = objectives
      .filter(
        (objective) => rungOf(objective.tierId) === EObjectiveRung.CLUSTER,
      )
      .map((objective) => objective.id);
    const divisionRungParentIds = objectives
      .filter(
        (objective) =>
          rungOf(objective.tierId) ===
          EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      )
      .map((objective) => objective.id);

    const emptySummary = () =>
      Promise.resolve(
        new Map<number, { hasChildren: boolean; hasActiveChildren: boolean }>(),
      );

    const [clusterRungChildSummary, divisionRungChildSummary] =
      await Promise.all([
        clusterRungParentIds.length
          ? this.objectiveRepository.getChildRetirementSummaryByParentIds(
              clusterRungParentIds,
              divisionRungTierIds,
            )
          : emptySummary(),
        divisionRungParentIds.length
          ? this.objectiveRepository.getChildRetirementSummaryByParentIds(
              divisionRungParentIds,
              reportingRungTierIds,
            )
          : emptySummary(),
      ]);

    const result = new Map<number, TObjectiveOpUsageFlags>();

    for (const objective of objectives) {
      const opFlags =
        opUsageMap.get(objective.id) ?? EMPTY_OBJECTIVE_OP_USAGE_FLAGS;
      const rung = rungOf(objective.tierId);

      let childSummary = DEFAULT_CHILD_RETIREMENT_SUMMARY;
      if (rung === EObjectiveRung.CLUSTER) {
        childSummary =
          clusterRungChildSummary.get(objective.id) ??
          DEFAULT_CHILD_RETIREMENT_SUMMARY;
      } else if (rung === EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT) {
        childSummary =
          divisionRungChildSummary.get(objective.id) ??
          DEFAULT_CHILD_RETIREMENT_SUMMARY;
      }

      result.set(
        objective.id,
        deriveObjectiveRetireEligibility({ rung, opFlags, childSummary }),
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

    // Cluster-rung objectives are org-wide, so an Executive sees them unscoped;
    // everything below is narrowed to their own divisions/departments. Keyed on
    // the rung, not the legacy id 5 — a Cluster-rung tier created by an admin was
    // otherwise wrongly narrowed (AOP-7083 AC-1).
    if (filter.tierId) {
      const isClusterRung =
        (await this.resolveObjectiveTierRung(filter.tierId)) ===
        EObjectiveRung.CLUSTER;

      return this.buildObjectiveListOutput(
        isClusterRung
          ? { ...filter }
          : {
              ...filter,
              divisionIds: execDivIds,
              departmentIds: execDepIds,
            },
      );
    }

    const [clusterRungObjectiveIds, orgScopedObjectiveIds] = await Promise.all([
      this.getClusterRungObjectiveIds(),
      this.objectiveRepository.getObjectiveIdsByDivisionsAndDepartments(
        execDivIds,
        execDepIds,
      ),
    ]);
    const specificObjectiveIds = [
      ...new Set([...clusterRungObjectiveIds, ...orgScopedObjectiveIds]),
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
          tierName: existing.tier?.title,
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
          tierName: existing.tier?.title,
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

  /**
   * Re-syncs an objective's embedded copy inside any OP that references it.
   * Only the name matters here, so the parameter is deliberately the partial
   * create shape rather than the per-rung update unions — those now carry a
   * required `tierId` this method has no use for.
   */
  async updateObjectiveInOP(
    params: Partial<ICreateObjectiveParams>,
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
    { name, tierId }: IUpdateObjectiveFromTier1Params,
    objective: Objective,
  ): Promise<void> {
    await this.validateNameUniqueForUpdate(
      await this.buildNameLookupPayload({
        name,
        tierId,
        rung: EObjectiveRung.CLUSTER,
        id,
      }),
    );
    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier1({ name, tierId }),
    );

    await this.updateObjectiveInOP({ name }, objective);
  }

  async updateTier2DivisionObjective(
    id: number,
    {
      divisionId,
      name,
      parentIds,
      tierId,
    }: IUpdateObjectiveFromTier2DivisionParams,
    objective: Objective,
  ): Promise<void> {
    const rung = EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT;

    await this.validateNameUniqueForUpdate(
      await this.buildNameLookupPayload({
        name,
        tierId,
        rung,
        entityId: divisionId,
        id,
      }),
    );
    await this.validateDivisionExistence([divisionId]);
    await this.validateParents(parentIds, rung);

    await this.objectiveRepository.update(id, {
      divisionId,
      name,
      parentIds,
      tierId,
    });

    await this.updateObjectiveInOP({ divisionId, name, parentIds }, objective);
  }

  async updateTier2DepartmentObjective(
    id: number,
    {
      departmentId,
      name,
      parentIds,
      tierId,
    }: IUpdateObjectiveFromTier2DepartmentParams,
    objective: Objective,
  ): Promise<void> {
    const rung = EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT;

    await this.validateNameUniqueForUpdate(
      await this.buildNameLookupPayload({
        name,
        tierId,
        rung,
        entityId: departmentId,
        id,
      }),
    );
    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, rung, departmentId);

    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier2Department({
        departmentId,
        name,
        parentIds,
        tierId,
      }),
    );

    await this.updateObjectiveInOP(
      { departmentId, name, parentIds },
      objective,
    );
  }

  async updateTier25DepartmentObjective(
    id: number,
    { departmentId, name, parentIds, tierId }: IUpdateObjectiveFromTier25Params,
    objective: Objective,
  ): Promise<void> {
    const rung = EObjectiveRung.REPORTING_DEPARTMENT;

    await this.validateNameUniqueForUpdate(
      await this.buildNameLookupPayload({
        name,
        tierId,
        rung,
        entityId: departmentId,
        id,
      }),
    );
    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, rung, departmentId);

    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier25({ departmentId, name, parentIds, tierId }),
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
          tierName: existing.tier?.title,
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
      const [orgScopedObjectiveIds, clusterRungObjectiveIds] =
        await Promise.all([
          this.objectiveRepository.getObjectiveIdsByDivisionsAndDepartments(
            execDivIds,
            execDepIds,
          ),
          this.getClusterRungObjectiveIds(),
        ]);
      if (
        !orgScopedObjectiveIds.includes(id) &&
        !clusterRungObjectiveIds.includes(id)
      ) {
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

  /**
   * Parent-eligibility for an objective at `rung` (AOP-6922).
   *
   * Every rule is expressed against the org-level **rung**, never a tier id:
   *
   * 1. the parent objective must be active;
   * 2. the parent must sit strictly above the child on the ladder;
   * 3. the parent must sit on exactly the rung directly above the child;
   * 4. at the Reporting-Department rung the parent must belong to the child
   *    department's own division.
   *
   * Rule 2 replaces the former `parentObjective.tierId >= objectiveTier`
   * comparison. That worked only because the seeded objective tier ids are
   * ordered 5 < 6 < 7; an admin-created tier gets an id >= 8, which would make a
   * new Division-rung tier compare as *below* a Reporting-Department tier and
   * silently invert the guard.
   *
   * Rule 3 subsumes the two former Tier-2-specific guards ("parent must be
   * Tier 1", and the same check repeated for standalone departments). Both were
   * unreachable with ids constrained to {5,6,7} — anything surviving rule 2
   * already had tierId 5 — so collapsing them is not a behaviour change, and the
   * single rung rule is what makes the Division vs Standalone-Department split
   * correct for admin-created tiers.
   */
  private async validateParents(
    parentIds: number[],
    rung: EObjectiveRung,
    departmentId?: number,
  ): Promise<boolean> {
    const newParentObjectives =
      await this.objectiveRepository.findAllByIds(parentIds);

    if (!newParentObjectives?.length) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    }

    const requiredParentRung = parentRungFor(rung);
    // One query for every parent's tier, rather than per-parent lookups.
    const parentTierInfoById = await this.objectiveTierResolver.resolveMany(
      newParentObjectives.map((parentObjective) => parentObjective.tierId),
    );

    newParentObjectives.forEach((parentObjective) => {
      if (parentObjective.isRetired) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
        );
      }

      const parentRung =
        parentTierInfoById.get(parentObjective.tierId)?.rung ?? null;

      // Rung comparison — never an id comparison. A parent whose tier doesn't
      // resolve to a rung at all can't be placed on the ladder, so it fails.
      if (parentRung === null || parentRung >= rung) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
        );
      }

      if (requiredParentRung !== null && parentRung !== requiredParentRung) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
        );
      }
    });

    // A Reporting-Department objective may only parent to objectives of the
    // division its department reports to.
    if (parentMustBeInOwnDivision(rung) && departmentId) {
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
    // Any managed objective tier id, not just the legacy 5/6/7. Read-scoping is
    // rung-driven since AOP-7083, so an admin-created tier resolves like its rung
    // peers instead of falling into the old `default: throw` branch.
    tierId: number,
    params: IGetObjectiveByTier,
    userRoles: UserRole[],
  ) {
    await this.assertObjectiveTierExists(tierId);

    const rung = await this.resolveObjectiveTierRung(tierId);
    const { entityId } = params;

    if (!entityId) {
      return this.findManyByTierIds(params, [tierId], rung, userRoles);
    }

    if (rung === EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT) {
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

  /**
   * The org entities a new objective at `tierId` may be assigned to — the
   * Division/Department field of the objective form.
   *
   * Rung-keyed since AOP-7083 (AC-5.3). The Reporting-Department rung offers
   * **departments only**; every other rung offers divisions and departments. The
   * checks used to compare against the legacy id 7, so an admin-created tier at
   * that same layer fell into the other branch and wrongly offered divisions.
   */
  public async findObjectiveEntitiesByTier(
    tierId: number,
    params: IGetObjectiveEntitiesParams,
    userRoles: UserRole[],
  ): Promise<IGetObjectiveEntitiesResult> {
    await this.assertObjectiveTierExists(tierId);

    const objectiveRung = await this.resolveObjectiveTierRung(tierId);
    const isReportingDepartmentRung =
      objectiveRung === EObjectiveRung.REPORTING_DEPARTMENT;

    const hasAdminAccess =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    const allowedDivisionIds: number[] = [];
    const allowedDepartmentIds: number[] = [];

    if (!hasAdminAccess) {
      if (isReportingDepartmentRung) {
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
        objectiveRung,
        allowedDivisionIds,
        allowedDepartmentIds,
        hasAdminAccess,
      });

    const divLimit = isReportingDepartmentRung ? 0 : Math.ceil(limit / 2);
    const depLimit = isReportingDepartmentRung ? limit : limit - divLimit;

    const [divisionsPage, departmentsPage] = await Promise.all([
      isReportingDepartmentRung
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
        objectiveRung,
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

      const canFetchMoreDivs =
        !isReportingDepartmentRung && divisionsCount > divAlreadyFetched;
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
          objectiveRung,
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
    objectiveRung: EObjectiveRung;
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
      objectiveRung,
      allowedDivisionIds,
      allowedDepartmentIds,
      hasAdminAccess,
    } = args;
    const isReportingDepartmentRung =
      objectiveRung === EObjectiveRung.REPORTING_DEPARTMENT;

    const [divisionsCount, departmentsCount] = await Promise.all([
      // The Reporting-Department rung is departments-only, even for an admin.
      isReportingDepartmentRung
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
            objectiveRung,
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
      // AOP-7082: the divisions list default flipped to ALL, so live-scope
      // callers must now ask for ACTIVE explicitly. An archived division is
      // frozen and can never be an objective target.
      archiveStatus: EDivisionArchiveFilter.ACTIVE,
    });

    return res.rows;
  }

  private async fetchDepartmentsPage(args: {
    page: number;
    limit: number;
    search?: string;
    objectiveRung: EObjectiveRung;
    allowedDepartmentIds: number[];
    departmentsCount: number;
    hasAdminAccess: boolean;
  }): Promise<Department[]> {
    const {
      page,
      limit,
      search,
      objectiveRung,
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
      objectiveRung,
      excludeRelations: true,
      // AOP-6910: the list default flipped to ALL, so live-scope callers must
      // now ask for ACTIVE explicitly. An archived department is frozen and can
      // never be an objective target.
      archiveStatus: EDepartmentArchiveFilter.ACTIVE,
    });

    return res.rows;
  }
}
