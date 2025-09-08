import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateActivityDto } from './dto/create-activity.dto';
import { ActivityRepository } from '@modules/activity/repositories/activity-repository';
import { EActivityType } from '@common/enums/activity-type.enum';
import { ActivityEntity } from '@modules/activity/entities/activity.entity';
import { GetActivitiesFilterDto } from '@modules/activity/dto/get-activities-filter.dto';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { ACTIVITY_ERROR_VOCABULARY } from '@common/error-vocabularies/activity.error.vocabulary';
import { UpdateActivityDto } from '@modules/activity/dto/update-activity.dto';
import { ActivityToOperationPlansRepository } from '@modules/activity/repositories/activity-to-operation-plans-repository';
import { Transaction } from 'sequelize/types';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanComponentService } from '@modules/operation-plan-components/operation-plan-component.service';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { Sequelize } from 'sequelize-typescript';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { DivisionRepository } from '@modules/division/division.repository';
import { DepartmentRepository } from '@modules/department/department.repository';

@Injectable()
export class ActivityService {
  constructor(
    private activityRepository: ActivityRepository,
    private activityToOperationPlansRepository: ActivityToOperationPlansRepository,
    private logger: AppLogger,
    private operationPlanComponentService: OperationPlanComponentService,
    private readonly sequelize: Sequelize,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly departmentRepository: DepartmentRepository,
    private readonly divisionRepository: DivisionRepository,
  ) {}

  async create(dto: CreateActivityDto, user: User) {
    const { name, type, responsibleDivisionId, responsibleDepartmentId } = dto;

    if (dto.type === EActivityType.ACTIVITY) {
      if (!responsibleDepartmentId && !responsibleDivisionId) {
        throw new BadRequestException(
          ACTIVITY_ERROR_VOCABULARY.WRONG_RESPONSIBLE,
        );
      }

      if (responsibleDepartmentId && responsibleDivisionId) {
        throw new BadRequestException(
          ACTIVITY_ERROR_VOCABULARY.WRONG_RESPONSIBLE,
        );
      }

      const { divisionsIds, departmentsIds } = await this.getPermissions(
        user,
        false,
      );

      if (
        responsibleDepartmentId &&
        !departmentsIds.includes(responsibleDepartmentId)
      ) {
        throw new ForbiddenException(
          ACTIVITY_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_ACTIVITY,
        );
      }

      if (
        responsibleDivisionId &&
        !divisionsIds.includes(responsibleDivisionId)
      ) {
        throw new ForbiddenException(
          ACTIVITY_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_ACTIVITY,
        );
      }
    }

    const nameExists =
      await this.activityRepository.checkIfActivityNameExists(dto);
    if (nameExists) {
      throw new BadRequestException(ACTIVITY_ERROR_VOCABULARY.NOT_UNIQUE_NAME);
    }

    await this.activityRepository.create({
      name,
      type: type,
      responsibleDivisionId:
        type === EActivityType.ACTIVITY && responsibleDivisionId
          ? responsibleDivisionId
          : null,
      responsibleDepartmentId:
        type === EActivityType.ACTIVITY && responsibleDepartmentId
          ? responsibleDepartmentId
          : null,
    });
  }

  async findManyActivities(
    filter: GetActivitiesFilterDto,
    user: User,
  ): Promise<IPaginationOutput<ActivityEntity>> {
    const { divisionsIds, departmentsIds } = await this.getPermissions(user);
    const { rows, count } = await this.activityRepository.getFullActivities({
      ...filter,
      divisionsIds,
      departmentsIds,
    });

    return {
      count,
      rows: rows.map((activityFromDb) =>
        ActivityEntity.fromFullDbActivity(activityFromDb),
      ),
    };
  }

