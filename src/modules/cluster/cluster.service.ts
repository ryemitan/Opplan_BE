import { Injectable, NotFoundException } from '@nestjs/common';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { IManipulateClusterRequest } from '@modules/cluster/interfaces/cluster.interface';
import { ClusterDelegatedAuthorityRepository } from '@modules/cluster/repositories/cluster-delegated-authority.repository';
import { ClusterPersonalAssistantRepository } from '@modules/cluster/repositories/cluster-personal-assistant.repository';
import { ClusterSpecialAssistantRepository } from '@modules/cluster/repositories/cluster-special-assistant.repository';
import { UserService } from '@modules/user/user.service';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { Cluster } from '@common/database/models/cluster.model';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';

@Injectable()
export class ClusterService {
  constructor(
    private readonly clusterRepository: ClusterRepository,
    private readonly userService: UserService,
    private readonly clusterDelegatedAuthorityRepository: ClusterDelegatedAuthorityRepository,
    private readonly clusterPersonalAssistantRepository: ClusterPersonalAssistantRepository,
    private readonly clusterSpecialAssistantRepository: ClusterSpecialAssistantRepository,
  ) {}

  async checkIfAllUsersExistInDb(ids: number[]): Promise<void> {
    const users = await this.userService.findAllByIds(ids);
    if (ids.length > users.length) {
      throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
    }
  }

  async prepareRelationsDataToSave(clusterId: number, userIdsArr: number[]) {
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

    if (executive) {
      await this.userService.findById(executive, true);
    }

    const cluster = await this.clusterRepository.create({
      executive,
      shortName,
      fullName,
    });

    if (delegatedAuthority && delegatedAuthority.length) {
      await this.checkIfAllUsersExistInDb(delegatedAuthority);
      const delegatedAuthorityToStore = this.prepareRelationsDataToSave(
        cluster.id,
        delegatedAuthority,
      );

      await this.clusterDelegatedAuthorityRepository.create(
        delegatedAuthorityToStore,
      );
    }

    if (personalAssistant && personalAssistant.length) {
      await this.checkIfAllUsersExistInDb(personalAssistant);
      const personalAssistantToStore = this.prepareRelationsDataToSave(
        cluster.id,
        personalAssistant,
      );

      await this.clusterPersonalAssistantRepository.create(
        personalAssistantToStore,
      );
    }

    if (specialAssistant && specialAssistant.length) {
      await this.checkIfAllUsersExistInDb(specialAssistant);
      const specialAssistantToStore = this.prepareRelationsDataToSave(
        cluster.id,
        specialAssistant,
      );

      await this.clusterSpecialAssistantRepository.create(
        specialAssistantToStore,
      );
    }
  }

  async findAll(): Promise<Cluster[]> {
    return this.clusterRepository.findAll();
  }

  async findById(id: number) {
    return this.clusterRepository.findOne(id);
  }

  async deleteById(id: number): Promise<void> {
    await this.clusterRepository.delete({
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

    if (executive || shortName || fullName) {
      await this.clusterRepository.update(
        removeEmptyValuesFromObject({ executive, shortName, fullName }),
        {
          where: {
            id,
          },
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
      });
      await this.clusterDelegatedAuthorityRepository.create(
        delegatedAuthorityToStore,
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
      });
      await this.clusterPersonalAssistantRepository.create(
        personalAssistantToStore,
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
      });
      await this.clusterSpecialAssistantRepository.create(
        specialAssistantToStore,
      );
    }
  }
}
