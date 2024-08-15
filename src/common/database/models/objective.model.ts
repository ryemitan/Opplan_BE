import {
  BelongsTo,
  BelongsToMany,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';

@Table({ tableName: 'objective' })
export class Objective extends Model<
  InferAttributes<Objective>,
  InferCreationAttributes<Objective>
> {
  @ForeignKey(() => AssessmentLevel)
  tierId: number;

  @Column({ unique: true })
  name: string;

  @BelongsTo(() => AssessmentLevel)
  tier?: AssessmentLevel;

  @BelongsToMany(() => Department, () => ObjectiveToDepartment)
  departments: Department[];

  @BelongsToMany(() => Division, () => ObjectiveToDivision)
  divisions: Division[];
}
