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
} from '@nestjs/common';
import { ObjectiveService } from './objective.service';
import { CreateObjectiveDto } from './dto/create/create-objective.dto';
import { UpdateObjectiveDto } from './dto/update/update-objective.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { CreateObjectiveTier1Dto } from '@modules/objective/dto/create/create-objective-tier-1.dto';
import { CreateObjectiveTier175Dto } from '@modules/objective/dto/create/create-objective-tier-1-75.dto';
import { CreateObjectiveTier2Dto } from '@modules/objective/dto/create/create-objective-tier-2.dto';
import { ApiTags } from '@nestjs/swagger';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import {
  ObjectiveBriefDto,
  ObjectiveEntity,
} from '@modules/objective/entities/objective.entity';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { ApiHttpExceptionRes } from '@common/open-api/decorators/api-http-exception-response.decorator';
import { OBJECTIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/objective.error.vocabulary';
import { GetObjectiveListDto } from '@modules/objective/dto/get.objective.list.dto';
import { ObjectivePermissionEntity } from '@common/permissions/entities';
import { GetObjectiveByTierDto } from './dto/get.objective.by-tier.dto';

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
    OBJECTIVE_ERROR_VOCABULARY.DIVISION_ID_SHOULD_BE_SET_FOR_TIER_1_75.message,
    OBJECTIVE_ERROR_VOCABULARY.DEPARTMENT_ID_SHOULD_BE_SET_FOR_TIER_2.message,
    OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
  )
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_TIER_1_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_TIER_1_75_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_CREATE_TIER_2_OBJECTIVE.message,
  )
  @CheckPermission(EPermissionAction.CREATE, ObjectivePermissionEntity)
  create(
    @GetUser() user: User,
    @Body() createObjectiveDto: CreateObjectiveDto,
  ) {
    const { tierId, name, divisionId, departmentId, parentIds } =
      createObjectiveDto;

    if (tierId === EAssessmentLevelIdObjective.TIER_1) {
      return this.objectiveService.createTier1(
        new CreateObjectiveTier1Dto(name),
      );
    }

    if (tierId === EAssessmentLevelIdObjective.TIER_175) {
      if (!divisionId) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.DIVISION_ID_SHOULD_BE_SET_FOR_TIER_1_75.message,
        );
      }

      if (!parentIds?.length) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_SHOULD_BE_SET_FOR_TIER_1_75.message,
        );
      }

      if (divisionId && parentIds?.length) {
        return this.objectiveService.createTier175(
          new CreateObjectiveTier175Dto(name, divisionId, parentIds),
        );
      }
    }

    if (tierId === EAssessmentLevelIdObjective.TIER_2) {
      if (!departmentId) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.DEPARTMENT_ID_SHOULD_BE_SET_FOR_TIER_2.message,
        );
      }

      if (!parentIds?.length) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_SHOULD_BE_SET_FOR_TIER_2.message,
        );
      }

      if (departmentId && parentIds?.length) {
        return this.objectiveService.createTier2(
          new CreateObjectiveTier2Dto(name, departmentId, parentIds),
        );
      }
    }

    throw new BadRequestException(
      OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
    );
  }

  @Get()
  @ApiPagePaginatedRes(ObjectiveEntity)
  @CheckPermission(EPermissionAction.VIEW, ObjectivePermissionEntity)
  async findMany(
    @GetUser() user: User,
    @Query() filter: GetObjectiveListDto,
  ): Promise<PaginationOutputEntity<ObjectiveEntity>> {
    return await this.objectiveService.findMany(filter, user.roles);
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
  findOne(@GetUser() user: User, @Param('id') id: string) {
    return this.objectiveService.findOne(+id, user.roles);
  }

  @Put(':id')
  @ApiHttpExceptionRes(
    BadRequestException,
    OBJECTIVE_ERROR_VOCABULARY.NAME_IS_NOT_UNIQUE.message,
    OBJECTIVE_ERROR_VOCABULARY.SOME_DIVISIONS_NOT_EXISTS.message,
    OBJECTIVE_ERROR_VOCABULARY.THE_DIVISION_IDS_IS_NOT_ALLOWED.message,
    OBJECTIVE_ERROR_VOCABULARY.THE_DEPARTMENT_IDS_IS_NOT_ALLOWED.message,
    OBJECTIVE_ERROR_VOCABULARY.DIVISION_ID_SHOULD_BE_SET_FOR_TIER_1_75.message,
    OBJECTIVE_ERROR_VOCABULARY.DEPARTMENT_ID_SHOULD_BE_SET_FOR_TIER_2.message,
    OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
  )
  @ApiHttpExceptionRes(
    ForbiddenException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_UPDATE_TIER_1_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_UPDATE_TIER_1_75_OBJECTIVE.message,
    OBJECTIVE_ERROR_VOCABULARY.FORBIDDEN_TO_UPDATE_TIER_2_OBJECTIVE.message,
  )
  @ApiHttpExceptionRes(
    NotFoundException,
    OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
  )
  @CheckPermission(EPermissionAction.UPDATE, ObjectivePermissionEntity)
  update(
    @Param('id') id: string,
    @Body() updateObjectiveDto: UpdateObjectiveDto,
  ) {
    return this.objectiveService.updateObjective(+id, updateObjectiveDto);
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
  async delete(@GetUser() user: User, @Param('id') id: string): Promise<void> {
    return await this.objectiveService.delete(+id, user.roles);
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
    @Param('tierId')
    tierId:
      | EAssessmentLevelIdObjective.TIER_175
      | EAssessmentLevelIdObjective.TIER_2,
    @Query() dto: GetObjectiveByTierDto,
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    if (
      tierId !== EAssessmentLevelIdObjective.TIER_175 &&
      tierId !== EAssessmentLevelIdObjective.TIER_2
    ) {
      throw new NotFoundException(OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND.message);
    }
    if (!dto.entityId) {
      return this.objectiveService.findManyByTierId(dto, tierId, user.roles);
    }
    if (tierId === EAssessmentLevelIdObjective.TIER_175) {
      return this.objectiveService.findManyByDivisionId(dto, user.roles);
    }
    if (tierId === EAssessmentLevelIdObjective.TIER_2) {
      return this.objectiveService.findManyByDepartmentId(dto, user.roles);
    }
    throw new NotFoundException(OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND.message);
  }
}
