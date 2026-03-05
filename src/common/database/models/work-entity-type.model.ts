import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import { EActivityType } from '@common/enums/activity-type.enum';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { WorkEntity } from './work-entity.model';

@Table({ tableName: 'work_entity_type' })
export class WorkEntityType extends Model<
  InferAttributes<WorkEntityType>,
  InferCreationAttributes<WorkEntityType>
> {
  @Column({ type: DataType.TEXT, allowNull: false, unique: true })
  name: string;

  @HasMany(() => WorkEntity)
  workEntities?: WorkEntity[];
}
