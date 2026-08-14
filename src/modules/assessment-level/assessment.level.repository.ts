import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { Tier } from '@common/database/models/tier.model';
import { TierOrganizationalLevel } from '@common/database/models/tier-organizational-level.model';
import {
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';

@Injectable()
export class AssessmentLevelRepository extends PostgresAbstractRepository<AssessmentLevel> {
  constructor(
    @InjectModel(AssessmentLevel)
    private readonly assessmentLevel: typeof AssessmentLevel,
  ) {
    super(assessmentLevel);
  }

  /**
   * Assessment levels of `type`, filtered to **active** tiers by default
   * (AOP-1234): unless `includeRetired`, the query inner-joins `tier` and drops
   * any level whose parent tier is retired — so retired tiers leave the
   * authoring dropdowns. The Dashboard passes `includeRetired: true` to keep
   * retired tiers as filter options. Every `assessment_level` has a NOT NULL
   * `tierId`, so the inner join never spuriously drops a row.
   */
  async findAllByType(
    type: EAssessmentLevelType,
    includeRetired = false,
    transaction?: Transaction,
  ): Promise<IPaginationOutput<AssessmentLevel>> {
    return this.assessmentLevel.findAndCountAll({
      where: {
        type,
      },
      include: includeRetired
        ? undefined
        : [
            {
              model: Tier,
              attributes: [],
              where: { isRetired: false },
              required: true,
            },
          ],
      transaction,
    });
  }

  /**
   * Every assessment level of `type`, with its parent managed Tier and that
   * tier's organizational levels eager-loaded (AOP-1234 / AOP-6922).
   *
   * Backs `ObjectiveTierResolver`: one query for the whole (small,
   * admin-managed) set, so callers resolving several tier ids at once — e.g.
   * an objective's `parentIds` — don't fan out into an N+1.
   *
   * Ordered by id so downstream lists (notably `tierIdsAtRung`) are
   * deterministic. Postgres gives no row order without `ORDER BY`, and once
   * admins can create tiers a rung holds more than one id — an unordered result
   * would make callers and their assertions intermittently disagree.
   */
  async findAllByTypeWithTier(
    type: EAssessmentLevelType,
    transaction?: Transaction,
  ): Promise<AssessmentLevel[]> {
    return this.assessmentLevel.findAll({
      where: { type },
      include: [
        {
          model: Tier,
          include: [
            { model: TierOrganizationalLevel, as: 'organizationalLevels' },
          ],
        },
      ],
      order: [['id', 'ASC']],
      transaction,
    });
  }

  /**
   * The subset of the given `assessment_level` ids whose parent tier is retired
   * (AOP-1234). Backs the OP submit guard: an OP that tags a retired tier's
   * op-type child is rejected. Empty input → empty result (no query).
   */
  async findRetiredTierLevelIds(ids: number[]): Promise<number[]> {
    if (!ids.length) {
      return [];
    }
    const rows = await this.assessmentLevel.findAll({
      where: { id: ids },
      attributes: ['id'],
      include: [
        {
          model: Tier,
          attributes: [],
          where: { isRetired: true },
          required: true,
        },
      ],
    });
    return rows.map((row) => row.id);
  }

  async findOneByTypeAndTitle(
    type: EAssessmentLevelType,
    title: EAssessmentLevelOP,
    transaction?: Transaction,
  ): Promise<AssessmentLevel> {
    return this.assessmentLevel.findOne({
      where: {
        type,
        title,
      },
      transaction,
    });
  }
}
