import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { WorkEntity } from './work-entity.model';

@Table({ tableName: 'work_entity_step' })
export class WorkEntityStep extends Model {
  @Column({ allowNull: false })
  documentId: string;

  @ForeignKey(() => WorkEntity)
  @Column({ allowNull: false })
  workEntityId: number;

  @BelongsTo(() => WorkEntity)
  workEntity: WorkEntity;
}
