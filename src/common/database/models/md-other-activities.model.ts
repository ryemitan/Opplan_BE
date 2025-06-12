import { Column, DataType, Default, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'md_other_activities', timestamps: false })
export class MdOtherActivitiesModel extends Model {
  @Column(DataType.INTEGER)
  year?: number;

  @Column(DataType.STRING)
  status?: string;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_1?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_175?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_2?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_3?: boolean;

  @Column(DataType.STRING)
  email?: string;

  @Column(DataType.INTEGER)
  department_id?: number;

  @Column(DataType.INTEGER)
  division_id?: number;

  @Column(DataType.STRING)
  step_status?: string;

  @Column(DataType.BIGINT)
  percentage?: number;

  @Column(DataType.BIGINT)
  total_count?: number;

  @Column(DataType.DECIMAL)
  percentage_status?: number;
}
