import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Tier } from '@common/database/models/tier.model';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';

/**
 * Junction: which organizational level(s) a Tier maps to (AOP-1234). Composite
 * PK `(tierId, orgLevel)` is enforced at the DB layer by the migration.
 */
@Table({ tableName: 'tier_organizational_level', timestamps: false })
export class TierOrganizationalLevel extends Model {
  // Composite PK `(tierId, orgLevel)` — declared here too (not just in the
  // migration) so Sequelize doesn't assume a default `id` column when
  // eager-loading the association (it would select `organizationalLevels.id`).
  @ForeignKey(() => Tier)
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    primaryKey: true,
  })
  tierId: number;

  @Column({
    type: DataType.ENUM(...Object.values(EOrganizationalLevel)),
    allowNull: false,
    primaryKey: true,
  })
  orgLevel: EOrganizationalLevel;

  @BelongsTo(() => Tier)
  tier: Tier;
}
