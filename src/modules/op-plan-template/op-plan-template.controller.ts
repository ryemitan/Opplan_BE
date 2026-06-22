import {
  Body,
  ConflictException,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { GetUser } from '@common/decorators/get-user.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OpPlanTemplatePermissionEntity } from '@common/permissions/entities';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { ApiHttpExceptionRes } from '@common/open-api/decorators/api-http-exception-response.decorator';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { User } from '@common/database/models/user.model';
import { OpPlanTemplateService } from '@modules/op-plan-template/op-plan-template.service';
import { GetOpPlanTemplateListDto } from '@modules/op-plan-template/dto/get-op-plan-template-list.dto';
import { CreateOpPlanTemplateDto } from '@modules/op-plan-template/dto/create-op-plan-template.dto';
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

  @Post('/')
  @CheckPermission(
    EPermissionAction.CREATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ConflictException)
  create(
    @Body() dto: CreateOpPlanTemplateDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateEntity> {
    return this.opPlanTemplateService.create(dto, user);
  }
}
