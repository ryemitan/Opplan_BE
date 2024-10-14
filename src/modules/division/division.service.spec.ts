// import { Test, TestingModule } from '@nestjs/testing';
// import { UserService } from '../user/user.service';
// import { Sequelize } from 'sequelize-typescript';
// import {
//   BadRequestException,
//   HttpException,
//   NotFoundException,
// } from '@nestjs/common';
// import { Op } from 'sequelize';
// import { DivisionService } from './division.service';
// import { DIVISION_RELATIONS } from './constants/constants';
// import { DIVISION_ERROR_VOCABULARY } from '../../common/error-vocabularies/division.error.vocabulary';
// import { IManipulateDivisionRequest } from './interfaces/division.interface';
// import { GetAllDivisionsDto } from './dto/division.dto';
// import { DivisionPersonalAssistantRepository } from './repositories/division-personal-assistant.repository';
// import { DivisionRepository } from './division.repository';
// import { ClusterService } from '../cluster/cluster.service';
// import { DivisionOfficeManagerRepository } from './repositories/division-office-manager.repository';
//
// const mockSequelize = () => ({
//   transaction: jest.fn().mockReturnValue({
//     commit: jest.fn(),
//     rollback: jest.fn(),
//   }),
// });
//
// const mockUserService = () => ({
//   findById: jest.fn(),
//   checkIfAllUsersExistInDb: jest.fn(),
// });
//
// const mockClusterService = () => ({
//   findById: jest.fn(),
// });
//
// const mockDivisionRepository = () => ({
//   create: jest.fn(),
//   findAndCountAll: jest.fn(),
//   findOne: jest.fn(),
//   delete: jest.fn(),
//   update: jest.fn(),
// });
//
// const mockDivisionPersonalAssistantRepository = () => ({
//   bulkCreate: jest.fn(),
//   delete: jest.fn(),
// });
//
// const mockDivisionOfficeManagerRepository = () => ({
//   bulkCreate: jest.fn(),
//   delete: jest.fn(),
// });
//
// describe('DivisionService', () => {
//   let service: DivisionService;
//   let sequelize;
//   let userService;
//   let clusterService;
//   let divisionRepository;
//   let divisionPersonalAssistantRepository;
//
//   beforeEach(async () => {
//     const module: TestingModule = await Test.createTestingModule({
//       providers: [
//         DivisionService,
//         { provide: Sequelize, useFactory: mockSequelize },
//         { provide: UserService, useFactory: mockUserService },
//         { provide: ClusterService, useFactory: mockClusterService },
//         { provide: DivisionRepository, useFactory: mockDivisionRepository },
//         {
//           provide: DivisionPersonalAssistantRepository,
//           useFactory: mockDivisionPersonalAssistantRepository,
//         },
//         {
//           provide: DivisionOfficeManagerRepository,
//           useFactory: mockDivisionOfficeManagerRepository,
//         },
//       ],
//     }).compile();
//
//     service = module.get<DivisionService>(DivisionService);
//     sequelize = module.get<Sequelize>(Sequelize);
//     userService = module.get<UserService>(UserService);
//     clusterService = module.get<ClusterService>(ClusterService);
//     divisionRepository = module.get<DivisionRepository>(DivisionRepository);
//     divisionPersonalAssistantRepository =
//       module.get<DivisionPersonalAssistantRepository>(
//         DivisionPersonalAssistantRepository,
//       );
//   });
//
//   describe('create', () => {
//     it('should create a division and commit transaction', async () => {
//       const createDivisionReq: IManipulateDivisionRequest = {
//         clusterId: 1,
//         managingDirectorId: 1,
//         hasAnOpPlan: true,
//         personalAssistant: [2],
//         shortName: 'Short Name',
//         fullName: 'Full Name',
//       };
//
//       userService.findById.mockResolvedValue({});
//       clusterService.findById.mockResolvedValue({});
//       divisionRepository.create.mockResolvedValue({ id: 1 });
//       userService.checkIfAllUsersExistInDb.mockResolvedValue({});
//
//       await service.create(createDivisionReq);
//
//       expect(userService.findById).toHaveBeenCalledWith(
//         1,
//         true,
//         expect.any(Object),
//       );
//       expect(clusterService.findById).toHaveBeenCalledWith(
//         1,
//         true,
//         expect.any(Object),
//       );
//       expect(divisionRepository.create).toHaveBeenCalledWith(
//         {
//           clusterId: 1,
//           shortName: 'Short Name',
//           fullName: 'Full Name',
//           hasAnOpPlan: true,
//           managingDirectorId: 1,
//         },
//         expect.any(Object), // Transaction object
//       );
//       expect(userService.checkIfAllUsersExistInDb).toHaveBeenCalledWith([2]);
//       expect(
//         divisionPersonalAssistantRepository.bulkCreate,
//       ).toHaveBeenCalledWith(
//         [{ divisionId: 1, userId: 2 }],
//         expect.any(Object), // Transaction object
//       );
//       expect(sequelize.transaction().commit).toHaveBeenCalled();
//     });
//
//     it('should rollback transaction on error and throw HttpException', async () => {
//       const createDivisionReq: IManipulateDivisionRequest = {
//         clusterId: 1,
//         managingDirectorId: 1,
//         hasAnOpPlan: true,
//         personalAssistant: [2],
//         shortName: 'Short Name',
//         fullName: 'Full Name',
//       };
//
//       userService.findById.mockRejectedValue(new Error('User not found'));
//
//       await expect(service.create(createDivisionReq)).rejects.toThrow(
//         HttpException,
//       );
//       expect(sequelize.transaction().rollback).toHaveBeenCalled();
//     });
//   });
//
//   describe('findAll', () => {
//     it('should return all divisions with pagination and search', async () => {
//       const paginationDto: GetAllDivisionsDto = {
//         search: 'test',
//         page: 1,
//         limit: 10,
//       };
//
//       const result = { rows: [], count: 0 };
//       divisionRepository.findAndCountAll.mockResolvedValue(result);
//
//       expect(await service.findAll(paginationDto)).toEqual(result);
//       expect(divisionRepository.findAndCountAll).toHaveBeenCalledWith({
//         page: 1,
//         limit: 10,
//         where: {
//           [Op.or]: [
//             { shortName: { [Op.iLike]: '%test%' } },
//             { fullName: { [Op.iLike]: '%test%' } },
//           ],
//         },
//         include: DIVISION_RELATIONS,
//       });
//     });
//   });
//
//   describe('findById', () => {
//     it('should return a division by id', async () => {
//       const division = { id: 1 };
//       divisionRepository.findOne.mockResolvedValue(division);
//
//       expect(await service.findById(1)).toEqual(division);
//       expect(divisionRepository.findOne).toHaveBeenCalledWith(
//         1,
//         undefined,
//         DIVISION_RELATIONS,
//       );
//     });
//
//     it('should throw NotFoundException if division not found and throwError is true', async () => {
//       divisionRepository.findOne.mockResolvedValue(null);
//
//       await expect(service.findById(1, true)).rejects.toThrow(
//         new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND),
//       );
//     });
//   });
//
//   describe('deleteById', () => {
//     it('should throw NotFoundException if division not found', async () => {
//       divisionRepository.findOne.mockResolvedValue(null);
//
//       await expect(service.deleteById(1)).rejects.toThrow(
//         new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND),
//       );
//     });
//
//     it('should throw BadRequestException if division has departments', async () => {
//       const divisionWithDepartments = { id: 1, departments: [{}] };
//       divisionRepository.findOne.mockResolvedValue(divisionWithDepartments);
//
//       await expect(service.deleteById(1)).rejects.toThrow(
//         new BadRequestException(
//           DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
//         ),
//       );
//     });
//   });
//
//   describe('updateById', () => {
//     it('should update a division and commit transaction', async () => {
//       const changeDivisionReq: IManipulateDivisionRequest = {
//         personalAssistant: [2],
//         shortName: 'Short Name',
//         fullName: 'Full Name',
//       };
//
//       divisionRepository.update.mockResolvedValue([1]);
//       userService.checkIfAllUsersExistInDb.mockResolvedValue({});
//       divisionRepository.findOne.mockResolvedValue({ id: 1 });
//
//       await service.updateById(1, changeDivisionReq);
//
//       expect(divisionRepository.update).toHaveBeenCalledWith(
//         { shortName: 'Short Name', fullName: 'Full Name' },
//         { where: { id: 1 }, transaction: expect.any(Object) },
//       );
//       expect(userService.checkIfAllUsersExistInDb).toHaveBeenCalledWith([2]);
//       expect(
//         divisionPersonalAssistantRepository.bulkCreate,
//       ).toHaveBeenCalledWith(
//         [{ divisionId: 1, userId: 2 }],
//         expect.any(Object), // Transaction object
//       );
//       expect(sequelize.transaction().commit).toHaveBeenCalled();
//     });
//   });
// });
