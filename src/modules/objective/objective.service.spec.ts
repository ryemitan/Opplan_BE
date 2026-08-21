import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ObjectiveService } from './objective.service';
import { ObjectiveRepository } from './repositories/objective.repository';
import { DivisionService } from '../division/division.service';
import { DepartmentService } from '../department/department.service';
import { DepartmentRepository } from '../department/department.repository';
import { DivisionRepository } from '../division/division.repository';
import { ObjectivesToOperationPlansRepository } from './repositories/objectives-to-operation-plans.repository';
import { OperationPlanComponentService } from '../operation-plan-components/operation-plan-component.service';
import { EAssessmentLevelIdObjective } from '../../common/enums/assessment-level.enum';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';
import { EObjectiveRetirementStatus } from './enums/objective-retirement-status.enum';
import { OBJECTIVE_ERROR_VOCABULARY } from '../../common/error-vocabularies/objective.error.vocabulary';
import { ERole } from '../user-role/enums/role.enum';
import { ClusterRepository } from '../cluster/repositories/cluster.repository';
import { ObjectiveTierResolver } from '@modules/assessment-level/objective-tier.resolver';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';

describe('ObjectiveService', () => {
  let service: ObjectiveService;
  let objectiveRepository: ObjectiveRepository;
  let module: TestingModule;

  const mockObjectiveRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    findIdByName: jest.fn(),
    findMany: jest.fn(),
    countMany: jest.fn(),
    updateRetirementStatus: jest.fn(),
    findAllByIds: jest.fn(),
    bulkCreate: jest.fn(),
    findObjectivesIdsByDivisionId: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    hasChildren: jest.fn(),
    hasChildrenOrParent: jest.fn(),
    getParentObjectives: jest.fn(),
    getChildRetirementSummaryByParentIds: jest
      .fn()
      .mockResolvedValue(new Map()),
    findManyBrief: jest.fn(),
  };

  const mockDivisionService = {
    findById: jest.fn(),
    countByIds: jest.fn(),
    countAllDivisions: jest.fn(),
  };

  const mockDepartmentService = {
    findById: jest.fn(),
    countByIds: jest.fn(),
    countAllDepartments: jest.fn(),
  };

  const mockDepartmentRepository = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    findAndCountAllDepartments: jest.fn(),
  };

  const mockDivisionRepository = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    findAndCountAllDivisions: jest.fn(),
  };

  const mockObjectivesToOperationPlansRepository = {
    create: jest.fn(),
    findAllByObjectiveIds: jest.fn(),
    bulkCreate: jest.fn(),
    findAllCombinationsByObjectiveId: jest.fn(),
  };

  const mockOperationPlanComponentService = {
    create: jest.fn(),
    getOpPlanUsageSnapshotsByIds: jest.fn(),
    getOPTitlesByIds: jest.fn(),
  };

  /**
   * AOP-6922: the objective service resolves an objective tier id to its
   * organizational-level rung instead of comparing it to 5/6/7. This mock stands
   * in for the real resolver, seeded with the mapping phase 1's migration
   * stamped onto the legacy tiers. Tests for admin-created tiers extend it.
   */
  const OBJECTIVE_TIER_INFOS = new Map<number, any>([
    [
      EAssessmentLevelIdObjective.TIER_1,
      {
        tierId: EAssessmentLevelIdObjective.TIER_1,
        tierName: 'Tier 1',
        orgLayer: EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
        rung: EObjectiveRung.CLUSTER,
        isRetired: false,
      },
    ],
    [
      EAssessmentLevelIdObjective.TIER_2,
      {
        tierId: EAssessmentLevelIdObjective.TIER_2,
        tierName: 'Tier 2',
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        isRetired: false,
      },
    ],
    [
      EAssessmentLevelIdObjective.TIER_2_5,
      {
        tierId: EAssessmentLevelIdObjective.TIER_2_5,
        tierName: 'Tier 2.5',
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_L1,
        rung: EObjectiveRung.REPORTING_DEPARTMENT,
        isRetired: false,
      },
    ],
  ]);

  /** Adds an extra tier to the resolver mock for the duration of one test. */
  const registerTier = (info: {
    tierId: number;
    tierName?: string;
    orgLayer?: EOrganizationalLayer;
    rung: EObjectiveRung | null;
    isRetired?: boolean;
  }) => {
    tierInfos.set(info.tierId, {
      tierName: info.tierName ?? `Tier ${info.tierId}`,
      orgLayer: info.orgLayer ?? EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
      isRetired: info.isRetired ?? false,
      ...info,
    });
  };

  let tierInfos: Map<number, any>;

  const mockObjectiveTierResolver = {
    listObjectiveTiers: jest.fn(async () => [...tierInfos.values()]),
    resolve: jest.fn(async (tierId: number) => tierInfos.get(tierId) ?? null),
    resolveMany: jest.fn(async (tierIds: number[]) => {
      const out = new Map<number, any>();
      for (const tierId of new Set(tierIds)) {
        const info = tierInfos.get(tierId);
        if (info) {
          out.set(tierId, info);
        }
      }
      return out;
    }),
    tierIdsAtRung: jest.fn(
      async (rung: EObjectiveRung, includeRetired = false) =>
        [...tierInfos.values()]
          .filter((info) => info.rung === rung)
          .filter((info) => includeRetired || !info.isRetired)
          .map((info) => info.tierId),
    ),
  };

  /** A reporting department (sits under division 4). */
  const mockReportingDepartment = () =>
    mockDepartmentRepository.findOne.mockResolvedValue({
      id: 8,
      clusterId: 1,
      divisionId: 4,
    });

  const executiveRoles = [{ role: ERole.EXECUTIVE }] as any;

  const baseDbObjective = {
    id: 1,
    name: 'Test Objective',
    isRetired: false,
    tier: { id: 5, title: 'Tier 1', type: 'objective' },
    departments: [],
    divisions: [],
    objectivesToOperationPlans: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    parents: [],
  };

  beforeEach(async () => {
    module = await Test.createTestingModule({
      providers: [
        ObjectiveService,
        {
          provide: ObjectiveRepository,
          useValue: mockObjectiveRepository,
        },
        {
          provide: DivisionService,
          useValue: mockDivisionService,
        },
        {
          provide: DepartmentService,
          useValue: mockDepartmentService,
        },
        {
          provide: DepartmentRepository,
          useValue: mockDepartmentRepository,
        },
        {
          provide: DivisionRepository,
          useValue: mockDivisionRepository,
        },
        {
          provide: ObjectivesToOperationPlansRepository,
          useValue: mockObjectivesToOperationPlansRepository,
        },
        {
          provide: OperationPlanComponentService,
          useValue: mockOperationPlanComponentService,
        },
        {
          provide: AuditLogService,
          useValue: {
            logCreate: jest.fn(),
            logUpdate: jest.fn(),
            logDelete: jest.fn(),
            logAction: jest.fn(),
            diffChanges: jest.fn().mockReturnValue([]),
          },
        },
        {
          provide: AuditActorContextService,
          useValue: {
            forUser: jest.fn().mockResolvedValue(null),
          },
        },
        {
          provide: ObjectiveTierResolver,
          useValue: mockObjectiveTierResolver,
        },
        {
          provide: ClusterRepository,
          useValue: {
            findDivisionAndDepartmentIdsByClusterIds: jest
              .fn()
              .mockResolvedValue({ divisionIds: [], departmentIds: [] }),
          },
        },
      ],
    }).compile();

    service = module.get<ObjectiveService>(ObjectiveService);
    objectiveRepository = module.get<ObjectiveRepository>(ObjectiveRepository);

    // Reset all mocks before each test
    jest.clearAllMocks();

    // Fresh copy of the seeded tier mapping for every test.
    tierInfos = new Map(OBJECTIVE_TIER_INFOS);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createObjective', () => {
    it('should create a Tier 1 objective successfully', async () => {
      const createObjectiveParams = {
        tierId: EAssessmentLevelIdObjective.TIER_1,
        name: 'Test Tier 1 Objective',
      };

      // Mock name uniqueness check to return null (name is unique)
      mockObjectiveRepository.findIdByName.mockResolvedValue(null);
      mockObjectiveRepository.create.mockResolvedValue({ id: 1 });

      await service.createObjective(createObjectiveParams);

      // AOP-6922: the lookup is now scoped by rung. For a Cluster-rung tier the
      // scope is every Cluster-rung tier id (here just the seeded Tier 1),
      // replacing the former hardcoded `tierId: 5` in the repository.
      expect(mockObjectiveRepository.findIdByName).toHaveBeenCalledWith({
        name: 'Test Tier 1 Objective',
        entityAssessmentLevel: EAssessmentLevelIdObjective.TIER_1,
        rung: EObjectiveRung.CLUSTER,
        clusterRungTierIds: [EAssessmentLevelIdObjective.TIER_1],
      });
      expect(mockObjectiveRepository.create).toHaveBeenCalled();
    });
  });

  /**
   * AOP-6922 (BE phase 3.1) — characterization tests.
   *
   * These lock in the CURRENT hardcoded tier-id (5/6/7) behaviour of the
   * objective create dispatch and the parent-eligibility engine so that phase
   * 3.3's org-level genericization can be proven behaviour-preserving. They are
   * deliberately written against the legacy `EAssessmentLevelIdObjective`
   * constants: after the refactor they must still pass UNCHANGED.
   */
  describe('createObjective — legacy tier dispatch (characterization)', () => {
    beforeEach(() => {
      mockObjectiveRepository.findIdByName.mockResolvedValue(null);
      mockObjectiveRepository.create.mockResolvedValue({ id: 1 });
      mockDivisionService.countByIds.mockResolvedValue(1);
      mockDepartmentService.countByIds.mockResolvedValue(1);
    });

    it('dispatches a Tier 2 division objective to createTier2DivisionObjective', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 10,
          tierId: EAssessmentLevelIdObjective.TIER_1,
          isRetired: false,
        },
      ]);

      await service.createObjective({
        tierId: EAssessmentLevelIdObjective.TIER_2,
        name: 'Division objective',
        divisionId: 3,
        parentIds: [10],
      });

      expect(mockDivisionService.countByIds).toHaveBeenCalledWith([3]);
      expect(mockObjectiveRepository.create).toHaveBeenCalledWith({
        tierId: EAssessmentLevelIdObjective.TIER_2,
        name: 'Division objective',
        divisionId: 3,
        parentIds: [10],
      });
    });

    it('dispatches a Tier 2 department objective to createTier2DepartmentObjective', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 10,
          tierId: EAssessmentLevelIdObjective.TIER_1,
          isRetired: false,
        },
      ]);
      // A standalone department: reports straight to a cluster, no division.
      mockDepartmentRepository.findOne.mockResolvedValue({
        id: 7,
        clusterId: 1,
        divisionId: null,
      });

      await service.createObjective({
        tierId: EAssessmentLevelIdObjective.TIER_2,
        name: 'Standalone department objective',
        departmentId: 7,
        parentIds: [10],
      });

      expect(mockDepartmentService.countByIds).toHaveBeenCalledWith([7]);
      expect(mockObjectiveRepository.create).toHaveBeenCalledWith({
        tierId: EAssessmentLevelIdObjective.TIER_2,
        name: 'Standalone department objective',
        departmentId: 7,
        parentIds: [10],
      });
    });

    it('dispatches a Tier 2.5 objective to createTier25DepartmentObjective', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 20,
          tierId: EAssessmentLevelIdObjective.TIER_2,
          isRetired: false,
        },
      ]);
      // A reporting department: sits under a division.
      mockDepartmentRepository.findOne.mockResolvedValue({
        id: 8,
        clusterId: 1,
        divisionId: 4,
      });
      mockObjectiveRepository.findObjectivesIdsByDivisionId.mockResolvedValue([
        20,
      ]);

      await service.createObjective({
        tierId: EAssessmentLevelIdObjective.TIER_2_5,
        name: 'Reporting department objective',
        departmentId: 8,
        parentIds: [20],
      });

      expect(mockObjectiveRepository.create).toHaveBeenCalledWith({
        tierId: EAssessmentLevelIdObjective.TIER_2_5,
        name: 'Reporting department objective',
        departmentId: 8,
        parentIds: [20],
      });
    });

    it('throws UNKNOWN_TIER_ID for an unrecognised tier id', async () => {
      await expect(
        service.createObjective({
          tierId: 999 as EAssessmentLevelIdObjective,
          name: 'Bogus tier objective',
        }),
      ).rejects.toThrow(OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message);

      expect(mockObjectiveRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('validateParents — legacy hierarchy rules (characterization)', () => {
    beforeEach(() => {
      mockObjectiveRepository.findIdByName.mockResolvedValue(null);
      mockObjectiveRepository.create.mockResolvedValue({ id: 1 });
      mockDivisionService.countByIds.mockResolvedValue(1);
      mockDepartmentService.countByIds.mockResolvedValue(1);
    });

    const createTier2Division = (parentIds = [10]) =>
      service.createObjective({
        tierId: EAssessmentLevelIdObjective.TIER_2,
        name: 'Division objective',
        divisionId: 3,
        parentIds,
      });

    const createTier25 = (parentIds: number[]) =>
      service.createObjective({
        tierId: EAssessmentLevelIdObjective.TIER_2_5,
        name: 'Reporting department objective',
        departmentId: 8,
        parentIds,
      });

    it('rejects an empty parent set', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([]);

      await expect(createTier2Division()).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    });

    it('rejects a retired parent objective', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        { id: 10, tierId: EAssessmentLevelIdObjective.TIER_1, isRetired: true },
      ]);

      await expect(createTier2Division()).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    });

    /**
     * Pins the ORDINAL comparison `parentObjective.tierId >= objectiveTier`
     * (objective.service.ts:1875) in ISOLATION.
     *
     * A Tier 2.5 child with a Tier 2.5 parent *inside its own division* is the
     * only shape where the ordinal check is the sole rejecting guard: the
     * division-membership rule below it passes (the parent IS in the division),
     * and the Tier-2-specific guard doesn't apply at this rung. Remove the
     * ordinal comparison and this create succeeds — which is exactly the
     * regression phase 3.3 risks when it swaps id comparison for an org-level
     * rung comparison (an admin-created tier gets an id >= 8 and would invert
     * a naive id check).
     *
     * Do NOT weaken this to a Tier 2 child/Tier 2 parent pair: at that rung the
     * "parent must be Tier 1" guard rejects the same input, so the test would
     * stay green with the ordinal rule deleted.
     */
    it('rejects a parent at or below the child tier', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 21,
          tierId: EAssessmentLevelIdObjective.TIER_2_5,
          isRetired: false,
        },
      ]);
      mockReportingDepartment();
      // The parent IS in the department's own division, so only the ordinal
      // check can reject it.
      mockObjectiveRepository.findObjectivesIdsByDivisionId.mockResolvedValue([
        21,
      ]);

      await expect(createTier25([21])).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    });

    /**
     * The same ladder rule at the Tier 2 rung. Kept as a second assertion
     * because it is the rung the FE exercises most, but note it does NOT
     * isolate the ordinal check — the "parent must be Tier 1" guard
     * (objective.service.ts:1884) rejects this input too.
     */
    it('rejects a Tier 2 parent for a Tier 2 child', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 10,
          tierId: EAssessmentLevelIdObjective.TIER_2,
          isRetired: false,
        },
      ]);

      await expect(createTier2Division()).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    });

    /**
     * The Tier-2-specific "parent must be Tier 1" guard
     * (objective.service.ts:1884-1892). With objective tier ids constrained to
     * {5,6,7} this guard is fully shadowed by the ordinal check — any parent
     * that survives the ordinal check has tierId === 5, so `!== TIER_1` is
     * never true. It is therefore only reachable via a parent carrying an
     * `op`-type assessment-level id (1-4). The test pins the guard as written;
     * phase 3.3 collapses it into the single rung rule, at which point it
     * becomes live. See the plan's phase 3.3 slice.
     */
    it('rejects a Tier 2 parent that is not Tier 1', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        { id: 10, tierId: 1, isRetired: false },
      ]);

      await expect(createTier2Division()).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    });

    it('rejects a Tier 2.5 parent outside the department division', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 99,
          tierId: EAssessmentLevelIdObjective.TIER_2,
          isRetired: false,
        },
      ]);
      mockReportingDepartment();
      // The department's division owns objective 20 — not the requested 99.
      mockObjectiveRepository.findObjectivesIdsByDivisionId.mockResolvedValue([
        20,
      ]);

      await expect(createTier25([99])).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    });

    it('rejects Tier 2.5 when the department has no division', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 20,
          tierId: EAssessmentLevelIdObjective.TIER_2,
          isRetired: false,
        },
      ]);
      // A standalone department — no division to resolve parents against.
      mockDepartmentRepository.findOne.mockResolvedValue({
        id: 8,
        clusterId: 1,
        divisionId: null,
      });

      await expect(
        service.createObjective({
          tierId: EAssessmentLevelIdObjective.TIER_2_5,
          name: 'Reporting department objective',
          departmentId: 8,
          parentIds: [20],
        }),
      ).rejects.toThrow(
        'Tier 2.5 objectives require a department that reports to a division',
      );
    });
  });

  /**
   * AOP-6922 (BE phase 3.3) — the payoff of the genericization: tiers an admin
   * creates must behave like whichever legacy tier shares their organizational
   * level, and nothing may depend on the tier id's numeric value.
   */
  describe('admin-created tiers (org-level driven)', () => {
    // Ids well above the legacy 5/6/7 — the whole point is that magnitude is
    // irrelevant now.
    const NEW_DIVISION_TIER = 42;
    const NEW_REPORTING_TIER = 43;
    const NEW_UNIT_TIER = 44;
    const RETIRED_DIVISION_TIER = 45;

    beforeEach(() => {
      mockObjectiveRepository.findIdByName.mockResolvedValue(null);
      mockObjectiveRepository.create.mockResolvedValue({ id: 1 });
      mockDivisionService.countByIds.mockResolvedValue(1);
      mockDepartmentService.countByIds.mockResolvedValue(1);

      registerTier({
        tierId: NEW_DIVISION_TIER,
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      });
      registerTier({
        tierId: NEW_REPORTING_TIER,
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_L1,
        rung: EObjectiveRung.REPORTING_DEPARTMENT,
      });
      // A Unit-only tier resolves to no rung at all.
      registerTier({
        tierId: NEW_UNIT_TIER,
        orgLayer: EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
        rung: null,
      });
      registerTier({
        tierId: RETIRED_DIVISION_TIER,
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        isRetired: true,
      });
    });

    it('creates an objective for a new Division-rung tier like Tier 2', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 10,
          tierId: EAssessmentLevelIdObjective.TIER_1,
          isRetired: false,
        },
      ]);

      await service.createObjective({
        tierId: NEW_DIVISION_TIER,
        name: 'Custom division objective',
        divisionId: 3,
        parentIds: [10],
      });

      // Same path as legacy Tier 2 — and the row is written with the NEW tier
      // id, not the legacy constant the DTO factory used to hardcode.
      expect(mockDivisionService.countByIds).toHaveBeenCalledWith([3]);
      expect(mockObjectiveRepository.create).toHaveBeenCalledWith({
        tierId: NEW_DIVISION_TIER,
        name: 'Custom division objective',
        divisionId: 3,
        parentIds: [10],
      });
    });

    it('requires an own-division parent for a new Reporting-Department-rung tier', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        { id: 99, tierId: NEW_DIVISION_TIER, isRetired: false },
      ]);
      mockReportingDepartment();
      // The department's division owns objective 20, not the requested 99.
      mockObjectiveRepository.findObjectivesIdsByDivisionId.mockResolvedValue([
        20,
      ]);

      await expect(
        service.createObjective({
          tierId: NEW_REPORTING_TIER,
          name: 'Custom reporting objective',
          departmentId: 8,
          parentIds: [99],
        }),
      ).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    });

    /**
     * The id-ordinal trap. Parent tier id 42 > child tier id 7, so the former
     * `parentObjective.tierId >= objectiveTier` comparison would have rejected
     * this. By rung it is correct: 42 sits at the Division rung, directly above
     * the child's Reporting-Department rung.
     */
    it('accepts a higher-id parent tier at a higher rung', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        { id: 21, tierId: NEW_DIVISION_TIER, isRetired: false },
      ]);
      mockReportingDepartment();
      mockObjectiveRepository.findObjectivesIdsByDivisionId.mockResolvedValue([
        21,
      ]);

      await service.createObjective({
        tierId: EAssessmentLevelIdObjective.TIER_2_5,
        name: 'Legacy 2.5 under a custom Division tier',
        departmentId: 8,
        parentIds: [21],
      });

      expect(mockObjectiveRepository.create).toHaveBeenCalledWith({
        tierId: EAssessmentLevelIdObjective.TIER_2_5,
        name: 'Legacy 2.5 under a custom Division tier',
        departmentId: 8,
        parentIds: [21],
      });
    });

    it('rejects a Unit-only tier for objective create', async () => {
      await expect(
        service.createObjective({
          tierId: NEW_UNIT_TIER,
          name: 'Unit objective',
        }),
      ).rejects.toThrow(OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message);

      expect(mockObjectiveRepository.create).not.toHaveBeenCalled();
    });

    it('rejects a retired tier for objective create', async () => {
      await expect(
        service.createObjective({
          tierId: RETIRED_DIVISION_TIER,
          name: 'Retired tier objective',
          divisionId: 3,
          parentIds: [10],
        }),
      ).rejects.toThrow(OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message);

      expect(mockObjectiveRepository.create).not.toHaveBeenCalled();
    });

    it('rejects a Division-rung create naming both a division and a department', async () => {
      // Phase 3.4 moved this rule out of the deleted `IsTier2Valid` decorator
      // and into the service, so the message is the decorator's original one —
      // over HTTP the client sees the same string it always did.
      await expect(
        service.createObjective({
          tierId: NEW_DIVISION_TIER,
          name: 'Ambiguous objective',
          divisionId: 3,
          departmentId: 7,
          parentIds: [10],
        }),
      ).rejects.toThrow(
        'For Tier 2 objectives, provide either divisionId OR departmentId, not both',
      );
    });

    /** Set up an existing objective so updateObjective can be driven. */
    const mockExistingObjective = (tierId: number) => {
      mockObjectiveRepository.findById.mockResolvedValue({
        id: 1,
        name: 'Existing',
        tierId,
        departments: [],
        divisions: [{ id: 3 }],
      });
      mockObjectiveRepository.hasChildren.mockResolvedValue(false);
      mockObjectiveRepository.hasChildrenOrParent.mockResolvedValue(false);
      mockObjectiveRepository.getParentObjectives.mockResolvedValue([]);
      mockObjectiveRepository.update.mockResolvedValue(undefined);
      mockObjectivesToOperationPlansRepository.findAllCombinationsByObjectiveId.mockResolvedValue(
        [],
      );
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 10,
          tierId: EAssessmentLevelIdObjective.TIER_1,
          isRetired: false,
        },
      ]);
    };

    /**
     * The mirror of the create-time retired rejection. Unreachable over HTTP
     * until phase 3.4 drops `@IsEnum` from the DTO, which is exactly why it
     * needs a test now — nothing else would catch the hole opening.
     */
    it('rejects moving an objective onto a retired tier', async () => {
      mockExistingObjective(EAssessmentLevelIdObjective.TIER_2);

      await expect(
        service.updateObjective(1, {
          tierId: RETIRED_DIVISION_TIER,
          name: 'Renamed',
          divisionId: 3,
          parentIds: [10],
        }),
      ).rejects.toThrow(OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message);

      expect(mockObjectiveRepository.update).not.toHaveBeenCalled();
    });

    it('still allows editing an objective already on a retired tier', async () => {
      // The tier is unchanged, so retirement must not block a rename — a tier
      // can be retired while objectives still reference it.
      mockExistingObjective(RETIRED_DIVISION_TIER);

      await service.updateObjective(1, {
        tierId: RETIRED_DIVISION_TIER,
        name: 'Renamed',
        divisionId: 3,
        parentIds: [10],
      });

      expect(mockObjectiveRepository.update).toHaveBeenCalledWith(1, {
        divisionId: 3,
        name: 'Renamed',
        parentIds: [10],
        tierId: RETIRED_DIVISION_TIER,
      });
    });

    it('rejects moving an objective onto a Unit-only tier', async () => {
      mockExistingObjective(EAssessmentLevelIdObjective.TIER_2);

      await expect(
        service.updateObjective(1, {
          tierId: NEW_UNIT_TIER,
          name: 'Renamed',
          divisionId: 3,
          parentIds: [10],
        }),
      ).rejects.toThrow(OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message);

      expect(mockObjectiveRepository.update).not.toHaveBeenCalled();
    });

    it('rejects neither divisionId nor departmentId at the Division rung', async () => {
      await expect(
        service.createObjective({
          tierId: NEW_DIVISION_TIER,
          name: 'Orphan objective',
          parentIds: [10],
        }),
      ).rejects.toThrow(
        'For Tier 2 objectives, provide either divisionId OR departmentId, not both',
      );

      expect(mockObjectiveRepository.create).not.toHaveBeenCalled();
    });

    it('requires parentIds below the Cluster rung', async () => {
      // Formerly a DTO @IsNotEmpty gated by a fixed-tier-id @ValidateIf; now
      // derived from the rung. Message preserved verbatim for the FE.
      await expect(
        service.createObjective({
          tierId: NEW_DIVISION_TIER,
          name: 'Parentless objective',
          divisionId: 3,
        }),
      ).rejects.toThrow(
        'parentIds are required for Tier 2 and Tier 2.5 objectives',
      );
    });

    it('does not require parentIds at the Cluster rung', async () => {
      await service.createObjective({
        tierId: EAssessmentLevelIdObjective.TIER_1,
        name: 'Cluster objective',
      });

      expect(mockObjectiveRepository.create).toHaveBeenCalledWith({
        tierId: EAssessmentLevelIdObjective.TIER_1,
        name: 'Cluster objective',
      });
    });

    it('dispatches updateObjective by rung', async () => {
      mockExistingObjective(NEW_DIVISION_TIER);

      await service.updateObjective(1, {
        tierId: NEW_DIVISION_TIER,
        name: 'Renamed',
        divisionId: 3,
        parentIds: [10],
      });

      // Routed to the Division path of the Division/Standalone rung, and the
      // new tier id is persisted.
      expect(mockObjectiveRepository.update).toHaveBeenCalledWith(1, {
        divisionId: 3,
        name: 'Renamed',
        parentIds: [10],
        tierId: NEW_DIVISION_TIER,
      });
    });
  });

  /**
   * AOP-6922 (BE phase 3.4) — audit-log tier labels come from the managed tier
   * record, not a hardcoded three-name map, so custom tier names render.
   */
  describe('audit tier labels', () => {
    const CUSTOM_TIER = 77;

    const runTierChange = async (fromTierId: number, toTierId: number) => {
      const changes = [
        { field: 'tierId', oldValue: fromTierId, newValue: toTierId },
      ];
      const auditLogService = module.get(AuditLogService);
      (auditLogService.diffChanges as jest.Mock).mockReturnValue(changes);
      (
        module.get(AuditActorContextService).forUser as jest.Mock
      ).mockResolvedValue({ actor: { id: 1 }, actorRoles: [] });

      mockObjectiveRepository.findById.mockResolvedValue({
        id: 1,
        name: 'Existing',
        tierId: fromTierId,
        departments: [],
        divisions: [{ id: 3 }],
      });
      mockObjectiveRepository.hasChildren.mockResolvedValue(false);
      mockObjectiveRepository.hasChildrenOrParent.mockResolvedValue(false);
      mockObjectiveRepository.getParentObjectives.mockResolvedValue([]);
      mockObjectiveRepository.update.mockResolvedValue(undefined);
      mockObjectiveRepository.findIdByName.mockResolvedValue(null);
      mockDivisionService.countByIds.mockResolvedValue(1);
      mockObjectivesToOperationPlansRepository.findAllCombinationsByObjectiveId.mockResolvedValue(
        [],
      );
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        {
          id: 10,
          tierId: EAssessmentLevelIdObjective.TIER_1,
          isRetired: false,
        },
      ]);

      await service.updateObjective(1, {
        tierId: toTierId,
        name: 'Renamed',
        divisionId: 3,
        parentIds: [10],
      });

      return changes[0];
    };

    it('formats a custom tier name in audit changes', async () => {
      registerTier({
        tierId: CUSTOM_TIER,
        tierName: 'Regional Division Tier',
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      });

      const change = await runTierChange(
        EAssessmentLevelIdObjective.TIER_1,
        CUSTOM_TIER,
      );

      expect(change.field).toBe('tier');
      expect(change.oldValue).toBe('Tier 1');
      expect(change.newValue).toBe('Regional Division Tier');
      // Both labels come from a single batched read, not one resolve per value.
      expect(
        mockObjectiveTierResolver.resolveMany.mock.calls.filter(
          ([ids]) => ids.length === 2,
        ),
      ).toHaveLength(1);
    });

    it('falls back to the raw value for an unresolvable tier name', async () => {
      // 4 is the Tier 3 op-type assessment level: a real id, but never an
      // objective tier, so it cannot resolve to a name.
      const change = await runTierChange(4, EAssessmentLevelIdObjective.TIER_2);

      expect(change.oldValue).toBe('4');
      expect(change.newValue).toBe('Tier 2');
    });
  });

  describe('findAllWithoutRestrictions', () => {
    it('returns rows with tab counts and op usage flags', async () => {
      mockObjectiveRepository.findMany.mockResolvedValue({
        count: 1,
        rows: [baseDbObjective],
      });
      mockObjectiveRepository.countMany
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1);
      mockObjectivesToOperationPlansRepository.findAllByObjectiveIds.mockResolvedValue(
        [{ objectiveId: 1, operationPlanId: 'op-1' }],
      );
      mockOperationPlanComponentService.getOpPlanUsageSnapshotsByIds.mockResolvedValue(
        [{ _id: 'op-1', year: 2024 }],
      );

      const result = await service.findAllWithoutRestrictions({
        page: 1,
        limit: 10,
        retirementStatus: EObjectiveRetirementStatus.ACTIVE,
      });

      expect(result.count).toBe(1);
      expect(result.activeCount).toBe(3);
      expect(result.retiredCount).toBe(1);
      expect(result.rows[0].opUsage.canRetire).toBe(false);
      expect(result.rows[0].isRetired).toBe(false);
    });

    it('does not show retire info icon on the retired tab', async () => {
      mockObjectiveRepository.findMany.mockResolvedValue({
        count: 1,
        rows: [{ ...baseDbObjective, isRetired: true }],
      });
      mockObjectiveRepository.countMany
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1);
      mockObjectivesToOperationPlansRepository.findAllByObjectiveIds.mockResolvedValue(
        [{ objectiveId: 1, operationPlanId: 'op-1' }],
      );
      mockOperationPlanComponentService.getOpPlanUsageSnapshotsByIds.mockResolvedValue(
        [{ _id: 'op-1', year: 2024 }],
      );

      const result = await service.findAllWithoutRestrictions({
        page: 1,
        limit: 10,
        retirementStatus: EObjectiveRetirementStatus.RETIRED,
      });

      expect(result.rows[0].opUsage.showRetireInfoIcon).toBe(false);
    });
  });

  describe('retire', () => {
    const tier25Objective = {
      ...baseDbObjective,
      tier: { id: 7, title: 'Tier 2.5', type: 'objective' },
    };

    it('retires an objective when used only in past OP plans', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue(tier25Objective as any);
      mockObjectivesToOperationPlansRepository.findAllByObjectiveIds.mockResolvedValue(
        [{ objectiveId: 1, operationPlanId: 'op-1' }],
      );
      mockOperationPlanComponentService.getOpPlanUsageSnapshotsByIds.mockResolvedValue(
        [{ _id: 'op-1', year: 2024 }],
      );
      mockObjectiveRepository.updateRetirementStatus.mockResolvedValue(
        undefined,
      );

      await service.retire(1, executiveRoles);

      expect(
        mockObjectiveRepository.updateRetirementStatus,
      ).toHaveBeenCalledWith(1, true);
    });

    it('throws when objective is already retired', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue({
        ...baseDbObjective,
        isRetired: true,
      } as any);

      await expect(service.retire(1, executiveRoles)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.retire(1, executiveRoles)).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_ALREADY_RETIRED.message,
      );
    });

    it('throws when objective is used in active OP plan', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue(tier25Objective as any);
      mockObjectivesToOperationPlansRepository.findAllByObjectiveIds.mockResolvedValue(
        [{ objectiveId: 1, operationPlanId: 'op-1' }],
      );
      mockOperationPlanComponentService.getOpPlanUsageSnapshotsByIds.mockResolvedValue(
        [{ _id: 'op-1', year: new Date().getFullYear() }],
      );

      await expect(service.retire(1, executiveRoles)).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_RETIRE_USED_IN_ACTIVE_OP
          .message,
      );
    });

    it('throws when objective was never used in any OP plan', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue(baseDbObjective as any);
      mockObjectivesToOperationPlansRepository.findAllByObjectiveIds.mockResolvedValue(
        [],
      );
      mockOperationPlanComponentService.getOpPlanUsageSnapshotsByIds.mockResolvedValue(
        [],
      );

      await expect(service.retire(1, executiveRoles)).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_RETIRE_NEVER_USED_IN_OP
          .message,
      );
    });
  });

  describe('reactivate', () => {
    it('reactivates a retired objective', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue({
        ...baseDbObjective,
        isRetired: true,
      } as any);
      mockObjectiveRepository.updateRetirementStatus.mockResolvedValue(
        undefined,
      );

      await service.reactivate(1, executiveRoles);

      expect(
        mockObjectiveRepository.updateRetirementStatus,
      ).toHaveBeenCalledWith(1, false);
    });

    it('throws when objective is not retired', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue(baseDbObjective as any);

      await expect(service.reactivate(1, executiveRoles)).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_NOT_RETIRED.message,
      );
    });
  });

  describe('assignObjectiveToOP', () => {
    it('throws when assigning a retired objective', async () => {
      mockObjectiveRepository.findAllByIds.mockResolvedValue([
        { id: 1, name: 'Retired', tierId: 5, isRetired: true },
      ]);

      await expect(service.assignObjectiveToOP([1], 'op-id')).rejects.toThrow(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_ASSIGN_RETIRED.message,
      );
    });
  });

  /**
   * AOP-7083 AC-4.4.1 / AC-5.4.1. The parent lookup used to be per-tier, so a
   * second tier sharing the parent layer had its objectives silently omitted.
   */
  describe('findParentObjectiveCandidates', () => {
    beforeEach(() => {
      mockObjectiveRepository.findManyBrief.mockReset();
      mockObjectiveRepository.findManyBrief.mockResolvedValue({
        count: 0,
        rows: [],
      });
    });

    const params = { page: 1, limit: 10 } as any;

    it('spans every active tier at the parent layer, not just one', async () => {
      // A second Cluster-rung tier alongside the legacy Tier 1.
      registerTier({
        tierId: 42,
        tierName: 'Extra L0 Tier',
        orgLayer: EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
        rung: EObjectiveRung.CLUSTER,
      });

      await service.findParentObjectiveCandidates(
        EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        params,
        executiveRoles,
      );

      const [tierIds] = mockObjectiveRepository.findManyBrief.mock.calls[0];
      expect([...tierIds].sort((a, b) => a - b)).toEqual([
        EAssessmentLevelIdObjective.TIER_1,
        42,
      ]);
    });

    it('excludes retired tiers from the parent layer', async () => {
      registerTier({
        tierId: 43,
        orgLayer: EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
        rung: EObjectiveRung.CLUSTER,
        isRetired: true,
      });

      await service.findParentObjectiveCandidates(
        EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        params,
        executiveRoles,
      );

      const [tierIds] = mockObjectiveRepository.findManyBrief.mock.calls[0];
      expect(tierIds).not.toContain(43);
    });

    it('always excludes retired objectives — the AC asks for active ones', async () => {
      await service.findParentObjectiveCandidates(
        EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        { ...params, excludeRetired: false } as any,
        executiveRoles,
      );

      const [, dto] = mockObjectiveRepository.findManyBrief.mock.calls[0];
      expect(dto.excludeRetired).toBe(true);
    });

    /**
     * AC-5.4.1: parents must belong to the child department's parent Division.
     * Asserted as Platform Admin so the explicit restriction is the *only*
     * filter — a role-scoped caller would intersect its own scope on top.
     */
    it('restricts a Reporting-Department child to its parent division', async () => {
      await service.findParentObjectiveCandidates(
        EOrganizationalLayer.FUNCTION_REPORTING_TO_L1,
        { ...params, entityId: 77 } as any,
        [{ role: ERole.PLATFORM_ADMINISTRATOR }] as any,
      );

      const [tierIds, , filter] =
        mockObjectiveRepository.findManyBrief.mock.calls[0];
      expect(tierIds).toEqual([EAssessmentLevelIdObjective.TIER_2]);
      expect(filter).toMatchObject({ divisionIds: [77] });
    });

    it('returns nothing for a Cluster-layer child — it is the top of the ladder', async () => {
      const result = await service.findParentObjectiveCandidates(
        EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
        params,
        executiveRoles,
      );

      expect(result).toEqual({ rows: [], count: 0 });
      expect(mockObjectiveRepository.findManyBrief).not.toHaveBeenCalled();
    });

    it('rejects an Individual-Contributor child — it carries no objectives', async () => {
      await expect(
        service.findParentObjectiveCandidates(
          EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
          params,
          executiveRoles,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  /**
   * AOP-7083 AC-5.3. `findObjectiveEntitiesByTier` decides which org entities the
   * Division/Department field offers. It used to compare against the legacy id 7,
   * so an admin-created tier at the same layer fell into the other branch and
   * wrongly offered divisions.
   */
  describe('findObjectiveEntitiesByTier — entity scope follows the rung', () => {
    const params = { page: 1, limit: 10 } as any;
    const adminRoles = [{ role: ERole.PLATFORM_ADMINISTRATOR }] as any;

    beforeEach(() => {
      mockDivisionService.countAllDivisions.mockReset();
      mockDivisionService.countAllDivisions.mockResolvedValue(0);
      mockDepartmentService.countAllDepartments.mockReset();
      mockDepartmentService.countAllDepartments.mockResolvedValue(0);
      mockDivisionRepository.findAndCountAllDivisions.mockResolvedValue({
        rows: [],
        count: 0,
      });
      mockDepartmentRepository.findAndCountAllDepartments.mockResolvedValue({
        rows: [],
        count: 0,
      });
    });

    it('offers departments only for an admin-created Reporting-Department tier', async () => {
      registerTier({
        tierId: 88,
        tierName: 'Custom Reporting Tier',
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_L1,
        rung: EObjectiveRung.REPORTING_DEPARTMENT,
      });

      const result = await service.findObjectiveEntitiesByTier(
        88,
        params,
        adminRoles,
      );

      expect(result.divisions).toEqual([]);
      // Same call the legacy Tier 2.5 makes: departments filtered to the rung.
      expect(mockDepartmentService.countAllDepartments).toHaveBeenCalledWith(
        undefined,
        EObjectiveRung.REPORTING_DEPARTMENT,
        expect.anything(),
        true,
      );
    });

    it('still offers divisions for an admin-created Division-rung tier', async () => {
      registerTier({
        tierId: 89,
        tierName: 'Custom L1 Tier',
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      });

      await service.findObjectiveEntitiesByTier(89, params, adminRoles);

      expect(mockDivisionService.countAllDivisions).toHaveBeenCalled();
      expect(mockDepartmentService.countAllDepartments).toHaveBeenCalledWith(
        undefined,
        EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        expect.anything(),
        true,
      );
    });
  });
});
