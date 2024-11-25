import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Delete,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ActivityService } from './activity.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { GetActivitiesFilterDto } from '@modules/activity/dto/get-activities-filter.dto';
import { ActivityEntity } from '@modules/activity/entities/activity.entity';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { ApiHttpExceptionRes } from '@common/open-api/decorators/api-http-exception-response.decorator';
import { ACTIVITY_ERROR_VOCABULARY } from '@common/error-vocabularies/activity.error.vocabulary';
import { UpdateActivityDto } from '@modules/activity/dto/update-activity.dto';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { ActivityPermissionEntity } from '@common/permissions/entities';

@ApiTags('Activity')
@Controller('activity')
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Post()
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiHttpExceptionRes(
    NotFoundException,
    ACTIVITY_ERROR_VOCABULARY.PARENT_ACTIVITY_NOT_FOUND.message,
  )
  @ApiHttpExceptionRes(
    ConflictException,
    ACTIVITY_ERROR_VOCABULARY.NOT_UNIQUE_NAME.message,
  )
  @ApiHttpExceptionRes(
    BadRequestException,
    ACTIVITY_ERROR_VOCABULARY.WRONG_PARENT_ACTIVITY_TYPE.message,
    ACTIVITY_ERROR_VOCABULARY.INITIATIVE_ACTIVITY_SHOULD_NOT_HAVE_PARENTS
      .message,
  )
  @ApiResponse(unauthorizedExceptionResponse)
  async create(@Body() dto: CreateActivityDto): Promise<void> {
    await this.activityService.create(dto);
  }

  @Get('/transit')
  async transitionToNewFlow() {
    return this.activityService.transitionToNewFlow();
  }

  @Get()
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiPagePaginatedRes(ActivityEntity)
  async findMany(
    @Query() filter: GetActivitiesFilterDto,
  ): Promise<IPaginationOutput<ActivityEntity>> {
    return await this.activityService.findMany(filter);
  }

  @Get(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiHttpExceptionRes(
    NotFoundException,
    ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
  )
  async findOne(@Param('id') id: number): Promise<ActivityEntity> {
    return await this.activityService.findOne(id);
  }

  @Put(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiHttpExceptionRes(
    NotFoundException,
    ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
    ACTIVITY_ERROR_VOCABULARY.PARENT_ACTIVITY_NOT_FOUND.message,
  )
  @ApiHttpExceptionRes(
    ConflictException,
    ACTIVITY_ERROR_VOCABULARY.NOT_UNIQUE_NAME.message,
  )
  @ApiHttpExceptionRes(
    BadRequestException,
    ACTIVITY_ERROR_VOCABULARY.WRONG_PARENT_ACTIVITY_TYPE.message,
    ACTIVITY_ERROR_VOCABULARY.INITIATIVE_ACTIVITY_SHOULD_NOT_HAVE_PARENTS
      .message,
  )
  async update(
    @Param('id') id: number,
    @Body() dto: UpdateActivityDto,
  ): Promise<void> {
    return await this.activityService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiHttpExceptionRes(
    NotFoundException,
    ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
  )
  async delete(@Param('id') id: number): Promise<void> {
    return await this.activityService.delete(id);
  }
}
