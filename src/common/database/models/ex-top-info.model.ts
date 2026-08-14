import {
  AllowNull,
  Column,
  DataType,
  Default,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'ex_top_info',
  timestamps: false,
})
export class ExTopInfoModel extends Model<ExTopInfoModel> {
  @AllowNull
  @Column({ field: 'Year', type: DataType.INTEGER })
  year?: number;

  @AllowNull
  @Column(DataType.TEXT)
  status?: string;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_1!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_25!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_2!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_3!: boolean;

  @Column(DataType.INTEGER)
  tier_id?: number;

  @AllowNull
  @Column(DataType.TEXT)
  email?: string;

  @AllowNull
  @Column(DataType.INTEGER)
  department_id?: number;

  @AllowNull
  @Column(DataType.INTEGER)
  division_id?: number;

  @AllowNull
  @Column(DataType.INTEGER)
  cluster_id?: number;

  @AllowNull
  @Column(DataType.STRING)
  department_name?: string;

  @AllowNull
  @Column(DataType.STRING)
  division_name?: string;

  @AllowNull
  @Column(DataType.BIGINT)
  subactivities?: number;
}
