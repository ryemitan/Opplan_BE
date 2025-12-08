import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { User } from './user.model';
import { ECRRGlSubheadVersionFunction } from '@common/enums/crr-subcategory-version-function.enum';
import { TUserBase } from '@common/types/user.types';
import { ECurrenciesISO4217 } from '@common/enums/currencies-iso4217.enum';
import { CrrGlSubhead } from './crr-gl-subhead.model';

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

  @Column({ allowNull: false, type: DataType.JSONB, defaultValue: {} })
  createdBySnapshot: TUserBase;

  @Column({ allowNull: false, defaultValue: false })
  isDeleted: boolean;

  @Column({ allowNull: false })
  hash: string;

  @Column({ allowNull: false, defaultValue: 1 })
  hashVersion: number;

  @Column({ allowNull: false })
  fileName: string;

  // imported columns
  @Column({ allowNull: false })
  recordId: string;

  @Column({ allowNull: false })
  businessFunction: ECRRGlSubheadVersionFunction;

  @Column({ allowNull: false })
  department: string;

  @Column({ allowNull: false })
  costDomain: string;

  @Column({ allowNull: false })
  costSubcategory: string;

  @Column({ allowNull: false })
  costItemName: string;

  @Column({ allowNull: false })
  vendorName: string;

  @Column({ allowNull: false })
  glAccount: string;

  @Column({ allowNull: false })
  costCenter: string;

  @Column({ allowNull: false, type: DataType.DATEONLY })
  period: Date;

  @Column({ allowNull: false, type: DataType.DECIMAL })
  amount: number;

  @Column({ allowNull: false })
  currency: ECurrenciesISO4217;

  @Column({ allowNull: false, type: DataType.DECIMAL })
  quantity: number;

  @Column({ allowNull: false, type: DataType.DECIMAL })
  unitCost: number;

  @Column({ allowNull: false, type: DataType.DECIMAL })
  budgetAmount: number;

  @Column({ allowNull: false })
  variance: string;

  @Column({ allowNull: false })
  sourceSystem: string;

  @Column({ allowNull: false })
  uploadBatchId: number;

  @Column({ allowNull: false })
  poNumber: string;

  @Column({ allowNull: false })
  assetId: string;

  @Column({ allowNull: false })
  licenseSku: string;

  @Column({ allowNull: false })
  projectId: string;

  @Column({ allowNull: false })
  notes: string;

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
}
