import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Department } from '@common/database/models/department.model';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { WorkProgram } from './work-program.model';

@Table({ tableName: 'work_programs_to_departments' })
export class WorkProgramToDepartment extends Model<
  InferAttributes<WorkProgramToDepartment>,
  InferCreationAttributes<WorkProgramToDepartment>
> {
  @ForeignKey(() => WorkProgram)
  @Column
  workProgramId: number;

  @ForeignKey(() => Department)
  @Column
  departmentId: number;
}
