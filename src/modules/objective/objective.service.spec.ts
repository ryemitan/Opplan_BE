import { Test, TestingModule } from '@nestjs/testing';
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

describe('ObjectiveService', () => {
  let service: ObjectiveService;
  let objectiveRepository: ObjectiveRepository;

  const mockObjectiveRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    findIdByName: jest.fn(),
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
  };

  const mockOperationPlanComponentService = {
    create: jest.fn(),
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
});
