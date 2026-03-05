import {
  AllowNull,
  Column,
  DataType,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'md_objectives',
  timestamps: false,
})
export class MdObjectiveModel extends Model<MdObjectiveModel> {
  @AllowNull
  @Column(DataType.INTEGER)
  year?: number;

  @AllowNull
  @Column(DataType.STRING(50))
  status?: string;

  @AllowNull
  @Column(DataType.TEXT)
  email?: string;

  @AllowNull
  @Column(DataType.INTEGER)
  department_id?: number;

  @AllowNull
  @Column(DataType.INTEGER)
  division_id?: number;

  @AllowNull
  @Column(DataType.TEXT)
  child_objective_name?: string;

  @AllowNull
  @Column(DataType.STRING(255))
  child_objective_tier?: string;

  @AllowNull
  @Column(DataType.INTEGER)
  child_objective_key_activities_count?: number;

  @AllowNull
  @Column(DataType.INTEGER)
  child_objective_initiatives_count?: number;

  @AllowNull
  @Column(DataType.INTEGER)
  child_objective_programmes_count?: number;

  @AllowNull
  @Column(DataType.INTEGER)
  child_objective_activities_count?: number;

  @AllowNull
  @Column(DataType.INTEGER)
  child_objective_projects?: number;
}
