import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { UniqueConstraintError } from 'sequelize';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';
import { carriesObjectives } from '@common/helpers/objective-hierarchy.helper';
import { TIER_ERROR_VOCABULARY } from '@common/error-vocabularies/tier.error.vocabulary';
import { Tier } from '@common/database/models/tier.model';
import { User } from '@common/database/models/user.model';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { humanizeEnum } from '@modules/audit-log/helpers/audit-log-search.helper';
import { ObjectiveService } from '@modules/objective/objective.service';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import {
  TierChildRow,
  TierRepository,
} from '@modules/tier/repositories/tier.repository';
import { CreateTierDto } from '@modules/tier/dto/create-tier.dto';
import { UpdateTierDto } from '@modules/tier/dto/update-tier.dto';
import { GetTierListDto } from '@modules/tier/dto/get-tier-list.dto';
import { ETierStatus } from '@modules/tier/enums/tier-status.enum';
import { TierEntity, TierListEntity } from '@modules/tier/entities/tier.entity';
import {
  computeTierCapabilityFlags,
  TierCapabilityFlags,
} from '@modules/tier/helpers/tier-usage.helper';

/** The fields a Tier audit event needs from a stored or freshly created tier. */
type TTierAuditTarget = {
  id: number;
  name: string;
  organizationalLayer: EOrganizationalLayer;
};

/** The Update diff shape — both sides are scalars so Old/New render as text. */
type TTierAuditDiff = {
  name: string;
  organizationalLayer: string;
};

