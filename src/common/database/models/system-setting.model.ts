import { Column, DataType, Model, Table, Unique } from 'sequelize-typescript';

@Table({ tableName: 'system_settings' })
export class SystemSetting extends Model {
  @Unique
  @Column(DataType.STRING)
  key: string;

  @Column(DataType.TEXT)
  value: string;
}
