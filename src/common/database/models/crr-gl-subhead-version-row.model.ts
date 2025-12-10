import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { ECRRGlSubheadVersionFunction } from '@common/enums/crr-subcategory-version-function.enum';
import { ECrrSupportedCurrencies } from '@modules/crr/constants/crr-supported-currencies.enum';
import { CrrGlSubheadVersion } from './crr-gl-subhead-version.model';

@Table({ tableName: 'crr_gl_subhead_version_row' })
export class CrrGlSubheadVersionRow extends Model {
  @ForeignKey(() => CrrGlSubheadVersion)
  @Column({ allowNull: false })
  versionId: number;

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
  currency: ECrrSupportedCurrencies;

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
  @BelongsTo(() => CrrGlSubheadVersion, {
    foreignKey: 'versionId',
    onDelete: 'CASCADE',
  })
  version: CrrGlSubheadVersion;
}
