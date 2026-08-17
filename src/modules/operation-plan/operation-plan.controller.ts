import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseBoolPipe,
  Post,
  Put,
  Query,
  Res,
  Sse,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { ManipulateOperationPlanDto } from '@modules/operation-plan/dto/manipulate-operation-plan.dto';
import { CreatableYearsEntity } from '@modules/operation-plan/entities/creatable-years.entity';
import {
  departmentNotFoundResponse,
  getDepartmentListResponse,
} from '@common/response-samples/department.response';
import { IdDtoMongo, IdDtoPG } from '@common/validation/common.dto';
import {
  cancelOpEditResponse,
  createOperationPlanResponse,
  getAllowedYearsResponse,
  getCheckIfUpdatedInfo,
  getDiffBetweenTwoOPVersions,
  getEditingUsers,
  getOpAttachmentsResponse,
  getOperationPlanPermisionsByIdsResponse,
  getOperationPlanResponse,
  getOpPlanListResponse,
  getOpPlanSettingResponse,
  getYearsFilterResponse,
  operationPLanNotFoundResponse,
  closeOpEditResponse,
  updateOperationPlanResponse,
} from '@common/response-samples/operation-plan.response';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import {
  CreateOperationPlanDto,
  CreateOperationPlanFromCopyDto,
} from '@modules/operation-plan/dto/create-operation-plan.dto';
import { GetOperationPlanListDto } from '@modules/operation-plan/dto/get-operation-plan-list.dto';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { GetOperationPlanPermissionsDto } from '@modules/operation-plan/dto/get-operation-plan-permissions.dto';
import { GetObjectivesByOpDto } from '@modules/operation-plan/dto/get-objectives-by-op.dto';
import { ObjectiveEntity } from '@modules/objective/entities/objective.entity';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { GetAllDepartmentsDto } from '@modules/department/dto/department.dto';
import { TDepartmentResponse } from '@common/types/department.types';
import { GetOpUnitsDto } from '@modules/operation-plan/dto/get-op-units.dto';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { getUnitByEntityTypeResponse } from '@common/response-samples/unit.response';
import { getAssessmentLevelListResponse } from '@common/response-samples/assessment-level.response';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { getMeasuresListResponse } from '@common/response-samples/measure';
import { Measure } from '@common/database/models/measure.model';
import { GetAvailableMeasureDto } from '@modules/operation-plan/dto/get-available-measure.dto';
import { OperationPlanPermissionEntity } from '@common/permissions/entities';
import { Response } from 'express';
import { TOperationPlanCopy } from '@common/types/operation-plan.types';
import { IDbUnit } from '@modules/unit/interfaces/db-unit.interface';
import { DiffResult } from '@common/interfaces/operation-plan.interface';
import { TUserBase } from '@common/types/user.types';
import { OperationPlanEventService } from '@modules/operation-plan/operation-plan-event.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { TEN_MEGA_BYTES_IN_BYTES } from '@common/constanst/constants';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { invalidFileTypeResponse } from '@common/response-samples/common.response';
import { GetAttachmentListDto } from '@modules/operation-plan/dto/get-attachment-list.dto';
import { GetOpQueryParamsDto } from '@modules/operation-plan/dto/get-op-query-params.dto';
import { DeleteOperationPlanDto } from '@modules/operation-plan/dto/delete-operation-plan.dto';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { OPCopyDto } from './dto/op-copy.dto';
import {
  GetAllowedYearsParamsDto,
  GetAllowedYearsQueryDto,
} from './dto/get-allowed-years.dto';
import { GetOperationPlanPermissionsByIdsDto } from './dto/get-operation-plan-permissions-by-ids.dto';
import { GetYearsForFilterQueryDto } from './dto/get-years-for-filter-query.dto';
import { subsidiaryNotFoundResponse } from '@common/response-samples/subsidiary.response';
import { PlanIdParamDto } from '@modules/operation-plan/dto/plan-id-param.dto';
import { CreateOperationPlanCommentDto } from '@modules/operation-plan/dto/create-operation-plan-comment.dto';
import { OperationPlanCommentResponseEntity } from '@modules/operation-plan/entities/operation-plan-comment.entity';
import {
  CommentIdParamDto,
  CommentReplyRouteParamsDto,
  CreateCommentReplyDto,
  UpdateCommentReplyDto,
  UpdateOperationPlanCommentDto,
} from '@modules/operation-plan/dto/comment-crud.dto';

