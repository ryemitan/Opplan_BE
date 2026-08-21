import { Test, TestingModule } from '@nestjs/testing';
import { DivisionService } from './division.service';
import { DivisionRepository } from './division.repository';
import { UserService } from '../user/user.service';
import { ClusterService } from '../cluster/cluster.service';
import { Sequelize } from 'sequelize-typescript';
import { faker } from '@faker-js/faker';
import { GetAllDivisionsDto } from './dto/division.dto';
import { DIVISION_RELATIONS } from './constants/constants';
import {
  BadRequestException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { DIVISION_ERROR_VOCABULARY } from '../../common/error-vocabularies/division.error.vocabulary';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '../../common/error-vocabularies/entity-conversion.error.vocabulary';
import { ManagementUnitService } from '../management-unit/management-unit.service';
import { UserRoleService } from '../user-role/user-role.service';
import { AssessmentLevelService } from '../assessment-level/assessment.level.service';
import { IManipulateDivisionRequest } from '../../common/interfaces/division.interface';
import { ERole } from '../user-role/enums/role.enum';
import { EUserAssignment } from '../user/enums/user-assignment.enum';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';
import { UserRepository } from '../user/user.repository';
import { ObjectiveTierResolver } from '../assessment-level/objective-tier.resolver';

const mockDivisionRepository = () => ({
  create: jest.fn(),
  findAndCountAllDivisions: jest.fn(),
  findOne: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
  getDivisionWithRelations: jest.fn(),
  findByShortNames: jest.fn(),
  findAllDepartmentIdsForDivisions: jest.fn(),
  countByIds: jest.fn(),
  updateHasAnOpPlanColumn: jest.fn(),
  getHasAnOpPlanColumn: jest.fn(),
  findAll: jest.fn(),
  countAllDivisions: jest.fn(),
});

const mockUserService = () => ({
  addRolesAndAssignment: jest.fn(),
  changeRolesAssignment: jest.fn(),
});

const mockClusterService = () => ({
  findById: jest.fn(),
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

const mockSequelize = () => ({
  transaction: jest.fn().mockReturnValue({
    commit: jest.fn(),
    rollback: jest.fn(),
  }),
});

const mockUserRepository = () => ({
  getUsersByAssignment: jest.fn().mockResolvedValue([]),
});

describe('DivisionService', () => {
  let divisionService: DivisionService;
  let divisionRepository: any;
  let userService: any;
  let clusterService: any;
  let managementUnitService: any;
  let userRoleService: any;
  let assessmentLevelService: any;
  let sequelize: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DivisionService,
        {
          provide: DivisionRepository,
          useFactory: mockDivisionRepository,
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
          useValue: {
            tierIdsAtRung: jest.fn().mockResolvedValue([6]),
            listObjectiveTiers: jest.fn().mockResolvedValue([]),
          },
        },
      ],
    }).compile();

    divisionService = module.get<DivisionService>(DivisionService);
    divisionRepository = module.get<DivisionRepository>(DivisionRepository);
    userService = module.get<UserService>(UserService);
    clusterService = module.get<ClusterService>(ClusterService);
    managementUnitService = module.get<ManagementUnitService>(
      ManagementUnitService,
    );
    userRoleService = module.get<UserRoleService>(UserRoleService);
    assessmentLevelService = module.get<AssessmentLevelService>(
      AssessmentLevelService,
    );
    sequelize = module.get<Sequelize>(Sequelize);
  });

  it('should be defined', () => {
    expect(divisionService).toBeDefined();
  });

  describe('create()', () => {
    it('should create a division successfully', async () => {
      const createDivisionReq: IManipulateDivisionRequest = {
        clusterId: 1,
        managingDirectorId: 1,
        canHasAnOpPlan: true,
        personalAssistant: [2],
        shortName: 'TEST-DIV',
        fullName: 'Test Division',
        officeManager: [3],
        workProgramIds: [1, 2],
      };

      const mockDivision = {
        id: 1,
        $set: jest.fn(),
      };

      managementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        undefined,
      );
      clusterService.findById.mockResolvedValue({ id: 1 });
      divisionRepository.create.mockResolvedValue(mockDivision);
      managementUnitService.saveShortName.mockResolvedValue(undefined);
      userService.addRolesAndAssignment.mockResolvedValue(undefined);

      await divisionService.create(createDivisionReq);

      expect(
        managementUnitService.checkIfShortNameAlreadyUsed,
      ).toHaveBeenCalledWith(createDivisionReq.shortName);
      expect(clusterService.findById).toHaveBeenCalledWith(
        createDivisionReq.clusterId,
        true,
        expect.any(Object),
      );
      expect(divisionRepository.create).toHaveBeenCalledWith(
        {
          clusterId: createDivisionReq.clusterId,
          shortName: createDivisionReq.shortName,
          fullName: createDivisionReq.fullName,
          canHasAnOpPlan: createDivisionReq.canHasAnOpPlan,
        },
        expect.any(Object),
      );
      expect(mockDivision.$set).toHaveBeenCalledWith(
        'workPrograms',
        createDivisionReq.workProgramIds,
        { transaction: expect.any(Object) },
      );
      expect(sequelize.transaction().commit).toHaveBeenCalled();
    });

    it('should rollback transaction on error', async () => {
      const createDivisionReq: IManipulateDivisionRequest = {
        clusterId: 1,
        shortName: 'TEST-DIV',
        fullName: 'Test Division',
        canHasAnOpPlan: true,
        personalAssistant: [],
        officeManager: [],
      };

      managementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        undefined,
      );
      clusterService.findById.mockRejectedValue(new Error('Cluster not found'));

      await expect(divisionService.create(createDivisionReq)).rejects.toThrow();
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

    it('should return all divisions with pagination', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: '',
      } as GetAllDivisionsDto;

      const mockDivisions = [
        {
          id: 1,
          shortName: 'TEST-DIV',
          fullName: 'Test Division',
          roleAssignments: [],
          get: jest.fn().mockReturnValue({
            id: 1,
            shortName: 'TEST-DIV',
            fullName: 'Test Division',
            roleAssignments: [],
          }),
        },
      ];

      const expectedResult = {
        rows: mockDivisions,
        count: 1,
      };

      divisionRepository.findAndCountAllDivisions.mockResolvedValue(
        expectedResult,
      );

      const result = await divisionService.findAll(
        paginationDto as GetAllDivisionsDto,
        mockUser as any,
      );

      expect(divisionRepository.findAndCountAllDivisions).toHaveBeenCalledWith(
        paginationDto,
      );
      expect(result.count).toBe(1);
      expect(Array.isArray(result.rows)).toBe(true);
    });

    it('should return empty result when no divisions found', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: 'nonexistent',
      } as GetAllDivisionsDto;

      const expectedResult = {
        rows: [],
        count: 0,
      };

      divisionRepository.findAndCountAllDivisions.mockResolvedValue(
        expectedResult,
      );

      const result = await divisionService.findAll(
        paginationDto as GetAllDivisionsDto,
        mockUser as any,
      );

      expect(result.count).toBe(0);
      expect(result.rows).toEqual([]);
    });

    it('should handle tier-based permissions', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: '',
        tierId: 1,
      } as GetAllDivisionsDto;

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

      assessmentLevelService.findOneById.mockResolvedValue({ id: 1 });
      divisionRepository.findAndCountAllDivisions.mockResolvedValue({
        rows: [],
        count: 0,
      });

      const result = await divisionService.findAll(
        paginationDto as GetAllDivisionsDto,
        mockUserWithDivisionRole as any,
      );

      expect(assessmentLevelService.findOneById).toHaveBeenCalledWith(1, true);
      expect(result.count).toBe(0);
    });
  });

  describe('findById()', () => {
    it('should return a division by id', async () => {
      const mockDivision = {
        id: 1,
        shortName: 'TEST-DIV',
        fullName: 'Test Division',
        roleAssignments: [],
        get: jest.fn().mockReturnValue({
          id: 1,
          shortName: 'TEST-DIV',
          fullName: 'Test Division',
          roleAssignments: [],
        }),
      };

      divisionRepository.findOne.mockResolvedValue(mockDivision);

      const result = await divisionService.findById(1);

      expect(divisionRepository.findOne).toHaveBeenCalledWith(
        1,
        undefined,
        DIVISION_RELATIONS,
      );
      expect(result).toBeDefined();
    });

    it('should throw NotFoundException when division not found and throwError is true', async () => {
      divisionRepository.findOne.mockResolvedValue(null);

      await expect(divisionService.findById(1, true)).rejects.toThrow(
        new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND),
      );
    });

    it('should handle null division gracefully when throwError is false', async () => {
      divisionRepository.findOne.mockResolvedValue(null);

      await expect(divisionService.findById(1, false)).rejects.toThrow();
    });
  });

  describe('deleteById()', () => {
    it('should throw NotFoundException when division not found', async () => {
      divisionRepository.getDivisionWithRelations.mockResolvedValue(null);

      await expect(divisionService.deleteById(1)).rejects.toThrow(
        new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND),
      );
    });

    it('should throw BadRequestException when division has departments', async () => {
      const divisionWithRelations = {
        id: 1,
        shortName: 'TEST-DIV',
        departments: [{ id: 1 }],
        units: [],
        hasAnOpPlan: false,
      };

      divisionRepository.getDivisionWithRelations.mockResolvedValue(
        divisionWithRelations,
      );
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(divisionService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
        ),
      );
    });

    it('rejects delete of an archived division', async () => {
      divisionRepository.getDivisionWithRelations.mockResolvedValue({
        id: 1,
        shortName: 'TEST-DIV',
        departments: [],
        units: [],
        hasAnOpPlan: false,
        isArchived: true,
      });

      await expect(divisionService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
        ),
      );
      // Guard fires before the role check.
      expect(
        userRoleService.checkIsAnyRolesAssignedToEntity,
      ).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when division has units', async () => {
      const divisionWithRelations = {
        id: 1,
        shortName: 'TEST-DIV',
        departments: [],
        units: [{ id: 1 }],
        hasAnOpPlan: false,
      };

      divisionRepository.getDivisionWithRelations.mockResolvedValue(
        divisionWithRelations,
      );
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(divisionService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
        ),
      );
    });

    it('should throw BadRequestException when division has an OP Plan', async () => {
      const divisionWithRelations = {
        id: 1,
        shortName: 'TEST-DIV',
        departments: [],
        units: [],
        hasAnOpPlan: true,
      };

      divisionRepository.getDivisionWithRelations.mockResolvedValue(
        divisionWithRelations,
      );
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(divisionService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
        ),
      );
    });

    // AOP-6910 AC 13 — a division upgraded from a Department that owns
    // historical OP plans cannot be deleted; those plans would be orphaned.

    it('should throw when the archived predecessor department has OP plans', async () => {
      divisionRepository.getDivisionWithRelations.mockResolvedValue({
        id: 1,
        shortName: 'TEST-DIV',
        departments: [],
        units: [],
        hasAnOpPlan: false,
        convertedToDivisionId: 1,
        convertedFromDepartment: { id: 42, hasAnOpPlan: true },
      });
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(divisionService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          DIVISION_ERROR_VOCABULARY.DIVISION_LINKED_TO_ARCHIVED_DEPARTMENT_CANNOT_DELETE,
        ),
      );
    });

    it('allows deleting a converted division whose predecessor never planned', async () => {
      divisionRepository.getDivisionWithRelations.mockResolvedValue({
        id: 1,
        shortName: 'TEST-DIV',
        departments: [],
        units: [],
        hasAnOpPlan: false,
        convertedToDivisionId: 1,
        convertedFromDepartment: { id: 42, hasAnOpPlan: false },
      });
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );
      divisionRepository.delete.mockResolvedValue(1);

      await expect(divisionService.deleteById(1)).resolves.toBeDefined();
    });

    it('should successfully delete division when conditions are met', async () => {
      const divisionWithRelations = {
        id: 1,
        shortName: 'TEST-DIV',
        departments: [],
        units: [],
        hasAnOpPlan: false,
      };

      divisionRepository.getDivisionWithRelations.mockResolvedValue(
        divisionWithRelations,
      );
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );
      divisionRepository.delete.mockResolvedValue(1);
      managementUnitService.deleteByShortName.mockResolvedValue(undefined);

      const result = await divisionService.deleteById(1);

      expect(divisionRepository.delete).toHaveBeenCalledWith({
        where: { id: 1 },
        transaction: expect.any(Object),
      });
      expect(managementUnitService.deleteByShortName).toHaveBeenCalledWith(
        divisionWithRelations.shortName,
        expect.any(Object),
      );
      expect(result).toBe(1);
      expect(sequelize.transaction().commit).toHaveBeenCalled();
    });
  });

  describe('updateById()', () => {
    it('should update division successfully', async () => {
      const updateDivisionReq: IManipulateDivisionRequest = {
        shortName: 'UPDATED-DIV',
        fullName: 'Updated Division',
        clusterId: 2,
        canHasAnOpPlan: false,
        managingDirectorId: 2,
        personalAssistant: [3],
        officeManager: [4],
        workProgramIds: [2, 3],
      };

      const existingDivision = {
        id: 1,
        shortName: 'TEST-DIV',
        clusterId: 1,
      };

      const mockDivisionInstance = {
        $set: jest.fn(),
      };

      divisionService.findById = jest.fn().mockResolvedValue(existingDivision);
      managementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        undefined,
      );
      managementUnitService.saveShortName.mockResolvedValue(undefined);
      managementUnitService.deleteByShortName.mockResolvedValue(undefined);
      clusterService.findById.mockResolvedValue({ id: 2 });
      divisionRepository.update.mockResolvedValue(mockDivisionInstance);
      userService.changeRolesAssignment.mockResolvedValue(undefined);

      await divisionService.updateById(1, updateDivisionReq);

      expect(divisionService.findById).toHaveBeenCalledWith(1, true);
      expect(clusterService.findById).toHaveBeenCalledWith(
        2,
        true,
        expect.any(Object),
      );
      expect(divisionRepository.update).toHaveBeenCalled();
      expect(mockDivisionInstance.$set).toHaveBeenCalledWith(
        'workPrograms',
        updateDivisionReq.workProgramIds,
        { transaction: expect.any(Object) },
      );
      expect(userService.changeRolesAssignment).toHaveBeenCalled();
      expect(sequelize.transaction().commit).toHaveBeenCalled();
    });

    it('should rollback transaction on error during update', async () => {
      const updateDivisionReq: IManipulateDivisionRequest = {
        shortName: 'UPDATED-DIV',
        fullName: 'Updated Division',
        personalAssistant: [],
        officeManager: [],
      };

      divisionService.findById = jest
        .fn()
        .mockResolvedValue({ id: 1, shortName: 'TEST-DIV' });
      managementUnitService.checkIfShortNameAlreadyUsed.mockRejectedValue(
        new Error('Short name already exists'),
      );

      await expect(
        divisionService.updateById(1, updateDivisionReq),
      ).rejects.toThrow();
      expect(sequelize.transaction().rollback).toHaveBeenCalled();
    });
  });

  describe('findByShortNamesArr()', () => {
    it('should return divisions by short names array', async () => {
      const shortNames = ['DIV1', 'DIV2'];
      const mockDivisions = [
        { id: 1, shortName: 'DIV1' },
        { id: 2, shortName: 'DIV2' },
      ];

      divisionRepository.findByShortNames.mockResolvedValue(mockDivisions);

      const result = await divisionService.findByShortNamesArr(shortNames);

      expect(divisionRepository.findByShortNames).toHaveBeenCalledWith(
        shortNames,
        undefined,
      );
      expect(result).toEqual(mockDivisions);
    });
  });

  describe('countByIds()', () => {
    it('should return count of divisions by ids', async () => {
      const ids = [1, 2, 3];
      const expectedCount = 3;

      divisionRepository.countByIds.mockResolvedValue(expectedCount);

      const result = await divisionService.countByIds(ids);

      expect(divisionRepository.countByIds).toHaveBeenCalledWith(ids);
      expect(result).toBe(expectedCount);
    });
  });

  describe('changeHasAnOpPlanValue()', () => {
    it('should update hasAnOpPlan column', async () => {
      const id = 1;
      const value = true;

      divisionRepository.updateHasAnOpPlanColumn.mockResolvedValue(undefined);

      await divisionService.changeHasAnOpPlanValue(id, value);

      expect(divisionRepository.updateHasAnOpPlanColumn).toHaveBeenCalledWith(
        id,
        value,
        undefined,
      );
    });
  });

  describe('getHasAnOpPlanColumnValue()', () => {
    it('should return hasAnOpPlan column value', async () => {
      const id = 1;
      const mockResult = {
        hasAnOpPlan: true,
        canHasAnOpPlan: true,
        departments: [],
      };

      divisionRepository.getHasAnOpPlanColumn.mockResolvedValue(mockResult);

      const result = await divisionService.getHasAnOpPlanColumnValue(id);

      expect(divisionRepository.getHasAnOpPlanColumn).toHaveBeenCalledWith(id);
      expect(result).toEqual(mockResult);
    });

    it('should return default values when no result found', async () => {
      const id = 1;

      divisionRepository.getHasAnOpPlanColumn.mockResolvedValue(null);

      const result = await divisionService.getHasAnOpPlanColumnValue(id);

      expect(result).toEqual({
        hasAnOpPlan: false,
        canHasAnOpPlan: true,
        departments: [],
      });
    });
  });
});
