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
import {
  ApiTags,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiNoContentResponse,
} from '@nestjs/swagger';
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
import { CreateOpPlanTemplateSectionDto } from '@modules/op-plan-template/dto/create-op-plan-template-section.dto';
import { UpdateOpPlanTemplateSectionDto } from '@modules/op-plan-template/dto/update-op-plan-template-section.dto';
import {
  MoveTemplateSectionParamsDto,
  TemplateSectionParamsDto,
} from '@modules/op-plan-template/dto/template-section-params.dto';
import {
  OpPlanTemplateEntity,
  OpPlanTemplateDetailsEntity,
} from '@modules/op-plan-template/entities/op-plan-template.entity';
import { DefaultBudgetStructureEntity } from '@modules/op-plan-template/entities/default-budget-structure.entity';
import { AvailableYearsEntity } from '@modules/op-plan-template/entities/available-years.entity';
import { PublishValidationResultEntity } from '@modules/op-plan-template/entities/publish-validation-result.entity';
import { PublishOpPlanTemplateDto } from '@modules/op-plan-template/dto/publish-op-plan-template.dto';
import { ValidateOpPlanTemplatePublishDto } from '@modules/op-plan-template/dto/validate-op-plan-template-publish.dto';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';
import { ApiTemplateErrorResponse } from '@modules/op-plan-template/decorators/api-template-error.decorator';
import { PreviewOpPlanTemplateQueryDto } from '@modules/op-plan-template/dto/preview-op-plan-template.dto';
import { OpPlanTemplatePreviewEntity } from '@modules/op-plan-template/entities/op-plan-template-preview.entity';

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

  @Get('/budget/default-structure')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({
    type: DefaultBudgetStructureEntity,
    description:
      'The default Budget blueprint (values-less) used to seed a newly-added ' +
      'Budget element. Fresh uids on every call.',
  })
  getDefaultBudgetStructure(): DefaultBudgetStructureEntity {
    return this.opPlanTemplateService.getDefaultBudgetStructure();
  }

  @Get('/publish/available-years')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({
    type: AvailableYearsEntity,
    description:
      'Years available for publishing a template (current + future, minus ' +
      'years already published; earliest 2027).',
  })
  getAvailableYears(): Promise<AvailableYearsEntity> {
    return this.opPlanTemplateService.getAvailableYears();
  }

  @Get('/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({ type: OpPlanTemplateDetailsEntity })
  @ApiTemplateErrorResponse(400, [], { withValidation: true })
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  findOne(@Param() { id }: IdDtoMongo): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.findOne(id);
  }

  @Get('/:id/preview')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({ type: OpPlanTemplatePreviewEntity })
  @ApiTemplateErrorResponse(400, [], { withValidation: true })
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  previewTemplate(
    @Param() { id }: IdDtoMongo,
    @Query() query: PreviewOpPlanTemplateQueryDto,
  ): Promise<OpPlanTemplatePreviewEntity> {
    return this.opPlanTemplateService.previewTemplate(
      id,
      query.entityType,
      query.entityId,
    );
  }

  @Post('/')
  @CheckPermission(
    EPermissionAction.CREATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiCreatedResponse({ type: OpPlanTemplateEntity })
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
  @ApiOkResponse({ type: OpPlanTemplateDetailsEntity })
  @ApiTemplateErrorResponse(
    400,
    [
      { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED },
      {
        vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.AT_LEAST_ONE_SECTION_REQUIRED,
      },
      { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TABLE_LABEL_REQUIRED },
    ],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NAME_ALREADY_EXISTS },
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_ALREADY_EXISTS },
    {
      vocab:
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.KEY_PROCESSES_TABLE_ALREADY_EXISTS,
    },
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.OP_PLAN_ELEMENTS_ALREADY_EXISTS,
    },
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.MANPOWER_TABLE_ALREADY_EXISTS },
    {
      vocab:
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.RISKS_MITIGANTS_TABLE_ALREADY_EXISTS,
    },
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.WORK_PROGRAMMES_ALREADY_EXISTS },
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

  @Post('/:id/publish')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.PUBLISH_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({ type: OpPlanTemplateDetailsEntity })
  @ApiTemplateErrorResponse(
    400,
    [
      { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_ALREADY_PUBLISHED },
      {
        vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_TITLE_FORMAT_REQUIRED,
      },
      {
        vocab:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_MISSING_MANDATORY_ELEMENTS,
        withMissingElements: true,
      },
      { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_YEAR_INVALID },
    ],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_YEAR_ALREADY_PUBLISHED,
    },
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_LOCKED_BY_ANOTHER_USER,
      withEditingUser: true,
    },
  ])
  publish(
    @Param() { id }: IdDtoMongo,
    @Body() dto: PublishOpPlanTemplateDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.publish(id, dto, user);
  }

  @Post('/:id/unpublish')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.PUBLISH_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({ type: OpPlanTemplateDetailsEntity })
  @ApiTemplateErrorResponse(400, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_PUBLISHED },
  ])
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_HAS_OP_PLANS },
  ])
  unpublish(
    @Param() { id }: IdDtoMongo,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.unpublish(id, user);
  }

  @Post('/:id/publish/validate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.PUBLISH_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({ type: PublishValidationResultEntity })
  @ApiTemplateErrorResponse(
    400,
    [
      { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_ALREADY_PUBLISHED },
      {
        vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_TITLE_FORMAT_REQUIRED,
      },
      {
        vocab:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_MISSING_MANDATORY_ELEMENTS,
        withMissingElements: true,
      },
      { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_YEAR_INVALID },
    ],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_YEAR_ALREADY_PUBLISHED,
    },
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_LOCKED_BY_ANOTHER_USER,
      withEditingUser: true,
    },
  ])
  validateForPublish(
    @Param() { id }: IdDtoMongo,
    @Body() dto: ValidateOpPlanTemplatePublishDto,
    @GetUser() user: User,
  ): Promise<PublishValidationResultEntity> {
    return this.opPlanTemplateService.validateForPublish(id, dto, user);
  }

  @Post('/:id/sections')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiCreatedResponse({
    type: OpPlanTemplateDetailsEntity,
    description: 'Section appended at the bottom of the template.',
  })
  @ApiTemplateErrorResponse(
    400,
    [{ vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED }],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NAME_ALREADY_EXISTS },
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.EDITING_SESSION_EXPIRED,
      withEditingUser: true,
    },
  ])
  createSection(
    @Param() { id }: IdDtoMongo,
    @Body() dto: CreateOpPlanTemplateSectionDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.createSection(id, dto, user);
  }

  @Put('/:id/sections/:sectionUid')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({ type: OpPlanTemplateDetailsEntity })
  @ApiTemplateErrorResponse(
    400,
    [{ vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED }],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NAME_ALREADY_EXISTS },
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.EDITING_SESSION_EXPIRED,
      withEditingUser: true,
    },
  ])
  updateSection(
    @Param() { id, sectionUid }: TemplateSectionParamsDto,
    @Body() dto: UpdateOpPlanTemplateSectionDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.updateSection(id, sectionUid, dto, user);
  }

  @Put('/:id/sections/:sectionUid/move/:direction')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({
    type: OpPlanTemplateDetailsEntity,
    description:
      'Section order after the move. A no-op move at either boundary ' +
      '(first section up / last section down) still returns 200 unchanged.',
  })
  @ApiTemplateErrorResponse(
    400,
    [{ vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED }],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.EDITING_SESSION_EXPIRED,
      withEditingUser: true,
    },
  ])
  moveSection(
    @Param() { id, sectionUid, direction }: MoveTemplateSectionParamsDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.moveSection(
      id,
      sectionUid,
      direction,
      user,
    );
  }

  @Delete('/:id/sections/:sectionUid')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiOkResponse({ type: OpPlanTemplateDetailsEntity })
  @ApiTemplateErrorResponse(
    400,
    [
      { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED },
      {
        vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.AT_LEAST_ONE_SECTION_REQUIRED,
      },
    ],
    { withValidation: true },
  )
  @ApiTemplateErrorResponse(404, [
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND },
    { vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NOT_FOUND },
  ])
  @ApiTemplateErrorResponse(409, [
    {
      vocab: OP_PLAN_TEMPLATE_ERROR_VOCABULARY.EDITING_SESSION_EXPIRED,
      withEditingUser: true,
    },
  ])
  deleteSection(
    @Param() { id, sectionUid }: TemplateSectionParamsDto,
    @GetUser() user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    return this.opPlanTemplateService.deleteSection(id, sectionUid, user);
  }

  @Post('/:id/lock')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN_TEMPLATE,
    OpPlanTemplatePermissionEntity,
  )
  @ApiHttpExceptionRes(ForbiddenException)
  @ApiNoContentResponse({ description: 'Lock acquired (or refreshed).' })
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
  @ApiNoContentResponse({ description: 'Lock released.' })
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
  @ApiNoContentResponse({ description: 'Template deleted.' })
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
  @ApiCreatedResponse({ type: OpPlanTemplateEntity })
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
