import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { CrrGlSubheadVersion } from './crr-gl-subhead-version.model';
import { CrrSubcategory } from './crr-subcategory.model';

@Table({ tableName: 'crr_gl_subhead' })
export class CrrGlSubhead extends Model {
  @ForeignKey(() => CrrSubcategory)
  @Column({ allowNull: false })
  subcategoryId: number;

  @Column({ allowNull: false })
  name: string;

  @BelongsTo(() => CrrSubcategory, {
    foreignKey: 'subcategoryId',
    onDelete: 'CASCADE',
  })
  subcategory: CrrSubcategory;

  @HasMany(() => CrrGlSubheadVersion)
  versions: CrrGlSubheadVersion[];
}
