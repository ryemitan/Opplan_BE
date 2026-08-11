import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Tier } from '@common/database/models/tier.model';
import { TierOrganizationalLevel } from '@common/database/models/tier-organizational-level.model';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';

/** Reads eager-load a tier's org-level rows + its `assessment_level` children. */
const TIER_READ_INCLUDE = [
  { model: TierOrganizationalLevel, as: 'organizationalLevels' },
  { model: AssessmentLevel, as: 'assessmentLevels' },
];

/**
 * Data access for managed Tiers (AOP-1234). Reads eager-load the
 * `organizationalLevels` junction (for `TierEntity.organizationalLevels`) and
 * the `assessmentLevels` children (for the usage/capability flags), avoiding an
 * N+1 on the list surface.
 */
@Injectable()
export class TierRepository extends PostgresAbstractRepository<Tier> {
  constructor(
    @InjectModel(Tier)
    private readonly tierModel: typeof Tier,
  ) {
    super(tierModel);
  }

  /**
   * Every tier, newest-first, with its org-level rows and assessment-level
   * children. Non-paginated on purpose — the tier set is small (admin-managed)
   * and the list surface applies search/status/paging + tab counts in memory
   * over the whole set.
   */
  async findAllWithRelations(): Promise<Tier[]> {
    return this.tierModel.findAll({
      include: TIER_READ_INCLUDE,
      order: [['createdAt', 'DESC']],
    });
  }

  /** A single tier with its org-level rows + assessment-level children, or `null`. */
  async findByIdWithRelations(id: number): Promise<Tier | null> {
    return this.tierModel.findByPk(id, { include: TIER_READ_INCLUDE });
  }
}
