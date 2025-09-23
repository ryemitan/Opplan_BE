import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { WorkEntityType } from './work-entity-type.model';
import { WorkEntitiesToOperationPlans } from './work-entities-to-operation-plans.model';

@Table({ tableName: 'work_entity' })
export class WorkEntity extends Model<
  InferAttributes<WorkEntity>,
  InferCreationAttributes<WorkEntity>
> {
  @ForeignKey(() => WorkEntityType)
  @Column({ type: DataType.INTEGER, allowNull: false })
  typeId: number;

  @Column({
    field: 'path',
    type: DataType.STRING,
    allowNull: false,
  })
  path: string;

  @Column({
    field: 'name',
    type: DataType.STRING,
    allowNull: false,
  })
  name: string;

  @BelongsTo(() => WorkEntityType, 'typeId')
  type!: WorkEntityType;

  @ForeignKey(() => Division)
  @Column({ allowNull: true })
  responsibleDivisionId?: number | null;

  @ForeignKey(() => Department)
  @Column({ allowNull: true })
  responsibleDepartmentId?: number | null;

  @BelongsTo(() => Division, 'responsibleDivisionId')
  responsibleDivision?: Division;

  @BelongsTo(() => Department, 'responsibleDepartmentId')
  responsibleDepartment?: Department;

  @HasMany(() => WorkEntitiesToOperationPlans)
  workEntitiesToOperationPlans: WorkEntitiesToOperationPlans[];
}
