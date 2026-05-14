import { Controller, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { OperationPlanArchiveService } from '@modules/operation-plan-archive/operation-plan-archive.service';
import { ArchiveOpPlanResponseDto } from '@modules/operation-plan-archive/dto/archive-op-plan.dto';
import { UnarchiveOpPlanResponseDto } from '@modules/operation-plan-archive/dto/unarchive-op-plan.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { IdDtoMongo } from '@common/validation/common.dto';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OperationPlanPermissionEntity } from '@common/permissions/entities';

@ApiTags('Operation plan')
@Controller('operation-plan')
export class OperationPlanArchiveController {
  constructor(private readonly archiveService: OperationPlanArchiveService) {}

  @Post(':id/archive')
  @CheckPermission(
    EPermissionAction.ARCHIVE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiBearerAuth()
  @ApiResponse({ status: 201, type: ArchiveOpPlanResponseDto })
  async archive(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
  ): Promise<ArchiveOpPlanResponseDto> {
    const archived = await this.archiveService.archiveManual(idDto.id, user);

    return {
      archived: true,
      operationPlanId: archived._id.toString(),
      archivedAt: archived.archivedAt,
    };
  }

  @Post(':id/unarchive')
  @CheckPermission(
    EPermissionAction.UNARCHIVE_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiOperation({
    description:
      'Restores the plan to the Previous tab with the same status as before archiving.',
  })
  @ApiBearerAuth()
  @ApiResponse({ status: 201, type: UnarchiveOpPlanResponseDto })
  @ApiResponse({
    status: 400,
    description: 'Plan is not archived',
  })
  @ApiResponse({ status: 404, description: 'Plan not found' })
  async unarchive(
    @GetUser() user: User,
    @Param() idDto: IdDtoMongo,
  ): Promise<UnarchiveOpPlanResponseDto> {
    const plan = await this.archiveService.unarchiveManual(idDto.id, user);

    return {
      unarchived: true,
      operationPlanId: plan._id.toString(),
      unarchivedAt: plan.updatedAt ?? new Date(),
    };
  }
}
