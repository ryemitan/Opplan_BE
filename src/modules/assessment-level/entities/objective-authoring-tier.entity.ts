import { ApiProperty } from '@nestjs/swagger';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';

/**
 * One row of the objective-authoring tier dropdown (`GET /v1/assessment-level`).
 *
 * `rung` and `organizationalLayer` are the AOP-6914 addition. Without them the
 * client has to infer an objective's required shape (does it need a parent? a
 * responsible?) from the tier **id**, which only works for the legacy ids
 * 5/6/7 — an admin-created tier gets an id >= 8 and would be rejected by a
 * client-side id switch even though the server accepts it (AC-3.1). Sending the
 * rung lets the client key off the hierarchy position instead, exactly as the
 * server does.
 */
export class ObjectiveAuthoringTierEntity {
  @ApiProperty({
    description:
      'The objective-type `assessment_level` id — the value `objective.tierId` stores.',
  })
  id: number;

  @ApiProperty({ description: "The tier's display name." })
  title: string;

  @ApiProperty({ enum: EAssessmentLevelType })
  type: EAssessmentLevelType;

  @ApiProperty({
    enum: EObjectiveRung,
    description:
      'Where this tier sits in the objective hierarchy. Drives which org ' +
      'entity and parent an objective at this tier requires.',
  })
  rung: EObjectiveRung;

  @ApiProperty({
    enum: EOrganizationalLayer,
    description: "The managed tier's organizational layer.",
  })
  organizationalLayer: EOrganizationalLayer;
}
