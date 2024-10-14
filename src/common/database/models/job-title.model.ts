import { User } from '@common/database/models/user.model';
import { Column, HasMany, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'job_title' })
export class JobTitle extends Model {
  @Column({ unique: true })
  shortName: string;

  @Column({ unique: true })
  fullName: string;

  @HasMany(() => User)
  users: User[];
}
