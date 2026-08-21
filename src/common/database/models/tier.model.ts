import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';

/**
 * Platform-Admin-managed Tier (AOP-1234). Promotes the previously-hardcoded
 * tier set into a first-class entity: an editable `name`, an active/retired
 * lifecycle (`isRetired`), and the organizational layer it sits at. The
 * low-level `assessment_level` rows the Objective/OP code branches on now
 * belong to a tier.
 *
 * `organizationalLayer` is a single value (AOP-6914). It replaced a
 * `tier_organizational_level` junction holding a *set* of the older
 * `EOrganizationalLevel` values — see `EOrganizationalLayer` for why collapsing
 * that set to one scalar is behaviour-preserving.
 */
@Table({ tableName: 'tier' })
export class Tier extends Model {
  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  name: string;

  @Column({
    type: DataType.ENUM(...Object.values(EOrganizationalLayer)),
    allowNull: false,
  })
  organizationalLayer: EOrganizationalLayer;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  })
  isRetired: boolean;

  @HasMany(() => AssessmentLevel)
  assessmentLevels: AssessmentLevel[];
}
