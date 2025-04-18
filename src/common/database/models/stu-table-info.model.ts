import {
  Table,
  Column,
  Model,
  DataType,
} from 'sequelize-typescript';

@Table({ tableName: 'stu_table_info', timestamps: false })
export class StuTableInfoModel extends Model {
  @Column(DataType.BOOLEAN)
  tier_1?: boolean;

  @Column(DataType.BOOLEAN)
  tier_175?: boolean;

  @Column(DataType.BOOLEAN)
  tier_2?: boolean;

  @Column(DataType.BOOLEAN)
  tier_3?: boolean;

  @Column(DataType.INTEGER)
  year?: number;

  @Column(DataType.TEXT)
  email?: string;

  @Column(DataType.STRING(255))
  description?: string;

  @Column(DataType.DATEONLY)
  target_date?: Date;

  @Column(DataType.STRING(255))
  department?: string;

  @Column(DataType.STRING(255))
  overdue?: string;

  @Column(DataType.BIGINT)
  rank?: number;
}
