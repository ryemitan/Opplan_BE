import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import {
  createJobTitleResponse,
  getJobTitlesResponse,
  jobTitleFullNameExists,
  jobTitleShortNameExists,
} from '@common/response-samples/job-title.response';
import { PaginationDto } from '@common/validation/common.dto';
import { CreateJobTitleDto } from '@modules/job-title/dto/create-job-title.dto';
import { JobTitleService } from '@modules/job-title/job-title.service';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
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
  async findAll(@Query() data: PaginationDto) {
    return this.jobTitleService.findAll(data);
  }
}
