import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
} from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { TierPermissionEntity } from '@common/permissions/entities';
import { IdDtoPG } from '@common/validation/common.dto';
import { tierNotFoundSample } from '@common/response-samples/tier.response';
import { TierService } from '@modules/tier/tier.service';
import { CreateTierDto } from '@modules/tier/dto/create-tier.dto';
import { UpdateTierDto } from '@modules/tier/dto/update-tier.dto';
import { GetTierListDto } from '@modules/tier/dto/get-tier-list.dto';
import { TierEntity, TierListEntity } from '@modules/tier/entities/tier.entity';

/**
 * Tier management (AOP-1234) — Platform-Admin only. Phase 2 shipped the read
 * surface (`VIEW_TIER`); Phase 5 adds create (`CREATE_TIER`); Phase 7 adds
 * update (`UPDATE_TIER`); Phase 8 adds retire (`RETIRE_TIER`). The remaining
 * write endpoints (delete/reactivate) land in later phases.
 */
@ApiTags('Tier')
@Controller('tier')
export class TierController {
  constructor(private readonly tierService: TierService) {}

  @Post('/')
  @CheckPermission(EPermissionAction.CREATE_TIER, TierPermissionEntity)
  @ApiCreatedResponse({ type: TierEntity })
  create(@Body() dto: CreateTierDto): Promise<TierEntity> {
    return this.tierService.create(dto);
  }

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

  @Patch('/:id')
  @CheckPermission(EPermissionAction.UPDATE_TIER, TierPermissionEntity)
  @ApiOkResponse({ type: TierEntity })
  @ApiNotFoundResponse(tierNotFoundSample)
  update(
    @Param() { id }: IdDtoPG,
    @Body() dto: UpdateTierDto,
  ): Promise<TierEntity> {
    return this.tierService.update(id, dto);
  }

  @Patch('/:id/retire')
  @CheckPermission(EPermissionAction.RETIRE_TIER, TierPermissionEntity)
  @ApiOkResponse({ type: TierEntity })
  @ApiNotFoundResponse(tierNotFoundSample)
  retire(@Param() { id }: IdDtoPG): Promise<TierEntity> {
    return this.tierService.retire(id);
  }
}
