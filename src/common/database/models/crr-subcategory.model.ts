import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { CrrDomain } from './crr-domain.model';
import { CrrSubcategoryVersion } from './crr-subcategory-version.model';

@Table({ tableName: 'crr_subcategory' })
export class CrrSubcategory extends Model {
  @ForeignKey(() => CrrDomain)
  @Column({ allowNull: false })
  domainId: number;

  @Column({ allowNull: false })
  name: string;

  @Column({ allowNull: false })
  description: string;

  @BelongsTo(() => CrrDomain, {
    foreignKey: 'domainId',
    onDelete: 'CASCADE',
  })
  domain: CrrDomain;

  @HasMany(() => CrrSubcategoryVersion)
  versions: CrrSubcategoryVersion[];
}
