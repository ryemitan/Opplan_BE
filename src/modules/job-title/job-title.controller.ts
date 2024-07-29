import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import {
  createJobTitleResponse,
  deleteJobTitlesResponse,
  getJobTitlesResponse,
  jobTitleFullNameExists,
  jobTitleShortNameExists,
  updateJobTitlesResponse,
} from '@common/response-samples/job-title.response';
import { IdDtoPG } from '@common/validation/common.dto';
import { CreateJobTitleDto } from '@modules/job-title/dto/create-job-title.dto';
import { GetAllJobTitlesDto } from '@modules/job-title/dto/get-all-job-titles.dto';
import { UpdateJobTitleDto } from '@modules/job-title/dto/update-job-title.dto';
import { JobTitleService } from '@modules/job-title/job-title.service';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Job title')
@Controller('job-title')
export class JobTitleController {
  constructor(protected readonly jobTitleService: JobTitleService) {}

  @Post()
  @ApiResponse(createJobTitleResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(jobTitleShortNameExists)
  @ApiResponse(jobTitleFullNameExists)
  async create(@Body() data: CreateJobTitleDto) {
    return this.jobTitleService.create(data);
  }

  @Get()
  @ApiResponse(getJobTitlesResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  async findAll(@Query() data: GetAllJobTitlesDto) {
    return this.jobTitleService.findAll(data);
  }

  @Patch('/:id')
  @ApiResponse(updateJobTitlesResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(jobTitleShortNameExists)
  @ApiResponse(jobTitleFullNameExists)
  async update(@Param() query: IdDtoPG, @Body() data: UpdateJobTitleDto) {
    return this.jobTitleService.update(query.id, data);
  }

  @Delete('/:id')
  @ApiResponse(deleteJobTitlesResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  async delete(@Param() query: IdDtoPG) {
    return this.jobTitleService.delete(query.id);
  }
}
