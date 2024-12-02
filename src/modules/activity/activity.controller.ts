import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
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
import { GetProgrammesInitiativesFilterDto } from '@modules/activity/dto/get-programmes-initiatives-filter.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';

@ApiTags('Activity')
@Controller('activity')
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Post()
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiHttpExceptionRes(
    ConflictException,
    ACTIVITY_ERROR_VOCABULARY.NOT_UNIQUE_NAME.message,
  )
  @ApiResponse(unauthorizedExceptionResponse)
  async create(@Body() dto: CreateActivityDto, @GetUser() user: User) {
    await this.activityService.create(dto, user);
  }

  @Get('/transit')
  async transitionToNewFlow() {
    return this.activityService.transitionToNewFlow();
  }

  @Get('/activities')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiPagePaginatedRes(ActivityEntity)
  async findManyActivity(
    @Query() filter: GetActivitiesFilterDto,
    @GetUser() user: User,
  ): Promise<IPaginationOutput<ActivityEntity>> {
    return await this.activityService.findManyActivities(filter, user);
  }

  @Get('/programmes-initiatives')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiPagePaginatedRes(ActivityEntity)
  async findManyProgrammesInitiatives(
    @Query() filter: GetProgrammesInitiativesFilterDto,
  ): Promise<IPaginationOutput<ActivityEntity>> {
    return await this.activityService.findManyProgrammesInitiatives(filter);
  }

  @Get(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiHttpExceptionRes(
    NotFoundException,
    ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
  )
  async findOne(
    @Param('id') id: number,
    @GetUser() user: User,
  ): Promise<ActivityEntity> {
    return await this.activityService.findOne(id, user);
  }

  @Put(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiHttpExceptionRes(
    ConflictException,
    ACTIVITY_ERROR_VOCABULARY.NOT_UNIQUE_NAME.message,
  )
  async update(
    @Param('id') id: number,
    @Body() dto: UpdateActivityDto,
    @GetUser() user: User,
  ): Promise<void> {
    return await this.activityService.update(id, dto, user);
  }

  @Delete(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE, ActivityPermissionEntity)
  @ApiHttpExceptionRes(
    NotFoundException,
    ACTIVITY_ERROR_VOCABULARY.ACTIVITY_NOT_FOUND.message,
  )
  async delete(@Param('id') id: number, @GetUser() user: User): Promise<void> {
    return await this.activityService.delete(id, user);
  }
}
