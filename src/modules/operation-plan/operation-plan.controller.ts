import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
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
  updateOperationPlanResponse,
} from '@common/response-samples/operation-plan.response';
import { Department } from '@common/database/models/department.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { GetOperationPlanListDto } from '@modules/operation-plan/dto/get-operation-plan-list.dto';

@ApiTags('Operation plan')
@Controller('operation-plan')
export class OperationPlanController {
  constructor(protected readonly operationPlanService: OperationPlanService) {}

  @Post()
  @UseGuards(OktaAuthGuard)
  @ApiBearerAuth()
  @ApiResponse(createOperationPlanResponse)
  @ApiResponse(departmentNotFoundResponse)
  async create(
    @GetUser() user: User,
    @Body() createOperationPlanDto: CreateOperationPlanDto,
  ) {
    return this.operationPlanService.create(createOperationPlanDto, user.id);
  }

  @Get(':id')
  @ApiResponse(getOperationPlanResponse)
  @ApiResponse(operationPLanNotFoundResponse)
  findById(@Param() idDto: IdDtoMongo) {
    return this.operationPlanService.findOne(idDto.id);
  }

  @Get('/')
  @ApiResponse(getOpPlanListResponse)
  findAll(
    @Query() operationalPlanListDto: GetOperationPlanListDto,
  ): Promise<{ rows: Department[]; count: number }> {
    return this.operationPlanService.findAll(operationalPlanListDto);
  }

  @Put(':id')
  @UseGuards(OktaAuthGuard)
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
    @Body() updateOperationPlanDto: ManipulateOperationPlanDto,
  ) {
    return this.operationPlanService.updateOpPlan(
      idDto.id,
      updateOperationPlanDto,
      user.id,
    );
  }

  @UseGuards(OktaAuthGuard)
  @Get('permissions/list')
  @ApiResponse(getOpPlanSettingResponse)
  getOperationPermissions(@GetUser() user: User) {
    return this.operationPlanService.getOpPermissions(user);
  }
}
