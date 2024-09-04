import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Activity } from '@common/database/models/activity.model';

@Table({ tableName: 'activities_to_operation_plans' })
export class ActivitiesToOperationPlans extends Model {
  @ForeignKey(() => Activity)
  @Column({ allowNull: false })
  activityId: number;

  @Column({ allowNull: false })
  operationPlanId: string;
}
