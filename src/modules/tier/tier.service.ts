import { Injectable, NotFoundException } from '@nestjs/common';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';
import { TIER_ERROR_VOCABULARY } from '@common/error-vocabularies/tier.error.vocabulary';
import { Tier } from '@common/database/models/tier.model';
import { ObjectiveService } from '@modules/objective/objective.service';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { TierRepository } from '@modules/tier/repositories/tier.repository';
import { GetTierListDto } from '@modules/tier/dto/get-tier-list.dto';
import { ETierStatus } from '@modules/tier/enums/tier-status.enum';
import { TierEntity, TierListEntity } from '@modules/tier/entities/tier.entity';
import {
  computeTierCapabilityFlags,
  TierCapabilityFlags,
} from '@modules/tier/helpers/tier-usage.helper';

@Injectable()
export class TierService {
  constructor(
    private readonly tierRepository: TierRepository,
    private readonly objectiveService: ObjectiveService,
    private readonly operationPlanService: OperationPlanService,
  ) {}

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

  /** Match the term (case-insensitive substring) against the name or an org-level label. */
  private matchesSearch(tier: Tier, term: string): boolean {
    const needle = term.trim().toLowerCase();
    if (tier.name.toLowerCase().includes(needle)) {
      return true;
    }
    return (tier.organizationalLevels ?? []).some((level) =>
      this.orgLevelLabel(level.orgLevel).includes(needle),
    );
  }

  /** `standalone_department` → `standalone department` for human-facing search. */
  private orgLevelLabel(orgLevel: EOrganizationalLevel): string {
    return orgLevel.replace(/_/g, ' ').toLowerCase();
  }

  private toEntity(tier: Tier, flags?: TierCapabilityFlags): TierEntity {
    return {
      id: tier.id,
      name: tier.name,
      organizationalLevels: (tier.organizationalLevels ?? []).map(
        (level) => level.orgLevel,
      ),
      isRetired: tier.isRetired,
      createdAt: tier.createdAt,
      updatedAt: tier.updatedAt,
      canEdit: flags?.canEdit ?? false,
      canDelete: flags?.canDelete ?? false,
      canRetire: flags?.canRetire ?? false,
    };
  }
}
