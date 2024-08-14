import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { UserService } from '@modules/user/user.service';
import {
  GetAllClustersDto,
  UpdateClusterDto,
} from '@modules/cluster/dto/cluster.dto';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { CLUSTER_RELATIONS } from '@modules/cluster/constants/constants';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { clusterMapper } from '@common/mappers/cluster.mapper';
import {
  IClusterByShortName,
  IManipulateClusterRequest,
} from '@common/interfaces/cluster.interface';
import { TClusterResponse } from '@common/types/cluster.types';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { UserRoleService } from '@modules/user-role/user-role.service';

@Injectable()
export class ClusterService {
  constructor(
    private readonly clusterRepository: ClusterRepository,
    private readonly managementUnitService: ManagementUnitService,
    private readonly userService: UserService,
    private readonly sequelize: Sequelize,
    private readonly userRoleService: UserRoleService,
  ) {}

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
    await this.managementUnitService.checkIfShortNameAlreadyUsed(shortName);

    const transaction = await this.sequelize.transaction();

    try {
      const cluster = await this.clusterRepository.create(
        {
          shortName,
          fullName,
        },
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        executive ? [executive] : [],
        ERole.EXECUTIVE,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await this.managementUnitService.saveShortName(shortName, transaction);

      await this.userService.addRolesAndAssignment(
        delegatedAuthority,
        ERole.DELEGATED_AUTHORITY,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        personalAssistant,
        ERole.PERSONAL_ASSISTANT,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        specialAssistant,
        ERole.SPECIAL_ASSISTANT,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        officeManager,
        ERole.OFFICE_MANAGER,
        EUserAssignment.CLUSTER,
        cluster.id,
        transaction,
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async findAll(
    paginationDto: GetAllClustersDto,
  ): Promise<{ rows: TClusterResponse[] | []; count: number }> {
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

    const result = await this.clusterRepository.findAndCountAll({
      page,
      limit,
      where,
      include: CLUSTER_RELATIONS,
      order: [['createdAt', 'DESC']],
    });

    return {
      rows: clusterMapper(result.rows),
      count: result.count,
    };
  }

  async findById(
    id: number,
    throwError = false,
    transaction?: Transaction,
  ): Promise<TClusterResponse> {
    const cluster = await this.clusterRepository.findOne(
      id,
      transaction,
      CLUSTER_RELATIONS,
    );

    if (!cluster && throwError) {
      throw new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND);
    }
    const [mappedCluster] = clusterMapper([cluster]);

    return mappedCluster;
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

    await this.userRoleService.checkIsAnyRolesAssignedToEntity(
      id,
      EUserAssignment.CLUSTER,
    );

    if (
      clusterWithRelations &&
      (clusterWithRelations?.departments?.length ||
        clusterWithRelations?.divisions?.length)
    ) {
      throw new BadRequestException(
        CLUSTER_ERROR_VOCABULARY.CLUSTER_CAN_NOT_BE_DELETED,
      );
    }
    const transaction = await this.sequelize.transaction();

    try {
      const result = await this.clusterRepository.delete({
        where: {
          id,
        },
        transaction,
      });

      await this.managementUnitService.deleteByShortName(
        clusterWithRelations.shortName,
        transaction,
      );

      await transaction.commit();

      return result;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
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
    const cluster = await this.findById(id, true);
    const transaction = await this.sequelize.transaction();

    try {
      if (shortName || fullName) {
        if (shortName && shortName !== cluster.shortName) {
          await this.managementUnitService.checkIfShortNameAlreadyUsed(
            shortName,
          );

          await Promise.all([
            this.managementUnitService.deleteByShortName(
              cluster.shortName,
              transaction,
            ),
            this.managementUnitService.saveShortName(shortName, transaction),
          ]);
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

      await this.userService.changeRolesAssignment({
        roles: {
          [EUserAssignment.CLUSTER]: {
            executive,
            delegatedAuthority,
            officeManager,
            specialAssistant,
            personalAssistant,
          },
          [EUserAssignment.DEPARTMENT]: {},
          [EUserAssignment.DIVISION]: {},
        },
        entity: cluster,
        entityType: EUserAssignment.CLUSTER,
        transaction,
      });

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  async findByShortNamesArr(
    shortNamesArr: string[],
    transaction?: Transaction,
  ): Promise<IClusterByShortName[]> {
    return this.clusterRepository.findAllByShortNames(
      shortNamesArr,
      transaction,
    );
  }
}
