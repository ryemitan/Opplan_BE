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
import { ApiBody, ApiResponse, ApiTags } from '@nestjs/swagger';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { ManipulateOperationPlanDto } from '@modules/operation-plan/dto/manipulate-operation-plan.dto';
import { departmentNotFoundResponse } from '@common/response-samples/department.response';
import { IdDtoMongo, PaginationDto } from '@common/validation/common.dto';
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

@ApiTags('Operation plan')
@Controller('operation-plan')
export class OperationPlanController {
  constructor(protected readonly operationPlanService: OperationPlanService) {}

  @Post()
  @ApiResponse(createOperationPlanResponse)
  @ApiResponse(departmentNotFoundResponse)
  // @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Create OP plan',
    type: ManipulateOperationPlanDto,
  })
  // @UseInterceptors(FileInterceptor('image'))
  async create(
    @Body() createOperationPlanDto: ManipulateOperationPlanDto,
    // @UploadedFile() file: Express.Multer.File,
  ) {
    // const imageUrl = await this.imageUploadService.uploadImage(file); // TODO will be implemented in the next story
    return this.operationPlanService.create(createOperationPlanDto);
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
    @Query() paginationDto: PaginationDto,
  ): Promise<{ rows: Department[]; count: number }> {
    return this.operationPlanService.findAll(paginationDto);
  }

  @Put(':id')
  @ApiResponse(updateOperationPlanResponse)
  @ApiResponse(departmentNotFoundResponse)
  @ApiBody({
    description: 'Update OP plan',
    type: ManipulateOperationPlanDto,
  })
  async update(
    @Param() idDto: IdDtoMongo,
    @Body() updateOperationPlanDto: ManipulateOperationPlanDto,
  ) {
    return this.operationPlanService.updateOpPlan(
      idDto.id,
      updateOperationPlanDto,
    );
  }

  @UseGuards(OktaAuthGuard)
  @Get('permissions/list')
  @ApiResponse(getOpPlanSettingResponse)
  getOperationPermissions(@GetUser() user: User) {
    return this.operationPlanService.getOpPermissions(user);
  }
}