@ApiTags('Operation plan')
@Controller('operation-plan')
export class OperationPlanController {
  constructor(
    protected readonly operationPlanService: OperationPlanService,
    protected readonly operationPlanEventService: OperationPlanEventService,
    private readonly logger: AppLogger,
    protected readonly appConfigService: AppConfigService,
  ) {}

  @Post()
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.CREATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(createOperationPlanResponse)
  @ApiResponse(departmentNotFoundResponse)
  @ApiResponse(subsidiaryNotFoundResponse)
  async create(
    @GetUser() user: User,
    @Body() createOperationPlanDto: CreateOperationPlanDto,
  ) {
    return this.operationPlanService.create(createOperationPlanDto, user);
  }

  @Get('/years')
  @CheckPermission(
    EPermissionAction.GET_YEAR_FILTER,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getYearsFilterResponse)
  async getYearsForFilter(@Query() dto: GetYearsForFilterQueryDto) {
    return this.operationPlanService.getYearsForFilter(dto);
  }

  @Get('/creatable-years')
  @CheckPermission(
    EPermissionAction.CREATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse({ status: 200, type: CreatableYearsEntity })
  async getCreatableYears(): Promise<CreatableYearsEntity> {
    return { years: await this.operationPlanService.getCreatableYears() };
  }

  @Get('/copy')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getOpPlanListResponse)
  async findPrevious(@Query() opCopy: OPCopyDto) {
    return this.operationPlanService.getOPPlanListForEntity(
      opCopy.entityType,
      opCopy.entityId,
    );
  }

  @Get(':planId/comment')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse({ status: 200, type: [OperationPlanCommentResponseEntity] })
  listOperationPlanComments(
    @GetUser() user: User,
    @Param() params: PlanIdParamDto,
  ): Promise<OperationPlanCommentResponseEntity[]> {
    return this.operationPlanService.listOperationPlanComments(
      params.planId,
      user,
    );
  }

  @Post(':planId/comment')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.COMMENT_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiBody({ type: CreateOperationPlanCommentDto })
  @ApiResponse({ status: 201, type: OperationPlanCommentResponseEntity })
  createOperationPlanComment(
    @GetUser() user: User,
    @Param() params: PlanIdParamDto,
    @Body() dto: CreateOperationPlanCommentDto,
  ): Promise<OperationPlanCommentResponseEntity> {
    return this.operationPlanService.createOperationPlanComment(
      params.planId,
      dto,
      user,
    );
  }

  @Put('comment/:commentId')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.COMMENT_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiParam({ name: 'commentId', description: 'Comment id' })
  @ApiBody({ type: UpdateOperationPlanCommentDto })
  @ApiResponse({ status: 200 })
  async updateOperationPlanComment(
    @GetUser() user: User,
    @Param() params: CommentIdParamDto,
    @Body() dto: UpdateOperationPlanCommentDto,
  ): Promise<void> {
    await this.operationPlanService.updateOperationPlanComment(
      params.commentId,
      dto,
      user,
    );
  }

