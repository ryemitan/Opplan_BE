import { Column, Model, Table, DataType } from 'sequelize-typescript';

@Table({ tableName: 'operational_plan_recall' })
export class OPRecall extends Model {
  @Column({
    type: DataType.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  })
  id: number;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
  })
  documentId: number;

  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  version: string;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  })
  isRecalled: boolean;

  @Column({
    type: DataType.STRING,
    allowNull: true,
  })
  recallFromStage: string;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  })
  canBeRecalled: boolean;

  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  documentOwner: string;
}
