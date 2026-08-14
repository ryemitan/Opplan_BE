import { Test, TestingModule } from '@nestjs/testing';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';
import { ObjectiveTierResolver } from '@modules/assessment-level/objective-tier.resolver';

const mockAssessmentLevelRepository = () => ({
  findAllByTypeWithTier: jest.fn(),
});

/** An objective-type assessment_level row with its managed tier eager-loaded. */
const row = (params: {
  id: number;
  tierPk: number;
  name: string;
  orgLevels: EOrganizationalLevel[];
  isRetired?: boolean;
}) => ({
  id: params.id,
  type: EAssessmentLevelType.OBJECTIVE,
  tier: {
    // The managed tier's own PK — loaded but deliberately not surfaced on
    // IObjectiveTierInfo, which keys everything off the assessment_level id.
    id: params.tierPk,
    name: params.name,
    isRetired: params.isRetired ?? false,
    organizationalLevels: params.orgLevels.map((orgLevel) => ({ orgLevel })),
  },
});

/** The four legacy tiers as phase 1's migration seeds them. */
const LEGACY_ROWS = [
  row({
    id: 5,
    tierPk: 1,
    name: 'Tier 1',
    orgLevels: [EOrganizationalLevel.CLUSTER],
  }),
  row({
    id: 6,
    tierPk: 2,
    name: 'Tier 2',
    orgLevels: [
      EOrganizationalLevel.DIVISION,
      EOrganizationalLevel.STANDALONE_DEPARTMENT,
    ],
  }),
  row({
    id: 7,
    tierPk: 3,
    name: 'Tier 2.5',
    orgLevels: [EOrganizationalLevel.REPORTING_DEPARTMENT],
  }),
];

describe('ObjectiveTierResolver', () => {
  let resolver: ObjectiveTierResolver;
  let repository: ReturnType<typeof mockAssessmentLevelRepository>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ObjectiveTierResolver,
        {
          provide: AssessmentLevelRepository,
          useFactory: mockAssessmentLevelRepository,
        },
      ],
    }).compile();

    resolver = module.get(ObjectiveTierResolver);
    repository = module.get(AssessmentLevelRepository);
    repository.findAllByTypeWithTier.mockResolvedValue(LEGACY_ROWS);
  });

  describe('resolve', () => {
    it('resolves an objective tier id to its tier info', async () => {
      const info = await resolver.resolve(6);

      expect(info).toEqual({
        tierId: 6,
        tierName: 'Tier 2',
        orgLevels: [
          EOrganizationalLevel.DIVISION,
          EOrganizationalLevel.STANDALONE_DEPARTMENT,
        ],
        rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        isRetired: false,
      });
    });

    it('only reads objective-type assessment levels', async () => {
      await resolver.resolve(6);

      expect(repository.findAllByTypeWithTier).toHaveBeenCalledWith(
        EAssessmentLevelType.OBJECTIVE,
        undefined,
      );
    });

    it('forwards a transaction to the repository when given one', async () => {
      // The repository convention requires reads in a write flow to run inside
      // the caller's transaction; the resolver must not silently escape it.
      const transaction = {} as never;

      await resolver.resolve(6, transaction);

      expect(repository.findAllByTypeWithTier).toHaveBeenCalledWith(
        EAssessmentLevelType.OBJECTIVE,
        transaction,
      );
    });

    it('returns null for an unknown objective tier id', async () => {
      expect(await resolver.resolve(999)).toBeNull();
      // An op-type id: never present in the objective-type result set.
      expect(await resolver.resolve(1)).toBeNull();
    });

    it('returns null for a Unit-only tier, which carries no objective rung', async () => {
      repository.findAllByTypeWithTier.mockResolvedValue([
        row({
          id: 8,
          tierPk: 4,
          name: 'Tier 3',
          orgLevels: [EOrganizationalLevel.UNIT],
        }),
      ]);

      expect(await resolver.resolve(8)).toBeNull();
    });

    it('surfaces the retired flag rather than hiding retired tiers', async () => {
      repository.findAllByTypeWithTier.mockResolvedValue([
        row({
          id: 9,
          tierPk: 5,
          name: 'Retired Division tier',
          orgLevels: [EOrganizationalLevel.DIVISION],
          isRetired: true,
        }),
      ]);

      // Callers decide what retirement means — create rejects, reads may allow.
      expect(await resolver.resolve(9)).toMatchObject({
        tierId: 9,
        isRetired: true,
        rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      });
    });
  });

  describe('resolveMany', () => {
    it('batches resolveMany into a single query', async () => {
      const byId = await resolver.resolveMany([5, 6, 7]);

      expect(byId.size).toBe(3);
      expect(repository.findAllByTypeWithTier).toHaveBeenCalledTimes(1);
    });

    it('omits ids that do not resolve instead of mapping them to null', async () => {
      const byId = await resolver.resolveMany([5, 999]);

      expect(byId.has(5)).toBe(true);
      expect(byId.has(999)).toBe(false);
      expect(byId.size).toBe(1);
    });

    it('does not query at all for an empty id list', async () => {
      const byId = await resolver.resolveMany([]);

      expect(byId.size).toBe(0);
      expect(repository.findAllByTypeWithTier).not.toHaveBeenCalled();
    });

    it('deduplicates repeated ids', async () => {
      const byId = await resolver.resolveMany([6, 6, 6]);

      expect(byId.size).toBe(1);
      expect(repository.findAllByTypeWithTier).toHaveBeenCalledTimes(1);
    });
  });

  describe('tierIdsAtRung', () => {
    it('returns every objective tier id at the given rung', async () => {
      expect(await resolver.tierIdsAtRung(EObjectiveRung.CLUSTER)).toEqual([5]);
      expect(
        await resolver.tierIdsAtRung(
          EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        ),
      ).toEqual([6]);
      expect(
        await resolver.tierIdsAtRung(EObjectiveRung.REPORTING_DEPARTMENT),
      ).toEqual([7]);
    });

    it('returns several ids when two tiers share a rung', async () => {
      // The design's open BA question: multiple active tiers per rung is
      // tolerated by the engine.
      repository.findAllByTypeWithTier.mockResolvedValue([
        ...LEGACY_ROWS,
        row({
          id: 10,
          tierPk: 6,
          name: 'Custom Division tier',
          orgLevels: [EOrganizationalLevel.DIVISION],
        }),
      ]);

      expect(
        await resolver.tierIdsAtRung(
          EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        ),
      ).toEqual([6, 10]);
    });

    it('excludes retired tiers unless asked for them', async () => {
      repository.findAllByTypeWithTier.mockResolvedValue([
        ...LEGACY_ROWS,
        row({
          id: 11,
          tierPk: 7,
          name: 'Retired Division tier',
          orgLevels: [EOrganizationalLevel.DIVISION],
          isRetired: true,
        }),
      ]);

      expect(
        await resolver.tierIdsAtRung(
          EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        ),
      ).toEqual([6]);
      expect(
        await resolver.tierIdsAtRung(
          EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
          true,
        ),
      ).toEqual([6, 11]);
    });
  });
});
