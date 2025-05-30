import {
  AllowNull,
  Column,
  DataType,
  Default,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'hd_other_activities',
  timestamps: false,
})
export class HdOtherActivitiesModel extends Model<HdOtherActivitiesModel> {
  @AllowNull
  @Column(DataType.INTEGER)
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
  @Column(DataType.BIGINT)
  total_count?: number;

  @AllowNull
  @Column(DataType.DECIMAL)
  percentage?: number;

  @AllowNull
  @Column(DataType.TEXT)
  step_status?: string;

  @AllowNull
  @Column(DataType.DECIMAL)
  percentage_status?: number;
}
