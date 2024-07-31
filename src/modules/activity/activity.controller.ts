import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { ActivityService } from './activity.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import {
  createActivityResponse,
  parentActivityNotFound,
  parentShouldNotBePresent,
  parentWrongType,
} from '@common/response-samples/activity.response';
import { GetActivitiesFilterDto } from '@modules/activity/dto/get-activities-filter.dto';
import { ActivityEntity } from '@modules/activity/entities/activity.entity';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';

@ApiTags('Activity')
@Controller('activity')
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Post()
  @ApiResponse(createActivityResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(parentActivityNotFound)
  @ApiResponse(parentWrongType)
  @ApiResponse(parentShouldNotBePresent)
  async create(@Body() createActivityDto: CreateActivityDto): Promise<void> {
    return void (await this.activityService.create(createActivityDto));
  }

  @Get()
  @ApiPagePaginatedRes(ActivityEntity)
  async findMany(
    @Query() filter: GetActivitiesFilterDto,
  ): Promise<IPaginationOutput<ActivityEntity>> {
    return await this.activityService.findMany(filter);
  }

  @Get(':id')
  async findOne(@Param('id') id: number): Promise<ActivityEntity> {
    return await this.activityService.findOne(id);
  }
}
