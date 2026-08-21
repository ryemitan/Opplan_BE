import { Test, TestingModule } from '@nestjs/testing';
import { AssessmentLevelService } from './assessment.level.service';
import { AssessmentLevelRepository } from './assessment.level.repository';
import { ObjectiveTierResolver } from './objective-tier.resolver';
import { EAssessmentLevelType } from '../../common/enums/assessment-level.enum';
import { EObjectiveRung } from '../../common/enums/objective-rung.enum';
import { EOrganizationalLayer } from '../../common/enums/organizational-layer.enum';
import { ERole } from '../user-role/enums/role.enum';
import { EUserAssignment } from '../user/enums/user-assignment.enum';
import { User } from '../../common/database/models/user.model';

/**
 * AOP-1234 Phase 5 — `findObjectiveAuthoringTiers` (the objective-authoring
 * dropdown, `GET /v1/assessment-level`) was genericized from the hardcoded ids
 * 5/6/7 to the tier's org-level rung, so admin-created objective tiers appear
 * for the same roles as their rung peer.
 *
 * Invariant: with only the legacy tiers the output is byte-for-byte unchanged
 * (full-access → {5,6,7}, division/department → {6,7}); a new tier's id joins
 * the dropdown for exactly the roles that reach its rung.
 */
const mockRepository = () => ({
  findAllByType: jest.fn(),
  findAllByTypeWithTier: jest.fn(),
  findRetiredTierLevelIds: jest.fn(),
});
const mockResolver = () => ({
  listObjectiveTiers: jest.fn(),
});

/** Objective `assessment_level` row as the repo returns it. */
const level = (id: number) => ({
  id,
  title: `Tier ${id}`,
  type: EAssessmentLevelType.OBJECTIVE,
});

/**
 * The layer each rung comes from — kept consistent with the fixture's rung so
 * the row the service emits is coherent (the response carries both).
 */
const LAYER_BY_RUNG: Record<EObjectiveRung, EOrganizationalLayer> = {
  [EObjectiveRung.CLUSTER]: EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
  [EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT]:
    EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
  [EObjectiveRung.REPORTING_DEPARTMENT]:
    EOrganizationalLayer.FUNCTION_REPORTING_TO_L1,
};

/** `IObjectiveTierInfo` as the resolver returns it. */
const tierInfo = (tierId: number, rung: EObjectiveRung, isRetired = false) => ({
  tierId,
  tierName: `Tier ${tierId}`,
  orgLayer: LAYER_BY_RUNG[rung],
  rung,
  isRetired,
});

const LEGACY_TIERS = [
  tierInfo(5, EObjectiveRung.CLUSTER),
  tierInfo(6, EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT),
  tierInfo(7, EObjectiveRung.REPORTING_DEPARTMENT),
];
const LEGACY_LEVELS = [level(5), level(6), level(7)];

const userWith = (
  role: ERole,
  roleAssignments: { entityType: EUserAssignment }[] = [],
): User => ({ roles: [{ role, roleAssignments }] }) as unknown as User;

