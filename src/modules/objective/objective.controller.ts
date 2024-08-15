import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  BadRequestException,
  Query,
} from '@nestjs/common';
import { ObjectiveService } from './objective.service';
import { CreateObjectiveDto } from './dto/create-objective.dto';
import { UpdateObjectiveDto } from './dto/update-objective.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { CreateObjectiveTier1Dto } from '@modules/objective/dto/create-objective-tier-1.dto';
import { CreateObjectiveTier175Dto } from '@modules/objective/dto/create-objective-tier-1-75.dto';
import { CreateObjectiveTier2Dto } from '@modules/objective/dto/create-objective-tier-2.dto';
import { ApiTags } from '@nestjs/swagger';
import { PaginationDto } from '@common/validation/common.dto';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { ObjectiveEntity } from '@modules/objective/entities/objective.entity';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';

@ApiTags('Objective')
@Controller('objective')
export class ObjectiveController {
  constructor(private readonly objectiveService: ObjectiveService) {}

  @Post()
  @CheckPermission(EPermissionAction.MANIPULATE_OBJECTIVE, 'Objective')
  create(
    @GetUser() user: User,
    @Body() createObjectiveDto: CreateObjectiveDto,
  ) {
    const { roles } = user;
    const { tierId, divisionIds, departmentIds } = createObjectiveDto;

    if (tierId === EAssessmentLevelIdObjective.TIER_1) {
      return this.objectiveService.createTier1(
        new CreateObjectiveTier1Dto(createObjectiveDto.name),
        roles,
      );
    }

    if (tierId === EAssessmentLevelIdObjective.TIER_175) {
      if (!divisionIds) {
        throw new BadRequestException(
          'divisionId should be set for tier 1.75 objective',
        );
      }

      if (divisionIds) {
        return this.objectiveService.createTier175(
          new CreateObjectiveTier175Dto(createObjectiveDto.name, divisionIds),
          roles,
        );
      }
    }

    if (tierId === EAssessmentLevelIdObjective.TIER_2) {
      if (!departmentIds) {
        throw new BadRequestException(
          'departmentId should be set for tier 2 objective',
        );
      }

      if (departmentIds) {
        return this.objectiveService.createTier2(
          new CreateObjectiveTier2Dto(createObjectiveDto.name, departmentIds),
          roles,
        );
      }
    }

    throw new BadRequestException('Unknown tierId');
  }

  @Get()
  @ApiPagePaginatedRes(ObjectiveEntity)
  @CheckPermission(EPermissionAction.MANIPULATE_OBJECTIVE, 'Objective')
  async findAll(
    @GetUser() user: User,
    @Query() filter: PaginationDto,
  ): Promise<PaginationOutputEntity<ObjectiveEntity>> {
    return await this.objectiveService.findMany(filter, user.roles);
  }

  @Get(':id')
  @CheckPermission(EPermissionAction.MANIPULATE_OBJECTIVE, 'Objective')
  findOne(@GetUser() user: User, @Param('id') id: string) {
    return this.objectiveService.findOne(+id, user.roles);
  }

  @Patch(':id')
  @CheckPermission(EPermissionAction.MANIPULATE_OBJECTIVE, 'Objective')
  update(
    @GetUser() user: User,
    @Param('id') id: string,
    @Body() updateObjectiveDto: UpdateObjectiveDto,
  ) {
    return this.objectiveService.update(+id, updateObjectiveDto, user.roles);
  }

  @Delete(':id')
  @CheckPermission(EPermissionAction.MANIPULATE_OBJECTIVE, 'Objective')
  async delete(@GetUser() user: User, @Param('id') id: string): Promise<void> {
    return await this.objectiveService.delete(+id, user.roles);
  }
}
