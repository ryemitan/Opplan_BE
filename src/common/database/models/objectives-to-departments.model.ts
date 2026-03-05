import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Department } from '@common/database/models/department.model';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { Objective } from '@common/database/models/objective.model';

@Table({ tableName: 'objectives_to_departments' })
export class ObjectiveToDepartment extends Model<
  InferAttributes<ObjectiveToDepartment>,
  InferCreationAttributes<ObjectiveToDepartment>
> {
  @ForeignKey(() => Objective)
  @Column
  objectiveId: number;

  @ForeignKey(() => Department)
  @Column
  departmentId: number;

  @BelongsTo(() => Objective)
  objective: Objective;
}
