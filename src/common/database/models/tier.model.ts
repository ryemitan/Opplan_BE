import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import { TierOrganizationalLevel } from '@common/database/models/tier-organizational-level.model';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';

/**
 * Platform-Admin-managed Tier (AOP-1234). Promotes the previously-hardcoded
 * tier set into a first-class entity: an editable `name`, an active/retired
 * lifecycle (`isRetired`), and a set of organizational levels (via
 * `TierOrganizationalLevel`). The low-level `assessment_level` rows the
 * Objective/OP code branches on now belong to a tier.
 */
@Table({ tableName: 'tier' })
export class Tier extends Model {
  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  name: string;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  })
  isRetired: boolean;

  @HasMany(() => TierOrganizationalLevel)
  organizationalLevels: TierOrganizationalLevel[];

  @HasMany(() => AssessmentLevel)
  assessmentLevels: AssessmentLevel[];
}
