import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { IManipulateClusterRequest } from '@modules/cluster/interfaces/cluster.interface';
import { ClusterDelegatedAuthorityRepository } from '@modules/cluster/repositories/cluster-delegated-authority.repository';
import { ClusterPersonalAssistantRepository } from '@modules/cluster/repositories/cluster-personal-assistant.repository';
import { ClusterSpecialAssistantRepository } from '@modules/cluster/repositories/cluster-special-assistant.repository';
import { UserService } from '@modules/user/user.service';
import { Cluster } from '@common/database/models/cluster.model';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import {
  GetAllClustersDto,
  UpdateClusterDto,
} from '@modules/cluster/dto/cluster.dto';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { CLUSTER_RELATIONS } from '@modules/cluster/constants/constants';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { ClusterOfficeManagerRepository } from '@modules/cluster/repositories/cluster-office-manager.repository';

@Injectable()
export class ClusterService {
  constructor(
    private readonly clusterRepository: ClusterRepository,
    private readonly userService: UserService,
    private readonly clusterDelegatedAuthorityRepository: ClusterDelegatedAuthorityRepository,
    private readonly clusterPersonalAssistantRepository: ClusterPersonalAssistantRepository,
    private readonly clusterSpecialAssistantRepository: ClusterSpecialAssistantRepository,
    private readonly clusterOfficeManagerRepository: ClusterOfficeManagerRepository,
    private readonly sequelize: Sequelize,
  ) {}

  prepareRelationsDataToSave(clusterId: number, userIdsArr: number[]) {
    return userIdsArr.map((userId) => {
      return {
        clusterId,
        userId,
      };
    });
  }

