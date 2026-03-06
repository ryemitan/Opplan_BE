import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { WorkProgram } from './work-program.model';
import { Subsidiary } from './subsidiary.model';

@Table({ tableName: 'work_programs_to_subsidiaries' })
export class WorkProgramToSubsidiary extends Model<
  InferAttributes<WorkProgramToSubsidiary>,
  InferCreationAttributes<WorkProgramToSubsidiary>
> {
  @ForeignKey(() => WorkProgram)
  @Column
  workProgramId: number;

  @ForeignKey(() => Subsidiary)
  @Column
  subsidiaryId: number;
}
