import { Table, Column, Model, DataType } from 'sequelize-typescript';
import { EFileType } from '@modules/file/enums/file-type.enum';

@Table({ tableName: 'uploaded_files' })
export class UploadedFile extends Model {
  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  name: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  objectKey: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  mimeType: string;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
  })
  size: number;

  @Column({
    type: DataType.ENUM(...Object.values(EFileType)),
    allowNull: true,
  })
  fileType?: EFileType | null;
}
