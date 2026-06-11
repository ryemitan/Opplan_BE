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

describe('ObjectiveService', () => {
  let service: ObjectiveService;
  let objectiveRepository: ObjectiveRepository;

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
    getChildRetirementSummaryByParentIds: jest
      .fn()
      .mockResolvedValue(new Map()),
  };

  const mockDivisionService = {
    findById: jest.fn(),
  };

  const mockDepartmentService = {
    findById: jest.fn(),
  };

  const mockDepartmentRepository = {
    findAll: jest.fn(),
  };

  const mockDivisionRepository = {
    findAll: jest.fn(),
  };

  const mockObjectivesToOperationPlansRepository = {
    create: jest.fn(),
    findAllByObjectiveIds: jest.fn(),
    bulkCreate: jest.fn(),
  };

  const mockOperationPlanComponentService = {
    create: jest.fn(),
    getOpPlanUsageSnapshotsByIds: jest.fn(),
    getOPTitlesByIds: jest.fn(),
  };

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
    const module: TestingModule = await Test.createTestingModule({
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

      expect(mockObjectiveRepository.findIdByName).toHaveBeenCalledWith({
        name: 'Test Tier 1 Objective',
        entityAssessmentLevel: EAssessmentLevelIdObjective.TIER_1,
      });
      expect(mockObjectiveRepository.create).toHaveBeenCalled();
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
});