  async findManyByOP(filter: {
    type?: EActivityType;
    search?: string;
    exclude?: number[];
    divisionsIds: number[];
    departmentsIds: number[];
  }): Promise<IPaginationOutput<ActivityEntity>> {
    const { rows, count } =
      await this.activityRepository.getFullActivities(filter);

    return {
      count,
      rows: rows.map((activityFromDb) =>
        ActivityEntity.fromFullDbActivity(activityFromDb),
      ),
    };
  }

  async findOne(id: number, user: User): Promise<ActivityEntity> {
    const activityFromDb =
      await this.activityRepository.getFullActivityById(id);

    if (!activityFromDb) {
      throw new NotFoundException(
        ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
      );
    }

    if (activityFromDb.type === EActivityType.ACTIVITY) {
      const { divisionsIds, departmentsIds } = await this.getPermissions(user);

      if (
        activityFromDb.responsibleDepartment &&
        !departmentsIds.includes(activityFromDb.responsibleDepartment.id)
      ) {
        throw new NotFoundException(
          ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND,
        );
      }

      if (
        activityFromDb.responsibleDivision &&
        !divisionsIds.includes(activityFromDb.responsibleDivision.id)
      ) {
        throw new NotFoundException(
          ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND,
        );
      }
    }

    const activity = ActivityEntity.fromFullDbActivity(activityFromDb);
    const opTitles: string[] = [];

    if (activityFromDb.activitiesToOperationPlans.length) {
      opTitles.push(
        ...(await this.operationPlanComponentService.getOPTitlesByIds(
          activityFromDb.activitiesToOperationPlans.map(
            (activityToOP) => activityToOP.operationPlanId,
          ),
        )),
      );
    }

    return {
      ...activity,
      opTitles,
    };
  }

  async findManyByIds(ids: number[]) {
    return this.activityRepository.findAllByIds(ids);
  }

  async update(id: number, dto: UpdateActivityDto, user: User): Promise<void> {
    const activity = await this.activityRepository.findOneById(id);
    if (!activity) {
      throw new NotFoundException(
        ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
      );
    }

    let responsibleDivisionId = dto.responsibleDivisionId || null;
    let responsibleDepartmentId = dto.responsibleDepartmentId || null;
    const { name, type } = dto;

    if (
      type !== EActivityType.ACTIVITY &&
      (responsibleDivisionId || responsibleDepartmentId)
    ) {
      responsibleDivisionId = null;
      responsibleDepartmentId = null;
    }

    if (activity.type === EActivityType.ACTIVITY) {
      if (responsibleDepartmentId && responsibleDivisionId) {
        throw new BadRequestException(
          ACTIVITY_ERROR_VOCABULARY.WRONG_RESPONSIBLE,
        );
      }

      const { divisionsIds, departmentsIds } = await this.getPermissions(
        user,
        false,
      );

      if (
        responsibleDepartmentId &&
        !departmentsIds.includes(responsibleDepartmentId)
      ) {
        throw new ForbiddenException(
          ACTIVITY_ERROR_VOCABULARY.FORBIDDEN_TO_UPDATE_ACTIVITY,
        );
      }

      if (
        responsibleDivisionId &&
        !divisionsIds.includes(responsibleDivisionId)
      ) {
        throw new ForbiddenException(
          ACTIVITY_ERROR_VOCABULARY.FORBIDDEN_TO_UPDATE_ACTIVITY,
        );
      }
    }

    const foundActivity =
      await this.activityRepository.checkIfActivityNameExists(dto);
    if (foundActivity && foundActivity.id !== id) {
      throw new BadRequestException(ACTIVITY_ERROR_VOCABULARY.NOT_UNIQUE_NAME);
    }

    const isAssigned = await this.checkIsActivityAssignedToOP(id);
    if (
      isAssigned &&
      (responsibleDivisionId !== activity.responsibleDivisionId ||
        responsibleDepartmentId !== activity.responsibleDepartmentId)
    ) {
      throw new BadRequestException(
        ACTIVITY_ERROR_VOCABULARY.CANNOT_MODIFY_RESPONSIBLE,
      );
    }

    if (isAssigned && activity.type !== type) {
      throw new ForbiddenException(
        ACTIVITY_ERROR_VOCABULARY.FORBIDDEN_TO_UPDATE_ACTIVITY,
      );
    }

    await this.activityRepository.update(id, {
      name,
      type,
      responsibleDivisionId: responsibleDivisionId ?? null,
      responsibleDepartmentId: responsibleDepartmentId ?? null,
    });

    if (name && activity.name !== name) {
      const activityInOP =
        await this.activityToOperationPlansRepository.findAllCombinationsByActivityId(
          id,
        );

      if (activityInOP.length) {
        const updatedActivity = await this.activityRepository.findOneById(id);
        await this.operationPlanComponentService.updateOPActivity(
          activityInOP,
          updatedActivity,
        );
      }
    }
  }

