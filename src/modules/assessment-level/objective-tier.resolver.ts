import { Injectable } from '@nestjs/common';
import { Transaction } from 'sequelize';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { orgLevelsToRung } from '@common/helpers/objective-hierarchy.helper';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';
import { IObjectiveTierInfo } from '@modules/assessment-level/interfaces/objective-tier-info.interface';

/**
 * Every objective tier id at `rung`, derived from an already-loaded tier set.
 *
 * The pure counterpart to `ObjectiveTierResolver.tierIdsAtRung`, so a caller
 * that already holds the set (via `listObjectiveTiers`) can take several rung
 * views without re-querying.
 */
export function tierIdsAtRungFrom(
  tiers: IObjectiveTierInfo[],
  rung: EObjectiveRung,
  includeRetired = false,
): number[] {
  return tiers
    .filter((info) => info.rung === rung)
    .filter((info) => includeRetired || !info.isRetired)
    .map((info) => info.tierId);
}

/**
 * Resolves an objective-type `assessment_level` id to its managed Tier's
 * organizational levels and hierarchy rung (AOP-1234 / AOP-6922).
 *
 * This is the seam that lets the objective code stop branching on the
 * hardcoded tier ids 5/6/7: instead of asking "is this Tier 2?" it asks "what
 * rung is this tier at?", so admin-created tiers behave like their org-level
 * peers.
 *
 * Lives in `AssessmentLevelModule` rather than `TierModule` on purpose:
 * `TierModule` already imports `ObjectiveModule`, so putting the resolver there
 * and importing it from `ObjectiveModule` would create a dependency cycle.
 * `AssessmentLevelModule` owns the `assessment_level` table and imports nothing
 * from either, which keeps the graph acyclic — and phase 4's CASL rules can
 * consume `tierIdsAtRung` from here too.
 *
 * **Not cached.** The tier set is tiny and admin-managed, and a stale map would
 * mean silently wrong hierarchy validation. Phase 4 revisits caching when the
 * CASL ability build makes this read genuinely hot.
 */
@Injectable()
export class ObjectiveTierResolver {
  constructor(
    private readonly assessmentLevelRepository: AssessmentLevelRepository,
  ) {}

  /**
   * Tier info for one objective tier id, or `null` when the id is unknown, is
   * not an objective-type assessment level, or belongs to a tier that is not
   * objective-usable (Unit-only).
   */
  async resolve(
    tierId: number,
    transaction?: Transaction,
  ): Promise<IObjectiveTierInfo | null> {
    const byId = await this.resolveMany([tierId], transaction);
    return byId.get(tierId) ?? null;
  }

  /**
   * Tier info for several objective tier ids in **one** query — the batched form
   * the parent-eligibility check uses over an objective's `parentIds`.
   *
   * Ids that don't resolve are simply absent from the map, so callers can
   * distinguish "resolved" from "unknown" per id.
   */
  async resolveMany(
    tierIds: number[],
    transaction?: Transaction,
  ): Promise<Map<number, IObjectiveTierInfo>> {
    const wanted = new Set(tierIds ?? []);
    const resolved = new Map<number, IObjectiveTierInfo>();

    if (wanted.size === 0) {
      return resolved;
    }

    for (const info of await this.listObjectiveTiers(transaction)) {
      if (wanted.has(info.tierId)) {
        resolved.set(info.tierId, info);
      }
    }

    return resolved;
  }

  /**
   * Every objective tier id sitting at `rung`, optionally including retired
   * tiers. The reverse lookup phase 4 needs to build CASL's
   * `{ tierId: { $in: [...] } }` conditions from an org level.
   */
  async tierIdsAtRung(
    rung: EObjectiveRung,
    includeRetired = false,
    transaction?: Transaction,
  ): Promise<number[]> {
    return tierIdsAtRungFrom(
      await this.listObjectiveTiers(transaction),
      rung,
      includeRetired,
    );
  }

  /**
   * The objective-usable tier set, flattened — **one** query. Tiers whose
   * org-level set maps to no rung (Unit-only) are dropped here, so every caller
   * sees only tiers that can actually carry an objective.
   *
   * Public so a caller needing several views of the set (a rung lookup plus one
   * or more `tierIdsAtRung` reverse lookups) can pay for a single read and
   * derive the rest with `tierIdsAtRungFrom`, instead of calling this resolver
   * once per view.
   */
  async listObjectiveTiers(
    transaction?: Transaction,
  ): Promise<IObjectiveTierInfo[]> {
    const rows = await this.assessmentLevelRepository.findAllByTypeWithTier(
      EAssessmentLevelType.OBJECTIVE,
      transaction,
    );

    const infos: IObjectiveTierInfo[] = [];

    for (const row of rows) {
      const tier = row.tier;
      if (!tier) {
        // assessment_level.tierId is NOT NULL after phase 1's backfill, so this
        // only happens if the include was dropped — skip rather than crash a
        // read path.
        continue;
      }

      const orgLevels = (tier.organizationalLevels ?? []).map(
        (level) => level.orgLevel,
      );
      const rung = orgLevelsToRung(orgLevels);

      if (rung === null) {
        continue;
      }

      infos.push({
        tierId: row.id,
        tierName: tier.name,
        orgLevels,
        rung,
        isRetired: tier.isRetired,
      });
    }

    return infos;
  }
}
