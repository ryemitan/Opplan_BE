import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { User } from './user.model';
import { TUserBase } from '@common/types/user.types';
import { CrrGlSubhead } from './crr-gl-subhead.model';
import { CrrGlSubheadVersionRow } from './crr-gl-subhead-version-row.model';

@Table({ tableName: 'crr_gl_subhead_version' })
export class CrrGlSubheadVersion extends Model {
  @ForeignKey(() => CrrGlSubhead)
  @Column({ allowNull: false })
  glSubheadId: number;

  @Column({ allowNull: false })
  versionNumber: number;

  @ForeignKey(() => User)
  @Column({ allowNull: true })
  createdBy: number;

  @Column({ allowNull: false, type: DataType.JSONB })
  createdBySnapshot: TUserBase;

  @Column({ allowNull: false, defaultValue: false })
  isDeleted: boolean;

  @Column({ allowNull: false })
  hash: string;

  @Column({ allowNull: false, defaultValue: 1 })
  hashVersion: number;

  @Column({ allowNull: false })
  fileName: string;

  @Column({ allowNull: false })
  uploadBatchId: number;

  @Column({ allowNull: false, type: DataType.BOOLEAN, defaultValue: true })
  isValidated: boolean;

  @Column({ allowNull: false, type: DataType.BOOLEAN, defaultValue: false })
  isActual: boolean;

  // relations
  @BelongsTo(() => CrrGlSubhead, {
    foreignKey: 'glSubheadId',
    onDelete: 'CASCADE',
  })
  glSubhead: CrrGlSubhead;

  @BelongsTo(() => User, {
    foreignKey: 'createdBy',
    onDelete: 'SET NULL',
  })
  creator?: User;

  @HasMany(() => CrrGlSubheadVersionRow)
  versionRows: CrrGlSubheadVersionRow[];
}
