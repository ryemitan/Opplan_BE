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
  tier_25!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_2!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_3!: boolean;

  @Column(DataType.INTEGER)
  tier_id?: number;

  @Column(DataType.TEXT)
  email!: string;

  @AllowNull
  @Column(DataType.BIGINT)
  department_id?: number;

  @Column(DataType.BIGINT)
  total_count!: number;

  @Column(DataType.TEXT)
  step_status!: string;
}
