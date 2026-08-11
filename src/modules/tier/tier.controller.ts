import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOkResponse, ApiNotFoundResponse } from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { TierPermissionEntity } from '@common/permissions/entities';
import { IdDtoPG } from '@common/validation/common.dto';
import { tierNotFoundSample } from '@common/response-samples/tier.response';
import { TierService } from '@modules/tier/tier.service';
import { GetTierListDto } from '@modules/tier/dto/get-tier-list.dto';
import { TierEntity, TierListEntity } from '@modules/tier/entities/tier.entity';

/**
 * Tier management (AOP-1234) — Platform-Admin only (`VIEW_TIER`). Phase 2 ships
 * the read surface; the write endpoints (create/update/delete/retire/
 * reactivate) land in later phases.
 */
@ApiTags('Tier')
@Controller('tier')
export class TierController {
  constructor(private readonly tierService: TierService) {}

  @Get('/')
  @CheckPermission(EPermissionAction.VIEW_TIER, TierPermissionEntity)
  @ApiOkResponse({ type: TierListEntity })
  findAll(@Query() dto: GetTierListDto): Promise<TierListEntity> {
    return this.tierService.findAll(dto);
  }

  @Get('/:id')
  @CheckPermission(EPermissionAction.VIEW_TIER, TierPermissionEntity)
  @ApiOkResponse({ type: TierEntity })
  @ApiNotFoundResponse(tierNotFoundSample)
  findOne(@Param() { id }: IdDtoPG): Promise<TierEntity> {
    return this.tierService.findOne(id);
  }
}
