import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OpPlanTemplatePermissionEntity } from '@common/permissions/entities';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { OpPlanTemplateService } from '@modules/op-plan-template/op-plan-template.service';
import { GetOpPlanTemplateListDto } from '@modules/op-plan-template/dto/get-op-plan-template-list.dto';
import { OpPlanTemplateEntity } from '@modules/op-plan-template/entities/op-plan-template.entity';

@ApiTags('Op Plan Templates')
@Controller('op-plan-templates')
export class OpPlanTemplateController {
  constructor(private readonly opPlanTemplateService: OpPlanTemplateService) {}

  @Get('/')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiPagePaginatedRes(OpPlanTemplateEntity)
  findAll(
    @Query() dto: GetOpPlanTemplateListDto,
  ): Promise<PaginationOutputEntity<OpPlanTemplateEntity>> {
    return this.opPlanTemplateService.findAll(dto);
  }
}
