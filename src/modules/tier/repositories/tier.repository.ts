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
   * Apply an edit to an **unlinked** tier and keep its `assessment_level`
   * children in sync, in one caller-owned transaction (AOP-1234 update):
   *  - set `tier.name` and cascade it to every child `title`;
   *  - if `orgLevels` is given, replace the junction rows;
   *  - re-derive the objective child: `add` a new `objective` row, `remove` the
   *    existing one, or `keep` it as-is (op child is always present).
   *
   * Safe to drop/replace children only because the caller has already asserted
   * the tier is unlinked (no objective links, no OP usage).
   */
  async updateWithChildren(
    data: {
      id: number;
      name: string;
      orgLevels?: EOrganizationalLevel[];
      objectiveChild: 'add' | 'remove' | 'keep';
    },
    transaction: Transaction,
  ): Promise<void> {
    await this.tierModel.update(
      { name: data.name },
      { where: { id: data.id }, transaction },
    );
    // Cascade the (possibly new) name to both children's titles.
    await this.assessmentLevelModel.update(
      { title: data.name },
      { where: { tierId: data.id }, transaction },
    );

    if (data.orgLevels) {
      await this.tierOrgLevelModel.destroy({
        where: { tierId: data.id },
        transaction,
      });
      await this.tierOrgLevelModel.bulkCreate(
        data.orgLevels.map((orgLevel) => ({ tierId: data.id, orgLevel })),
        { transaction },
      );
    }

    if (data.objectiveChild === 'add') {
      await this.assessmentLevelModel.create(
        {
          title: data.name,
          type: EAssessmentLevelType.OBJECTIVE,
          tierId: data.id,
        },
        { transaction },
      );
    } else if (data.objectiveChild === 'remove') {
      await this.assessmentLevelModel.destroy({
        where: { tierId: data.id, type: EAssessmentLevelType.OBJECTIVE },
        transaction,
      });
    }
  }

  /**
   * Every tier, newest-first, with its org-level rows and assessment-level
   * children. Non-paginated on purpose — the tier set is small (admin-managed)
   * and the list surface applies search/status/paging + tab counts in memory
   * over the whole set, preserving this order.
   *
   * `id DESC` is the tiebreaker, not decoration: the migration-seeded tiers
   * (Tier 1 / 2 / 2.5 / 3) all share one `createdAt`, and on a tie Postgres
   * returns rows in whatever order it likes — so they visibly reshuffled
   * between refetches (i.e. after every create/update). `id` is monotonic, so
   * within a tie the higher id is the later insert and "newest first" still
   * holds (AC-1.3.7, AOP-1234).
   */
  async findAllWithRelations(): Promise<Tier[]> {
    return this.tierModel.findAll({
      include: TIER_READ_INCLUDE,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
    });
  }

  /** A single tier with its org-level rows + assessment-level children, or `null`. */
  async findByIdWithRelations(id: number): Promise<Tier | null> {
    return this.tierModel.findByPk(id, { include: TIER_READ_INCLUDE });
  }

  /**
   * Flip a tier's retired flag (AOP-1234 retire/reactivate). A single-column
   * state transition — the caller has already asserted eligibility, and no
   * child rows change (retire/reactivate never touch objectives or OP usage).
   */
  async setRetired(
    id: number,
    isRetired: boolean,
    transaction?: Transaction,
  ): Promise<void> {
    await this.tierModel.update({ isRetired }, { where: { id }, transaction });
  }

  /**
   * Hard-delete an **unlinked** tier and everything it owns, in one caller-owned
   * transaction (AOP-1234 delete): its `assessment_level` children and its
   * org-level junction rows first (both reference `tier.id`), then the `tier`
   * row. Safe to remove the children only because the caller has already
   * asserted the tier was never linked or used.
   */
  async deleteWithChildren(
    id: number,
    transaction: Transaction,
  ): Promise<void> {
    await this.assessmentLevelModel.destroy({
      where: { tierId: id },
      transaction,
    });
    await this.tierOrgLevelModel.destroy({
      where: { tierId: id },
      transaction,
    });
    await this.tierModel.destroy({ where: { id }, transaction });
  }
}
