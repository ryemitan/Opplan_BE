import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Activity } from '@common/database/models/activity.model';
import { EActivityToDepartmentDivisionRelationStatus } from '@common/enums/activity-to-department-division-relation-status.enum';
import { Division } from '@common/database/models/division.model';
import { InferAttributes, InferCreationAttributes } from 'sequelize';

@Table({ tableName: 'activities_to_divisions' })
export class ActivityToDivision extends Model<
  InferAttributes<ActivityToDivision>,
  InferCreationAttributes<ActivityToDivision>
> {
  @ForeignKey(() => Activity)
  @Column
  activityId: number;

  @ForeignKey(() => Division)
  @Column
  divisionId: number;

  @Column({ defaultValue: EActivityToDepartmentDivisionRelationStatus.ACTIVE })
  relationStatus: EActivityToDepartmentDivisionRelationStatus;
}
