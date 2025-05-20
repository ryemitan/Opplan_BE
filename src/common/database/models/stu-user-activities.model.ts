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
  // should be not primary key
  @Default(Sequelize.literal('gen_random_uuid()'))
  @Column({
    type: DataType.TEXT,
    primaryKey: false,
  })
  id: string;

  // required to fix ORM issue
  @Column({
    primaryKey: true,
  })
  _id: string;

  @Column(DataType.INTEGER)
  year?: number;

  @Column(DataType.TEXT)
  status?: string;

  @Column(DataType.BOOLEAN)
  tier_1?: boolean;

  @Column(DataType.BOOLEAN)
  tier_175?: boolean;

  @Column(DataType.BOOLEAN)
  tier_2?: boolean;

  @Column(DataType.BOOLEAN)
  tier_3?: boolean;

  @Column(DataType.STRING(255))
  email?: string;

  @Column(DataType.DECIMAL)
  percentage?: number;

  @Column(DataType.BIGINT)
  total_count?: number;

  @Column(DataType.DECIMAL)
  percentage_status?: number;

  @Column(DataType.STRING(255))
  step_status?: string;
}
