import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { User } from '@common/database/models/user.model';

@Table({ tableName: 'unit' })
export class Unit extends Model<
  InferAttributes<Unit>,
  InferCreationAttributes<Unit>
> {
  @Column
  shortName: string;

  @Column
  fullName: string;

  @ForeignKey(() => Division)
  @Column({ allowNull: true })
  divisionId?: number;

  @ForeignKey(() => Department)
  @Column({ allowNull: true })
  departmentId?: number;

  @ForeignKey(() => User)
  @Column({ allowNull: true })
  headOfUnitId?: number;

  @BelongsTo(() => Division)
  division?: Division;

  @BelongsTo(() => Department)
  department?: Department;

  @BelongsTo(() => User)
  headOfUnit?: User;
}
