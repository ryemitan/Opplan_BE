import { Column, HasMany, Model, Table } from 'sequelize-typescript';
import { CrrSubcategory } from './crr-subcategory.model';

@Table({ tableName: 'crr_domain' })
export class CrrDomain extends Model {
  @Column({ allowNull: false, unique: true })
  name: string;

  @HasMany(() => CrrSubcategory)
  subcategories: CrrSubcategory[];
}
