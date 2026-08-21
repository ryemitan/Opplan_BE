import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';
import { GetObjectiveByTierDto } from '@modules/objective/dto/get.objective.by-tier.dto';

/**
 * `GET /v1/objective/parent-candidates` query (AOP-7083).
 *
 * The caller names the **child's** organizational layer rather than a parent
 * tier id: the parent layer is derived server-side, and the lookup spans every
 * active tier at that layer. A client picking one parent tier id — the only
 * thing the per-tier endpoint allowed — silently omitted the objectives of any
 * other tier sharing the layer (AC-4.4.1).
 *
 * `entityId` (inherited) is the child department's **parent division**, applying
 * the AC-5.4.1 constraint. `excludeRetired` is inherited but ignored: the AC
 * asks for active objectives, so the service always excludes retired ones.
 */
export class GetParentObjectivesDto extends GetObjectiveByTierDto {
  @ApiProperty({
    enum: EOrganizationalLayer,
    example: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
    description:
      "The child objective's organizational layer. The parent layer is derived from it.",
  })
  @IsEnum(EOrganizationalLayer)
  childOrganizationalLayer: EOrganizationalLayer;
}
