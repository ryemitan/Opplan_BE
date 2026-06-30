import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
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
import { IdDtoMongo } from '@common/validation/common.dto';
import { User } from '@common/database/models/user.model';
import { OpPlanTemplateService } from '@modules/op-plan-template/op-plan-template.service';
import { GetOpPlanTemplateListDto } from '@modules/op-plan-template/dto/get-op-plan-template-list.dto';
import { CreateOpPlanTemplateDto } from '@modules/op-plan-template/dto/create-op-plan-template.dto';
import { UpdateOpPlanTemplateDto } from '@modules/op-plan-template/dto/update-op-plan-template.dto';
import { DuplicateOpPlanTemplateDto } from '@modules/op-plan-template/dto/duplicate-op-plan-template.dto';
import {
  OpPlanTemplateEntity,
  OpPlanTemplateDetailsEntity,
} from '@modules/op-plan-template/entities/op-plan-template.entity';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';
import { ApiTemplateErrorResponse } from '@modules/op-plan-template/decorators/api-template-error.decorator';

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
  @ApiHttpExceptionRes(ForbiddenException)
  findAll(
    @Query() dto: GetOpPlanTemplateListDto,
  ): Promise<PaginationOutputEntity<OpPlanTemplateEntity>> {
    return this.opPlanTemplateService.findAll(dto);
  }

  @Get('/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiTemplateErrorResponse(400, [], { withValidation: true })
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  findOne(@Param() { id }: IdDtoMongo): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.findOne(id);
  }

  @Post('/')
  @CheckPermission(
    EPermissionAction.CREATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiTemplateErrorResponse(409, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NAME_ALREADY_EXISTS },
  ])
  create(
    @Body() dto: CreateOpPlanTemplateDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateEntity> {
    return this.opPlanTemplateService.create(dto, user);
  }

  @Put('/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiTemplateErrorResponse(
    400,
    [{ vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED }],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NAME_ALREADY_EXISTS },
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.EDITING_SESSION_EXPIRED,
      withEditingUser: true,
    },
  ])
  update(
    @Param() { id }: IdDtoMongo,
    @Body() dto: UpdateOpPlanTemplateDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.update(id, dto, user);
  }

  @Post('/:id/lock')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiTemplateErrorResponse(
    400,
    [{ vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED }],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_LOCKED_BY_ANOTHER_USER,
      withEditingUser: true,
    },
  ])
  @HttpCode(HttpStatus.NO_CONTENT)
  acquireLock(
    @Param() { id }: IdDtoMongo,
    @GetUser() user: User,
  ): Promise<void> {
    return this.opPlanTemplateService.acquireLock(id, user);
  }

  @Delete('/:id/lock')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiTemplateErrorResponse(
    400,
    [{ vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_LOCKED_BY_USER }],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @HttpCode(HttpStatus.NO_CONTENT)
  releaseLock(
    @Param() { id }: IdDtoMongo,
    @GetUser() user: User,
  ): Promise<void> {
    return this.opPlanTemplateService.releaseLock(id, user);
  }

  @Delete('/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.DELETE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiTemplateErrorResponse(
    400,
    [{ vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED }],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_LOCKED_BY_ANOTHER_USER,
      withEditingUser: true,
    },
  ])
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param() { id }: IdDtoMongo, @GetUser() user: User): Promise<void> {
    return this.opPlanTemplateService.delete(id, user);
  }

  @Post('/:id/duplicate')
  @CheckPermission(
    EPermissionAction.DUPLICATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiTemplateErrorResponse(400, [], { withValidation: true })
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NAME_ALREADY_EXISTS },
  ])
  duplicate(
    @Param() params: IdDtoMongo,
    @Body() dto: DuplicateOpPlanTemplateDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateEntity> {
    return this.opPlanTemplateService.duplicate(params.id, dto, user);
  }
}
