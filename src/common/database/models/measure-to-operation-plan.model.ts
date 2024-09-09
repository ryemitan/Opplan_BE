import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Objective } from '@common/database/models/objective.model';

@Table({ tableName: 'measure_to_operation_plan' })
export class MeasureToOperationPlan extends Model {
  @ForeignKey(() => Objective)
  @Column({ allowNull: false })
  measureId: number;

  @Column({ allowNull: false })
  operationPlanId: string;
}
