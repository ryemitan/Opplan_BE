import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { CrrDomain } from './crr-domain.model';
import { CrrGlSubhead } from './crr-gl-subhead.model';

@Table({ tableName: 'crr_subcategory' })
export class CrrSubcategory extends Model {
  @ForeignKey(() => CrrDomain)
  @Column({ allowNull: false })
  domainId: number;

  @Column({ allowNull: false })
  name: string;

  @BelongsTo(() => CrrDomain, {
    foreignKey: 'domainId',
    onDelete: 'CASCADE',
  })
  domain: CrrDomain;

  @HasMany(() => CrrGlSubhead)
  glSubheads: CrrGlSubhead[];
}