@Injectable()
export class TierService {
  constructor(
    private readonly tierRepository: TierRepository,
    private readonly objectiveService: ObjectiveService,
    private readonly operationPlanService: OperationPlanService,
    private readonly sequelize: Sequelize,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  /**
   * Create a managed tier (AOP-1234). Rejects a case-insensitively duplicate
   * name (`TIER_NAME_EXISTS`, 274), then inserts the tier and its
   * `assessment_level` children (an `op` row always; an `objective` row unless
   * the tier is Individual Contributor) in one transaction.
   *
   * The organizational layer needs no combination check since AOP-6914 made it a
   * single enum value — `@IsEnum` on the DTO covers it.
   */
  async create(dto: CreateTierDto, sessionUser?: User): Promise<TierEntity> {
    if (await this.tierRepository.existsByName(dto.name)) {
      throw new ConflictException(TIER_ERROR_VOCABULARY.TIER_NAME_EXISTS);
    }

    const children = this.buildChildRows(dto.name, dto.organizationalLayer);

    const transaction = await this.sequelize.transaction();
    let createdId: number;
    try {
      const created = await this.tierRepository.createWithChildren(
        {
          name: dto.name,
          orgLayer: dto.organizationalLayer,
          children,
        },
        transaction,
      );
      createdId = created.id;
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      // The `existsByName` pre-check races: two concurrent creates can both pass
      // it, then one trips the `LOWER(name)` unique index. Map that to the typed
      // 274 rather than surfacing a raw 23505 as a 500.
      if (error instanceof UniqueConstraintError) {
        throw new ConflictException(TIER_ERROR_VOCABULARY.TIER_NAME_EXISTS);
      }
      throw error;
    }

    await this.logTierAction(EAuditAction.CREATE, sessionUser, {
      id: createdId,
      name: dto.name,
      organizationalLayer: dto.organizationalLayer,
    });

    return this.findOne(createdId);
  }

  /**
   * Edit a managed tier (AOP-1234) — name and/or organizational layer — but only
   * while it is **unlinked** (`TIER_LINKED_CANNOT_EDIT`, 276; also blocks a
   * retired tier, which is frozen). A name change is re-validated Option-A style
   * (`TIER_NAME_EXISTS`, 274). In one transaction: cascade the (possibly new)
   * name to the child `assessment_level` titles and, on a layer change, set the
   * new layer and add/drop the objective child per the child-row policy (safe
   * because the tier is unlinked).
   */
  async update(
    id: number,
    dto: UpdateTierDto,
    sessionUser?: User,
  ): Promise<TierEntity> {
    const tier = await this.tierRepository.findByIdWithRelations(id);
    if (!tier) {
      throw new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND);
    }

    // Edit is allowed only while unlinked — the `canEdit` flag is exactly that
    // predicate (and is false for a retired tier).
    const flags = (await this.computeFlagsForTiers([tier])).get(tier.id);
    if (!flags?.canEdit) {
      throw new ConflictException(
        TIER_ERROR_VOCABULARY.TIER_LINKED_CANNOT_EDIT,
      );
    }

    const nameProvided = dto.name !== undefined && dto.name !== null;
    const newName = nameProvided ? (dto.name as string) : tier.name;

    // Option A: re-check uniqueness only when the name actually changed
    // (case-insensitively). A ci-equal rename can't collide with another tier,
    // and `existsByName` would otherwise match this tier's own row.
    if (nameProvided && newName.toLowerCase() !== tier.name.toLowerCase()) {
      if (await this.tierRepository.existsByName(newName)) {
        throw new ConflictException(TIER_ERROR_VOCABULARY.TIER_NAME_EXISTS);
      }
    }

    // Treat an explicit `null` the same as omitted — the DTO's
    // `@ValidateIf((_o,v)=>v!==null)` lets `null` through, and a `null` here
    // must mean "unchanged".
    const orgLayerChanged = dto.organizationalLayer != null;
    const newOrgLayer = orgLayerChanged
      ? (dto.organizationalLayer as EOrganizationalLayer)
      : tier.organizationalLayer;

    const transaction = await this.sequelize.transaction();
    try {
      await this.tierRepository.updateWithChildren(
        {
          id,
          name: newName,
          orgLayer: orgLayerChanged ? newOrgLayer : undefined,
          objectiveChild: this.resolveObjectiveChildChange(
            tier,
            newOrgLayer,
            orgLayerChanged,
          ),
        },
        transaction,
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      // The `existsByName` pre-check races: mirror create's mapping of the
      // `LOWER(name)` unique-index trip to the typed 274.
      if (error instanceof UniqueConstraintError) {
        throw new ConflictException(TIER_ERROR_VOCABULARY.TIER_NAME_EXISTS);
      }
      throw error;
    }

    await this.logTierUpdate(sessionUser, {
      id,
      before: {
        name: tier.name,
        organizationalLayer: this.formatOrgLayer(tier.organizationalLayer),
      },
      after: {
        name: newName,
        organizationalLayer: this.formatOrgLayer(newOrgLayer),
      },
    });

    return this.findOne(id);
  }

  /**
   * The objective-child action for an update: only a layer change can add/drop
   * it (an Individual Contributor tier has no objective child). No change →
   * `keep`.
   *
   * Same "objective child unless Individual Contributor" policy as
   * `buildChildRows` (create) — keep the two in sync if the policy changes.
   */
  private resolveObjectiveChildChange(
    tier: Tier,
    newOrgLayer: EOrganizationalLayer,
    orgLayerChanged: boolean,
  ): 'add' | 'remove' | 'keep' {
    if (!orgLayerChanged) {
      return 'keep';
    }
    const hadObjectiveChild = (tier.assessmentLevels ?? []).some(
      (child) => child.type === EAssessmentLevelType.OBJECTIVE,
    );
    const shouldHaveObjectiveChild = carriesObjectives(newOrgLayer);
    if (shouldHaveObjectiveChild && !hadObjectiveChild) {
      return 'add';
    }
    if (!shouldHaveObjectiveChild && hadObjectiveChild) {
      return 'remove';
    }
    return 'keep';
  }

  /**
   * Retire a managed tier (AOP-1234). Rejects a tier that is already retired
   * (`TIER_ALREADY_RETIRED`, 279) and one still in active use
   * (`TIER_CANNOT_RETIRE`, 278) — i.e. a linked objective is still active, or a
   * current/future-year OP plan uses it. The `canRetire` capability flag is
   * exactly that eligibility predicate (a Unit-only tier has no objective child,
   * so its objective check is vacuously satisfied). Sets `isRetired=true`; the
   * tier then leaves the authoring dropdowns but stays in the Dashboard filter.
   */
  async retire(id: number, sessionUser?: User): Promise<TierEntity> {
    const tier = await this.tierRepository.findByIdWithRelations(id);
    if (!tier) {
      throw new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND);
    }
    if (tier.isRetired) {
      throw new ConflictException(TIER_ERROR_VOCABULARY.TIER_ALREADY_RETIRED);
    }

    const flags = (await this.computeFlagsForTiers([tier])).get(tier.id);
    if (!flags?.canRetire) {
      throw new ConflictException(TIER_ERROR_VOCABULARY.TIER_CANNOT_RETIRE);
    }

    await this.tierRepository.setRetired(id, true);
    await this.logTierAction(
      EAuditAction.RETIRE,
      sessionUser,
      this.toAuditTarget(tier),
    );
    return this.findOne(id);
  }

  /**
   * Reactivate a retired tier (AOP-1234) — the inverse of `retire`. Rejects a
   * tier that is not currently retired (`TIER_NOT_RETIRED`, 280) and simply
   * clears `isRetired`; the tier reappears in the authoring dropdowns (Phase 8
   * filter). No objective change: reactivation never touches the retired state
   * of objectives that linked to the tier while it was active.
   */
  async reactivate(id: number, sessionUser?: User): Promise<TierEntity> {
    const tier = await this.tierRepository.findByIdWithRelations(id);
    if (!tier) {
      throw new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND);
    }
    if (!tier.isRetired) {
      throw new ConflictException(TIER_ERROR_VOCABULARY.TIER_NOT_RETIRED);
    }

