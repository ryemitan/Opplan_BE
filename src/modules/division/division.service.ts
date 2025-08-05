import { Sequelize } from 'sequelize-typescript';
import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserService } from '@modules/user/user.service';
import { DivisionRepository } from '@modules/division/division.repository';
import { ClusterService } from '@modules/cluster/cluster.service';
import { GetAllDivisionsDto } from '@modules/division/dto/division.dto';
import { Op, Transaction } from 'sequelize';
import { DIVISION_RELATIONS } from '@modules/division/constants/constants';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { TDivisionResponse } from '@common/types/division.types';
import { divisionMapper } from '@common/mappers/division.mapper';
import { removeEmptyValuesFromObject } from '@common/helpers/object.helper';
import {
  IDivisionByShortName,
  IManipulateDivisionRequest,
} from '@common/interfaces/division.interface';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { User } from '@common/database/models/user.model';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { Division } from '@common/database/models/division.model';

@Injectable()
export class DivisionService {
  constructor(
    private readonly userService: UserService,
    private readonly clusterService: ClusterService,
    private readonly divisionRepository: DivisionRepository,
    private readonly sequelize: Sequelize,
    private readonly managementUnitService: ManagementUnitService,
    private readonly userRoleService: UserRoleService,
    private readonly assessmentLevelService: AssessmentLevelService,
  ) {}

