import {
  Column,
  DataType,
  Default,
  Model,
  PrimaryKey,
  Sequelize,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'dashboard_data',
  createdAt: 'created_at',
  updatedAt: false,
  timestamps: true,
})
export class DashboardDataModel extends Model {
  @PrimaryKey
  @Default(Sequelize.literal('gen_random_uuid()'))
  @Column(DataType.TEXT)
  id: string;

  @Column(DataType.TEXT)
  opplan_id: string;

  @Column(DataType.DATE)
  created_at?: Date;

  @Column(DataType.TEXT)
  status?: string;

  @Column(DataType.TEXT)
  title?: string;

  @Column(DataType.INTEGER)
  year?: number;

  @Column(DataType.TEXT)
  entity_type?: string;

  @Column(DataType.INTEGER)
  entity_id?: number;

  @Default(null)
  @Column(DataType.INTEGER)
  division_id?: number;

  @Default(null)
  @Column(DataType.INTEGER)
  department_id?: number;

  @Column(DataType.INTEGER)
  activity_id?: number;

  @Column(DataType.INTEGER)
  total_expenses?: number;

  @Column(DataType.TEXT)
  step_name?: string;

  @Column(DataType.DECIMAL)
  step_budget?: number;

  @Default(null)
  @Column(DataType.INTEGER)
  step_id?: number;

  @Default(null)
  @Column(DataType.DECIMAL)
  budget_spent?: number;

  @Column(DataType.TEXT)
  step_status?: string;

  @Column(DataType.ARRAY(DataType.INTEGER))
  manpower_ids?: number[];

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_1: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_25: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_2: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_3: boolean;

  @Column(DataType.INTEGER)
  tier_id?: number;

  @Column(DataType.DATEONLY)
  target_date?: Date;

  @Column(DataType.INTEGER)
  timeline?: number;
}
