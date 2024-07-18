import { Column, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'job_title' })
export class JobTitle extends Model {
  @Column({ unique: true })
  shortName: string;

  @Column({ unique: true })
  fullName: string;
}