  @Delete('comment/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.COMMENT_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiParam({ name: 'commentId', description: 'Comment id' })
  @ApiResponse({ status: 204 })
  async deleteOperationPlanComment(
    @GetUser() user: User,
    @Param() params: CommentIdParamDto,
  ): Promise<void> {
    await this.operationPlanService.deleteOperationPlanComment(
      params.commentId,
      user,
    );
  }

  @Post('comment/:commentId/reply')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiParam({ name: 'commentId', description: 'Comment id' })
  @ApiBody({ type: CreateCommentReplyDto })
  @ApiResponse({ status: 201 })
  async addOperationPlanCommentReply(
    @GetUser() user: User,
    @Param() params: CommentIdParamDto,
    @Body() dto: CreateCommentReplyDto,
  ): Promise<void> {
    await this.operationPlanService.addOperationPlanCommentReply(
      params.commentId,
      dto,
      user,
    );
  }

  @Put('comment/:commentId/reply/:replyId')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiParam({ name: 'commentId', description: 'Comment id' })
  @ApiParam({ name: 'replyId', description: 'Reply id' })
  @ApiBody({ type: UpdateCommentReplyDto })
  @ApiResponse({ status: 200 })
  async updateOperationPlanCommentReply(
    @GetUser() user: User,
    @Param() params: CommentReplyRouteParamsDto,
    @Body() dto: UpdateCommentReplyDto,
  ): Promise<void> {
    await this.operationPlanService.updateOperationPlanCommentReply(
      params.commentId,
      params.replyId,
      dto,
      user,
    );
  }

  @Post('comment/:commentId/resolve')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.COMMENT_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiParam({ name: 'commentId', description: 'Comment id' })
  @ApiResponse({ status: 200 })
  async resolveOperationPlanComment(
    @GetUser() user: User,
    @Param() params: CommentIdParamDto,
  ): Promise<void> {
    await this.operationPlanService.resolveOperationPlanComment(
      params.commentId,
      user,
    );
  }

  @Post('comment/:commentId/unresolve')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.COMMENT_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiParam({ name: 'commentId', description: 'Comment id' })
  @ApiResponse({ status: 200 })
  async unresolveOperationPlanComment(
    @GetUser() user: User,
    @Param() params: CommentIdParamDto,
  ): Promise<void> {
    await this.operationPlanService.unresolveOperationPlanComment(
      params.commentId,
      user,
    );
  }

  @Get(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getOperationPlanResponse)
  @ApiResponse(operationPLanNotFoundResponse)
  findById(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
    @Query() query: GetOpQueryParamsDto,
  ) {
    return this.operationPlanService.findOne({
      id: idDto.id,
      user,
      copy: query.isCopy,
      includeDuplicatedActivitiesCount: true,
    });
  }

  @Get('/')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getOpPlanListResponse)
  findAll(
    @GetUser() user: User,
    @Query() operationalPlanListDto: GetOperationPlanListDto,
  ) {
    return this.operationPlanService.findAll(operationalPlanListDto, user);
  }

