import {
  AllowNull,
  Column,
  DataType,
  Default,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'hd_total_activities',
  timestamps: false,
})
export class HdTotalActivitiesModel extends Model<HdTotalActivitiesModel> {
  @AllowNull
  @Column({ field: 'year', type: DataType.INTEGER })
  year?: number;

  @AllowNull
  @Column(DataType.TEXT)
  status?: string;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_1!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_175!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_2!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_3!: boolean;

  @AllowNull
  @Column(DataType.TEXT)
  email?: string;

  @AllowNull
  @Column(DataType.INTEGER)
  department_id?: number;

  @AllowNull
  @Column(DataType.TEXT)
  step_status?: string;

  @AllowNull
  @Column(DataType.DECIMAL)
  percentage_status?: number;
}
