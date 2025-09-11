import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { WorkEntity } from './work-entity.model';

@Table({ tableName: 'work_entities_to_operation_plans' })
export class WorkEntitiesToOperationPlans extends Model {
  @ForeignKey(() => WorkEntity)
  @Column({ allowNull: false })
  workEntityId: number;

  @Column({ allowNull: false })
  operationPlanId: string;
}
