import { Sequelize } from 'sequelize-typescript';
import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserService } from '@modules/user/user.service';
import { IManipulateDivisionRequest } from '@modules/division/interfaces/division.interface';
import { DivisionRepository } from '@modules/division/repositories/division.repository';
import { DivisionPersonalAssistantRepository } from '@modules/division/repositories/division-personal-assistant.repository';
import { ClusterService } from '@modules/cluster/cluster.service';
import { GetAllDivisionsDto } from '@modules/division/dto/division.dto';
import { Division } from '@common/database/models/division.model';
import { Op, Transaction } from 'sequelize';
import { DIVISION_RELATIONS } from '@modules/division/constants/constants';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { Department } from '@common/database/models/department.model';
import { DivisionOfficeManagerRepository } from '@modules/division/repositories/division-office-manager.repository';

@Injectable()
export class DivisionService {
  constructor(
    private readonly userService: UserService,
    private readonly clusterService: ClusterService,
    private readonly divisionRepository: DivisionRepository,
    private readonly divisionPersonalAssistantRepository: DivisionPersonalAssistantRepository,
    private readonly divisionOfficeManagerRepository: DivisionOfficeManagerRepository,
    private readonly sequelize: Sequelize,
  ) {}

  prepareRelationsDataToSave(divisionId: number, userIdsArr: number[]) {
    return userIdsArr.map((userId) => {
      return {
        divisionId,
        userId,
      };
    });
  }

  async create(createClusterReq: IManipulateDivisionRequest): Promise<void> {
    const {
      clusterId,
      managingDirectorId,
      hasAnOpPlan,
      personalAssistant,
      shortName,
      fullName,
      officeManager,
    } = createClusterReq;
    const transaction = await this.sequelize.transaction();

    try {
      if (managingDirectorId) {
        await this.userService.findById(managingDirectorId, true, transaction);
      }

      if (clusterId) {
        await this.clusterService.findById(clusterId, true, transaction);
      }

      const division = await this.divisionRepository.create(
        {
          clusterId,
          shortName,
          fullName,
          hasAnOpPlan,
          managingDirectorId,
        },
        transaction,
      );

      if (personalAssistant && personalAssistant.length) {
        await this.userService.checkIfAllUsersExistInDb(personalAssistant);
        const personalAssistantToStore = this.prepareRelationsDataToSave(
          division.id,
          personalAssistant,
        );

        await this.divisionPersonalAssistantRepository.bulkCreate(
          personalAssistantToStore,
          transaction,
        );
      }

      if (officeManager && officeManager.length) {
        await this.userService.checkIfAllUsersExistInDb(officeManager);
        const officeManagerToStore = this.prepareRelationsDataToSave(
          division.id,
          officeManager,
        );

        await this.divisionOfficeManagerRepository.bulkCreate(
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
    paginationDto: GetAllDivisionsDto,
  ): Promise<{ rows: Division[]; count: number }> {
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

    return this.divisionRepository.findAndCountAll({
      page,
      limit,
      where,
      include: DIVISION_RELATIONS,
      order: [['createdAt', 'DESC']],
    });
  }

  async findById(id: number, throwError = false, transaction?: Transaction) {
    const division = await this.divisionRepository.findOne(
      id,
      transaction,
      DIVISION_RELATIONS,
    );

    if (!division && throwError) {
      throw new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND);
    }

    return division;
  }

  async deleteById(id: number): Promise<number> {
    const divisionWithDepartments = await this.divisionRepository.findOne(
      id,
      null,
      [
        {
          model: Department,
          as: 'departments',
          required: false,
        },
      ],
    );

    if (!divisionWithDepartments) {
      throw new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND);
    }

    if (
      divisionWithDepartments &&
      divisionWithDepartments?.departments?.length
    ) {
      throw new BadRequestException(
        DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
      );
    }

    return this.divisionRepository.delete({
      where: {
        id,
      },
    });
  }

  async updateById(id: number, changeDivisionReq: IManipulateDivisionRequest) {
    const { personalAssistant, officeManager, ...divisionRest } =
      changeDivisionReq;
    await this.findById(id, true);
    const transaction = await this.sequelize.transaction();

    try {
      if (Object.keys(divisionRest).length) {
        await this.divisionRepository.update(divisionRest, {
          where: {
            id,
          },
          transaction,
        });
      }

      if (personalAssistant === null) {
        await this.divisionPersonalAssistantRepository.delete({
          where: {
            divisionId: id,
          },
          transaction,
        });
      } else if (personalAssistant && personalAssistant.length) {
        await this.userService.checkIfAllUsersExistInDb(personalAssistant);
        const personalAssistantToStore = this.prepareRelationsDataToSave(
          id,
          personalAssistant,
        );

        await this.divisionPersonalAssistantRepository.delete({
          where: {
            divisionId: id,
          },
          transaction,
        });

        await this.divisionPersonalAssistantRepository.bulkCreate(
          personalAssistantToStore,
          transaction,
        );
      }

      if (officeManager === null) {
        await this.divisionOfficeManagerRepository.delete({
          where: {
            divisionId: id,
          },
          transaction,
        });
      } else if (officeManager && officeManager.length) {
        await this.userService.checkIfAllUsersExistInDb(officeManager);
        const officeManagerToStore = this.prepareRelationsDataToSave(
          id,
          officeManager,
        );

        await this.divisionOfficeManagerRepository.delete({
          where: {
            divisionId: id,
          },
          transaction,
        });

        await this.divisionOfficeManagerRepository.bulkCreate(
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
