import { Sequelize } from 'sequelize-typescript';
import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { UserService } from '@modules/user/user.service';
import { ClusterService } from '@modules/cluster/cluster.service';
import { Op, Transaction } from 'sequelize';
import { DepartmentRepository } from '@modules/department/repositories/department.repository';
import { DepartmentPersonalAssistantRepository } from '@modules/department/repositories/department-personal-assistant.repository';
import { IManipulateDepartmentRequest } from '@modules/department/interfaces/department.interface';
import { DivisionService } from '@modules/division/division.service';
import { GetAllDepartmentsDto } from '@modules/department/dto/department.dto';
import { DEPARTMENT_RELATIONS } from '@modules/department/constants/constants';
import { Department } from '@common/database/models/department.model';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { DepartmentOfficeManagerRepository } from '@modules/department/repositories/department-office-manager.repository';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';

@Injectable()
export class DepartmentService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly userService: UserService,
    private readonly clusterService: ClusterService,
    private readonly divisionService: DivisionService,
    private readonly departmentRepository: DepartmentRepository,
    private readonly departmentPersonalAssistantRepository: DepartmentPersonalAssistantRepository,
    private readonly departmentOfficeManagerRepository: DepartmentOfficeManagerRepository,
  ) {}

  prepareRelationsDataToSave(departmentId: number, userIdsArr: number[]) {
    return userIdsArr.map((userId) => {
      return {
        departmentId,
        userId,
      };
    });
  }

  async create(createClusterReq: IManipulateDepartmentRequest): Promise<void> {
    const {
      clusterId,
      hasAnOpPlan,
      personalAssistant,
      shortName,
      fullName,
      divisionId,
      headOfDepartmentOrManagementUnitId,
      type,
      officeManager,
    } = createClusterReq;
    const transaction = await this.sequelize.transaction();

    try {
      if (headOfDepartmentOrManagementUnitId) {
        await this.userService.findById(
          headOfDepartmentOrManagementUnitId,
          true,
          transaction,
        );
      }

      if (clusterId) {
        await this.clusterService.findById(clusterId, true, transaction);
      }

      if (divisionId) {
        await this.divisionService.findById(divisionId, true, transaction);
      }

      const department = await this.departmentRepository.create(
        {
          type,
          shortName,
          fullName,
          clusterId,
          divisionId,
          headOfDepartmentOrManagementUnitId,
          hasAnOpPlan,
        },
        transaction,
      );

      if (personalAssistant && personalAssistant.length) {
        await this.userService.checkIfAllUsersExistInDb(personalAssistant);
        const personalAssistantToStore = this.prepareRelationsDataToSave(
          department.id,
          personalAssistant,
        );

        await this.departmentPersonalAssistantRepository.bulkCreate(
          personalAssistantToStore,
          transaction,
        );
      }

      if (officeManager && officeManager.length) {
        await this.userService.checkIfAllUsersExistInDb(officeManager);
        const officeManagerToStore = this.prepareRelationsDataToSave(
          department.id,
          officeManager,
        );

        await this.departmentOfficeManagerRepository.bulkCreate(
          officeManagerToStore,
          transaction,
        );
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async findAll(
    paginationDto: GetAllDepartmentsDto,
  ): Promise<IPaginationOutput<Department>> {
    const { search, page, limit } = paginationDto;

    const where: {
      shortName?: string;
      fullName?: string;
    } = {};

    if (search) {
      where[Op.or] = [
        { shortName: { [Op.iLike]: `%${search}%` } },
        { fullName: { [Op.iLike]: `%${search}%` } },
      ];
    }

    return this.departmentRepository.findAndCountAll({
      page,
      limit,
      where,
      include: DEPARTMENT_RELATIONS,
      order: [['createdAt', 'DESC']],
    });
  }

  async findById(id: number, throwError = false, transaction?: Transaction) {
    const department = await this.departmentRepository.findOne(
      id,
      transaction,
      DEPARTMENT_RELATIONS,
    );

    if (!department && throwError) {
      throw new NotFoundException(
        DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
      );
    }

    return department;
  }

  async deleteById(id: number): Promise<number> {
    await this.findById(id, true);
    return this.departmentRepository.delete({
      where: {
        id,
      },
    });
  }

  async updateById(
    id: number,
    changeDepartmentReq: IManipulateDepartmentRequest,
  ) {
    const { personalAssistant, officeManager, ...departmentRest } =
      changeDepartmentReq;
    await this.findById(id, true);
    const transaction = await this.sequelize.transaction();

    try {
      if (Object.keys(departmentRest).length) {
        await this.departmentRepository.update(departmentRest, {
          where: {
            id,
          },
          transaction,
        });
      }

      if (personalAssistant === null) {
        await this.departmentPersonalAssistantRepository.delete({
          where: {
            departmentId: id,
          },
          transaction,
        });
      } else if (personalAssistant && personalAssistant.length) {
        await this.userService.checkIfAllUsersExistInDb(personalAssistant);
        const personalAssistantToStore = this.prepareRelationsDataToSave(
          id,
          personalAssistant,
        );

        await this.departmentPersonalAssistantRepository.delete({
          where: {
            departmentId: id,
          },
          transaction,
        });

        await this.departmentPersonalAssistantRepository.bulkCreate(
          personalAssistantToStore,
          transaction,
        );
      }

      if (officeManager === null) {
        await this.departmentOfficeManagerRepository.delete({
          where: {
            departmentId: id,
          },
          transaction,
        });
      } else if (officeManager && officeManager.length) {
        await this.userService.checkIfAllUsersExistInDb(officeManager);
        const officeManagerToStore = this.prepareRelationsDataToSave(
          id,
          officeManager,
        );

        await this.departmentOfficeManagerRepository.delete({
          where: {
            departmentId: id,
          },
          transaction,
        });

        await this.departmentOfficeManagerRepository.bulkCreate(
          officeManagerToStore,
          transaction,
        );
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }
}
