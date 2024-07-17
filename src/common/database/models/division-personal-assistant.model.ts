import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { User } from '@common/database/models/user.model';
import { Division } from '@common/database/models/division.model';

@Table({ tableName: 'division_personal_assistant' })
export class DivisionPersonalAssistant extends Model {
  @ForeignKey(() => Division)
  @Column
  divisionId: number;

  @ForeignKey(() => User)
  @Column
  userId: number;
}
