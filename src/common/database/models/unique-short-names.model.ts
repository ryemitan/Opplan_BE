import { Column, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'unique_short_names' })
export class UniqueShortNames extends Model {
  @Column({ allowNull: false, unique: true })
  shortName: string;
}
