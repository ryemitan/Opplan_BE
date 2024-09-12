import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { TargetType } from '@common/database/models/target-type.model';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';

@Table({ tableName: 'measure' })
export class Measure extends Model {
  @ForeignKey(() => TargetType)
  @Column({ allowNull: false })
  targetTypeId: number;

  @Column({ allowNull: false })
  measureId: string;

  @Column({ allowNull: false, unique: true })
  measureName: string;

  @Column({ allowNull: true })
  description: string;

  @BelongsTo(() => TargetType)
  targetType: TargetType;

  @HasMany(() => MeasureToOperationPlan)
  measureToOperationPlan: MeasureToOperationPlan[];
}
