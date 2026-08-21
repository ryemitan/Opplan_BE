import { Transaction } from 'sequelize';
import { Injectable, NotFoundException } from '@nestjs/common';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';
import { ObjectiveTierResolver } from '@modules/assessment-level/objective-tier.resolver';
import {
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { ObjectiveAuthoringTierEntity } from '@modules/assessment-level/entities/objective-authoring-tier.entity';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

@Injectable()
export class AssessmentLevelService {
  constructor(
    private readonly assessmentLevelRepository: AssessmentLevelRepository,
    private readonly objectiveTierResolver: ObjectiveTierResolver,
  ) {}

  /**
   * The objective-authoring tier dropdown (`GET /v1/assessment-level`).
   *
   * AOP-1234: driven off each tier's **org-level rung** rather than the legacy
   * ids 5/6/7, so an admin-created objective tier appears for the same roles as
   * its rung peer (a new Division tier alongside Tier 2, a new Reporting-Dept
   * tier alongside Tier 2.5). Retired tiers and Unit-only tiers are excluded
   * (the latter are never objective-usable, so the resolver already drops them).
   *
   * Legacy behaviour is preserved exactly: with only the 4 seeded tiers,
   * full-access roles still get {5,6,7} and division/department roles {6,7}.
   *
   * Objective-only by construction: the scoping intersects with the objective
   * tier set (`listObjectiveTiers`), so there is no `type` parameter — the OP
   * dropdown is served by `findAllByTypeOP`.
   *
   * AOP-6914: each row carries its `rung` + `organizationalLayer` so the client
   * can derive an objective's required shape from the hierarchy position rather
   * than from the tier id (which only works for the legacy ids 5/6/7).
   */
  async findObjectiveAuthoringTiers(
    user: User,
    transaction?: Transaction,
  ): Promise<IPaginationOutput<ObjectiveAuthoringTierEntity>> {
    const { rows: assessmentLevels } =
      await this.assessmentLevelRepository.findAllByType(
        EAssessmentLevelType.OBJECTIVE,
        false, // retired objective tiers never appear in the authoring dropdown
        transaction,
      );

    const accessibleRungs = this.resolveAccessibleObjectiveRungs(user);
    if (accessibleRungs.size === 0) {
      return { rows: [], count: 0 };
    }

    // Non-retired objective tier ids at the accessible rungs — this is where a
    // newly-created tier's objective child enters the dropdown.
    const objectiveTiers =
      await this.objectiveTierResolver.listObjectiveTiers(transaction);
    const accessibleTiers = new Map(
      objectiveTiers
        .filter((tier) => !tier.isRetired && accessibleRungs.has(tier.rung))
        .map((tier) => [tier.tierId, tier]),
    );

    const result = assessmentLevels
      .filter((level) => accessibleTiers.has(level.id))
      .sort((a, b) => a.id - b.id)
      .map((level) => {
        // Non-null: `filter` above kept only ids present in the map.
        const tier = accessibleTiers.get(level.id) as NonNullable<
          ReturnType<typeof accessibleTiers.get>
        >;
        return {
          id: level.id,
          title: level.title,
          type: level.type,
          rung: tier.rung,
          organizationalLayer: tier.orgLayer,
        };
      });

    return {
      rows: result,
      count: result.length,
    };
  }

  /**
   * The objective hierarchy rungs a user's roles may author at. Full-access
   * roles reach every rung; division/department roles and an assigned Personal
   * Assistant reach the Division-or-Standalone-Department and Reporting-
   * Department rungs (never Cluster) — mirroring the legacy id-based grants.
   */
  private resolveAccessibleObjectiveRungs(user: User): Set<EObjectiveRung> {
    const rungs = new Set<EObjectiveRung>();

    for (const role of user.roles) {
      if (
        [
          ERole.PLATFORM_ADMINISTRATOR,
          ERole.EXECUTIVE,
          ERole.DELEGATED_AUTHORITY,
        ].includes(role.role)
      ) {
        rungs.add(EObjectiveRung.CLUSTER);
        rungs.add(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT);
        rungs.add(EObjectiveRung.REPORTING_DEPARTMENT);
        break;
      }

      if (
        [
          ERole.DIVISION_ADMINISTRATOR,
          ERole.MANAGING_DIRECTOR,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ].includes(role.role)
      ) {
        rungs.add(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT);
        rungs.add(EObjectiveRung.REPORTING_DEPARTMENT);
      }

      if (role.role === ERole.PERSONAL_ASSISTANT) {
        const assignedToDivisionOrDepartment = role.roleAssignments.some(
          (assignment) =>
            assignment.entityType === EUserAssignment.DIVISION ||
            assignment.entityType === EUserAssignment.DEPARTMENT,
        );
        if (assignedToDivisionOrDepartment) {
          rungs.add(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT);
          rungs.add(EObjectiveRung.REPORTING_DEPARTMENT);
        }
      }
    }

    return rungs;
  }

  /**
   * The OP-builder Tier Tracking Level dropdown (op-type levels). Active tiers
   * only by default (AOP-1234); the Dashboard passes `includeRetired: true` to
   * keep retired tiers visible as filter options.
   */
  async findAllByTypeOP(
    type: EAssessmentLevelType,
    includeRetired = false,
    transaction?: Transaction,
  ): Promise<IPaginationOutput<AssessmentLevel>> {
    return this.assessmentLevelRepository.findAllByType(
      type,
      includeRetired,
      transaction,
    );
  }

  /**
   * The subset of `assessment_level` ids that belong to a retired tier
   * (AOP-1234) — used by the OP submit guard to reject a plan tagging a retired
   * tier.
   */
  async getRetiredTierLevelIds(ids: number[]): Promise<number[]> {
    return this.assessmentLevelRepository.findRetiredTierLevelIds(ids);
  }

  /**
   * Op-type `assessment_level.title → tier.id` map (AOP-6963). Feeds the BI
   * rollup dual-write: the sync path resolves a `tierTrackingLevel` snapshot's
   * title to its managed tier id. Includes retired tiers — retired-tier OP data
   * must still carry a `tier_id` for the Dashboard filter.
   */
  async getOpTitleToTierIdMap(
    transaction?: Transaction,
  ): Promise<Map<string, number>> {
    const levels = await this.assessmentLevelRepository.findAllByTypeWithTier(
      EAssessmentLevelType.OP,
      transaction,
    );
    const map = new Map<string, number>();
    for (const level of levels) {
      if (level.tierId != null) {
        map.set(level.title, level.tierId);
      }
    }
    return map;
  }

  /**
   * Objective-type `assessment_level.id → tier.id` map (AOP-6963 Phase 3). Feeds
   * the objective-rollup unification: an objective's tier reference is an
   * objective assessment_level id, resolved up to its managed tier id so the
   * objective rollup agrees with the OP-side `tier_id`.
   */
  async getObjectiveIdToTierIdMap(
    transaction?: Transaction,
  ): Promise<Map<number, number>> {
    const levels = await this.assessmentLevelRepository.findAllByTypeWithTier(
      EAssessmentLevelType.OBJECTIVE,
      transaction,
    );
    const map = new Map<number, number>();
    for (const level of levels) {
      if (level.tierId != null) {
        map.set(level.id, level.tierId);
      }
    }
    return map;
  }

  async findOneByTypeAndTitle(
    type: EAssessmentLevelType,
    title: EAssessmentLevelOP,
    transaction?: Transaction,
  ) {
    return this.assessmentLevelRepository.findOneByTypeAndTitle(
      type,
      title,
      transaction,
    );
  }

  async findOneById(
    id: number,
    throwError = true,
    transaction?: Transaction,
  ): Promise<AssessmentLevel> {
    const assessmentLevel = await this.assessmentLevelRepository.findOne(
      id,
      transaction,
    );

    if (!assessmentLevel && throwError) {
      throw new NotFoundException(COMMON_ERROR_VOCABULARY.ENTITY_NOT_FOUND);
    }

    return assessmentLevel;
  }
}
