import { Column, Model, Table, HasMany } from 'sequelize-typescript';
import { ActivityDuplicationGroup } from './activity-duplication-group.model';

@Table({ tableName: 'activity_duplicate' })
export class ActivityDuplicate extends Model {
  @Column({ allowNull: false })
  keyActivityName: string;

  @Column({ allowNull: false })
  stepDescription: string;

  @HasMany(() => ActivityDuplicationGroup)
  groups: ActivityDuplicationGroup[];
}
