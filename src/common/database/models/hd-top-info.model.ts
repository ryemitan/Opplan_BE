import {
  AllowNull,
  Column,
  DataType,
  Default,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'hd_top_info',
  timestamps: false,
})
export class HdTopInfoModel extends Model<HdTopInfoModel> {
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
  @Column(DataType.INTEGER)
  department_id?: number;

  @AllowNull
  @Column(DataType.TEXT)
  email?: string;

  @AllowNull
  @Column({ field: 'Name', type: DataType.TEXT })
  name?: string;

  @AllowNull
  @Column({ field: 'Job Title', type: DataType.TEXT })
  jobTitle?: string;

  @AllowNull
  @Column(DataType.BIGINT)
  activities?: number;
}