  // *deprecated*
  async assignActivityToOP(
    activityIds: number[],
    operationPlanId: string,
    transaction?: Transaction,
  ) {
    const uniqueIds = [...new Set(activityIds)];
    const activitiesInDb = (await this.findManyByIds(uniqueIds)).map(
      (activity) => activity.id,
    );
    const data = uniqueIds
      .map((id) => {
        return {
          activityId: id,
          operationPlanId,
        };
      })
      .filter((item) => activitiesInDb.includes(item.activityId));

    await this.activityToOperationPlansRepository.bulkCreate(data, transaction);
  }

  // *deprecated*
  async unAssignActivitiesFromOP(
    operationPlanId: string,
    activitiesIdArr?: number[],
    transaction?: Transaction,
  ) {
    await this.activityToOperationPlansRepository.unassignActivityFromOP(
      operationPlanId,
      activitiesIdArr,
      transaction,
    );
  }

  async checkIsActivityAssignedToOP(
    activityId: number,
    transaction?: Transaction,
  ) {
    const assignedActivity =
      await this.activityToOperationPlansRepository.findOneById(
        activityId,
        transaction,
      );

    return !!assignedActivity;
  }

  async delete(id: number, user: User): Promise<void> {
    const activity = await this.activityRepository.findOneById(id);
    if (!activity) {
      throw new NotFoundException(
        ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
      );
    }

    if (activity.type === EActivityType.ACTIVITY) {
      const { divisionsIds, departmentsIds } = await this.getPermissions(user);

      if (
        activity.responsibleDepartment &&
        !departmentsIds.includes(activity.responsibleDepartment.id)
      ) {
        throw new NotFoundException(
          ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND,
        );
      }

      if (
        activity.responsibleDivision &&
        !divisionsIds.includes(activity.responsibleDivision.id)
      ) {
        throw new NotFoundException(
          ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND,
        );
      }
    }

    const isAssigned = await this.checkIsActivityAssignedToOP(id);

    if (isAssigned) {
      throw new BadRequestException(
        ACTIVITY_ERROR_VOCABULARY.ACTIVITY_CAN_BE_DELETED,
      );
    }

    return await this.activityRepository.delete(id);
  }

  async getAllEntities() {
    const allDepartmentsIds = await this.departmentRepository.findAll();
    const allDivisionsIds = await this.divisionRepository.findAll();
    return {
      divisionsIds: allDivisionsIds.map((item) => ({
        id: item.id,
        shortName: item.shortName,
        fullName: item.fullName,
      })),
      departmentsIds: allDepartmentsIds.map((item) => ({
        id: item.id,
        shortName: item.shortName,
        fullName: item.fullName,
      })),
    };
  }

