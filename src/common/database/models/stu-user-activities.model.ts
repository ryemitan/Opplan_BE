import {
  Column,
  DataType,
  Default,
  Model,
  PrimaryKey,
  Sequelize,
  Table,
} from 'sequelize-typescript';

@Table({ tableName: 'stu_user_activities', timestamps: false })
export class StuUserActivitiesModel extends Model {
  @Column(DataType.INTEGER)
  year?: number;

  @Column(DataType.BOOLEAN)
  tier_1?: boolean;

  @Column(DataType.BOOLEAN)
  tier_25?: boolean;

  @Column(DataType.BOOLEAN)
  tier_2?: boolean;

  @Column(DataType.BOOLEAN)
  tier_3?: boolean;

  @Column(DataType.INTEGER)
  tier_id?: number;

  @Column(DataType.STRING(255))
  email?: string;

  @Column(DataType.STRING(255))
  step_status?: string;

  @Column(DataType.BIGINT)
  total_count?: number;
}
