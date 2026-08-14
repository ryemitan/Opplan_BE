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
  tableName: 'dashboard_objective_data',
  createdAt: 'created_at',
  updatedAt: false,
  timestamps: true,
})
export class DashboardObjectiveDataModel extends Model {
  @PrimaryKey
  @Default(Sequelize.literal('gen_random_uuid()'))
  @Column(DataType.TEXT)
  id: string;

  @Column(DataType.TEXT)
  opplan_id: string;

  @Column(DataType.DATE)
  created_at: Date;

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

  @Column(DataType.INTEGER)
  division_id?: number;

  @Column(DataType.INTEGER)
  department_id?: number;

  @Column(DataType.INTEGER)
  main_objective_id?: number;

  @Column(DataType.TEXT)
  main_objective_name?: string;

  @Column(DataType.INTEGER)
  main_objective_tier?: number;

  // AOP-6963: the managed tier.id resolved from `main_objective_tier`
  // (an objective assessment_level id), so it agrees with the OP-side `tier_id`.
  @Column(DataType.INTEGER)
  main_objective_tier_id?: number;

  @Column(DataType.INTEGER)
  child_objective_id?: number;

  @Column(DataType.TEXT)
  child_objective_name?: string;

  @Column(DataType.INTEGER)
  child_objective_tier?: number;

  // AOP-6963: the managed tier.id resolved from `child_objective_tier`.
  @Column(DataType.INTEGER)
  child_objective_tier_id?: number;

  @Default(0)
  @Column(DataType.INTEGER)
  child_objective_key_activities_count?: number;

  @Default(0)
  @Column(DataType.INTEGER)
  child_objective_initiatives_count?: number;

  @Default(0)
  @Column(DataType.INTEGER)
  child_objective_programmes_count?: number;

  @Default(0)
  @Column(DataType.INTEGER)
  child_objective_activities_count?: number;

  @Default(0)
  @Column(DataType.INTEGER)
  child_objective_projects?: number;
}
