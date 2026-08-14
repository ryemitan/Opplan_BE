import { Column, DataType, Default, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'md_top_info', timestamps: false })
export class MdTopInfoModel extends Model {
  @Column({ field: 'Year', type: DataType.INTEGER })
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

  @Column(DataType.INTEGER)
  division_id?: number;

  @Column(DataType.INTEGER)
  department_id?: number;

  @Column({ field: 'Name', type: DataType.STRING })
  name?: string;

  @Column({ field: 'Job Title', type: DataType.STRING })
  jobTitle?: string;

  @Column(DataType.BIGINT)
  subactivities?: number;
}