  @Put(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(updateOperationPlanResponse)
  @ApiResponse(departmentNotFoundResponse)
  @ApiBody({
    description: 'Update OP plan',
    type: ManipulateOperationPlanDto,
  })
  async update(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
    @Body() updateOperationPlanDto: any,
  ) {
    await this.operationPlanService.updateOpPlan(
      idDto.id,
      updateOperationPlanDto,
      user,
    );
  }

  @Put(':id/conflicts/resolve')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(updateOperationPlanResponse)
  @ApiResponse(departmentNotFoundResponse)
  @ApiBody({
    description: 'Resolve OP conflicts',
    type: ManipulateOperationPlanDto,
  })
  async resolveConflicts(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
    @Body() updateOperationPlanDto: any,
  ) {
    await this.operationPlanService.updateOpPlan(
      idDto.id,
      updateOperationPlanDto,
      user,
      true,
    );
  }

  @UseGuards(OktaAuthGuard)
  @Get('permissions/list')
  @ApiResponse(getOpPlanSettingResponse)
  getOperationPermissions(
    @Query() { actions }: GetOperationPlanPermissionsDto,
    @GetUser() user: User,
  ) {
    return this.operationPlanService.getOPPermissionsByActionsArray(
      user,
      actions,
    );
  }

  @UseGuards(OktaAuthGuard)
  @Post('permissions/ids')
  @ApiResponse(getOperationPlanPermisionsByIdsResponse)
  async getOperationPlanPermisionsByIds(
    @GetUser() user: User,
    @Body()
    getOperationPlanPermissionsByIdsDto: GetOperationPlanPermissionsByIdsDto,
  ) {
    return this.operationPlanService.getOPPermissionsByOpIds(
      user,
      getOperationPlanPermissionsByIdsDto.ids,
      getOperationPlanPermissionsByIdsDto.actions,
    );
  }

  @Post('/copy/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.CREATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getOperationPlanResponse)
  async createOpPlanFromCopy(
    @Param() idDto: IdDtoMongo,
    @Body() createOperationPlanFromCopyDto: CreateOperationPlanFromCopyDto,
    @GetUser() user: User,
  ) {
    return this.operationPlanService.createOpPlanFromCopy(
      idDto.id,
      createOperationPlanFromCopyDto.year,
      user,
    );
  }

  @Post(':id/edit/start')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(createOperationPlanResponse)
  async operationPlanEditStart(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
  ): Promise<TOperationPlanCopy> {
    return this.operationPlanService.editStart(idDto.id, user);
  }

  @Post(':id/edit/cancel')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(cancelOpEditResponse)
  async operationPlanEditCancel(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
  ): Promise<void> {
    return this.operationPlanService.editCancel(idDto.id, user);
  }

  @Post(':id/edit/close')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(closeOpEditResponse)
  async operationPlanEditClose(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
  ): Promise<void> {
    return this.operationPlanService.editClose(idDto.id, user);
  }

  @Post(':id/edit/publish')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  async operationPlanPublishEditResult(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
    @Res() res: Response,
  ): Promise<void> {
    this.logger.log('CALL_OP_PUBLISH', {
      userId: user.id,
      operationPlanId: idDto.id,
    });

    const result = await this.operationPlanService.publishEditResult(
      idDto.id,
      user,
    );

    this.logger.log('OP_PUBLISHED', {
      operationPlanId: result?.id,
    });

    if (result.generatePDF) {
      try {
        await this.operationPlanService.saveOpPdf(result.id, user['token']);
      } catch (e) {
        this.logger.log('OP_FAILED_GENERATE_PDF', e);
      }
    }

    res.json(result);
  }

  @Get(':id/edit/get/changes')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(getDiffBetweenTwoOPVersions)
  async getChangesFromMainFile(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
  ): Promise<DiffResult[]> {
    return this.operationPlanService.getChanges(idDto.id, user);
  }

  @Get(':id/check/update')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(getCheckIfUpdatedInfo)
  async checkIfMainOpWasUpdated(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
  ) {
    return this.operationPlanService.checkIfMainOpWasUpdated(idDto.id, user);
  }

  @Get(':id/edit/get/users')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(getEditingUsers)
  async getEditingUsers(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
  ): Promise<TUserBase[]> {
    return this.operationPlanService.getEditingUsers(idDto.id, user.id);
  }

  @Get(':id/sse')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.CREATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @Sse()
  async sse(@Param() { id }: IdDtoMongo) {
    return this.operationPlanEventService.sendSSEEvents(id);
  }

  @Get('/available/objectives/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiPagePaginatedRes(ObjectiveEntity)
  findAvailableObjectives(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
    @Query() getObjectivesByOpDto: GetObjectivesByOpDto,
  ): Promise<{ rows: ObjectiveEntity[]; count: number }> {
    return this.operationPlanService.getAvailableObjectivesByOP(
      idDto.id,
      getObjectivesByOpDto,
      user,
    );
  }

  @Get('/available/department/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getDepartmentListResponse)
  findAvailableDepartments(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
    @Query() getAllDepartmentsDto: GetAllDepartmentsDto,
  ): Promise<{ rows: TDepartmentResponse[]; count: number }> {
    return this.operationPlanService.getAvailableDepartmentsByOP(
      idDto.id,
      getAllDepartmentsDto,
      user,
    );
  }

  @Get('/available/unit')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getUnitByEntityTypeResponse)
  findAvailableUnits(
    @GetUser() user: User,
    @Query() getOpUnitsDto: GetOpUnitsDto,
  ): Promise<PaginationOutputEntity<IDbUnit>> {
    return this.operationPlanService.getAvailableUnits(getOpUnitsDto, user);
  }

  @Get('/available/assessment-level')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getAssessmentLevelListResponse)
  @ApiQuery({
    name: 'includeRetired',
    type: Boolean,
    required: false,
    description:
      'Include retired tiers (Dashboard filter). Defaults to false — the ' +
      'OP-builder dropdown shows active tiers only.',
  })
  findAvailableAssessmentLevels(
    @GetUser() user: User,
    // Read as a single param rather than through a DTO: the route was
    // param-less until `includeRetired` arrived, and clients still append
    // stray query params (React Query leaks `queryKey` into the request).
    // A DTO here would make the global `forbidNonWhitelisted` pipe 400 those
    // requests and empty the Tier dropdown (AOP-6991).
    @Query('includeRetired', new DefaultValuePipe(false), ParseBoolPipe)
    includeRetired: boolean,
  ): Promise<IPaginationOutput<AssessmentLevel>> {
    return this.operationPlanService.getAvailableAssessmentLevels(
      user,
      includeRetired,
    );
  }

  @Get('/available/measure')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getMeasuresListResponse)
  getMeasureList(
    @Query() paginationDto: GetAvailableMeasureDto,
  ): Promise<{ rows: Measure[]; count: number }> {
    return this.operationPlanService.getMeasuresList(paginationDto);
  }

  @Get('available/years/:entityId')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getAllowedYearsResponse)
  async getAllowedYears(
    @GetUser() user: User,
    @Param() getAllowedYearsParamsDto: GetAllowedYearsParamsDto,
    @Query() getAllowedYearsQueryDto: GetAllowedYearsQueryDto,
  ): Promise<number[]> {
    return this.operationPlanService.getAllowedOpYearsByEntityIdAndType(
      getAllowedYearsParamsDto,
      getAllowedYearsQueryDto,
    );
  }

