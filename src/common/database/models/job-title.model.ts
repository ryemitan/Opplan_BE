import { Column, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'job_title' })
export class JobTitle extends Model {
  @Column
  shortName: string;

  @Column
  fullName: string;
}