describe('AssessmentLevelService.findObjectiveAuthoringTiers', () => {
  let service: AssessmentLevelService;
  let repository: ReturnType<typeof mockRepository>;
  let resolver: ReturnType<typeof mockResolver>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssessmentLevelService,
        { provide: AssessmentLevelRepository, useFactory: mockRepository },
        { provide: ObjectiveTierResolver, useFactory: mockResolver },
      ],
    }).compile();

    service = module.get(AssessmentLevelService);
    repository = module.get(AssessmentLevelRepository);
    resolver = module.get(ObjectiveTierResolver);
  });

  const idsFor = async (user: User): Promise<number[]> => {
    const { rows } = await service.findObjectiveAuthoringTiers(user);
    return rows.map((r) => r.id);
  };

  describe('preserves legacy dropdown scoping', () => {
    beforeEach(() => {
      repository.findAllByType.mockResolvedValue({ rows: LEGACY_LEVELS });
      resolver.listObjectiveTiers.mockResolvedValue(LEGACY_TIERS);
    });

    it('gives full-access roles all three legacy tiers', async () => {
      for (const role of [
        ERole.PLATFORM_ADMINISTRATOR,
        ERole.EXECUTIVE,
        ERole.DELEGATED_AUTHORITY,
      ]) {
        expect(await idsFor(userWith(role))).toEqual([5, 6, 7]);
      }
    });

    /**
     * AOP-6914 / AC-3.1: the client must be able to derive an objective's
     * required shape from the hierarchy position rather than the tier id, so
     * each row carries its rung + layer. Without these an admin-created tier
     * (id >= 8) is unusable client-side even though the server accepts it.
     */
    it('carries each row rung and organizational layer', async () => {
      repository.findAllByType.mockResolvedValue({ rows: LEGACY_LEVELS });
      resolver.listObjectiveTiers.mockResolvedValue(LEGACY_TIERS);

      const { rows } = await service.findObjectiveAuthoringTiers(
        userWith(ERole.PLATFORM_ADMINISTRATOR),
      );

      expect(rows).toEqual([
        {
          id: 5,
          title: 'Tier 5',
          type: EAssessmentLevelType.OBJECTIVE,
          rung: EObjectiveRung.CLUSTER,
          organizationalLayer: EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
        },
        {
          id: 6,
          title: 'Tier 6',
          type: EAssessmentLevelType.OBJECTIVE,
          rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
          organizationalLayer:
            EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        },
        {
          id: 7,
          title: 'Tier 7',
          type: EAssessmentLevelType.OBJECTIVE,
          rung: EObjectiveRung.REPORTING_DEPARTMENT,
          organizationalLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_L1,
        },
      ]);
    });

    it('gives division/department roles only Tier 2 and Tier 2.5', async () => {
      for (const role of [
        ERole.DIVISION_ADMINISTRATOR,
        ERole.MANAGING_DIRECTOR,
        ERole.DEPARTMENT_ADMINISTRATOR,
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
      ]) {
        expect(await idsFor(userWith(role))).toEqual([6, 7]);
      }
    });

    it('gives an assigned Personal Assistant Tier 2 and Tier 2.5', async () => {
      const pa = userWith(ERole.PERSONAL_ASSISTANT, [
        { entityType: EUserAssignment.DIVISION },
      ]);
      expect(await idsFor(pa)).toEqual([6, 7]);
    });

    it('gives an unassigned Personal Assistant nothing', async () => {
      const pa = userWith(ERole.PERSONAL_ASSISTANT, [
        { entityType: EUserAssignment.SUBSIDIARY },
      ]);
      expect(await idsFor(pa)).toEqual([]);
    });
  });

  describe('includes admin-created tiers by org-level rung', () => {
    it('shows a new Division-rung tier to division roles under the Tier-2 rule', async () => {
      repository.findAllByType.mockResolvedValue({
        rows: [...LEGACY_LEVELS, level(8), level(9)],
      });
      resolver.listObjectiveTiers.mockResolvedValue([
        ...LEGACY_TIERS,
        tierInfo(8, EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT),
        tierInfo(9, EObjectiveRung.REPORTING_DEPARTMENT),
      ]);

      // Division admin reaches the Division + Reporting rungs → new 8 and 9 join.
      expect(await idsFor(userWith(ERole.DIVISION_ADMINISTRATOR))).toEqual([
        6, 7, 8, 9,
      ]);
    });

    it('shows a new Cluster-rung tier only to full-access roles', async () => {
      repository.findAllByType.mockResolvedValue({
        rows: [...LEGACY_LEVELS, level(10)],
      });
      resolver.listObjectiveTiers.mockResolvedValue([
        ...LEGACY_TIERS,
        tierInfo(10, EObjectiveRung.CLUSTER),
      ]);

      expect(await idsFor(userWith(ERole.PLATFORM_ADMINISTRATOR))).toEqual([
        5, 6, 7, 10,
      ]);
      // Division admin never reaches the Cluster rung → new Cluster tier hidden.
      expect(await idsFor(userWith(ERole.DIVISION_ADMINISTRATOR))).toEqual([
        6, 7,
      ]);
    });

    it('excludes a retired tier from the dropdown', async () => {
      repository.findAllByType.mockResolvedValue({
        rows: [...LEGACY_LEVELS, level(8)],
      });
      resolver.listObjectiveTiers.mockResolvedValue([
        ...LEGACY_TIERS,
        tierInfo(8, EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT, true),
      ]);

      expect(await idsFor(userWith(ERole.DIVISION_ADMINISTRATOR))).toEqual([
        6, 7,
      ]);
    });
  });

  describe('getOpTitleToTierIdMap (AOP-6963)', () => {
    it('maps op-level titles to tier ids, keeping retired tiers, skipping null', async () => {
      repository.findAllByTypeWithTier.mockResolvedValue([
        { title: 'Tier 1', tierId: 1 },
        { title: 'Tier 2', tierId: 2 },
        // A retired tier's op level is still mapped — retired-tier OP data must
        // carry a tier_id for the Dashboard filter.
        { title: 'Retired Tier', tierId: 9 },
        // Defensive: a level with no tier is skipped, never mapped to null.
        { title: 'Orphan', tierId: null },
      ]);

      const map = await service.getOpTitleToTierIdMap();

      expect(map.get('Tier 1')).toBe(1);
      expect(map.get('Tier 2')).toBe(2);
      expect(map.get('Retired Tier')).toBe(9);
      expect(map.has('Orphan')).toBe(false);
      expect(map.size).toBe(3);
      expect(repository.findAllByTypeWithTier).toHaveBeenCalledWith(
        EAssessmentLevelType.OP,
        undefined,
      );
    });
  });

  describe('getObjectiveIdToTierIdMap (AOP-6963 Phase 3)', () => {
    it('maps objective assessment_level ids to their managed tier ids', async () => {
      repository.findAllByTypeWithTier.mockResolvedValue([
        { id: 5, tierId: 1 },
        { id: 6, tierId: 2 },
        { id: 42, tierId: 15 },
        { id: 99, tierId: null }, // no tier → skipped
      ]);

      const map = await service.getObjectiveIdToTierIdMap();

      expect(map.get(5)).toBe(1);
      expect(map.get(6)).toBe(2);
      expect(map.get(42)).toBe(15);
      expect(map.has(99)).toBe(false);
      expect(repository.findAllByTypeWithTier).toHaveBeenCalledWith(
        EAssessmentLevelType.OBJECTIVE,
        undefined,
      );
    });
  });

  describe('retired-tier exclusion (AOP-1234 Phase 8)', () => {
    it('excludes retired tiers from authoring dropdowns', async () => {
      // Objective dropdown: a retired objective tier is dropped, and the query
      // itself asks the repo for active tiers only (includeRetired=false).
      repository.findAllByType.mockResolvedValue({ rows: LEGACY_LEVELS });
      resolver.listObjectiveTiers.mockResolvedValue([
        ...LEGACY_TIERS,
        tierInfo(8, EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT, true),
      ]);

      expect(await idsFor(userWith(ERole.DIVISION_ADMINISTRATOR))).toEqual([
        6, 7,
      ]);
      expect(repository.findAllByType).toHaveBeenCalledWith(
        EAssessmentLevelType.OBJECTIVE,
        false,
        undefined,
      );

      // OP-builder dropdown: active-only by default; the Dashboard's
      // includeRetired flag is forwarded to the repo unchanged.
      repository.findAllByType.mockClear();
      repository.findAllByType.mockResolvedValue({ rows: [], count: 0 });

      await service.findAllByTypeOP(EAssessmentLevelType.OP);
      expect(repository.findAllByType).toHaveBeenLastCalledWith(
        EAssessmentLevelType.OP,
        false,
        undefined,
      );

      await service.findAllByTypeOP(EAssessmentLevelType.OP, true);
      expect(repository.findAllByType).toHaveBeenLastCalledWith(
        EAssessmentLevelType.OP,
        true,
        undefined,
      );
    });
  });

  describe('getRetiredTierLevelIds', () => {
    it('returns the retired-tier subset from the repo', async () => {
      repository.findRetiredTierLevelIds.mockResolvedValue([7]);

      expect(await service.getRetiredTierLevelIds([5, 6, 7])).toEqual([7]);
      expect(repository.findRetiredTierLevelIds).toHaveBeenCalledWith([
        5, 6, 7,
      ]);
    });
  });
});
