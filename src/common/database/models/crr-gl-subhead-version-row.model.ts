import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { ECrrSupportedCurrencies } from '@modules/crr/constants/crr-supported-currencies.enum';
import { CrrGlSubheadVersion } from './crr-gl-subhead-version.model';
import { Division } from './division.model';
import { Department } from './department.model';
import { TDepartmentCrrSnapshot } from '@common/types/department.types';
import { TDivisionCrrSnapshot } from '@common/types/division.types';

@Table({ tableName: 'crr_gl_subhead_version_row' })
export class CrrGlSubheadVersionRow extends Model {
  @ForeignKey(() => CrrGlSubheadVersion)
  @Column({ allowNull: false })
  versionId: number;

  @ForeignKey(() => Division)
  @Column({ allowNull: true })
  divisionId: number | null;

  @ForeignKey(() => Department)
  @Column({ allowNull: true })
  departmentId: number | null;

  @Column({ allowNull: true, type: DataType.JSONB })
  divisionSnapshot: TDivisionCrrSnapshot | null;

  @Column({ allowNull: true, type: DataType.JSONB })
  departmentSnapshot: TDepartmentCrrSnapshot | null;

  @Column({ allowNull: true, type: DataType.TEXT, defaultValue: null })
  validationError: string | null;

  // imported columns
  @Column({ allowNull: false })
  recordId: string;

  @Column({ allowNull: false })
  businessFunction: string;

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

  @BelongsTo(() => Division, { foreignKey: 'divisionId', onDelete: 'SET NULL' })
  divisionRel: Division;

  @BelongsTo(() => Department, {
    foreignKey: 'departmentId',
    onDelete: 'SET NULL',
  })
  departmentRel: Department;
}
