import { EActivityType } from '@common/enums/activity-type.enum';
import { IFullDbActivity } from '@modules/activity/interfaces/full-db-activity.interface';
import { plainToInstance } from 'class-transformer';
import { EActivityResponsibleType } from '@modules/activity/enums/activity-responsible-type.enum';

export class ActivityEntity {
  id: number;
  name: string;
  type: EActivityType;
  responsibleList: ActivityResponsibleEntity[];
  parent: ActivityEntity | null;

  static fromFullDbActivity(fullDbActivity: IFullDbActivity): ActivityEntity {
    const responsibleList: ActivityResponsibleEntity[] = [];

    for (const responsibleDepartment of fullDbActivity.responsibleDepartments) {
      responsibleList.push(
        plainToInstance(ActivityResponsibleEntity, {
          id: responsibleDepartment.id,
          type: EActivityResponsibleType.DEPARTMENT,
          name: responsibleDepartment.shortName,
        } satisfies ActivityResponsibleEntity),
      );
    }
    for (const responsibleDivision of fullDbActivity.responsibleDivisions) {
      responsibleList.push(
        plainToInstance(ActivityResponsibleEntity, {
          id: responsibleDivision.id,
          type: EActivityResponsibleType.DIVISION,
          name: responsibleDivision.shortName,
        } satisfies ActivityResponsibleEntity),
      );
    }

    return plainToInstance(ActivityEntity, {
      id: fullDbActivity.id,
      name: fullDbActivity.name,
      type: fullDbActivity.type,
      parent: fullDbActivity.parent
        ? plainToInstance(ActivityEntity, fullDbActivity.parent)
        : null,
      responsibleList,
    } satisfies ActivityEntity);
  }
}

export class ActivityResponsibleEntity {
  id: number;
  type: EActivityResponsibleType;
  name: string;
}
