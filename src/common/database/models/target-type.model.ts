import { Column, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'target_type' })
export class TargetType extends Model {
  @Column({ unique: true })
  title: string;

  @Column({ unique: false })
  dataType: string;
}
