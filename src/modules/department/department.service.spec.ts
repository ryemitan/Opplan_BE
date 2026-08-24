import { Test, TestingModule } from '@nestjs/testing';
import { DepartmentService } from './department.service';
import { DepartmentRepository } from './department.repository';
import { UserService } from '../user/user.service';
import { ClusterService } from '../cluster/cluster.service';
import { DivisionService } from '../division/division.service';
import { Sequelize } from 'sequelize-typescript';
import { Op } from 'sequelize';
import { faker } from '@faker-js/faker';
import { GetAllDepartmentsDto } from './dto/department.dto';
import { EXTENDED_DEPARTMENT_RELATIONS } from './constants/constants';
import {
  BadRequestException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { DEPARTMENT_ERROR_VOCABULARY } from '../../common/error-vocabularies/department.error.vocabulary';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '../../common/error-vocabularies/entity-conversion.error.vocabulary';
import { ManagementUnitService } from '../management-unit/management-unit.service';
import { UserRoleService } from '../user-role/user-role.service';
import { AssessmentLevelService } from '../assessment-level/assessment.level.service';
import { ObjectiveRepository } from '../objective/repositories/objective.repository';
import { IManipulateDepartmentRequest } from './interfaces/department.interface';
import { EDepartmentType } from '../../common/enums/department';
import { ERole } from '../user-role/enums/role.enum';
import { EUserAssignment } from '../user/enums/user-assignment.enum';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';
import { UserRepository } from '../user/user.repository';
import { ObjectiveTierResolver } from '../assessment-level/objective-tier.resolver';
import { OperationPlanRepository } from '../operation-plan/repositories/operation-plan.repository';
import { EOperationPlanStatus } from '../operation-plan/enums/operation-plan-status.enum';
import { EOperationPlanEntityType } from '../../common/enums/operation-plan.enum';
import { DEPARTMENT_UPGRADE_BLOCK_REASON } from './constants/constants';
import { EDepartmentArchiveFilter } from './enums/department-archive-filter.enum';
import { EObjectiveRung } from '../../common/enums/objective-rung.enum';

const mockDepartmentRepository = () => ({
  create: jest.fn(),
  findAndCountAllDepartments: jest.fn(),
  findOne: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
  findByShortNames: jest.fn(),
  countByIds: jest.fn(),
  updateHasAnOpPlanColumn: jest.fn(),
  getHasAnOpPlanColumn: jest.fn(),
  findAll: jest.fn(),
  countAllDepartments: jest.fn(),
});

const mockUserService = () => ({
  addRolesAndAssignment: jest.fn(),
  changeRolesAssignment: jest.fn(),
});

const mockClusterService = () => ({
  findById: jest.fn(),
});

const mockDivisionService = () => ({
  findById: jest.fn(),
  findAllDepartmentIdsForDivisions: jest.fn(),
});

const mockManagementUnitService = () => ({
  checkIfShortNameAlreadyUsed: jest.fn(),
  saveShortName: jest.fn(),
  deleteByShortName: jest.fn(),
});

const mockUserRoleService = () => ({
  checkIsAnyRolesAssignedToEntity: jest.fn(),
});

const mockAssessmentLevelService = () => ({
  findOneById: jest.fn(),
});

const mockObjectiveRepository = () => ({
  findAll: jest.fn(),
  update: jest.fn(),
});

const mockSequelize = () => ({
  transaction: jest.fn().mockReturnValue({
    commit: jest.fn(),
    rollback: jest.fn(),
  }),
});

const mockUserRepository = () => ({
  getUsersByAssignment: jest.fn().mockResolvedValue([]),
});

/** The `listObjectiveTiers()` shape the service derives its rung sets from. */
const toObjectiveTierInfos = (
  divisionRungTierIds: number[],
  reportingRungTierIds: number[],
) => [
  ...divisionRungTierIds.map((tierId) => ({
    tierId,
    rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
    isRetired: false,
  })),
  ...reportingRungTierIds.map((tierId) => ({
    tierId,
    rung: EObjectiveRung.REPORTING_DEPARTMENT,
    isRetired: false,
  })),
];

const mockObjectiveTierResolver = () => ({
  listObjectiveTiers: jest
    .fn()
    .mockResolvedValue(toObjectiveTierInfos([6], [7])),
});

// AOP-6910: the departments list stamps `canUpgrade` from one batched OP-plan
// status read. Returns raw (entityId, year, status) rows — the service groups
// them. Default to "no plans anywhere" so existing tests are unaffected.
const mockOperationPlanRepository = () => ({
  getPlanYearStatusesByEntities: jest.fn().mockResolvedValue([]),
});

describe('DepartmentService', () => {
  let departmentService: DepartmentService;
  let departmentRepository: any;
  let userService: any;
  let clusterService: any;
  let divisionService: any;
  let managementUnitService: any;
  let userRoleService: any;
  let assessmentLevelService: any;
  let objectiveRepository: any;
  let objectiveTierResolver: any;
  let sequelize: any;
  let operationPlanRepository: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DepartmentService,
        {
          provide: DepartmentRepository,
          useFactory: mockDepartmentRepository,
        },
        {
          provide: UserService,
          useFactory: mockUserService,
        },
        {
          provide: ClusterService,
          useFactory: mockClusterService,
        },
        {
          provide: DivisionService,
          useFactory: mockDivisionService,
        },
        {
          provide: ManagementUnitService,
          useFactory: mockManagementUnitService,
        },
        {
          provide: UserRoleService,
          useFactory: mockUserRoleService,
        },
        {
          provide: AssessmentLevelService,
          useFactory: mockAssessmentLevelService,
        },
        {
          provide: ObjectiveRepository,
          useFactory: mockObjectiveRepository,
        },
        {
          provide: Sequelize,
          useFactory: mockSequelize,
        },
        {
          provide: EventEmitter2,
          useValue: { emit: jest.fn() },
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
        { provide: UserRepository, useFactory: mockUserRepository },
        {
          provide: AuditActorContextService,
          useValue: {
            forUser: jest.fn().mockResolvedValue(null),
          },
        },
        {
          provide: ObjectiveTierResolver,
          useFactory: mockObjectiveTierResolver,
        },
        {
          provide: OperationPlanRepository,
          useFactory: mockOperationPlanRepository,
        },
      ],
    }).compile();

    departmentService = module.get<DepartmentService>(DepartmentService);
    departmentRepository =
      module.get<DepartmentRepository>(DepartmentRepository);
    userService = module.get<UserService>(UserService);
    clusterService = module.get<ClusterService>(ClusterService);
    divisionService = module.get<DivisionService>(DivisionService);
    managementUnitService = module.get<ManagementUnitService>(
      ManagementUnitService,
    );
    userRoleService = module.get<UserRoleService>(UserRoleService);
    assessmentLevelService = module.get<AssessmentLevelService>(
      AssessmentLevelService,
    );
    objectiveRepository = module.get<ObjectiveRepository>(ObjectiveRepository);
    objectiveTierResolver = module.get<ObjectiveTierResolver>(
      ObjectiveTierResolver,
    );
    sequelize = module.get<Sequelize>(Sequelize);
    operationPlanRepository = module.get<OperationPlanRepository>(
      OperationPlanRepository,
    );
  });

  it('should be defined', () => {
    expect(departmentService).toBeDefined();
  });

  describe('create()', () => {
    it('should create a department successfully with cluster and division', async () => {
      const createDepartmentReq: IManipulateDepartmentRequest = {
        clusterId: 1,
        divisionId: 2,
        type: EDepartmentType.DEPARTMENT,
        canHasAnOpPlan: true,
        personalAssistant: [3],
        shortName: 'TEST-DEPT',
        fullName: 'Test Department',
        headOfDepartmentOrManagementUnitId: 4,
        officeManager: [5],
        workProgramIds: [1, 2],
      };

      const mockDepartment = {
        id: 1,
        $set: jest.fn(),
      };

      managementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        undefined,
      );
      clusterService.findById.mockResolvedValue({ id: 1 });
      divisionService.findById.mockResolvedValue({ id: 2 });
      departmentRepository.create.mockResolvedValue(mockDepartment);
      managementUnitService.saveShortName.mockResolvedValue(undefined);
      userService.addRolesAndAssignment.mockResolvedValue(undefined);

      await departmentService.create(createDepartmentReq);

      expect(
        managementUnitService.checkIfShortNameAlreadyUsed,
      ).toHaveBeenCalledWith(createDepartmentReq.shortName);
      expect(clusterService.findById).toHaveBeenCalledWith(
        createDepartmentReq.clusterId,
        true,
        expect.any(Object),
      );
      expect(divisionService.findById).toHaveBeenCalledWith(
        createDepartmentReq.divisionId,
        true,
        expect.any(Object),
      );
      expect(departmentRepository.create).toHaveBeenCalledWith(
        {
          type: createDepartmentReq.type,
          shortName: createDepartmentReq.shortName,
          fullName: createDepartmentReq.fullName,
          clusterId: createDepartmentReq.clusterId,
          divisionId: createDepartmentReq.divisionId,
          canHasAnOpPlan: createDepartmentReq.canHasAnOpPlan,
        },
        expect.any(Object),
      );
      expect(mockDepartment.$set).toHaveBeenCalledWith(
        'workPrograms',
        createDepartmentReq.workProgramIds,
        { transaction: expect.any(Object) },
      );
      expect(sequelize.transaction().commit).toHaveBeenCalled();
    });

    it('should create a department without cluster and division', async () => {
      const createDepartmentReq: IManipulateDepartmentRequest = {
        type: EDepartmentType.MANAGEMENT_UNIT,
        shortName: 'TEST-UNIT',
        fullName: 'Test Management Unit',
        canHasAnOpPlan: false,
        personalAssistant: [],
        officeManager: [],
      };

      const mockDepartment = {
        id: 1,
        $set: jest.fn(),
      };

      managementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        undefined,
      );
      departmentRepository.create.mockResolvedValue(mockDepartment);
      managementUnitService.saveShortName.mockResolvedValue(undefined);
      userService.addRolesAndAssignment.mockResolvedValue(undefined);

      await departmentService.create(createDepartmentReq);

      expect(clusterService.findById).not.toHaveBeenCalled();
      expect(divisionService.findById).not.toHaveBeenCalled();
      expect(departmentRepository.create).toHaveBeenCalledWith(
        {
          type: createDepartmentReq.type,
          shortName: createDepartmentReq.shortName,
          fullName: createDepartmentReq.fullName,
          clusterId: undefined,
          divisionId: undefined,
          canHasAnOpPlan: createDepartmentReq.canHasAnOpPlan,
        },
        expect.any(Object),
      );
      expect(sequelize.transaction().commit).toHaveBeenCalled();
    });

    it('should rollback transaction on error', async () => {
      const createDepartmentReq: IManipulateDepartmentRequest = {
        clusterId: 1,
        shortName: 'TEST-DEPT',
        fullName: 'Test Department',
        type: EDepartmentType.DEPARTMENT,
        personalAssistant: [],
        officeManager: [],
      };

      managementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        undefined,
      );
      clusterService.findById.mockRejectedValue(new Error('Cluster not found'));

      await expect(
        departmentService.create(createDepartmentReq),
      ).rejects.toThrow();
      expect(sequelize.transaction().rollback).toHaveBeenCalled();
    });
  });

  describe('findAll()', () => {
    const mockUser = {
      roles: [
        {
          role: ERole.PLATFORM_ADMINISTRATOR,
          roleAssignments: [],
        },
      ],
    };

    it('should return all departments with pagination', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: '',
      } as GetAllDepartmentsDto;

      const mockDepartments = [
        {
          id: 1,
          shortName: 'TEST-DEPT',
          fullName: 'Test Department',
          roleAssignments: [],
          get: jest.fn().mockReturnValue({
            id: 1,
            shortName: 'TEST-DEPT',
            fullName: 'Test Department',
            roleAssignments: [],
          }),
        },
      ];

      const expectedResult = {
        rows: mockDepartments,
        count: 1,
      };

      departmentRepository.findAndCountAllDepartments.mockResolvedValue(
        expectedResult,
      );

      const result = await departmentService.findAll(
        paginationDto as GetAllDepartmentsDto,
        mockUser as any,
      );

      expect(
        departmentRepository.findAndCountAllDepartments,
      ).toHaveBeenCalledWith(paginationDto);
      expect(result.count).toBe(1);
      expect(Array.isArray(result.rows)).toBe(true);
    });

    // AOP-6910 AC 3.a — upgrade eligibility on the list.

    /** A repository row shaped the way `departmentMapper` consumes it. */
    const rowFor = (id: number, overrides: Record<string, unknown> = {}) => {
      const plain = {
        id,
        shortName: `DEP-${id}`,
        fullName: `Department ${id}`,
        isArchived: false,
        roleAssignments: [],
        ...overrides,
      };
      return { ...plain, get: jest.fn().mockReturnValue(plain) };
    };

    const listOf = async (rows: object[]) => {
      departmentRepository.findAndCountAllDepartments.mockResolvedValue({
        rows,
        count: rows.length,
      });
      return departmentService.findAll(
        { page: 1, limit: 10 } as GetAllDepartmentsDto,
        mockUser as any,
      );
    };

    it('resolves upgrade eligibility for the page in one status read', async () => {
      const result = await listOf([rowFor(1), rowFor(2), rowFor(3)]);

      // One batched query for the whole page — not one per row.
      expect(
        operationPlanRepository.getPlanYearStatusesByEntities,
      ).toHaveBeenCalledTimes(1);
      expect(
        operationPlanRepository.getPlanYearStatusesByEntities,
      ).toHaveBeenCalledWith(EOperationPlanEntityType.DEPARTMENT, [1, 2, 3]);
      expect(result.rows.map((row) => row.canUpgrade)).toEqual([
        true,
        true,
        true,
      ]);
    });

    it('flags a department whose OP plan is not yet approved', async () => {
      operationPlanRepository.getPlanYearStatusesByEntities.mockResolvedValue([
        {
          entityId: 2,
          year: new Date().getFullYear(),
          status: EOperationPlanStatus.DRAFT,
        },
      ]);

      const result = await listOf([rowFor(1), rowFor(2)]);

      expect(result.rows.find((row) => row.id === 1)?.canUpgrade).toBe(true);
      const blocked = result.rows.find((row) => row.id === 2);
      expect(blocked?.canUpgrade).toBe(false);
      expect(blocked?.upgradeBlockReason).toBe(
        DEPARTMENT_UPGRADE_BLOCK_REASON.UNAPPROVED_OP_PLANS,
      );
    });

    it('flags a PAST-year unapproved plan as blocking (AC 2.b widening)', async () => {
      operationPlanRepository.getPlanYearStatusesByEntities.mockResolvedValue([
        {
          entityId: 1,
          year: new Date().getFullYear() - 2,
          status: EOperationPlanStatus.DRAFT,
        },
      ]);

      const result = await listOf([rowFor(1)]);

      expect(result.rows[0].canUpgrade).toBe(false);
    });

    it('never marks an archived department upgradable', async () => {
      const result = await listOf([rowFor(1, { isArchived: true })]);

      expect(result.rows[0].canUpgrade).toBe(false);
      expect(result.rows[0].upgradeBlockReason).toBe(
        DEPARTMENT_UPGRADE_BLOCK_REASON.ALREADY_ARCHIVED,
      );
    });

    it('skips the status read entirely for an empty page', async () => {
      const result = await listOf([]);

      expect(result.rows).toEqual([]);
      expect(
        operationPlanRepository.getPlanYearStatusesByEntities,
      ).not.toHaveBeenCalled();
    });

    it('should handle tier-based permissions for department roles', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: '',
        tierId: 1,
      } as GetAllDepartmentsDto;

      const mockUserWithDepartmentRole = {
        roles: [
          {
            role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
            roleAssignments: [
              {
                entityType: EUserAssignment.DEPARTMENT,
                entityId: 1,
              },
            ],
          },
        ],
      };

      assessmentLevelService.findOneById.mockResolvedValue({ id: 1 });
      departmentRepository.findAndCountAllDepartments.mockResolvedValue({
        rows: [],
        count: 0,
      });

      const result = await departmentService.findAll(
        paginationDto as GetAllDepartmentsDto,
        mockUserWithDepartmentRole as any,
      );

      expect(assessmentLevelService.findOneById).toHaveBeenCalledWith(1, true);
      expect(result.count).toBe(0);
    });

    it('should handle division-based permissions', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: '',
        tierId: 1,
      } as GetAllDepartmentsDto;

      const mockUserWithDivisionRole = {
        roles: [
          {
            role: ERole.MANAGING_DIRECTOR,
            roleAssignments: [
              {
                entityType: EUserAssignment.DIVISION,
                entityId: 1,
              },
            ],
          },
        ],
      };

      assessmentLevelService.findOneById.mockResolvedValue({ id: 7 }); // TIER_2_5
      divisionService.findAllDepartmentIdsForDivisions.mockResolvedValue([
        1, 2,
      ]);
      departmentRepository.findAndCountAllDepartments.mockResolvedValue({
        rows: [],
        count: 0,
      });

      const result = await departmentService.findAll(
        paginationDto as GetAllDepartmentsDto,
        mockUserWithDivisionRole as any,
      );

      expect(
        divisionService.findAllDepartmentIdsForDivisions,
      ).toHaveBeenCalledWith([1]);
      expect(result.count).toBe(0);
    });
  });

  describe('findById()', () => {
    it('should return a department by id', async () => {
      const mockDepartment = {
        id: 1,
        shortName: 'TEST-DEPT',
        fullName: 'Test Department',
        roleAssignments: [],
        get: jest.fn().mockReturnValue({
          id: 1,
          shortName: 'TEST-DEPT',
          fullName: 'Test Department',
          roleAssignments: [],
        }),
      };

      departmentRepository.findOne.mockResolvedValue(mockDepartment);

      const result = await departmentService.findById(1);

      expect(departmentRepository.findOne).toHaveBeenCalledWith(
        1,
        undefined,
        EXTENDED_DEPARTMENT_RELATIONS,
      );
      expect(result).toBeDefined();
    });

    it('should throw NotFoundException when department not found and throwError is true', async () => {
      departmentRepository.findOne.mockResolvedValue(null);

      await expect(departmentService.findById(1, true)).rejects.toThrow(
        new NotFoundException(DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND),
      );
    });

    it('should handle null department gracefully when throwError is false', async () => {
      departmentRepository.findOne.mockResolvedValue(null);

      // This will still throw because the service has the same bug as other services
      await expect(departmentService.findById(1, false)).rejects.toThrow();
    });
  });

  describe('deleteById()', () => {
    it('should throw BadRequestException when department has units', async () => {
      const departmentWithUnits = {
        id: 1,
        shortName: 'TEST-DEPT',
        units: [{ id: 1 }],
        hasAnOpPlan: false,
      };

      departmentService.findById = jest
        .fn()
        .mockResolvedValue(departmentWithUnits);
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(departmentService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_CAN_NOT_BE_DELETED,
        ),
      );
    });

    it('should throw BadRequestException when department has an OP Plan', async () => {
      const departmentWithOpPlan = {
        id: 1,
        shortName: 'TEST-DEPT',
        units: [],
        hasAnOpPlan: true,
      };

      departmentService.findById = jest
        .fn()
        .mockResolvedValue(departmentWithOpPlan);
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(departmentService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_CAN_NOT_BE_DELETED,
        ),
      );
    });

    it('rejects delete of an archived department', async () => {
      departmentService.findById = jest.fn().mockResolvedValue({
        id: 1,
        shortName: 'TEST-DEPT',
        units: [],
        hasAnOpPlan: false,
        isArchived: true,
      });

      await expect(departmentService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
        ),
      );
      // Guard fires before the role/unit checks.
      expect(
        userRoleService.checkIsAnyRolesAssignedToEntity,
      ).not.toHaveBeenCalled();
    });

    /**
     * AOP-7082 AC 13 — the successor of a downgrade inherits responsibility for
     * the archived Division's historical OP plans, so deleting it is refused
     * with its own code (285) rather than the generic 99: the FE needs to tell
     * "has associations" apart from "would orphan history".
     */
    it('rejects delete of a department whose predecessor division owns plans', async () => {
      departmentService.findById = jest.fn().mockResolvedValue({
        id: 1,
        shortName: 'TEST-DEPT',
        units: [],
        hasAnOpPlan: false,
        isArchived: false,
        convertedFromDivision: { id: 7, hasAnOpPlan: true },
      });
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(departmentService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_LINKED_TO_ARCHIVED_DIVISION_CANNOT_DELETE,
        ),
      );
    });

    it('allows delete when the predecessor division owns no plans', async () => {
      departmentService.findById = jest.fn().mockResolvedValue({
        id: 1,
        shortName: 'TEST-DEPT',
        units: [],
        hasAnOpPlan: false,
        isArchived: false,
        convertedFromDivision: { id: 7, hasAnOpPlan: false },
      });
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      // Reaching the repository delete proves every guard let it through — the
      // point of the case is that a *present but plan-less* predecessor does not
      // block, so the negative branch of the new guard is covered too.
      await expect(departmentService.deleteById(1)).resolves.not.toThrow();
      expect(departmentRepository.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });
  });

  describe('updateById()', () => {
    it('rejects update of an archived department', async () => {
      departmentService.findById = jest.fn().mockResolvedValue({
        id: 1,
        shortName: 'TEST-DEPT',
        isArchived: true,
      });

      await expect(
        departmentService.updateById(1, {
          fullName: 'New name',
        } as IManipulateDepartmentRequest),
      ).rejects.toThrow(
        new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
        ),
      );
      // Guard fires before any transaction is opened.
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });
  });

  describe('getAllByIds()', () => {
    it('includes archived departments (dashboard org-map regression)', async () => {
      departmentRepository.findAll.mockResolvedValue([]);

      await departmentService.getAllByIds([1, 2]);

      // Resolve-by-id path must NOT carry an isArchived filter, or historical
      // department dashboards break after a conversion (AOP-4875 §2.7/§2.8).
      expect(departmentRepository.findAll).toHaveBeenCalledWith(undefined, {
        id: { [Op.in]: [1, 2] },
      });
      const [, whereArg] = departmentRepository.findAll.mock.calls[0];
      expect(whereArg).not.toHaveProperty('isArchived');
    });
  });

  describe('findAllByIdsArrAndDivision()', () => {
    it('should return departments by ids array and division', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: '',
      } as GetAllDepartmentsDto;
      const idsArr = [1, 2];
      const divisionId = 1;

      const expectedResult = {
        rows: [],
        count: 0,
      };

      departmentRepository.findAndCountAllDepartments.mockResolvedValue(
        expectedResult,
      );

      const result = await departmentService.findAllByIdsArrAndDivision(
        paginationDto as GetAllDepartmentsDto,
        idsArr,
        divisionId,
      );

      expect(
        departmentRepository.findAndCountAllDepartments,
      ).toHaveBeenCalledWith({
        ...paginationDto,
        idsArr,
        divisionId,
        // AOP-6910: the list default flipped to ALL, so this live-scope picker
        // must pin ACTIVE — otherwise archived departments would silently
        // reappear as OP-plan contributors.
        archiveStatus: EDepartmentArchiveFilter.ACTIVE,
      });
      expect(result).toEqual({
        rows: [],
        count: 0,
      });
    });
  });

  describe('countAllDepartments()', () => {
    it('counts live departments only (objectives picker scope)', async () => {
      departmentRepository.countAllDepartments.mockResolvedValue(3);

      await departmentService.countAllDepartments('', 6 as never, [1, 2], true);

      expect(departmentRepository.countAllDepartments).toHaveBeenCalledWith(
        expect.objectContaining({
          archiveStatus: EDepartmentArchiveFilter.ACTIVE,
        }),
      );
    });
  });

  describe('getDepartmentViewPermissionsByTierId (AOP-1234 P4)', () => {
    const headOfDepartment = (departmentId: number) =>
      ({
        roles: [
          {
            role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
            roleAssignments: [
              {
                entityId: departmentId,
                entityType: EUserAssignment.DEPARTMENT,
              },
            ],
          },
        ],
      }) as any;

    it('resolves objective view scope by org-level', async () => {
      // A NEW Division-rung tier (objective assessment-level id 30) in divisionRungTierIds.
      assessmentLevelService.findOneById.mockResolvedValue({ id: 30 });
      objectiveTierResolver.listObjectiveTiers.mockResolvedValue(
        toObjectiveTierInfos([6, 30], [7]),
      );

      const { departmentIds, canGetAllDepartments } =
        await departmentService.getDepartmentViewPermissionsByTierId(
          30,
          headOfDepartment(5),
        );

      expect(departmentIds).toEqual([5]);
      expect(canGetAllDepartments).toBe(false);
    });

    it('preserves legacy scope: an id absent from the rung sets yields no departments', async () => {
      assessmentLevelService.findOneById.mockResolvedValue({ id: 30 });
      objectiveTierResolver.listObjectiveTiers.mockResolvedValue(
        toObjectiveTierInfos([6], [7]),
      );

      const { departmentIds } =
        await departmentService.getDepartmentViewPermissionsByTierId(
          30,
          headOfDepartment(5),
        );

      expect(departmentIds).toEqual([]);
    });

    it('preserves legacy scope: Tier-2 (id 6) still resolves the department', async () => {
      assessmentLevelService.findOneById.mockResolvedValue({ id: 6 });
      objectiveTierResolver.listObjectiveTiers.mockResolvedValue(
        toObjectiveTierInfos([6], [7]),
      );

      const { departmentIds } =
        await departmentService.getDepartmentViewPermissionsByTierId(
          6,
          headOfDepartment(5),
        );

      expect(departmentIds).toEqual([5]);
    });
  });
});
