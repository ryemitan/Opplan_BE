import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { WorkProgram } from './work-program.model';
import { Division } from './division.model';

@Table({ tableName: 'work_programs_to_divisions' })
export class WorkProgramToDivision extends Model<
  InferAttributes<WorkProgramToDivision>,
  InferCreationAttributes<WorkProgramToDivision>
> {
  @ForeignKey(() => WorkProgram)
  @Column
  workProgramId: number;

  @ForeignKey(() => Division)
  @Column
  divisionId: number;
}
