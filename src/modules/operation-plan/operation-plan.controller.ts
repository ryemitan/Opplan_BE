import { generatePdfDto } from '@modules/operation-plan/dto/generate-pdf.dto';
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
import { departmentNotFoundResponse } from '@common/response-samples/department.response';
import { IdDtoMongo } from '@common/validation/common.dto';
import {
  createOperationPlanResponse,
  getOperationPlanResponse,
  getOpPlanListResponse,
  getOpPlanSettingResponse,
  operationPLanNotFoundResponse,
  updateOperationPlanOnEditFlagResponse,
  updateOperationPlanResponse,
} from '@common/response-samples/operation-plan.response';
import { Department } from '@common/database/models/department.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { GetOperationPlanListDto } from '@modules/operation-plan/dto/get-operation-plan-list.dto';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { UpdateOnEditOpFlagDto } from '@modules/operation-plan/dto/update-on-edit-op-flag.dto';
import { Response } from 'express';

@ApiTags('Operation plan')
@Controller('operation-plan')
export class OperationPlanController {
  constructor(protected readonly operationPlanService: OperationPlanService) {}

  @Post()
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.CREATE_OP_PLAN, 'OP')
  @ApiBearerAuth()
  @ApiResponse(createOperationPlanResponse)
  @ApiResponse(departmentNotFoundResponse)
  async create(
    @GetUser() user: User,
    @Body() createOperationPlanDto: CreateOperationPlanDto,
  ) {
    return this.operationPlanService.create(createOperationPlanDto, user);
  }

  @Get(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW_OP_PLAN, 'OP')
  @ApiResponse(getOperationPlanResponse)
  @ApiResponse(operationPLanNotFoundResponse)
  findById(@GetUser() user: User, @Param() idDto: IdDtoMongo) {
    return this.operationPlanService.findOne(idDto.id, user);
  }

  @Get('/')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW_OP_PLAN, 'OP')
  @ApiResponse(getOpPlanListResponse)
  findAll(
    @GetUser() user: User,
    @Query() operationalPlanListDto: GetOperationPlanListDto,
  ): Promise<{ rows: Department[]; count: number }> {
    return this.operationPlanService.findAll(operationalPlanListDto, user);
  }

  @Put(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.UPDATE_OP_PLAN, 'OP')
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
  getOperationPermissions(@GetUser() user: User) {
    return this.operationPlanService.getOpPermissions(user);
  }

  @Patch(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.UPDATE_OP_PLAN, 'OP')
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

  @Post('pdf/generate')
  @CheckPermission(EPermissionAction.GENERATE_OP_PLAN_PDF, 'OP')
  async generatePDF(@Body() data: generatePdfDto, @Res() res: Response) {
    try {
      const pdfBuffer = await this.operationPlanService.generatePDF(
        data.htmlString,
      );
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=${data.filename}.pdf`,
        'Content-Length': pdfBuffer.length,
      });
      res.end(pdfBuffer);
    } catch (error) {
      res.status(500).send('Error generating PDF');
    }
  }
}
