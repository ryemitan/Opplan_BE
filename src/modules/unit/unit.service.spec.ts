import { Test, TestingModule } from '@nestjs/testing';
import { HttpException, NotFoundException } from '@nestjs/common';
import { UnitService } from './unit.service';
import { UnitRepository } from './repositories/unit.repository';
import { UserService } from '../user/user.service';
import { DivisionService } from '../division/division.service';
import { DepartmentService } from '../department/department.service';
import { ManagementUnitService } from '../management-unit/management-unit.service';
import { Sequelize } from 'sequelize-typescript';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';
import { Association } from './enums/association.enum';
import { UnitEntity } from './entities/unit.entity';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';

describe('UnitService', () => {
  let service: UnitService;
  let unitRepository: UnitRepository;
  let userService: UserService;
  let divisionService: DivisionService;
  let departmentService: DepartmentService;
  let managementUnitService: ManagementUnitService;
  let sequelize: Sequelize;
  let auditLogService: AuditLogService;
  let auditActorContext: AuditActorContextService;

  const mockTransaction = {
    commit: jest.fn(),
    rollback: jest.fn(),
  };

  const mockUnitRepository = {
    create: jest.fn(),
    findMany: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    findAllByRelatedEntity: jest.fn(),
  };

  const mockUserService = {
    findById: jest.fn(),
    findAllByIds: jest.fn().mockResolvedValue([]),
  };

  const mockDivisionService = {
    findById: jest.fn(),
  };

  const mockDepartmentService = {
    findById: jest.fn(),
  };

  const mockManagementUnitService = {
    checkIfShortNameAlreadyUsed: jest.fn(),
    saveShortName: jest.fn(),
    deleteByShortName: jest.fn(),
  };

  const mockSequelize = {
    transaction: jest.fn().mockResolvedValue(mockTransaction),
  };

  const mockDbUnit = {
    id: 1,
    fullName: 'Test Unit',
    shortName: 'TU',
    headOfUnitId: 1,
    divisionId: 1,
    departmentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    get: jest.fn().mockReturnThis(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UnitService,
        {
          provide: UnitRepository,
          useValue: mockUnitRepository,
        },
        {
          provide: UserService,
          useValue: mockUserService,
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
          provide: ManagementUnitService,
          useValue: mockManagementUnitService,
        },
        {
          provide: Sequelize,
          useValue: mockSequelize,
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

    service = module.get<UnitService>(UnitService);
    unitRepository = module.get<UnitRepository>(UnitRepository);
    userService = module.get<UserService>(UserService);
    divisionService = module.get<DivisionService>(DivisionService);
    departmentService = module.get<DepartmentService>(DepartmentService);
    managementUnitService = module.get<ManagementUnitService>(
      ManagementUnitService,
    );
    sequelize = module.get<Sequelize>(Sequelize);
    auditLogService = module.get<AuditLogService>(AuditLogService);
    auditActorContext = module.get<AuditActorContextService>(
      AuditActorContextService,
    );

    // Reset all mocks before each test
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const createUnitDto: CreateUnitDto = {
      fullName: 'Test Unit',
      shortName: 'TU',
      headOfUnitId: 1,
      association: Association.Division,
      associationId: 1,
    };

    it('should create a unit successfully for division association', async () => {
      mockUserService.findById.mockResolvedValue({ id: 1 });
      mockDivisionService.findById.mockResolvedValue({ id: 1 });
      mockManagementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        true,
      );
      mockUnitRepository.create.mockResolvedValue(mockDbUnit);
      mockManagementUnitService.saveShortName.mockResolvedValue(undefined);

      await service.create(createUnitDto);

      expect(mockUserService.findById).toHaveBeenCalledWith(1, true);
      expect(mockDivisionService.findById).toHaveBeenCalledWith(1, true);
      expect(
        mockManagementUnitService.checkIfShortNameAlreadyUsed,
      ).toHaveBeenCalledWith('TU');
      expect(mockUnitRepository.create).toHaveBeenCalledWith({
        fullName: 'Test Unit',
        shortName: 'TU',
        headOfUnitId: 1,
        divisionId: 1,
        departmentId: null,
      });
      expect(mockManagementUnitService.saveShortName).toHaveBeenCalledWith(
        'TU',
        mockTransaction,
      );
      expect(mockTransaction.commit).toHaveBeenCalled();
    });

    it('should create a unit successfully for department association', async () => {
      const departmentDto = {
        ...createUnitDto,
        association: Association.Department,
      };

      mockUserService.findById.mockResolvedValue({ id: 1 });
      mockDepartmentService.findById.mockResolvedValue({ id: 1 });
      mockManagementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        true,
      );
      mockUnitRepository.create.mockResolvedValue(mockDbUnit);

      await service.create(departmentDto);

      expect(mockDepartmentService.findById).toHaveBeenCalledWith(1, true);
      expect(mockUnitRepository.create).toHaveBeenCalledWith({
        fullName: 'Test Unit',
        shortName: 'TU',
        headOfUnitId: 1,
        divisionId: null,
        departmentId: 1,
      });
    });

    it('should create a unit without headOfUnitId', async () => {
      const dtoWithoutHead = {
        ...createUnitDto,
        headOfUnitId: undefined,
      };

      mockDivisionService.findById.mockResolvedValue({ id: 1 });
      mockManagementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        true,
      );
      mockUnitRepository.create.mockResolvedValue(mockDbUnit);

      await service.create(dtoWithoutHead);

      expect(mockUserService.findById).not.toHaveBeenCalled();
      expect(mockUnitRepository.create).toHaveBeenCalledWith({
        fullName: 'Test Unit',
        shortName: 'TU',
        headOfUnitId: undefined,
        divisionId: 1,
        departmentId: null,
      });
    });

    it('should rollback transaction and throw error if creation fails', async () => {
      mockUserService.findById.mockResolvedValue({ id: 1 });
      mockDivisionService.findById.mockResolvedValue({ id: 1 });
      mockManagementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        true,
      );
      mockUnitRepository.create.mockRejectedValue(new Error('Database error'));

      await expect(service.create(createUnitDto)).rejects.toThrow(
        HttpException,
      );
      expect(mockTransaction.rollback).toHaveBeenCalled();
      expect(mockTransaction.commit).not.toHaveBeenCalled();
    });
  });

  describe('findMany', () => {
    it('should return paginated units', async () => {
      const query = {
        search: 'test',
        limit: 10,
        page: 1,
        departments: [1],
        divisions: [2],
      };

      const mockResponse = {
        rows: [mockDbUnit],
        count: 1,
      };

      mockUnitRepository.findMany.mockResolvedValue(mockResponse);
      jest.spyOn(UnitEntity, 'fromDbUnit').mockReturnValue({} as UnitEntity);

      const result = await service.findMany(query);

      expect(mockUnitRepository.findMany).toHaveBeenCalledWith({
        pagination: { limit: 10, page: 1 },
        search: 'test',
        departments: [1],
        divisions: [2],
      });
      expect(result.count).toBe(1);
      expect(result.rows).toHaveLength(1);
    });
  });

  describe('findManyByEntityType', () => {
    it('should return units by entity type', async () => {
      const query = {
        page: 1,
        limit: 10,
        search: 'test',
        entityType: 'division' as any,
      };
      const entityId = 1;

      const mockResponse = {
        rows: [mockDbUnit],
        count: 1,
      };

      mockUnitRepository.findAllByRelatedEntity.mockResolvedValue(mockResponse);
      jest.spyOn(UnitEntity, 'fromDbUnit').mockReturnValue({} as UnitEntity);

      const result = await service.findManyByEntityType(query, entityId);

      expect(mockUnitRepository.findAllByRelatedEntity).toHaveBeenCalledWith({
        entityId: 1,
        entityType: 'division',
        limit: 10,
        page: 1,
        search: 'test',
      });
      expect(result.count).toBe(1);
      expect(result.rows).toHaveLength(1);
    });
  });

  describe('findOne', () => {
    it('should return a unit entity when found', async () => {
      mockUnitRepository.findOne.mockResolvedValue(mockDbUnit);
      jest.spyOn(UnitEntity, 'fromDbUnit').mockReturnValue({} as UnitEntity);

      const result = await service.findOne(1);

      expect(mockUnitRepository.findOne).toHaveBeenCalledWith(1);
      expect(UnitEntity.fromDbUnit).toHaveBeenCalledWith(mockDbUnit);
      expect(result).toBeDefined();
    });

    it('should throw NotFoundException when unit not found', async () => {
      mockUnitRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne(1)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findById', () => {
    it('should return unit when found', async () => {
      mockUnitRepository.findOne.mockResolvedValue(mockDbUnit);

      const result = await service.findById(1);

      expect(result).toBe(mockDbUnit);
    });

    it('should return null when not found and throwError is false', async () => {
      mockUnitRepository.findOne.mockResolvedValue(null);

      const result = await service.findById(1, false);

      expect(result).toBeNull();
    });

    it('should throw NotFoundException when not found and throwError is true', async () => {
      mockUnitRepository.findOne.mockResolvedValue(null);

      await expect(service.findById(1, true)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    const updateUnitDto: UpdateUnitDto = {
      fullName: 'Updated Unit',
      shortName: 'UU',
      headOfUnitId: 2,
      association: Association.Department,
      associationId: 2,
    };

    it('should update a unit successfully', async () => {
      const existingUnit = { ...mockDbUnit, shortName: 'OLD' };
      mockUnitRepository.findOne.mockResolvedValue(existingUnit);
      mockUserService.findById.mockResolvedValue({ id: 2 });
      mockDepartmentService.findById.mockResolvedValue({ id: 2 });
      mockManagementUnitService.checkIfShortNameAlreadyUsed.mockResolvedValue(
        true,
      );
      mockUnitRepository.update.mockResolvedValue(undefined);

      await service.update(1, updateUnitDto);

      expect(mockUnitRepository.findOne).toHaveBeenCalledWith(1);
      expect(mockUserService.findById).toHaveBeenCalledWith(2, true);
      expect(mockDepartmentService.findById).toHaveBeenCalledWith(2, true);
      expect(mockManagementUnitService.saveShortName).toHaveBeenCalledWith(
        'UU',
        mockTransaction,
      );
      expect(mockManagementUnitService.deleteByShortName).toHaveBeenCalledWith(
        'OLD',
        mockTransaction,
      );
      expect(mockUnitRepository.update).toHaveBeenCalledWith(
        1,
        {
          fullName: 'Updated Unit',
          shortName: 'UU',
          headOfUnitId: 2,
          divisionId: null,
          departmentId: 2,
        },
        mockTransaction,
      );
      expect(mockTransaction.commit).toHaveBeenCalled();
    });

    it('should update without changing shortName when same', async () => {
      const updateDtoSameShortName: UpdateUnitDto = {
        fullName: 'Updated Unit',
        shortName: 'TU', // Same as existing
        headOfUnitId: 2,
        association: Association.Department,
        associationId: 2,
      };

      mockUnitRepository.findOne.mockResolvedValue(mockDbUnit);
      mockUserService.findById.mockResolvedValue({ id: 2 });
      mockDepartmentService.findById.mockResolvedValue({ id: 2 });
      mockUnitRepository.update.mockResolvedValue(undefined);

      await service.update(1, updateDtoSameShortName);

      expect(
        mockManagementUnitService.checkIfShortNameAlreadyUsed,
      ).not.toHaveBeenCalled();
      expect(mockManagementUnitService.saveShortName).not.toHaveBeenCalled();
      expect(
        mockManagementUnitService.deleteByShortName,
      ).not.toHaveBeenCalled();
    });

    it('should rollback transaction and throw error if update fails', async () => {
      mockUnitRepository.findOne.mockResolvedValue(mockDbUnit);
      mockUserService.findById.mockResolvedValue({ id: 2 });
      mockDepartmentService.findById.mockResolvedValue({ id: 2 });
      mockUnitRepository.update.mockRejectedValue(new Error('Database error'));

      await expect(service.update(1, updateUnitDto)).rejects.toThrow(
        HttpException,
      );
      expect(mockTransaction.rollback).toHaveBeenCalled();
      expect(mockTransaction.commit).not.toHaveBeenCalled();
    });

    it('logs Association and Division/Department rows when switching association type', async () => {
      const logUpdate = auditLogService.logUpdate as jest.Mock;
      (auditLogService.diffChanges as jest.Mock).mockReturnValue([]);
      (auditActorContext.forUser as jest.Mock).mockResolvedValue({
        actor: { id: 7, fullName: 'Tester' },
        actorRoles: [],
      });

      const existingUnit = {
        id: 1,
        shortName: 'UU',
        fullName: 'Updated Unit',
        division: { id: 1, shortName: 'oldDiv' },
        department: null,
        headOfUnit: null,
      };
      mockUnitRepository.findOne.mockResolvedValue(existingUnit);
      mockUserService.findById.mockResolvedValue({ id: 2 });
      mockDepartmentService.findById.mockResolvedValue({
        id: 2,
        shortName: 'newDept',
      });
      mockDivisionService.findById.mockResolvedValue({
        id: 1,
        shortName: 'oldDiv',
      });
      mockUnitRepository.update.mockResolvedValue(undefined);

      await service.update(1, {
        fullName: 'Updated Unit',
        shortName: 'UU',
        association: Association.Department,
        associationId: 2,
      } as UpdateUnitDto);

      expect(logUpdate).toHaveBeenCalledTimes(1);
      const { changes } = logUpdate.mock.calls[0][0];
      expect(changes).toEqual(
        expect.arrayContaining([
          {
            field: 'Association',
            oldValue: 'Division',
            newValue: 'Department',
          },
          { field: 'Department', oldValue: 'oldDiv', newValue: 'newDept' },
        ]),
      );
    });
  });

  describe('delete', () => {
    it('should delete a unit successfully', async () => {
      jest
        .spyOn(service, 'findOne')
        .mockResolvedValue({ shortName: 'TU' } as UnitEntity);
      mockUnitRepository.delete.mockResolvedValue(undefined);
      mockManagementUnitService.deleteByShortName.mockResolvedValue(undefined);

      const result = await service.delete(1);

      expect(service.findOne).toHaveBeenCalledWith(1);
      expect(mockUnitRepository.delete).toHaveBeenCalledWith(
        1,
        mockTransaction,
      );
      expect(mockManagementUnitService.deleteByShortName).toHaveBeenCalledWith(
        'TU',
        mockTransaction,
      );
      expect(mockTransaction.commit).toHaveBeenCalled();
      expect(result).toBeUndefined();
    });

    it('should rollback transaction and throw error if deletion fails', async () => {
      jest
        .spyOn(service, 'findOne')
        .mockResolvedValue({ shortName: 'TU' } as UnitEntity);
      mockUnitRepository.delete.mockRejectedValue(new Error('Database error'));

      await expect(service.delete(1)).rejects.toThrow(HttpException);
      expect(mockTransaction.rollback).toHaveBeenCalled();
      expect(mockTransaction.commit).not.toHaveBeenCalled();
    });
  });
});
