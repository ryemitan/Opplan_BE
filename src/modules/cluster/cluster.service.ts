import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { IManipulateClusterRequest } from '@modules/cluster/interfaces/cluster.interface';
import { ClusterDelegatedAuthorityRepository } from '@modules/cluster/repositories/cluster-delegated-authority.repository';
import { ClusterPersonalAssistantRepository } from '@modules/cluster/repositories/cluster-personal-assistant.repository';
import { ClusterSpecialAssistantRepository } from '@modules/cluster/repositories/cluster-special-assistant.repository';
import { UserService } from '@modules/user/user.service';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { Cluster } from '@common/database/models/cluster.model';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import { GetAllClustersDto } from '@modules/cluster/dto/cluster.dto';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { CLUSTER_RELATIONS } from '@modules/cluster/constants/constants';

@Injectable()
export class ClusterService {
  constructor(
    private readonly clusterRepository: ClusterRepository,
    private readonly userService: UserService,
    private readonly clusterDelegatedAuthorityRepository: ClusterDelegatedAuthorityRepository,
    private readonly clusterPersonalAssistantRepository: ClusterPersonalAssistantRepository,
    private readonly clusterSpecialAssistantRepository: ClusterSpecialAssistantRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async checkIfAllUsersExistInDb(ids: number[]): Promise<void> {
    const users = await this.userService.findAllByIds(ids);
    if (ids.length > users.length) {
      throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
    }
  }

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
        await this.checkIfAllUsersExistInDb(delegatedAuthority);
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
        await this.checkIfAllUsersExistInDb(personalAssistant);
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
        await this.checkIfAllUsersExistInDb(specialAssistant);
        const specialAssistantToStore = this.prepareRelationsDataToSave(
          cluster.id,
          specialAssistant,
        );

        await this.clusterSpecialAssistantRepository.bulkCreate(
          specialAssistantToStore,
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

    return this.clusterRepository.findAndCountAll(
      page,
      limit,
      where,
      CLUSTER_RELATIONS,
    );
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
    await this.findById(id, true);
    return this.clusterRepository.delete({
      where: {
        id,
      },
    });
  }

  async updateById(id: number, changeClusterReq: IManipulateClusterRequest) {
    const {
      executive,
      delegatedAuthority,
      personalAssistant,
      specialAssistant,
      shortName,
      fullName,
    } = removeEmptyValuesFromObject(
      changeClusterReq,
    ) as IManipulateClusterRequest;
    await this.findById(id, true);
    const transaction = await this.sequelize.transaction();

    try {
      if (executive || shortName || fullName) {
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

      if (delegatedAuthority && delegatedAuthority.length) {
        await this.checkIfAllUsersExistInDb(delegatedAuthority);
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

      if (personalAssistant && personalAssistant.length) {
        await this.checkIfAllUsersExistInDb(personalAssistant);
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

      if (specialAssistant && specialAssistant.length) {
        await this.checkIfAllUsersExistInDb(specialAssistant);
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
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }
}
