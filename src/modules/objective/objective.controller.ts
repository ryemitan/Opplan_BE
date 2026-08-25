import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  BadRequestException,
  Query,
  Put,
  ForbiddenException,
  NotFoundException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ObjectiveService } from './objective.service';
import { CreateObjectiveDto } from './dto/create-objective.dto';
import { UpdateObjectiveDto } from './dto/update-objective.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import {
  ObjectiveBriefDto,
  ObjectiveEntity,
} from '@modules/objective/entities/objective.entity';
import { ObjectiveListOutputEntity } from '@modules/objective/entities/objective-list-output.entity';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { ApiHttpExceptionRes } from '@common/open-api/decorators/api-http-exception-response.decorator';
import { OBJECTIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/objective.error.vocabulary';
import { GetObjectiveListDto } from '@modules/objective/dto/get.objective.list.dto';
import { ObjectivePermissionEntity } from '@common/permissions/entities';
import { GetObjectiveByTierDto } from './dto/get.objective.by-tier.dto';
import { GetParentObjectivesDto } from './dto/get-parent-objectives.dto';
import { ObjectiveAssessmentLevelDto } from '@modules/objective/dto/objective-assessment-level.dto';
import { IdDtoPG } from '@common/validation/common.dto';
import { GetAllEntitiesDto } from '@modules/objective/dto/get-all-entities.dto';
import { IGetObjectiveEntitiesResult } from '@modules/objective/interfaces/manipulate-objective.interface';
import {
  createObjectiveResponse,
  getObjectiveEntitiesResponse,
} from '@common/response-samples/objective.response';
import { TCreatedResponse } from '@common/types/common.types';

@ApiTags('Objective')
@Controller('objective')
export class ObjectiveController {
  constructor(private readonly objectiveService: ObjectiveService) {}

  @Post()
  @ApiHttpExceptionRes(
    BadRequestException,
    OBJECTIVE_ERROR_VOCABULARY.NAME_IS_NOT_UNIQUE.message,
    OBJECTIVE_ERROR_VOCABULARY.SOME_DIVISIONS_NOT_EXISTS.message,
    OBJECTIVE_ERROR_VOCABULARY.THE_DIVISION_IDS_IS_NOT_ALLOWED.message,
    OBJECTIVE_ERROR_VOCABULARY.THE_DEPARTMENT_IDS_IS_NOT_ALLOWED.message,
    OBJECTIVE_ERROR_VOCABULARY.DIVISION_ID_SHOULD_BE_SET_FOR_TIER_2.message,
    OBJECTIVE_ERROR_VOCABULARY.DEPARTMENT_ID_SHOULD_BE_SET_FOR_TIER_2.message,
    OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
  )
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_TIER_1_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_TIER_2_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_TIER_2_5_OBJECTIVE.message,
  )
  @ApiResponse(createObjectiveResponse)
  @CheckPermission(EPermissionAction.CREATE, ObjectivePermissionEntity)
  create(
    @Body() createObjectiveDto: CreateObjectiveDto,
    @GetUser() user: User,
  ): Promise<TCreatedResponse> {
    return this.objectiveService.createObjective(createObjectiveDto, user);
  }

  @Get()
  @ApiResponse({ status: 200, type: ObjectiveListOutputEntity })
  @CheckPermission(EPermissionAction.VIEW, ObjectivePermissionEntity)
  async findMany(
    @GetUser() user: User,
    @Query() filter: GetObjectiveListDto,
  ): Promise<ObjectiveListOutputEntity> {
    return await this.objectiveService.findMany(filter, user.roles);
  }

  @Post(':id/retire')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiHttpExceptionRes(
    BadRequestException,
    OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_ALREADY_RETIRED.message,
    OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_RETIRE_USED_IN_ACTIVE_OP
      .message,
    OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CANNOT_RETIRE_NEVER_USED_IN_OP.message,
  )
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @ApiHttpExceptionRes(
    NotFoundException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND.message,
  )
  /**
   * `RETIRE_OBJECTIVE`, not `UPDATE`: this route has no body, and the UPDATE
   * guard subject reads the target `tierId` from the body, so every role whose
   * UPDATE grant carries a tier condition was denied here — only Platform Admin
   * could retire. Scoped by objective id alone, like DELETE.
   */
  @CheckPermission(
    EPermissionAction.RETIRE_OBJECTIVE,
    ObjectivePermissionEntity,
  )
  async retire(@GetUser() user: User, @Param() idDto: IdDtoPG): Promise<void> {
    return this.objectiveService.retire(idDto.id, user.roles, user);
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiHttpExceptionRes(
    BadRequestException,
    OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_NOT_RETIRED.message,
  )
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @ApiHttpExceptionRes(
    NotFoundException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND.message,
  )
  /** `REACTIVATE_OBJECTIVE` — bodyless, same reasoning as `retire` above. */
  @CheckPermission(
    EPermissionAction.REACTIVATE_OBJECTIVE,
    ObjectivePermissionEntity,
  )
  async reactivate(
    @GetUser() user: User,
    @Param() idDto: IdDtoPG,
  ): Promise<void> {
    return this.objectiveService.reactivate(idDto.id, user.roles, user);
  }

  /**
   * AOP-7083 AC-4.4.1 / AC-5.4.1 — candidate parents for a child objective,
   * spanning every active tier at the parent layer. Distinct from
   * `by-tier/:tierId`, which can only speak about one tier.
   *
   * Declared before `@Get(':id')`: Nest matches in declaration order, so the
   * param route would otherwise swallow this literal path.
   */
  @Get('/parent-candidates')
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @ApiHttpExceptionRes(
    BadRequestException,
    OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
  )
  @CheckPermission(EPermissionAction.VIEW, ObjectivePermissionEntity)
  async findParentCandidates(
    @GetUser() user: User,
    @Query() dto: GetParentObjectivesDto,
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    const { childOrganizationalLayer, ...params } = dto;

    return this.objectiveService.findParentObjectiveCandidates(
      childOrganizationalLayer,
      params,
      user.roles,
    );
  }

  @Get(':id')
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @ApiHttpExceptionRes(
    NotFoundException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @CheckPermission(EPermissionAction.VIEW, ObjectivePermissionEntity)
  findOne(@GetUser() user: User, @Param() idDto: IdDtoPG) {
    return this.objectiveService.findOne(idDto.id, user.roles);
  }

  @Put(':id')
  @ApiHttpExceptionRes(
    BadRequestException,
    OBJECTIVE_ERROR_VOCABULARY.NAME_IS_NOT_UNIQUE.message,
    OBJECTIVE_ERROR_VOCABULARY.SOME_DIVISIONS_NOT_EXISTS.message,
    OBJECTIVE_ERROR_VOCABULARY.THE_DIVISION_IDS_IS_NOT_ALLOWED.message,
    OBJECTIVE_ERROR_VOCABULARY.THE_DEPARTMENT_IDS_IS_NOT_ALLOWED.message,
    OBJECTIVE_ERROR_VOCABULARY.DIVISION_ID_SHOULD_BE_SET_FOR_TIER_2.message,
    OBJECTIVE_ERROR_VOCABULARY.DEPARTMENT_ID_SHOULD_BE_SET_FOR_TIER_2.message,
    OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
  )
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_UPDATE_TIER_1_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_UPDATE_TIER_2_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_TIER_2_5_OBJECTIVE.message,
  )
  @ApiHttpExceptionRes(
    NotFoundException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @CheckPermission(EPermissionAction.UPDATE, ObjectivePermissionEntity)
  update(
    @Param() idDto: IdDtoPG,
    @Body() updateObjectiveDto: UpdateObjectiveDto,
    @GetUser() user: User,
  ) {
    return this.objectiveService.updateObjective(
      idDto.id,
      updateObjectiveDto,
      user,
    );
  }

  @Delete(':id')
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @ApiHttpExceptionRes(
    NotFoundException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @CheckPermission(EPermissionAction.DELETE, ObjectivePermissionEntity)
  async delete(@GetUser() user: User, @Param() idDto: IdDtoPG): Promise<void> {
    return await this.objectiveService.delete(idDto.id, user.roles, user);
  }

  @Get('/by-tier/:tierId')
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @ApiHttpExceptionRes(
    NotFoundException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND.message,
  )
  @CheckPermission(EPermissionAction.VIEW, ObjectivePermissionEntity)
  async findManyByTier(
    @GetUser() user: User,
    @Param() params: ObjectiveAssessmentLevelDto,
    @Query() dto: GetObjectiveByTierDto,
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    return this.objectiveService.findObjectivesByAssessmentLevel(
      params.tierId,
      dto,
      user.roles,
    );
  }

  @Get('/entities/:tierId')
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @ApiResponse(getObjectiveEntitiesResponse)
  @CheckPermission(EPermissionAction.CREATE, ObjectivePermissionEntity)
  async findObjectiveEntitiesByTier(
    @GetUser() user: User,
    @Param() params: ObjectiveAssessmentLevelDto,
    @Query() paginationDto: GetAllEntitiesDto,
  ): Promise<IGetObjectiveEntitiesResult> {
    return this.objectiveService.findObjectiveEntitiesByTier(
      params.tierId,
      paginationDto,
      user.roles,
    );
  }
}
