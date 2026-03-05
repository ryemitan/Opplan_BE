import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Division } from '@common/database/models/division.model';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { Objective } from '@common/database/models/objective.model';

@Table({ tableName: 'objectives_to_divisions' })
export class ObjectiveToDivision extends Model<
  InferAttributes<ObjectiveToDivision>,
  InferCreationAttributes<ObjectiveToDivision>
> {
  @ForeignKey(() => Objective)
  @Column
  objectiveId: number;

  @ForeignKey(() => Division)
  @Column
  divisionId: number;

  @BelongsTo(() => Objective)
  objective: Objective;
}
