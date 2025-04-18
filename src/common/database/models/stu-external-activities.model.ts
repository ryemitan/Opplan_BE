import {
  Table,
  Column,
  Model,
  DataType,
} from 'sequelize-typescript';

@Table({ tableName: 'stu_external_activities', timestamps: false })
export class StuExternalActivitiesModel extends Model {
  @Column(DataType.BOOLEAN)
  tier_1?: boolean;

  @Column(DataType.BOOLEAN)
  tier_175?: boolean;

  @Column(DataType.BOOLEAN)
  tier_2?: boolean;

  @Column(DataType.BOOLEAN)
  tier_3?: boolean;

  @Column(DataType.TEXT)
  email?: string;

  @Column(DataType.INTEGER)
  year?: number;

  @Column(DataType.BIGINT)
  activities_count?: number;

  @Column(DataType.BIGINT)
  total_count?: number;

  @Column(DataType.DECIMAL)
  percentage?: number;

  @Column(DataType.STRING(255))
  status?: string;

  @Column(DataType.DECIMAL)
  percentage_status?: number;
}
