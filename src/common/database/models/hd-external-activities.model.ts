import {
  AllowNull,
  Column,
  DataType,
  Default,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'hd_external_activities',
  timestamps: false,
})
export class HdExternalActivityModel extends Model<HdExternalActivityModel> {
  @Column(DataType.INTEGER)
  year!: number;

  @Column(DataType.TEXT)
  status!: string;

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

  @Column(DataType.TEXT)
  email!: string;

  @AllowNull
  @Column(DataType.BIGINT)
  department_id?: number;

  @Column(DataType.DECIMAL)
  percentage!: number;

  @Column(DataType.BIGINT)
  activities_count?: number;

  @Column(DataType.BIGINT)
  total_count!: number;

  @Column(DataType.TEXT)
  step_status!: string;

  @Column(DataType.DECIMAL)
  percentage_status!: number;
}
