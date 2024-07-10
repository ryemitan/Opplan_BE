import { Column, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'user' })
export class User extends Model {
  @Column
  firstName: string;

  @Column
  lastName: string;

  @Column({ allowNull: false })
  email: string;

  @Column({ defaultValue: true })
  isActive: boolean;
}