  @Post('/attachment/:id')
  @ApiConsumes('multipart/form-data')
  @ApiResponse(invalidFileTypeResponse)
  @ApiResponse(getOpAttachmentsResponse)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: memoryStorage(),
      limits: { files: 10, fileSize: TEN_MEGA_BYTES_IN_BYTES },
      fileFilter: (_req, file, cb) => {
        const allowedMimeTypes = [
          'text/csv',
          'image/png',
          'image/jpeg',
          'image/jfif',
          'image/svg+xml',
          'application/pdf',
          'application/msword',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ];
        if (!allowedMimeTypes.includes(file.mimetype)) {
          cb(
            new BadRequestException(CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE),
            false,
          );
        } else if (file?.size > TEN_MEGA_BYTES_IN_BYTES) {
          cb(
            new BadRequestException(
              CONTENT_ERROR_VOCABULARY.MAX_FILE_SIZE_REACHED,
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadAttachment(
    @GetUser() user: User,
    @Param() param: IdDtoMongo,
    @UploadedFiles() files: Array<Express.Multer.File>,
  ) {
    return this.operationPlanService.uploadAttachment(files, param.id, user);
  }

  @Get('/attachment/list')
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  async getAttachmentList(
    @GetUser() user: User,
    @Query() query: GetAttachmentListDto,
  ) {
    return this.operationPlanService.getAttachmentList(query.documentId, user);
  }

  @Get('/attachment/download/:id')
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  async downloadAttachment(
    @Param() idDto: IdDtoPG,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { stream, filename, mimeType } =
      await this.operationPlanService.downloadAttachment(idDto.id, user);

    res.header('Content-Type', mimeType);
    res.header('Content-Disposition', `attachment; filename=${filename}`);

    stream.pipe(res);
  }

  @Delete('/attachment/drop/:id')
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  async deleteAttachment(@Param() idDto: IdDtoPG, @GetUser() user: User) {
    return this.operationPlanService.deleteAttachment(idDto.id, user);
  }

  @Get('/manpower/migrate')
  async modifyManpower() {
    return this.operationPlanService.manpowerMigrate();
  }

  @Delete(':id')
  @CheckPermission(
    EPermissionAction.DELETE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  async delete(
    @Param('id') id: string,
    @Query() deleteOperationPlanDto: DeleteOperationPlanDto,
    @GetUser() user: User,
  ) {
    const env = this.appConfigService.appEnv;
    if (env === ENodeEnv.PRODUCTION) {
      return;
    }

    await this.operationPlanService.delete(id, deleteOperationPlanDto, user);
  }
}
