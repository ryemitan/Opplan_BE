import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Measure } from '@common/database/models/measure.model';

@Table({ tableName: 'measure_to_operation_plan' })
export class MeasureToOperationPlan extends Model {
  @ForeignKey(() => Measure)
  @Column({ allowNull: false })
  measureId: number;

  @Column({ allowNull: false })
  operationPlanId: string;
}
