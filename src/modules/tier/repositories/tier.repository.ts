import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction, col, fn, where } from 'sequelize';
import { Tier } from '@common/database/models/tier.model';
import { TierOrganizationalLevel } from '@common/database/models/tier-organizational-level.model';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';

/** A tier's `assessment_level` child row to materialize on create. */
export interface TierChildRow {
  title: string;
  type: EAssessmentLevelType;
}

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
    @InjectModel(TierOrganizationalLevel)
    private readonly tierOrgLevelModel: typeof TierOrganizationalLevel,
    @InjectModel(AssessmentLevel)
    private readonly assessmentLevelModel: typeof AssessmentLevel,
  ) {
    super(tierModel);
  }

  /**
   * Case-insensitive name existence across all tiers (active + retired) —
   * mirrors the `LOWER(name)` unique index so the service can return the typed
   * `TIER_NAME_EXISTS` rather than surface a raw 23505.
   */
  async existsByName(name: string): Promise<boolean> {
    const count = await this.tierModel.count({
      where: where(fn('LOWER', col('name')), name.trim().toLowerCase()),
    });
    return count > 0;
  }

  /**
   * Insert a tier with its org-level junction rows and `assessment_level`
   * children in one shot. Always called inside a caller-owned transaction so
   * the three writes commit or roll back together.
   */
  async createWithChildren(
    data: {
      name: string;
      orgLevels: EOrganizationalLevel[];
      children: TierChildRow[];
    },
    transaction: Transaction,
  ): Promise<Tier> {
    const tier = await this.tierModel.create(
      { name: data.name },
      { transaction },
    );
    await this.tierOrgLevelModel.bulkCreate(
      data.orgLevels.map((orgLevel) => ({ tierId: tier.id, orgLevel })),
      { transaction },
    );
    await this.assessmentLevelModel.bulkCreate(
      data.children.map((child) => ({ ...child, tierId: tier.id })),
      { transaction },
    );
    return tier;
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
