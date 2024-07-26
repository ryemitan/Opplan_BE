import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiResponse, ApiTags } from '@nestjs/swagger';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { departmentNotFoundResponse } from '@common/response-samples/department.response';
import { IdDtoMongo } from '@common/validation/common.dto';
import {
  createOperationPlanResponse,
  getOperationPlanResponse,
  operationPLanNotFoundResponse,
} from '@common/response-samples/operation-plan.response';

@ApiTags('Operation plan')
@Controller('operation-plan')
export class OperationPlanController {
  constructor(protected readonly operationPlanService: OperationPlanService) {}

  @Post()
  @ApiResponse(createOperationPlanResponse)
  @ApiResponse(departmentNotFoundResponse)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Upload image',
    type: CreateOperationPlanDto,
  })
  @UseInterceptors(FileInterceptor('image'))
  async create(
    @Body() createOperationPlanDto: CreateOperationPlanDto,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    @UploadedFile() file: Express.Multer.File,
  ) {
    // const imageUrl = await this.imageUploadService.uploadImage(file); // TODO will be implemented in the next story
    return this.operationPlanService.create(createOperationPlanDto, 'imageUrl');
  }

  @Get(':id')
  @ApiResponse(getOperationPlanResponse)
  @ApiResponse(operationPLanNotFoundResponse)
  findById(@Param() idDto: IdDtoMongo) {
    return this.operationPlanService.findOne(idDto.id);
  }
}
