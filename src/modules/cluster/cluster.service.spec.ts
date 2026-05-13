import { Test, TestingModule } from '@nestjs/testing';
import { ClusterService } from './cluster.service';
import { ClusterRepository } from './repositories/cluster.repository';
import { UserService } from '../user/user.service';
import { Sequelize } from 'sequelize-typescript';
import { GetAllClustersDto } from './dto/cluster.dto';
import { CLUSTER_RELATIONS } from './constants/constants';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CLUSTER_ERROR_VOCABULARY } from '../../common/error-vocabularies/cluster.error.vocabulary';
import { ManagementUnitService } from '../management-unit/management-unit.service';
import { UserRoleService } from '../user-role/user-role.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';
import { UserRepository } from '../user/user.repository';

const mockClusterRepository = () => ({
  create: jest.fn(),
  findAndCountAllClusters: jest.fn(),
  findOne: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
  getClusterWithRelations: jest.fn(),
  findAllByShortNames: jest.fn(),
});

const mockUserService = () => ({
  addRolesAndAssignment: jest.fn(),
  changeRolesAssignment: jest.fn(),
});

const mockManagementUnitService = () => ({
  checkIfShortNameAlreadyUsed: jest.fn(),
  saveShortName: jest.fn(),
  deleteByShortName: jest.fn(),
});

const mockUserRoleService = () => ({
  checkIsAnyRolesAssignedToEntity: jest.fn(),
});

const mockSequelize = () => ({
  transaction: jest.fn().mockReturnValue({
    commit: jest.fn(),
    rollback: jest.fn(),
  }),
});

const mockAuditLogService = () => ({
  logCreate: jest.fn(),
  logUpdate: jest.fn(),
  logDelete: jest.fn(),
  logAction: jest.fn(),
  diffChanges: jest.fn().mockReturnValue([]),
});

const mockUserRepository = () => ({
  getUsersByAssignment: jest.fn().mockResolvedValue([]),
});

