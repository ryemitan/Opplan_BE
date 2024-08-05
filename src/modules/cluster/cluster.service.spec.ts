import { Test, TestingModule } from '@nestjs/testing';
import { ClusterService } from './cluster.service';
import { ClusterRepository } from './repositories/cluster.repository';
import { UserService } from '../user/user.service';
import { Sequelize } from 'sequelize-typescript';
import { faker } from '@faker-js/faker';
import { GetAllClustersDto } from './dto/cluster.dto';
import { Op } from 'sequelize';
import { CLUSTER_RELATIONS } from './constants/constants';
import {
  BadRequestException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { CLUSTER_ERROR_VOCABULARY } from '../../common/error-vocabularies/cluster.error.vocabulary';

const mockClusterRepository = () => ({
  create: jest.fn(),
  findAndCountAll: jest.fn(),
  findOne: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
});

const mockUserService = () => ({
  findById: jest.fn(),
  checkIfAllUsersExistInDb: jest.fn(),
});

const mockClusterDelegatedAuthorityRepository = () => ({
  bulkCreate: jest.fn(),
  delete: jest.fn(),
});

const mockClusterSpecialAssistantRepository = () => ({
  bulkCreate: jest.fn(),
  delete: jest.fn(),
});

const mockClusterOfficeManagerRepository = () => ({
  bulkCreate: jest.fn(),
  delete: jest.fn(),
});

const mockClusterPersonalAssistantRepository = () => ({
  bulkCreate: jest.fn(),
  delete: jest.fn(),
});

const mockSequelize = () => ({
  transaction: jest.fn().mockReturnValue({
    commit: jest.fn(),
    rollback: jest.fn(),
  }),
});

describe('ClusterService', () => {
  // let clusterService: ClusterService;
  // let userService;
  // let sequelize;
  // let clusterRepository;
  // let clusterDelegatedAuthorityRepository;
  // let clusterPersonalAssistantRepository;
  // let clusterSpecialAssistantRepository;
  //
  // beforeEach(async () => {
  //   const module: TestingModule = await Test.createTestingModule({
  //     providers: [
  //       ClusterService,
  //       {
  //         provide: ClusterRepository,
  //         useFactory: mockClusterRepository,
  //       },
  //       { provide: UserService, useFactory: mockUserService },
  //       {
  //         provide: ClusterDelegatedAuthorityRepository,
  //         useFactory: mockClusterDelegatedAuthorityRepository,
  //       },
  //       {
  //         provide: ClusterPersonalAssistantRepository,
  //         useFactory: mockClusterPersonalAssistantRepository,
  //       },
  //       {
  //         provide: ClusterSpecialAssistantRepository,
  //         useFactory: mockClusterSpecialAssistantRepository,
  //       },
  //       { provide: Sequelize, useFactory: mockSequelize },
  //     ],
  //   }).compile();
  //
  //   clusterService = module.get<ClusterService>(ClusterService);
  //   userService = module.get<UserService>(UserService);
  //   clusterRepository = module.get<ClusterRepository>(ClusterRepository);
  //   clusterDelegatedAuthorityRepository =
  //     module.get<ClusterDelegatedAuthorityRepository>(
  //       ClusterDelegatedAuthorityRepository,
  //     );
  //   clusterPersonalAssistantRepository =
  //     module.get<ClusterPersonalAssistantRepository>(
  //       ClusterPersonalAssistantRepository,
  //     );
  //   clusterSpecialAssistantRepository =
  //     module.get<ClusterSpecialAssistantRepository>(
  //       ClusterSpecialAssistantRepository,
  //     );
  //   sequelize = module.get<Sequelize>(Sequelize);
  // });
  //
  // it('should be defined', () => {
  //   expect(clusterService).toBeDefined();
  // });
  //
  // describe('create()', () => {
  //   it('should create cluster and commit transaction', async () => {
  //     const clusterBase = {
  //       shortName: faker.lorem.word(),
  //       fullName: faker.lorem.word(),
  //       executive: faker.number.int(),
  //       personalAssistant: [faker.number.int()],
  //       specialAssistant: [faker.number.int()],
  //       delegatedAuthority: [faker.number.int()],
  //     };
  //
  //     userService.findById.mockResolvedValue({});
  //     userService.checkIfAllUsersExistInDb.mockResolvedValue({});
  //     clusterRepository.create.mockResolvedValue({ id: 1 });
  //
  //     const result = await clusterService.create(clusterBase);
  //
  //     expect(userService.findById).toHaveBeenCalledWith(
  //       clusterBase.executive,
  //       true,
  //     );
  //
  //     expect(clusterRepository.create).toHaveBeenCalledWith(
  //       {
  //         executiveId: clusterBase.executive,
  //         shortName: clusterBase.shortName,
  //         fullName: clusterBase.fullName,
  //       },
  //       expect.any(Object),
  //     );
  //
  //     expect(
  //       clusterDelegatedAuthorityRepository.bulkCreate,
  //     ).toHaveBeenCalledWith(
  //       [{ clusterId: 1, userId: clusterBase.delegatedAuthority[0] }],
  //       expect.any(Object),
  //     );
  //
  //     expect(userService.checkIfAllUsersExistInDb).toHaveBeenCalledTimes(3);
  //
  //     expect(
  //       clusterPersonalAssistantRepository.bulkCreate,
  //     ).toHaveBeenCalledWith(
  //       [{ clusterId: 1, userId: clusterBase.personalAssistant[0] }],
  //       expect.any(Object),
  //     );
  //
  //     expect(clusterSpecialAssistantRepository.bulkCreate).toHaveBeenCalledWith(
  //       [{ clusterId: 1, userId: clusterBase.specialAssistant[0] }],
  //       expect.any(Object),
  //     );
  //
  //     expect(sequelize.transaction().commit).toHaveBeenCalled();
  //     expect(result).toBe(undefined);
  //   });
  // });
  //
  // describe('findAll', () => {
  //   it('should return all clusters with pagination and search', async () => {
  //     const paginationDto: GetAllClustersDto = {
  //       search: 'test',
  //       page: 1,
  //       limit: 10,
  //     };
  //
  //     const result = { rows: [], count: 0 };
  //     clusterRepository.findAndCountAll.mockResolvedValue(result);
  //
  //     expect(await clusterService.findAll(paginationDto)).toEqual(result);
  //     expect(clusterRepository.findAndCountAll).toHaveBeenCalledWith({
  //       page: 1,
  //       limit: 10,
  //       where: {
  //         [Op.or]: [
  //           { shortName: { [Op.iLike]: '%test%' } },
  //           { fullName: { [Op.iLike]: '%test%' } },
  //         ],
  //       },
  //       include: CLUSTER_RELATIONS,
  //     });
  //   });
  // });
  //
  // describe('findById', () => {
  //   it('should return an cluster by id', async () => {
  //     const cluster = { id: 1 };
  //     clusterRepository.findOne.mockResolvedValue(cluster);
  //
  //     expect(await clusterService.findById(1)).toEqual(cluster);
  //     expect(clusterRepository.findOne).toHaveBeenCalledWith(
  //       1,
  //       undefined,
  //       CLUSTER_RELATIONS,
  //     );
  //   });
  //
  //   it('should throw NotFoundException if cluster not found and throwError is true', async () => {
  //     clusterRepository.findOne.mockResolvedValue(null);
  //
  //     await expect(clusterService.findById(1, true)).rejects.toThrow(
  //       new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND),
  //     );
  //   });
  // });
  //
  // describe('deleteById', () => {
  //   it('should delete an cluster by id', async () => {
  //     const clusterWithRelations = { id: 1, departments: [], divisions: [] };
  //     clusterRepository.findOne.mockResolvedValue(clusterWithRelations);
  //     clusterRepository.delete.mockResolvedValue(1);
  //
  //     expect(await clusterService.deleteById(1)).toEqual(1);
  //     expect(clusterRepository.findOne).toHaveBeenCalledWith(
  //       1,
  //       null,
  //       expect.any(Array),
  //     );
  //     expect(clusterRepository.delete).toHaveBeenCalledWith({
  //       where: { id: 1 },
  //     });
  //   });
  //
  //   it('should throw NotFoundException if cluster not found', async () => {
  //     clusterRepository.findOne.mockResolvedValue(null);
  //
  //     await expect(clusterService.deleteById(1)).rejects.toThrow(
  //       new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND),
  //     );
  //   });
  //
  //   it('should throw BadRequestException if cluster has relations', async () => {
  //     const clusterWithRelations = { id: 1, departments: [{}], divisions: [] };
  //     clusterRepository.findOne.mockResolvedValue(clusterWithRelations);
  //
  //     await expect(clusterService.deleteById(1)).rejects.toThrow(
  //       new BadRequestException(
  //         CLUSTER_ERROR_VOCABULARY.CLUSTER_CAN_NOT_BE_DELETED,
  //       ),
  //     );
  //   });
  // });
  //
  // describe('updateById', () => {
  //   it('should update an cluster and commit transaction', async () => {
  //     const changeClusterReq: IManipulateClusterRequest = {
  //       executive: faker.number.int(),
  //       delegatedAuthority: [faker.number.int()],
  //       personalAssistant: [faker.number.int()],
  //       specialAssistant: [faker.number.int()],
  //       shortName: faker.lorem.word(),
  //       fullName: faker.lorem.word(),
  //     };
  //
  //     clusterService.findById = jest.fn().mockResolvedValue({});
  //     userService.findById.mockResolvedValue({});
  //     userService.checkIfAllUsersExistInDb.mockResolvedValue({});
  //     clusterRepository.update.mockResolvedValue([1]);
  //
  //     await clusterService.updateById(1, changeClusterReq);
  //
  //     expect(clusterService.findById).toHaveBeenCalledWith(1, true);
  //     expect(userService.findById).toHaveBeenCalledWith(
  //       changeClusterReq.executive,
  //       true,
  //       expect.any(Object),
  //     );
  //     expect(clusterRepository.update).toHaveBeenCalledWith(
  //       {
  //         executive: changeClusterReq.executive,
  //         shortName: changeClusterReq.shortName,
  //         fullName: changeClusterReq.fullName,
  //       },
  //       { where: { id: 1 }, transaction: expect.any(Object) },
  //     );
  //     expect(userService.checkIfAllUsersExistInDb).toHaveBeenCalledTimes(3);
  //     expect(
  //       clusterDelegatedAuthorityRepository.bulkCreate,
  //     ).toHaveBeenCalledWith(
  //       [{ clusterId: 1, userId: changeClusterReq.delegatedAuthority[0] }],
  //       expect.any(Object),
  //     );
  //     expect(
  //       clusterPersonalAssistantRepository.bulkCreate,
  //     ).toHaveBeenCalledWith(
  //       [{ clusterId: 1, userId: changeClusterReq.personalAssistant[0] }],
  //       expect.any(Object),
  //     );
  //
  //     expect(clusterSpecialAssistantRepository.bulkCreate).toHaveBeenCalledWith(
  //       [{ clusterId: 1, userId: changeClusterReq.specialAssistant[0] }],
  //       expect.any(Object),
  //     );
  //     expect(sequelize.transaction().commit).toHaveBeenCalled();
  //   });
  //
  //   it('should rollback transaction on error and throw HttpException', async () => {
  //     const changeClusterReq: IManipulateClusterRequest = {
  //       executive: faker.number.int(),
  //       delegatedAuthority: [faker.number.int()],
  //       personalAssistant: [faker.number.int()],
  //       specialAssistant: [faker.number.int()],
  //       shortName: faker.lorem.word(),
  //       fullName: faker.lorem.word(),
  //     };
  //
  //     clusterService.findById = jest.fn().mockResolvedValue({});
  //     userService.findById.mockRejectedValue(new Error('User not found'));
  //
  //     await expect(
  //       clusterService.updateById(1, changeClusterReq),
  //     ).rejects.toThrow(HttpException);
  //     expect(sequelize.transaction().rollback).toHaveBeenCalledWith();
  //   });
  // });
});
