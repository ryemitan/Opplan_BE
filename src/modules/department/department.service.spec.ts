// import { Test, TestingModule } from '@nestjs/testing';
// import { Sequelize } from 'sequelize-typescript';
// import { UserService } from '../user/user.service';
// import { HttpException, NotFoundException } from '@nestjs/common';
// import { DepartmentService } from './department.service';
// import { ClusterService } from '../cluster/cluster.service';
// import { DivisionService } from '../division/division.service';
// import { DepartmentRepository } from './department.repository';
// import { Division } from '../../common/database/models/division.model';
// import { DepartmentPersonalAssistantRepository } from './repositories/department-personal-assistant.repository';
// import { IManipulateDepartmentRequest } from './interfaces/department.interface';
// import { EDepartmentType } from '../../common/enums/department';
// import { GetAllDepartmentsDto } from './dto/department.dto';
// import { DEPARTMENT_RELATIONS } from './constants/constants';
// import { DEPARTMENT_ERROR_VOCABULARY } from '../../common/error-vocabularies/department.error.vocabulary';
// import { DepartmentOfficeManagerRepository } from './repositories/department-office-manager.repository';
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
// const mockDivisionService = () => ({
//   findById: jest.fn(),
// });
//
// const mockDepartmentRepository = () => ({
//   create: jest.fn(),
//   findAndCountAll: jest.fn(),
//   findOne: jest.fn(),
//   delete: jest.fn(),
//   update: jest.fn(),
// });
//
// const mockDepartmentPersonalAssistantRepository = () => ({
//   bulkCreate: jest.fn(),
//   delete: jest.fn(),
// });
//
// const mockDepartmentOfficeManagerRepository = () => ({
//   bulkCreate: jest.fn(),
//   delete: jest.fn(),
// });
//
// describe('DepartmentService', () => {
//   let departmentService: DepartmentService;
//   let sequelize;
//   let userService;
//   let clusterService;
//   let divisionService;
//   let departmentRepository;
//   let departmentPersonalAssistantRepository;
//
//   beforeEach(async () => {
//     const module: TestingModule = await Test.createTestingModule({
//       providers: [
//         DepartmentService,
//         { provide: Sequelize, useFactory: mockSequelize },
//         { provide: UserService, useFactory: mockUserService },
//         { provide: ClusterService, useFactory: mockClusterService },
//         { provide: DivisionService, useFactory: mockDivisionService },
//         { provide: DepartmentRepository, useFactory: mockDepartmentRepository },
//         {
//           provide: DepartmentPersonalAssistantRepository,
//           useFactory: mockDepartmentPersonalAssistantRepository,
//         },
//         {
//           provide: DepartmentOfficeManagerRepository,
//           useFactory: mockDepartmentOfficeManagerRepository,
//         },
//       ],
//     }).compile();
//
//     departmentService = module.get<DepartmentService>(DepartmentService);
//     sequelize = module.get<Sequelize>(Sequelize);
//     userService = module.get<UserService>(UserService);
//     clusterService = module.get<ClusterService>(ClusterService);
//     divisionService = module.get<Division>(DivisionService);
//     departmentRepository =
//       module.get<DepartmentRepository>(DepartmentRepository);
//     departmentPersonalAssistantRepository =
//       module.get<DepartmentPersonalAssistantRepository>(
//         DepartmentPersonalAssistantRepository,
//       );
//   });
//
//   describe('create', () => {
//     it('should create a department and commit transaction', async () => {
//       const createDepartmentReq: IManipulateDepartmentRequest = {
//         clusterId: 1,
//         hasAnOpPlan: true,
//         personalAssistant: [2],
//         shortName: 'Short Name',
//         fullName: 'Full Name',
//         divisionId: 1,
//         headOfDepartmentOrManagementUnitId: 1,
//         type: EDepartmentType.DEPARTMENT,
//       };
//
//       userService.findById.mockResolvedValue({});
//       clusterService.findById.mockResolvedValue({});
//       divisionService.findById.mockResolvedValue({});
//       departmentRepository.create.mockResolvedValue({ id: 1 });
//       userService.checkIfAllUsersExistInDb.mockResolvedValue({});
//
//       await departmentService.create(createDepartmentReq);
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
//       expect(divisionService.findById).toHaveBeenCalledWith(
//         1,
//         true,
//         expect.any(Object),
//       );
//       expect(departmentRepository.create).toHaveBeenCalledWith(
//         {
//           type: EDepartmentType.DEPARTMENT,
//           shortName: 'Short Name',
//           fullName: 'Full Name',
//           clusterId: 1,
//           divisionId: 1,
//           headOfDepartmentOrManagementUnitId: 1,
//           hasAnOpPlan: true,
//         },
//         expect.any(Object),
//       );
//       expect(userService.checkIfAllUsersExistInDb).toHaveBeenCalledWith([2]);
//       expect(
//         departmentPersonalAssistantRepository.bulkCreate,
//       ).toHaveBeenCalledWith(
//         [{ departmentId: 1, userId: 2 }],
//         expect.any(Object),
//       );
//       expect(sequelize.transaction().commit).toHaveBeenCalled();
//     });
//
//     it('should rollback transaction on error and throw HttpException', async () => {
//       const createDepartmentReq: IManipulateDepartmentRequest = {
//         clusterId: 1,
//         hasAnOpPlan: true,
//         personalAssistant: [2],
//         shortName: 'Short Name',
//         fullName: 'Full Name',
//         divisionId: 1,
//         headOfDepartmentOrManagementUnitId: 1,
//         type: EDepartmentType.DEPARTMENT,
//       };
//
//       userService.findById.mockRejectedValue(new Error('User not found'));
//
//       await expect(
//         departmentService.create(createDepartmentReq),
//       ).rejects.toThrow(HttpException);
//       expect(sequelize.transaction().rollback).toHaveBeenCalled();
//     });
//   });
//
//   describe('findAll', () => {
//     it('should return all departments with pagination and search', async () => {
//       const paginationDto: GetAllDepartmentsDto = {
//         search: 'test',
//         page: 1,
//         limit: 10,
//       };
//
//       const result = { rows: [], count: 0 };
//       departmentRepository.findAndCountAll.mockResolvedValue(result);
//
//       expect(await departmentService.findAll(paginationDto)).toEqual(result);
//       expect(departmentRepository.findAndCountAll).toHaveBeenCalledTimes(1);
//     });
//   });
//
//   describe('findById', () => {
//     it('should return a department by id', async () => {
//       const department = { id: 1 };
//       departmentRepository.findOne.mockResolvedValue(department);
//
//       expect(await departmentService.findById(1)).toEqual(department);
//       expect(departmentRepository.findOne).toHaveBeenCalledWith(
//         1,
//         undefined,
//         DEPARTMENT_RELATIONS,
//       );
//     });
//
//     it('should throw NotFoundException if department not found and throwError is true', async () => {
//       departmentRepository.findOne.mockResolvedValue(null);
//
//       await expect(departmentService.findById(1, true)).rejects.toThrow(
//         new NotFoundException(DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND),
//       );
//     });
//   });
//
//   describe('deleteById', () => {
//     it('should throw NotFoundException if depart not found', async () => {
//       departmentRepository.findOne.mockResolvedValue(null);
//
//       await expect(departmentService.deleteById(1)).rejects.toThrow(
//         new NotFoundException(DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND),
//       );
//     });
//   });
//
//   describe('updateById', () => {
//     it('should update a department and commit transaction', async () => {
//       const changeDepartmentReq: IManipulateDepartmentRequest = {
//         personalAssistant: [2],
//         shortName: 'Short Name',
//         fullName: 'Full Name',
//       };
//
//       departmentRepository.update.mockResolvedValue([1]);
//       userService.checkIfAllUsersExistInDb.mockResolvedValue({});
//       departmentRepository.findOne.mockResolvedValue({
//         id: 1,
//       });
//
//       await departmentService.updateById(1, changeDepartmentReq);
//
//       expect(departmentRepository.update).toHaveBeenCalledWith(
//         { shortName: 'Short Name', fullName: 'Full Name' },
//         { where: { id: 1 }, transaction: expect.any(Object) },
//       );
//       expect(userService.checkIfAllUsersExistInDb).toHaveBeenCalledWith([2]);
//       expect(
//         departmentPersonalAssistantRepository.bulkCreate,
//       ).toHaveBeenCalledWith(
//         [{ departmentId: 1, userId: 2 }],
//         expect.any(Object), // Transaction object
//       );
//       expect(sequelize.transaction().commit).toHaveBeenCalled();
//     });
//   });
// });