describe('ClusterService', () => {
  let clusterService: ClusterService;
  let clusterRepository: any;
  let userService: any;
  let managementUnitService: any;
  let userRoleService: any;
  let sequelize: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClusterService,
        {
          provide: ClusterRepository,
          useFactory: mockClusterRepository,
        },
        {
          provide: UserService,
          useFactory: mockUserService,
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
          provide: Sequelize,
          useFactory: mockSequelize,
        },
        {
          provide: AuditLogService,
          useFactory: mockAuditLogService,
        },
        { provide: UserRepository, useFactory: mockUserRepository },
        {
          provide: AuditActorContextService,
          useValue: {
            forUser: jest.fn().mockResolvedValue(null),
          },
        },
      ],
    }).compile();

    clusterService = module.get<ClusterService>(ClusterService);
    clusterRepository = module.get<ClusterRepository>(ClusterRepository);
    userService = module.get<UserService>(UserService);
    managementUnitService = module.get<ManagementUnitService>(
      ManagementUnitService,
    );
    userRoleService = module.get<UserRoleService>(UserRoleService);
    sequelize = module.get<Sequelize>(Sequelize);
  });

  it('should be defined', () => {
    expect(clusterService).toBeDefined();
  });

  describe('findAll()', () => {
    it('should return all clusters with pagination', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: '',
      } as GetAllClustersDto;

      const mockClusters = [
        {
          id: 1,
          shortName: 'TEST',
          fullName: 'Test Cluster',
          roleAssignments: [],
          get: jest.fn().mockReturnValue({
            id: 1,
            shortName: 'TEST',
            fullName: 'Test Cluster',
            roleAssignments: [],
          }),
        },
        {
          id: 2,
          shortName: 'DEV',
          fullName: 'Development Cluster',
          roleAssignments: [],
          get: jest.fn().mockReturnValue({
            id: 2,
            shortName: 'DEV',
            fullName: 'Development Cluster',
            roleAssignments: [],
          }),
        },
      ];

      const expectedResult = {
        rows: mockClusters,
        count: 2,
      };

      clusterRepository.findAndCountAllClusters.mockResolvedValue(
        expectedResult,
      );

      const result = await clusterService.findAll(paginationDto);

      expect(clusterRepository.findAndCountAllClusters).toHaveBeenCalledWith(
        paginationDto,
      );
      expect(result.count).toBe(2);
      expect(Array.isArray(result.rows)).toBe(true);
    });

    it('should return empty result when no clusters found', async () => {
      const paginationDto = {
        page: 1,
        limit: 10,
        search: 'nonexistent',
      } as GetAllClustersDto;

      const expectedResult = {
        rows: [],
        count: 0,
      };

      clusterRepository.findAndCountAllClusters.mockResolvedValue(
        expectedResult,
      );

      const result = await clusterService.findAll(paginationDto);

      expect(result.count).toBe(0);
      expect(result.rows).toEqual([]);
    });
  });

  describe('findById()', () => {
    it('should return a cluster by id', async () => {
      const mockCluster = {
        id: 1,
        shortName: 'TEST',
        fullName: 'Test Cluster',
        roleAssignments: [],
        get: jest.fn().mockReturnValue({
          id: 1,
          shortName: 'TEST',
          fullName: 'Test Cluster',
          roleAssignments: [],
        }),
      };

      clusterRepository.findOne.mockResolvedValue(mockCluster);

      const result = await clusterService.findById(1);

      expect(clusterRepository.findOne).toHaveBeenCalledWith(
        1,
        undefined,
        CLUSTER_RELATIONS,
      );
      expect(result).toBeDefined();
    });

    it('should throw NotFoundException when cluster not found and throwError is true', async () => {
      clusterRepository.findOne.mockResolvedValue(null);

      await expect(clusterService.findById(1, true)).rejects.toThrow(
        new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND),
      );

      expect(clusterRepository.findOne).toHaveBeenCalledWith(
        1,
        undefined,
        CLUSTER_RELATIONS,
      );
    });
  });

  describe('findByShortNamesArr()', () => {
    it('should return clusters by short names array', async () => {
      const shortNames = ['TEST', 'DEV'];
      const mockClusters = [
        { id: 1, shortName: 'TEST' },
        { id: 2, shortName: 'DEV' },
      ];

      clusterRepository.findAllByShortNames.mockResolvedValue(mockClusters);

      const result = await clusterService.findByShortNamesArr(shortNames);

      expect(clusterRepository.findAllByShortNames).toHaveBeenCalledWith(
        shortNames,
        undefined,
      );
      expect(result).toEqual(mockClusters);
    });

    it('should handle empty short names array', async () => {
      const shortNames: string[] = [];

      clusterRepository.findAllByShortNames.mockResolvedValue([]);

      const result = await clusterService.findByShortNamesArr(shortNames);

      expect(clusterRepository.findAllByShortNames).toHaveBeenCalledWith(
        shortNames,
        undefined,
      );
      expect(result).toEqual([]);
    });
  });

  describe('deleteById()', () => {
    it('should throw NotFoundException when cluster not found', async () => {
      clusterRepository.getClusterWithRelations.mockResolvedValue(null);

      await expect(clusterService.deleteById(1)).rejects.toThrow(
        new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND),
      );

      expect(clusterRepository.getClusterWithRelations).toHaveBeenCalledWith(1);
    });

    it('should throw BadRequestException when cluster has departments', async () => {
      const clusterWithRelations = {
        id: 1,
        shortName: 'TEST',
        departments: [{ id: 1 }], // Has departments
        divisions: [],
      };

      clusterRepository.getClusterWithRelations.mockResolvedValue(
        clusterWithRelations,
      );
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(clusterService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          CLUSTER_ERROR_VOCABULARY.CLUSTER_CAN_NOT_BE_DELETED,
        ),
      );
    });

    it('should throw BadRequestException when cluster has divisions', async () => {
      const clusterWithRelations = {
        id: 1,
        shortName: 'TEST',
        departments: [],
        divisions: [{ id: 1 }], // Has divisions
      };

      clusterRepository.getClusterWithRelations.mockResolvedValue(
        clusterWithRelations,
      );
      userRoleService.checkIsAnyRolesAssignedToEntity.mockResolvedValue(
        undefined,
      );

      await expect(clusterService.deleteById(1)).rejects.toThrow(
        new BadRequestException(
          CLUSTER_ERROR_VOCABULARY.CLUSTER_CAN_NOT_BE_DELETED,
        ),
      );
    });
  });
});
