import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'op_attachment' })
export class OpAttachment extends Model {
  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  path: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  mimeType: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  filename: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  documentId: string;
}
