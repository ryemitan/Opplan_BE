import { Column, DataType, Default, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'md_table_info', timestamps: false })
export class MdTableInfoModel extends Model {
  @Column(DataType.INTEGER)
  year?: number;

  @Column(DataType.STRING)
  status?: string;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_1?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_25?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_2?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_3?: boolean;

  @Column(DataType.INTEGER)
  tier_id?: number;

  @Column(DataType.STRING)
  email?: string;

  @Column(DataType.STRING)
  step_name?: string;

  @Column(DataType.DATE)
  target_date?: Date;

  @Column(DataType.INTEGER)
  division_id?: number;

  @Column(DataType.INTEGER)
  department_id?: number;

  @Column(DataType.STRING)
  department_name?: string;

  @Column(DataType.STRING)
  division_name?: string;

  @Column(DataType.STRING)
  step_status?: string;
}