    await this.tierRepository.setRetired(id, false);
    await this.logTierAction(
      EAuditAction.REACTIVATE,
      sessionUser,
      this.toAuditTarget(tier),
    );
    return this.findOne(id);
  }

  /**
   * Hard-delete a managed tier (AOP-1234) — permitted only while the tier was
   * **never linked or used** (`TIER_LINKED_CANNOT_DELETE`, 277; also blocks a
   * retired tier, which is frozen). The `canDelete` capability flag is exactly
   * that predicate. In one transaction, removes the tier's `assessment_level`
   * children and org-level junction rows, then the tier row.
   */
  async remove(id: number, sessionUser?: User): Promise<void> {
    const tier = await this.tierRepository.findByIdWithRelations(id);
    if (!tier) {
      throw new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND);
    }

    const flags = (await this.computeFlagsForTiers([tier])).get(tier.id);
    if (!flags?.canDelete) {
      throw new ConflictException(
        TIER_ERROR_VOCABULARY.TIER_LINKED_CANNOT_DELETE,
      );
    }

    const transaction = await this.sequelize.transaction();
    try {
      await this.tierRepository.deleteWithChildren(id, transaction);
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    await this.logTierAction(
      EAuditAction.DELETE,
      sessionUser,
      this.toAuditTarget(tier),
    );
  }

  /**
   * AOP-6912 — emit one Tier audit event (Create / Delete / Retire / Reactivate).
   * `metadata` is intentionally empty: Tier management is Platform-Admin only,
   * and an empty metadata bag is exactly what makes the log invisible to the
   * division/department/subsidiary scope clauses in `AuditLogService`.
   */
  private async logTierAction(
    actionType: EAuditAction,
    sessionUser: User | undefined,
    target: TTierAuditTarget,
  ): Promise<void> {
    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (!actorCtx) {
      return;
    }

    this.auditLogService.logAction({
      actionType,
      entityType: EAuditEntity.TIER,
      entityId: target.id,
      entityName: target.name,
      actor: actorCtx.actor,
      ...(actorCtx.actorRoles?.length
        ? { actorRoles: actorCtx.actorRoles }
        : {}),
      metadata: {},
      snapshot: {
        name: target.name,
        organizationalLayer: target.organizationalLayer,
      },
    });
  }

  /**
   * AOP-6912 — the Tier Update event. Summary and snapshot carry the *current*
   * name; `changes[]` carries what moved. The organizational layer is diffed as
   * its display label so the Old/New columns render as text on every surface.
   */
  private async logTierUpdate(
    sessionUser: User | undefined,
    payload: {
      id: number;
      before: TTierAuditDiff;
      after: TTierAuditDiff;
    },
  ): Promise<void> {
    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (!actorCtx) {
      return;
    }

    const changes = this.auditLogService.diffChanges(
      payload.before,
      payload.after,
      ['name', 'organizationalLayer'],
    );

    this.auditLogService.logUpdate({
      entityType: EAuditEntity.TIER,
      entityId: payload.id,
      entityName: payload.after.name,
      actor: actorCtx.actor,
      ...(actorCtx.actorRoles?.length
        ? { actorRoles: actorCtx.actorRoles }
        : {}),
      metadata: {},
      changes,
      snapshot: { name: payload.after.name },
    });
  }

  private toAuditTarget(tier: Tier): TTierAuditTarget {
    return {
      id: tier.id,
      name: tier.name,
      organizationalLayer: tier.organizationalLayer,
    };
  }

  /**
   * `'function_reporting_to_l1'` → `'Function Reporting To L1'`. Uses the audit
   * module's `humanizeEnum` so the Update diff reads the same as the
   * Create/Delete snapshot, which the detail projection humanizes the same way.
   */
  private formatOrgLayer(orgLayer: EOrganizationalLayer): string {
    return humanizeEnum(orgLayer);
  }

  /**
   * The `assessment_level` children for a new tier: an `op` row always, plus an
   * `objective` row unless the tier's layer is Individual Contributor (which has
   * no objective hierarchy — mirrors the legacy Tier 3). Both carry the tier
   * name as title.
   *
   * Same "objective child unless Individual Contributor" policy as
   * `resolveObjectiveChildChange` (update) — keep the two in sync.
   */
  private buildChildRows(
    name: string,
    orgLayer: EOrganizationalLayer,
  ): TierChildRow[] {
    const children: TierChildRow[] = [
      { title: name, type: EAssessmentLevelType.OP },
    ];
    if (carriesObjectives(orgLayer)) {
      children.push({ title: name, type: EAssessmentLevelType.OBJECTIVE });
    }
    return children;
  }

  /**
   * The Tier management list: newest-first, with the Active/Retired tab counts
   * and the server-computed capability flags. Search matches the tier name and
   * organizational-level labels. The tier set is small, so search/status/paging
   * are applied in memory over the full set (one query + the shared usage scan).
   */
  async findAll(dto: GetTierListDto): Promise<TierListEntity> {
    const all = await this.tierRepository.findAllWithRelations();

    const searched = dto.search
      ? all.filter((tier) => this.matchesSearch(tier, dto.search as string))
      : all;

    const activeCount = searched.filter((tier) => !tier.isRetired).length;
    const retiredCount = searched.length - activeCount;

    const statusFiltered = dto.status
      ? searched.filter((tier) =>
          dto.status === ETierStatus.RETIRED ? tier.isRetired : !tier.isRetired,
        )
      : searched;

    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;
    const pageRows = statusFiltered.slice((page - 1) * limit, page * limit);

    const flagsByTierId = await this.computeFlagsForTiers(pageRows);
    const rows = pageRows.map((tier) =>
      this.toEntity(tier, flagsByTierId.get(tier.id)),
    );

    return { rows, count: statusFiltered.length, activeCount, retiredCount };
  }

  /** A single tier by id, with org-levels + capability flags. 404 if unknown. */
  async findOne(id: number): Promise<TierEntity> {
    const tier = await this.tierRepository.findByIdWithRelations(id);
    if (!tier) {
      throw new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND);
    }
    const flagsByTierId = await this.computeFlagsForTiers([tier]);
    return this.toEntity(tier, flagsByTierId.get(tier.id));
  }

  /**
   * Capability flags for a set of tiers, batched: the OP-plan tier-id usage is
   * scanned once (any-year + active-year) and shared across every tier, while
   * objective linkage is counted per tier from its objective-type child ids.
   */
  private async computeFlagsForTiers(
    tiers: Tier[],
  ): Promise<Map<number, TierCapabilityFlags>> {
    const flags = new Map<number, TierCapabilityFlags>();
    if (tiers.length === 0) {
      return flags;
    }

    const [opTierIdsInUseAnyYear, opTierIdsInUseActiveYear] = await Promise.all(
      [
        this.operationPlanService.getOpTierIdsInUse(false),
        this.operationPlanService.getOpTierIdsInUse(true),
      ],
    );

    await Promise.all(
      tiers.map(async (tier) => {
        const objectiveChildIds = this.childIdsByType(
          tier,
          EAssessmentLevelType.OBJECTIVE,
        );
        const opChildIds = this.childIdsByType(tier, EAssessmentLevelType.OP);

        const [objectiveLinkTotal, objectiveLinkActive] = await Promise.all([
          this.objectiveService.countObjectivesByTierIds(objectiveChildIds),
          this.objectiveService.countObjectivesByTierIds(
            objectiveChildIds,
            true,
          ),
        ]);

        flags.set(
          tier.id,
          computeTierCapabilityFlags({
            isRetired: tier.isRetired,
            opChildIds,
            objectiveLinkTotal,
            objectiveLinkActive,
            opTierIdsInUseAnyYear,
            opTierIdsInUseActiveYear,
          }),
        );
      }),
    );

    return flags;
  }

  private childIdsByType(tier: Tier, type: EAssessmentLevelType): number[] {
    return (tier.assessmentLevels ?? [])
      .filter((child) => child.type === type)
      .map((child) => child.id);
  }

  /** Match the term (case-insensitive substring) against the name or the layer label. */
  private matchesSearch(tier: Tier, term: string): boolean {
    const needle = term.trim().toLowerCase();
    if (tier.name.toLowerCase().includes(needle)) {
      return true;
    }
    return this.orgLayerLabel(tier.organizationalLayer).includes(needle);
  }

  /** `function_reporting_to_l1` → `function reporting to l1` for human-facing search. */
  private orgLayerLabel(orgLayer: EOrganizationalLayer): string {
    return (orgLayer ?? '').replace(/_/g, ' ').toLowerCase();
  }

  private toEntity(tier: Tier, flags?: TierCapabilityFlags): TierEntity {
    return {
      id: tier.id,
      name: tier.name,
      organizationalLayer: tier.organizationalLayer,
      isRetired: tier.isRetired,
      createdAt: tier.createdAt,
      updatedAt: tier.updatedAt,
      canEdit: flags?.canEdit ?? false,
      canDelete: flags?.canDelete ?? false,
      canRetire: flags?.canRetire ?? false,
    };
  }
}
