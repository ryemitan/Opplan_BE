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
  @ForeignKey(() => Tier)
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
  })
  tierId: number;

  @Column({
    type: DataType.ENUM(...Object.values(EOrganizationalLevel)),
    allowNull: false,
  })
  orgLevel: EOrganizationalLevel;

  @BelongsTo(() => Tier)
  tier: Tier;
}
