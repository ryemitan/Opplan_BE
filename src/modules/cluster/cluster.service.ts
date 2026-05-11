import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

import {
  BadRequestException,
  forwardRef,
  HttpException,
  Inject,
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
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { clusterMapper } from '@common/mappers/cluster.mapper';
import {
  IClusterByShortName,
  IManipulateClusterRequest,
} from '@common/interfaces/cluster.interface';
import { TClusterResponse } from '@common/types/cluster.types';
import { TCreatedResponse } from '@common/types/common.types';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { User } from '@common/database/models/user.model';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';

@Injectable()
export class ClusterService {
  constructor(
    private readonly clusterRepository: ClusterRepository,
    private readonly managementUnitService: ManagementUnitService,
    private readonly userService: UserService,
    private readonly sequelize: Sequelize,
    private readonly userRoleService: UserRoleService,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
  ) {}

  private auditActor(user?: User) {
    if (!user) {
      return null;
    }
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
    };
  }

  async create(
    createClusterReq: IManipulateClusterRequest,
    sessionUser?: User,
  ): Promise<TCreatedResponse> {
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

      const actor = this.auditActor(sessionUser);
      if (actor) {
        this.auditLogService.logCreate({
          entityType: EAuditEntity.CLUSTER,
          entityId: cluster.id,
          entityName: fullName,
          actor,
          metadata: { clusterId: cluster.id },
          snapshot: { shortName, fullName },
        });
      }

      return { id: cluster.id };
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
    const result =
      await this.clusterRepository.findAndCountAllClusters(paginationDto);

    return {
      rows: clusterMapper(result.rows),
      count: result.count,
    };
  }

  async findById(
    id: number,
    throwError = true,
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

  async deleteById(id: number, sessionUser?: User): Promise<number> {
    const clusterWithRelations =
      await this.clusterRepository.getClusterWithRelations(id);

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

      const actor = this.auditActor(sessionUser);
      if (actor) {
        this.auditLogService.logDelete({
          entityType: EAuditEntity.CLUSTER,
          entityId: id,
          entityName: clusterWithRelations.fullName,
          actor,
          metadata: { clusterId: id },
          snapshot: {
            shortName: clusterWithRelations.shortName,
            fullName: clusterWithRelations.fullName,
          },
        });
      }

      return result;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  async updateById(
    id: number,
    changeClusterReq: UpdateClusterDto,
    sessionUser?: User,
  ) {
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
    const before = {
      shortName: cluster.shortName,
      fullName: cluster.fullName,
    };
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
          [EUserAssignment.SUBSIDIARY]: {},
        },
        entity: cluster,
        entityType: EUserAssignment.CLUSTER,
        transaction,
      });

      await transaction.commit();

      const actor = this.auditActor(sessionUser);
      if (actor) {
        const after = {
          shortName: shortName ?? before.shortName,
          fullName: fullName ?? before.fullName,
        };
        const changes = this.auditLogService.diffChanges(before, after, [
          'shortName',
          'fullName',
        ]);
        this.auditLogService.logUpdate({
          entityType: EAuditEntity.CLUSTER,
          entityId: id,
          entityName: after.fullName,
          actor,
          metadata: { clusterId: id },
          changes,
        });
      }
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
