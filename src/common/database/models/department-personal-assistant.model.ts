import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { User } from '@common/database/models/user.model';
import { Department } from '@common/database/models/department.model';

@Table({ tableName: 'department_personal_assistant' })
export class DepartmentPersonalAssistant extends Model {
  @ForeignKey(() => Department)
  @Column
  departmentId: number;

  @ForeignKey(() => User)
  @Column
  userId: number;
}
