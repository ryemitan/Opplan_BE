import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateActivityDto } from './dto/create-activity.dto';
import { ActivityRepository } from '@modules/activity/repositories/activity-repository';
import { EActivityResponsibleType } from '@modules/activity/enums/activity-responsible-type.enum';
import { EActivityType } from '@common/enums/activity-type.enum';
import { ActivityEntity } from '@modules/activity/entities/activity.entity';
import { GetActivitiesFilterDto } from '@modules/activity/dto/get-activities-filter.dto';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';

@Injectable()
export class ActivityService {
  constructor(private activityRepository: ActivityRepository) {}

  async create(dto: CreateActivityDto) {
    const { name, type, parentId } = dto;

    if (parentId) {
      await this.validateActivityParent(parentId, type);
    }

    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    for (const responsible of dto.responsibleList) {
      if (responsible.type === EActivityResponsibleType.DEPARTMENT) {
        departmentIds.push(responsible.id);
        continue;
      }
      if (responsible.type === EActivityResponsibleType.DIVISION) {
        divisionIds.push(responsible.id);
      }
    }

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

  async findOne(id: number): Promise<ActivityEntity> {
    const activityFromDb =
      await this.activityRepository.getFullActivityById(id);

    return ActivityEntity.fromFullDbActivity(activityFromDb);
  }

  private async validateActivityParent(
    parentActivityId: number,
    activityType: EActivityType,
  ): Promise<void> {
    const parentActivity =
      await this.activityRepository.getFullActivityById(parentActivityId);

    if (!parentActivity) {
      throw new NotFoundException('Parent activity is not found');
    }

    if (activityType === EActivityType.ACTIVITY) {
      if (
        parentActivity.type !== EActivityType.PROGRAMME &&
        parentActivity.type !== EActivityType.INITIATIVE
      ) {
        throw new BadRequestException('Wrong parent activity type');
      }
    }

    if (activityType === EActivityType.PROGRAMME) {
      if (parentActivity.type !== EActivityType.INITIATIVE) {
        throw new BadRequestException('Wrong parent activity type');
      }
    }

    if (activityType === EActivityType.INITIATIVE) {
      throw new BadRequestException(
        `Activity with type ${EActivityType.INITIATIVE} should not have parents`,
      );
    }
  }
}
