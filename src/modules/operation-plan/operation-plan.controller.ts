import { ENodeEnv } from '@common/enums/node-env.enum';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { GeneratePdfDto } from '@modules/operation-plan/dto/generate-pdf.dto';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiResponse, ApiTags } from '@nestjs/swagger';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { ManipulateOperationPlanDto } from '@modules/operation-plan/dto/manipulate-operation-plan.dto';
import {
  departmentNotFoundResponse,
  getDepartmentListResponse,
} from '@common/response-samples/department.response';
import { IdDtoMongo } from '@common/validation/common.dto';
import {
  createOperationPlanResponse,
  getOperationPlanResponse,
  getOpPlanListResponse,
  getOpPlanSettingResponse,
  getYearsFilterResponse,
  operationPLanNotFoundResponse,
  updateOperationPlanOnEditFlagResponse,
  updateOperationPlanResponse,
} from '@common/response-samples/operation-plan.response';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { GetOperationPlanListDto } from '@modules/operation-plan/dto/get-operation-plan-list.dto';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { UpdateOnEditOpFlagDto } from '@modules/operation-plan/dto/update-on-edit-op-flag.dto';
import { GetOperationPlanPermissionsDto } from '@modules/operation-plan/dto/get-operation-plan-permissions.dto';
import { Response } from 'express';
import { GetObjectivesByOpDto } from '@modules/operation-plan/dto/get-objectives-by-op.dto';
import { ObjectiveEntity } from '@modules/objective/entities/objective.entity';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { GetActivitiesByOpDto } from '@modules/operation-plan/dto/get-activities-by-op.dto';
import { ActivityEntity } from '@modules/activity/entities/activity.entity';
import { GetAllDepartmentsDto } from '@modules/department/dto/department.dto';
import { TDepartmentResponse } from '@common/types/department.types';
import { GetOpUnitsDto } from '@modules/operation-plan/dto/get-op-units.dto';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { Unit } from '@common/database/models/unit.model';
import { getUnitByEntityTypeResponse } from '@common/response-samples/unit.response';
import { getAssessmentLevelListResponse } from '@common/response-samples/assessment-level.response';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { getMeasuresListResponse } from '@common/response-samples/measure';
import { Measure } from '@common/database/models/measure.model';
import { GetAvailableMeasureDto } from '@modules/operation-plan/dto/get-available-measure.dto';
import { OperationPlanPermissionEntity } from '@common/permissions/entities';

@ApiTags('Operation plan')
@Controller('operation-plan')
export class OperationPlanController {
  constructor(
    protected readonly operationPlanService: OperationPlanService,
    private readonly config: AppConfigService,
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
  async getYearsForFilter() {
    return this.operationPlanService.getYearsForFilter();
  }

  @Get(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getOperationPlanResponse)
  @ApiResponse(operationPLanNotFoundResponse)
  findById(@GetUser() user: User, @Param() idDto: IdDtoMongo) {
    return this.operationPlanService.findOne(idDto.id, user);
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
    return this.operationPlanService.updateOpPlan(
      idDto.id,
      updateOperationPlanDto,
      user,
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

  @Patch(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse(updateOperationPlanOnEditFlagResponse)
  async updateOnEditFlag(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
    @Body() updateOnEditOpFlagDto: UpdateOnEditOpFlagDto,
  ): Promise<void> {
    return this.operationPlanService.updateOnEditFlag(
      idDto.id,
      updateOnEditOpFlagDto.onEdit,
      user.id,
    );
  }

  @Get('pdf/generate')
  @CheckPermission(
    EPermissionAction.GENERATE_OP_PLAN_PDF,
    OperationPlanPermissionEntity,
  )
  async generatePDF(@Query() data: GeneratePdfDto, @Res() res: Response) {
    if (this.config.appEnv !== ENodeEnv.LOCAL) {
      const { stream, fileName } = await this.operationPlanService.generatePDF(
        data.documentId,
        data.filename,
        data.isPreviousVersion,
      );

      res.header('Content-Type', 'application/pdf');
      res.header('Content-Disposition', `attachment; filename=${fileName}`);

      stream.pipe(res);
    } else {
      res.send();
    }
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

  @Get('/available/activities/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiPagePaginatedRes(ActivityEntity)
  findAvailableActivities(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
    @Query() getActivitiesByOpDto: GetActivitiesByOpDto,
  ): Promise<{ rows: ActivityEntity[]; count: number }> {
    return this.operationPlanService.getAvailableActivitiesByOP(
      idDto.id,
      getActivitiesByOpDto,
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
  ): Promise<PaginationOutputEntity<Unit>> {
    return this.operationPlanService.getAvailableUnits(getOpUnitsDto, user);
  }

  @Get('/available/assessment-level')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.UPDATE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getAssessmentLevelListResponse)
  findAvailableAssessmentLevels(
    @GetUser() user: User,
  ): Promise<IPaginationOutput<AssessmentLevel>> {
    return this.operationPlanService.getAvailableAssessmentLevels(user);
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
}