  async create(createClusterReq: IManipulateDivisionRequest): Promise<void> {
    const {
      clusterId,
      managingDirectorId,
      canHasAnOpPlan,
      personalAssistant,
      shortName,
      fullName,
      officeManager,
      workProgramIds,
    } = createClusterReq;
    await this.managementUnitService.checkIfShortNameAlreadyUsed(shortName);
    const transaction = await this.sequelize.transaction();

    try {
      await this.clusterService.findById(clusterId, true, transaction);

      const division = await this.divisionRepository.create(
        {
          clusterId,
          shortName,
          fullName,
          canHasAnOpPlan,
        },
        transaction,
      );
      await this.managementUnitService.saveShortName(shortName, transaction);

      await this.userService.addRolesAndAssignment(
        managingDirectorId ? [managingDirectorId] : [],
        ERole.MANAGING_DIRECTOR,
        EUserAssignment.DIVISION,
        division.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        personalAssistant,
        ERole.PERSONAL_ASSISTANT,
        EUserAssignment.DIVISION,
        division.id,
        transaction,
      );

      await this.userService.addRolesAndAssignment(
        officeManager,
        ERole.OFFICE_MANAGER,
        EUserAssignment.DIVISION,
        division.id,
        transaction,
      );

      // upsert WPs
      if (workProgramIds?.length) {
        await division.$set('workPrograms', workProgramIds, {
          transaction,
        });
      } else {
        await division.$set('workPrograms', [], { transaction });
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async getDivisionViewPermissionsByTierId(tierId: number, user: User) {
    const divisionIds: number[] = [];
    let canGetAllDivisions: boolean = false;

    if (tierId) {
      const assessmentLevel = await this.assessmentLevelService.findOneById(
        tierId,
        true,
      );

      for (const role of user.roles) {
        if (
          [
            ERole.EXECUTIVE,
            ERole.PLATFORM_ADMINISTRATOR,
            ERole.DELEGATED_AUTHORITY,
          ].includes(role.role)
        ) {
          canGetAllDivisions = true;
          break;
        }

        if (
          [
            ERole.MANAGING_DIRECTOR,
            ERole.DIVISION_ADMINISTRATOR,
            ERole.PERSONAL_ASSISTANT,
          ].includes(role.role)
        ) {
          for (const assignment of role.roleAssignments) {
            switch (assignment.entityType) {
              case EUserAssignment.DIVISION:
                if (
                  assessmentLevel.id === EAssessmentLevelIdObjective.TIER_175
                ) {
                  divisionIds.push(assignment.entityId);
                }
                break;
              default:
                break;
            }
          }
        }
      }
    }

    return {
      divisionIds,
      canGetAllDivisions,
    };
  }

  async findAll(
    paginationDto: GetAllDivisionsDto,
    user: User,
  ): Promise<{ rows: TDivisionResponse[]; count: number }> {
    const { tierId } = paginationDto;

    if (tierId) {
      const { divisionIds, canGetAllDivisions } =
        await this.getDivisionViewPermissionsByTierId(tierId, user);

      if (!divisionIds.length && !canGetAllDivisions) {
        return {
          rows: [],
          count: 0,
        };
      }

      const result = await this.divisionRepository.findAndCountAllDivisions({
        ...paginationDto,
        idsArr: divisionIds,
        canGetAllDivisions,
      });

      return {
        rows: divisionMapper(result.rows),
        count: result.count,
      };
    }

    const result =
      await this.divisionRepository.findAndCountAllDivisions(paginationDto);

    return {
      rows: divisionMapper(result.rows),
      count: result.count,
    };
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

    const [mappedDivision] = divisionMapper([division]);

    return mappedDivision;
  }

  async deleteById(id: number): Promise<number> {
    const divisionWithDepartments =
      await this.divisionRepository.getDivisionWithRelations(id);

    if (!divisionWithDepartments) {
      throw new NotFoundException(DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND);
    }
    await this.userRoleService.checkIsAnyRolesAssignedToEntity(
      id,
      EUserAssignment.DIVISION,
    );
    if (
      divisionWithDepartments &&
      (divisionWithDepartments?.departments?.length ||
        divisionWithDepartments?.units?.length)
    ) {
      throw new BadRequestException(
        DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
      );
    }
    if (divisionWithDepartments?.hasAnOpPlan) {
      throw new BadRequestException(
        DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED,
      );
    }

    const transaction = await this.sequelize.transaction();

    try {
      const result = await this.divisionRepository.delete({
        where: {
          id,
        },
        transaction,
      });

      await this.managementUnitService.deleteByShortName(
        divisionWithDepartments.shortName,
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

  async updateById(id: number, changeDivisionReq: IManipulateDivisionRequest) {
    const {
      personalAssistant,
      officeManager,
      shortName,
      fullName,
      canHasAnOpPlan,
      managingDirectorId,
      clusterId,
      workProgramIds,
    } = changeDivisionReq;
    const division = await this.findById(id, true);
    const transaction = await this.sequelize.transaction();

    try {
      if (shortName || fullName || canHasAnOpPlan || clusterId) {
        if (shortName && shortName !== division.shortName) {
          await this.managementUnitService.checkIfShortNameAlreadyUsed(
            shortName,
          );
          await Promise.all([
            await this.managementUnitService.saveShortName(
              shortName,
              transaction,
            ),
            this.managementUnitService.deleteByShortName(
              division.shortName,
              transaction,
            ),
          ]);
        }

        if (clusterId && clusterId !== division.clusterId) {
          await this.clusterService.findById(clusterId, true, transaction);
        }

        const divisionInstance = await this.divisionRepository.update(
          removeEmptyValuesFromObject({
            canHasAnOpPlan,
            shortName,
            fullName,
            clusterId,
          }),
          {
            where: {
              id,
            },
            transaction,
          },
          true,
        );

        // upsert WPs
        if (workProgramIds?.length) {
          await divisionInstance.$set('workPrograms', workProgramIds, {
            transaction,
          });
        } else {
          await divisionInstance.$set('workPrograms', [], { transaction });
        }
      }

      await this.userService.changeRolesAssignment({
        roles: {
          [EUserAssignment.DIVISION]: {
            managingDirectorId,
            officeManager,
            personalAssistant,
          },
          [EUserAssignment.DEPARTMENT]: {},
          [EUserAssignment.CLUSTER]: {},
        },
        entity: division,
        entityType: EUserAssignment.DIVISION,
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
  ): Promise<IDivisionByShortName[]> {
    return this.divisionRepository.findByShortNames(shortNamesArr, transaction);
  }

  async findAllByIdsArr(
    paginationDto: GetAllDivisionsDto,
    idsArr: number[],
  ): Promise<{ rows: TDivisionResponse[]; count: number }> {
    const result = null;
    // await this.divisionRepository.findAndCountAllDivisions({
    //   ...paginationDto,
    //   idsArr,
    // });

    return {
      rows: divisionMapper(result.rows),
      count: result.count,
    };
  }

  async findAllDepartmentIdsForDivisions(
    divisionIds: number[],
  ): Promise<number[]> {
    return this.divisionRepository.findAllDepartmentIdsForDivisions(
      divisionIds,
    );
  }

  async countByIds(ids: number[]): Promise<number> {
    return await this.divisionRepository.countByIds(ids);
  }

  async changeHasAnOpPlanValue(
    id: number,
    value = true,
    transaction?: Transaction,
  ) {
    await this.divisionRepository.updateHasAnOpPlanColumn(
      id,
      value,
      transaction,
    );
  }

  async getHasAnOpPlanColumnValue(id: number) {
    const result = await this.divisionRepository.getHasAnOpPlanColumn(id);
    if (!result) {
      return {
        hasAnOpPlan: false,
        canHasAnOpPlan: true,
        departments: [],
      };
    }

    return result;
  }

  async getAllByIds(ids: number[], transaction?: Transaction) {
    return this.divisionRepository.findAll(transaction, {
      id: {
        [Op.in]: ids,
      },
    });
  }
}
