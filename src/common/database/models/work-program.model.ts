import { BelongsToMany, Column, Model, Table } from 'sequelize-typescript';
import { Department } from './department.model';
import { Division } from './division.model';
import { WorkProgramToDepartment } from './work-programs-to-departments.model';
import { WorkProgramToDivision } from './work-programs-to-divisions.model';
import { Subsidiary } from './subsidiary.model';
import { WorkProgramToSubsidiary } from './work-programs-to-subsidiaries.model';

@Table({ tableName: 'work_program' })
export class WorkProgram extends Model {
  @Column({ allowNull: false, primaryKey: true, autoIncrement: true })
  id: number;

  @Column({ allowNull: false, unique: true })
  name: string;

  @BelongsToMany(() => Department, () => WorkProgramToDepartment)
  departments: Department[];

  @BelongsToMany(() => Division, () => WorkProgramToDivision)
  divisions: Division[];

  @BelongsToMany(() => Subsidiary, () => WorkProgramToSubsidiary)
  subsidiaries: Subsidiary[];
}
