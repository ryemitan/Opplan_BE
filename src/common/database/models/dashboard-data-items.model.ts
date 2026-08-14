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
  tableName: 'dashboard_items_data',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
})
export class DashboardItemsDataModel extends Model {
  @PrimaryKey
  @Default(Sequelize.literal('gen_random_uuid()'))
  @Column(DataType.TEXT)
  id: string;

  @Column(DataType.TEXT)
  opplan_id: string;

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
  department_id: number;

  @Default(null)
  @Column(DataType.INTEGER)
  parent_object_id: number;

  @Default(null)
  @Column(DataType.INTEGER)
  object_id: number;

  @Column(DataType.TEXT)
  object_name?: string;

  @Column(DataType.DECIMAL)
  object_budget?: number;

  @Column(DataType.TEXT)
  object_status?: string;

  @Column(DataType.INTEGER)
  step_count?: number;

  @Column(DataType.TEXT)
  type?: string;

  @Column(DataType.DATE)
  created_at?: Date;

  @Column(DataType.DATE)
  updated_at?: Date;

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
}
