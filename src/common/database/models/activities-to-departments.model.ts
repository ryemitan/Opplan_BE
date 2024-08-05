import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Activity } from '@common/database/models/activity.model';
import { Department } from '@common/database/models/department.model';
import { EActivityToDepartmentDivisionRelationStatus } from '@common/enums/activity-to-department-division-relation-status.enum';
import { InferAttributes, InferCreationAttributes } from 'sequelize';

@Table({ tableName: 'activities_to_departments' })
export class ActivityToDepartment extends Model<
  InferAttributes<ActivityToDepartment>,
  InferCreationAttributes<ActivityToDepartment>
> {
  @ForeignKey(() => Activity)
  @Column
  activityId: number;

  @ForeignKey(() => Department)
  @Column
  departmentId: number;

  @Column({ defaultValue: EActivityToDepartmentDivisionRelationStatus.ACTIVE })
  relationStatus: EActivityToDepartmentDivisionRelationStatus;
}
