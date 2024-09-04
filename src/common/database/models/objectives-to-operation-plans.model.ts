import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Objective } from '@common/database/models/objective.model';

@Table({ tableName: 'objectives_to_operation_plans' })
export class ObjectivesToOperationPlans extends Model {
  @ForeignKey(() => Objective)
  @Column({ allowNull: false })
  objectiveId: number;

  @Column({ allowNull: false })
  operationPlanId: string;
}
