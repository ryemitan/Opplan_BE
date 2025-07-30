import { Column, Model, Table, HasMany } from 'sequelize-typescript';
import { ActivityDuplicationGroup } from './activity-duplication-group.model';

@Table({ tableName: 'activity_duplicate' })
export class ActivityDuplicate extends Model {
  @Column
  keyActivityName: string;

  @Column
  stepDescription: string;

  @HasMany(() => ActivityDuplicationGroup)
  groups: ActivityDuplicationGroup[];
}