  private async getPermissions(user: User, view = true) {
    if (
      user.roles.some((userRole) =>
        [
          ERole.EXECUTIVE,
          ERole.DELEGATED_AUTHORITY,
          ERole.PLATFORM_ADMINISTRATOR,
        ].includes(userRole.role),
      )
    ) {
      const allDepartmentsIds = await this.departmentRepository.getAllIds();
      const allDivisionsIds = await this.divisionRepository.getAllIds();
      return {
        divisionsIds: allDivisionsIds,
        departmentsIds: allDepartmentsIds,
      };
    }

    const divisionsIds: number[] = [];
    const departmentsIds: number[] = [];

    for (const userRole of user.roles) {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.MANAGING_DIRECTOR,
          ERole.DIVISION_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(userRole.role)
      ) {
        for (const roleAssignment of userRole.roleAssignments) {
          switch (roleAssignment.entityType) {
            case EUserAssignment.DIVISION:
              divisionsIds.push(roleAssignment.entityId);
              const childrenIds = (
                await this.departmentRepository.findAllByDivisionIdsArr([
                  roleAssignment.entityId,
                ])
              ).map((child) => child.id);
              departmentsIds.push(...childrenIds);
              break;
            case EUserAssignment.DEPARTMENT:
              departmentsIds.push(roleAssignment.entityId);

              if (view) {
                const department = await this.departmentRepository.findOne(
                  roleAssignment.entityId,
                );
                if (department.divisionId) {
                  divisionsIds.push(department.divisionId);
                }
              }
              break;
          }
        }
      }
    }

    return { divisionsIds, departmentsIds };
  }

  async transitionToNewFlow() {
    const transaction = await this.sequelize.transaction();
    try {
      const activities =
        await this.activityRepository.findActivitiesWithRelations(transaction);

      const activitiesToDelete = [];
      const activitiesToUpdate = [];
      const operationalPlansToDelete = [];

      for (const activity of activities) {
        if (!activity.activitiesToOperationPlans.length) {
          activitiesToDelete.push(activity.id);
          continue;
        }

        if (activity.activitiesToOperationPlans.length > 1) {
          const ids = activity.activitiesToOperationPlans.map(
            (op) => op.operationPlanId,
          );
          activitiesToDelete.push(activity.id);
          operationalPlansToDelete.push(...ids);
          continue;
        }

        if (activity.activitiesToOperationPlans.length === 1) {
          const operationalPlan = await this.operationPlanRepository.findOne(
            activity.activitiesToOperationPlans[0].operationPlanId,
          );

          if (!operationalPlan) {
            activitiesToDelete.push(activity.id);
            continue;
          }

          if (
            operationalPlansToDelete.includes(operationalPlan._id.toString())
          ) {
            activitiesToDelete.push(activity.id);
            continue;
          }

          if (operationalPlan.entityType === 'Division') {
            activitiesToUpdate.push({
              activityId: activity.id,
              divisionId: operationalPlan.entityId,
            });
            continue;
          }

          if (operationalPlan.entityType === 'Department') {
            activitiesToUpdate.push({
              activityId: activity.id,
              departmentId: operationalPlan.entityId,
            });
          }
        }
      }

      await this.activityRepository.deleteMany(activitiesToDelete, transaction);

      for (const item of activitiesToUpdate) {
        const activityToUpdate = activities.find(
          (activity) => activity.id === item.activityId,
        );

        if (activityToUpdate) {
          await activityToUpdate.update({
            responsibleDivisionId: item.divisionId ? item.divisionId : null,
            responsibleDepartmentId: item.departmentId
              ? item.departmentId
              : null,
          });
        }
      }

      await this.operationPlanRepository.deleteMany(operationalPlansToDelete);

      await transaction.commit();

      this.logger.log('OPS_TO_DELETE', { list: operationalPlansToDelete });
      this.logger.log('ACTIVITIES_TO_DELETE', { list: activitiesToDelete });
      this.logger.log('ACTIVITIES_TO_UPDATE', { list: activitiesToUpdate });
    } catch (error) {
      await transaction.rollback();
      this.logger.error('ERROR_WHILE_ACTIVITIES_TRANSITION', error);
    }
  }
}
