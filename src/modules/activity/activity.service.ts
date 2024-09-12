import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CreateActivityDto,
  SetActivitiResponsibleDto,
} from './dto/create-activity.dto';
import { ActivityRepository } from '@modules/activity/repositories/activity-repository';
import { EActivityResponsibleType } from '@modules/activity/enums/activity-responsible-type.enum';
import {
  EActivityType,
  EResponsibleEntityType,
} from '@common/enums/activity-type.enum';
import { ActivityEntity } from '@modules/activity/entities/activity.entity';
import { GetActivitiesFilterDto } from '@modules/activity/dto/get-activities-filter.dto';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { ACTIVITY_ERROR_VOCABULARY } from '@common/error-vocabularies/activity.error.vocabulary';
import { UpdateActivityDto } from '@modules/activity/dto/update-activity.dto';
import { ActivityToOperationPlansRepository } from '@modules/activity/repositories/activity-to-operation-plans-repository';
import { Transaction } from 'sequelize/types';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanComponentService } from '@modules/operation-plan-components/operation-plan-component.service';

@Injectable()
export class ActivityService {
  constructor(
    private activityRepository: ActivityRepository,
    private activityToOperationPlansRepository: ActivityToOperationPlansRepository,
    private logger: AppLogger,
    private operationPlanComponentService: OperationPlanComponentService,
  ) {}

  async create(dto: CreateActivityDto) {
    const { name, type, parentId, responsibleList } = dto;

    const foundActivity =
      await this.activityRepository.getActivityIdByNameCaseInsensitive(name);

    if (foundActivity) {
      throw new ConflictException(
        ACTIVITY_ERROR_VOCABULARY.NOT_UNIQUE_NAME.message,
      );
    }

    if (parentId) {
      await this.validateActivityParent(parentId, type);
    }

    const { departmentIds, divisionIds } =
      this.mapResponsibleListToDepartmentDivisionIds(responsibleList);

    await this.activityRepository.create({
      name,
      type: type,
      parentId,
      departmentIds,
      divisionIds,
    });
  }

  async findMany(
    filter: GetActivitiesFilterDto,
  ): Promise<IPaginationOutput<ActivityEntity>> {
    const { rows, count } =
      await this.activityRepository.getFullActivities(filter);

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
    responsibleEntityType: EResponsibleEntityType;
    responsibleEntityId: number;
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

  async findOne(id: number): Promise<ActivityEntity> {
    const activityFromDb =
      await this.activityRepository.getFullActivityById(id);

    if (!activityFromDb) {
      throw new NotFoundException(
        ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
      );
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

  async update(id: number, dto: UpdateActivityDto): Promise<void> {
    // Check if exist
    const activity = await this.findOne(id);
    const { name, type, parentId, responsibleList } = dto;

    const foundActivity =
      await this.activityRepository.getActivityIdByNameCaseInsensitive(name);

    // Check if we found not the same Activity
    if (foundActivity && foundActivity.id !== id) {
      throw new ConflictException(
        ACTIVITY_ERROR_VOCABULARY.NOT_UNIQUE_NAME.message,
      );
    }

    if (parentId) {
      await this.validateActivityParent(parentId, type);
    }
    const { departmentIds, divisionIds } =
      this.mapResponsibleListToDepartmentDivisionIds(responsibleList);

    await this.activityRepository.update(id, {
      name,
      type: type,
      parentId,
      departmentIds,
      divisionIds,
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

  async assignActivityToOP(
    activityIds: number[],
    operationPlanId: string,
    transaction?: Transaction,
  ) {
    const data = activityIds.map((id) => {
      return {
        activityId: id,
        operationPlanId,
      };
    });

    const activitiesInDb = await this.findManyByIds(activityIds);

    if (activityIds.length === activitiesInDb.length) {
      await this.activityToOperationPlansRepository.bulkCreate(
        data,
        transaction,
      );
    } else {
      this.logger.error('Failed to assign activity', {
        activityIds,
        operationPlanId,
      });
    }
  }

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

  async delete(id: number): Promise<void> {
    // Check if exist
    await this.findOne(id);

    const isAssigned = await this.checkIsActivityAssignedToOP(id);

    if (isAssigned) {
      throw new BadRequestException(
        ACTIVITY_ERROR_VOCABULARY.ACTIVITY_CAN_BE_DELETED,
      );
    }

    return await this.activityRepository.delete(id);
  }

  private mapResponsibleListToDepartmentDivisionIds(
    responsibleList: SetActivitiResponsibleDto[],
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    for (const responsible of responsibleList) {
      if (responsible.type === EActivityResponsibleType.DEPARTMENT) {
        departmentIds.push(responsible.id);
        continue;
      }
      if (responsible.type === EActivityResponsibleType.DIVISION) {
        divisionIds.push(responsible.id);
      }
    }

    return { departmentIds, divisionIds };
  }

  private async validateActivityParent(
    parentActivityId: number,
    activityType: EActivityType,
  ): Promise<void> {
    const parentActivity =
      await this.activityRepository.getFullActivityById(parentActivityId);

    if (!parentActivity) {
      throw new NotFoundException(
        ACTIVITY_ERROR_VOCABULARY.PARENT_ACTIVITY_NOT_FOUND.message,
      );
    }

    if (activityType === EActivityType.ACTIVITY) {
      if (
        parentActivity.type !== EActivityType.PROGRAMME &&
        parentActivity.type !== EActivityType.INITIATIVE
      ) {
        throw new BadRequestException(
          ACTIVITY_ERROR_VOCABULARY.WRONG_PARENT_ACTIVITY_TYPE.message,
        );
      }
    }

    if (activityType === EActivityType.PROGRAMME) {
      if (parentActivity.type !== EActivityType.INITIATIVE) {
        throw new BadRequestException(
          ACTIVITY_ERROR_VOCABULARY.WRONG_PARENT_ACTIVITY_TYPE.message,
        );
      }
    }

    if (activityType === EActivityType.INITIATIVE) {
      throw new BadRequestException(
        ACTIVITY_ERROR_VOCABULARY.INITIATIVE_ACTIVITY_SHOULD_NOT_HAVE_PARENTS.message,
      );
    }
  }
}
