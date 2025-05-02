import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { QueryTypes } from 'sequelize';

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
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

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
    const { search, page = 1, limit = 10 } = paginationDto;
    const offset = (page - 1) * limit;

    const replacements: any = {
      limit,
      offset,
      search: `%${search || ''}%`,
    };

    const baseQuery = `
      FROM public.cluster c
      LEFT JOIN LATERAL (
        SELECT u.*
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur."id" = ra."roleId" AND ur."role" = 'executive'
        JOIN public."user" u ON u."id" = ur."userId" AND u."isActive" = true
        WHERE ra."entityId" = c."id" AND ra."entityType" = 'cluster'
      ) u_exec ON true
      LEFT JOIN LATERAL (
        SELECT u.*
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur."id" = ra."roleId" AND ur."role" = 'personal_assistant'
        JOIN public."user" u ON u."id" = ur."userId" AND u."isActive" = true
        WHERE ra."entityId" = c."id" AND ra."entityType" = 'cluster'
      ) u_pa ON true
      LEFT JOIN LATERAL (
        SELECT u.*
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur."id" = ra."roleId" AND ur."role" = 'special_assistant'
        JOIN public."user" u ON u."id" = ur."userId" AND u."isActive" = true
        WHERE ra."entityId" = c."id" AND ra."entityType" = 'cluster'
      ) u_sa ON true
      LEFT JOIN LATERAL (
        SELECT u.*
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur."id" = ra."roleId" AND ur."role" = 'delegated_authority'
        JOIN public."user" u ON u."id" = ur."userId" AND u."isActive" = true
        WHERE ra."entityId" = c."id" AND ra."entityType" = 'cluster'
      ) u_da ON true
     WHERE 
  (:search IS NULL OR 
   c."shortName" ILIKE :search OR 
   c."fullName" ILIKE :search OR 
   CONCAT(u_exec."firstName", ' ', u_exec."lastName") ILIKE :search OR
   CONCAT(u_pa."firstName", ' ', u_pa."lastName") ILIKE :search OR
   CONCAT(u_sa."firstName", ' ', u_sa."lastName") ILIKE :search OR
   CONCAT(u_da."firstName", ' ', u_da."lastName") ILIKE :search) 
    `;

    const dataQuery = `
      SELECT
        c."id",
        c."shortName",
        c."fullName",
        CONCAT(u_exec."firstName", ' ', u_exec."lastName") AS "Executive",
        CONCAT(u_pa."firstName", ' ', u_pa."lastName") AS "PersonalAssistant",
        CONCAT(u_sa."firstName", ' ', u_sa."lastName") AS "SpecialAssistant",
        CONCAT(u_da."firstName", ' ', u_da."lastName") AS "DelegatedAuthority"
      ${baseQuery}
      
      ORDER BY c."createdAt" DESC
    `;

    const countQuery = `SELECT COUNT(*) ${baseQuery}`;

    const [rows, countResult] = await Promise.all([
      this.sequelize.query(dataQuery, {
        replacements,
        type: QueryTypes.SELECT,
      }),
      this.sequelize.query(countQuery, {
        replacements,
        type: QueryTypes.SELECT,
      }),
    ]);

    const count = parseInt((countResult[0] as any).count, 10) || 0;

    return {
      rows: rows as TClusterResponse[],
      count,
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
