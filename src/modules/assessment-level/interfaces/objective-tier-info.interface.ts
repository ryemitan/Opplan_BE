import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';

/**
 * What the objective code needs to know about the managed Tier behind an
 * objective-type `assessment_level` id (AOP-1234 / AOP-6922).
 *
 * `tierId` is the **assessment_level** id — the value `objective.tierId` stores
 * and every existing query already keys on — not `tier.id`. The design keeps
 * that FK hop, so this interface is the join's result, flattened.
 */
export interface IObjectiveTierInfo {
  /** The objective-type `assessment_level` id (`objective.tierId`). */
  tierId: number;
  /** The managed tier's display name — the label shown for this tier. */
  tierName: string;
  /** The managed tier's organizational levels. */
  orgLevels: EOrganizationalLevel[];
  /** Where this tier sits in the objective hierarchy, derived from `orgLevels`. */
  rung: EObjectiveRung;
  /** Whether the managed tier is retired (not selectable for new objectives). */
  isRetired: boolean;
}