  async create(createClusterReq: IManipulateClusterRequest): Promise<void> {
    const {
      executive,
      delegatedAuthority,
      personalAssistant,
      specialAssistant,
      shortName,
      fullName,
      officeManager,
    } = createClusterReq;
    const transaction = await this.sequelize.transaction();

    try {
      if (executive) {
        await this.userService.findById(executive, true);
      }

      const cluster = await this.clusterRepository.create(
        {
          executiveId: executive,
          shortName,
          fullName,
        },
        transaction,
      );

      if (delegatedAuthority && delegatedAuthority.length) {
        await this.userService.checkIfAllUsersExistInDb(delegatedAuthority);
        const delegatedAuthorityToStore = this.prepareRelationsDataToSave(
          cluster.id,
          delegatedAuthority,
        );

        await this.clusterDelegatedAuthorityRepository.bulkCreate(
          delegatedAuthorityToStore,
          transaction,
        );
      }

      if (personalAssistant && personalAssistant.length) {
        await this.userService.checkIfAllUsersExistInDb(personalAssistant);
        const personalAssistantToStore = this.prepareRelationsDataToSave(
          cluster.id,
          personalAssistant,
        );

        await this.clusterPersonalAssistantRepository.bulkCreate(
          personalAssistantToStore,
          transaction,
        );
      }

      if (specialAssistant && specialAssistant.length) {
        await this.userService.checkIfAllUsersExistInDb(specialAssistant);
        const specialAssistantToStore = this.prepareRelationsDataToSave(
          cluster.id,
          specialAssistant,
        );

        await this.clusterSpecialAssistantRepository.bulkCreate(
          specialAssistantToStore,
          transaction,
        );
      }

      if (officeManager && officeManager.length) {
        await this.userService.checkIfAllUsersExistInDb(officeManager);
        const officeManagerToStore = this.prepareRelationsDataToSave(
          cluster.id,
          officeManager,
        );

        await this.clusterOfficeManagerRepository.bulkCreate(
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
    paginationDto: GetAllClustersDto,
  ): Promise<{ rows: Cluster[]; count: number }> {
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

    return this.clusterRepository.findAndCountAll({
      page,
      limit,
      where,
      include: CLUSTER_RELATIONS,
      order: [['createdAt', 'DESC']],
    });
  }

  async findById(id: number, throwError = false, transaction?: Transaction) {
    const cluster = await this.clusterRepository.findOne(
      id,
      transaction,
      CLUSTER_RELATIONS,
    );

    if (!cluster && throwError) {
      throw new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND);
    }

    return cluster;
  }

  async deleteById(id: number): Promise<number> {
    const clusterWithRelations = await this.clusterRepository.findOne(
      id,
      null,
      [
        {
          model: Division,
          as: 'divisions',
          required: false,
        },
        {
          model: Department,
          as: 'departments',
          required: false,
        },
      ],
    );

    if (!clusterWithRelations) {
      throw new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND);
    }

    if (
      clusterWithRelations &&
      (clusterWithRelations?.departments?.length ||
        clusterWithRelations?.divisions?.length)
    ) {
      throw new BadRequestException(
        CLUSTER_ERROR_VOCABULARY.CLUSTER_CAN_NOT_BE_DELETED,
      );
    }

    return this.clusterRepository.delete({
      where: {
        id,
      },
    });
  }

  async updateById(id: number, changeClusterReq: UpdateClusterDto) {
    const {
      executive,
      delegatedAuthority,
      personalAssistant,
      specialAssistant,
      shortName,
      fullName,
      officeManager,
    } = changeClusterReq;

    await this.findById(id, true);
    const transaction = await this.sequelize.transaction();

    try {
      if (executive || shortName || fullName) {
        if (executive) {
          await this.userService.findById(executive, true, transaction);
        }

        await this.clusterRepository.update(
          removeEmptyValuesFromObject({ executive, shortName, fullName }),
          {
            where: {
              id,
            },
            transaction,
          },
        );
      }

      if (delegatedAuthority === null) {
        await this.clusterDelegatedAuthorityRepository.delete({
          where: {
            clusterId: id,
          },
          transaction,
        });
      } else if (delegatedAuthority && delegatedAuthority.length) {
        await this.userService.checkIfAllUsersExistInDb(delegatedAuthority);
        const delegatedAuthorityToStore = this.prepareRelationsDataToSave(
          id,
          delegatedAuthority,
        );

        await this.clusterDelegatedAuthorityRepository.delete({
          where: {
            clusterId: id,
          },
          transaction,
        });
        await this.clusterDelegatedAuthorityRepository.bulkCreate(
          delegatedAuthorityToStore,
          transaction,
        );
      }

      if (personalAssistant === null) {
        await this.clusterPersonalAssistantRepository.delete({
          where: {
            clusterId: id,
          },
          transaction,
        });
      } else if (personalAssistant && personalAssistant.length) {
        await this.userService.checkIfAllUsersExistInDb(personalAssistant);
        const personalAssistantToStore = this.prepareRelationsDataToSave(
          id,
          personalAssistant,
        );

        await this.clusterPersonalAssistantRepository.delete({
          where: {
            clusterId: id,
          },
          transaction,
        });
        await this.clusterPersonalAssistantRepository.bulkCreate(
          personalAssistantToStore,
          transaction,
        );
      }

      if (specialAssistant === null) {
        await this.clusterSpecialAssistantRepository.delete({
          where: {
            clusterId: id,
          },
          transaction,
        });
      } else if (specialAssistant && specialAssistant.length) {
        await this.userService.checkIfAllUsersExistInDb(specialAssistant);
        const specialAssistantToStore = this.prepareRelationsDataToSave(
          id,
          specialAssistant,
        );

        await this.clusterSpecialAssistantRepository.delete({
          where: {
            clusterId: id,
          },
          transaction,
        });
        await this.clusterSpecialAssistantRepository.bulkCreate(
          specialAssistantToStore,
          transaction,
        );
      }

      if (officeManager === null) {
        await this.clusterOfficeManagerRepository.delete({
          where: {
            clusterId: id,
          },
          transaction,
        });
      } else if (officeManager && officeManager.length) {
        await this.userService.checkIfAllUsersExistInDb(officeManager);
        const officeManagerToStore = this.prepareRelationsDataToSave(
          id,
          officeManager,
        );

        await this.clusterOfficeManagerRepository.delete({
          where: {
            clusterId: id,
          },
          transaction,
        });
        await this.clusterOfficeManagerRepository.bulkCreate(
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
