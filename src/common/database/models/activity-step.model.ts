import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Activity } from '@common/database/models/activity.model';

@Table({ tableName: 'activity_step' })
export class ActivityStep extends Model {
  @Column({ allowNull: false })
  documentId: string;

  @ForeignKey(() => Activity)
  @Column({ allowNull: false })
  activityId: number;

  @BelongsTo(() => Activity)
  activity: Activity;
}
