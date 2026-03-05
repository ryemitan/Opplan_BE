import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
  Scopes,
} from 'sequelize-typescript';
import { ActivityDuplicate } from './activity-duplicate.model';

@Scopes(() => ({
  withDuplicate: {
    include: [{ model: ActivityDuplicate }],
  },
}))
@Table({ tableName: 'activity_duplication_group' })
export class ActivityDuplicationGroup extends Model {
  @ForeignKey(() => ActivityDuplicate)
  @Column
  activityDuplicateId: number;

  @Column({ allowNull: false })
  documentId: string;

  @Column({ allowNull: false, unique: true })
  stepId: number;

  @Column({ allowNull: false, defaultValue: false })
  isResolved: boolean;

  @BelongsTo(() => ActivityDuplicate)
  activityDuplicate: ActivityDuplicate;
}
