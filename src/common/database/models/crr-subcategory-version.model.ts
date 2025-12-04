import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { CrrSubcategory } from './crr-subcategory.model';
import { User } from './user.model';
import { ECRRSubcategoryVersionFunction } from '@common/enums/crr-subcategory-version-function.enum';
import { TUserBase } from '@common/types/user.types';
import { ECurrenciesISO4217 } from '@common/enums/currencies-iso4217.enum';

@Table({ tableName: 'crr_subcategory_version' })
export class CrrSubcategoryVersion extends Model {
  @ForeignKey(() => CrrSubcategory)
  @Column({ allowNull: false })
  subcategoryId: number;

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
  businessFunction: ECRRSubcategoryVersionFunction;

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
  @BelongsTo(() => CrrSubcategory, {
    foreignKey: 'subcategoryId',
    onDelete: 'CASCADE',
  })
  subcategory: CrrSubcategory;

  @BelongsTo(() => User, {
    foreignKey: 'createdBy',
    onDelete: 'SET NULL',
  })
  creator?: User;
}
