import {
  Body,
  Controller,
  Post,
  Param,
  Query,
  UseGuards,
  Get,
  Put,
} from '@nestjs/common';
import { ApiResponse, ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { OPRecallService } from './operational-plan-recall.service';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { ERole } from '@modules/user-role/enums/role.enum';
import { OPRecall } from '@common/database/models/operation-plan-recall.model';
import { RecallResult } from './interfaces/recall-result.interface';

@ApiTags('OperationalPlanRecall')
@Controller('operational-plan-recall')
@UseGuards(OktaAuthGuard)
@ApiBearerAuth()
export class OPRecallController {
  constructor(private readonly opRecallService: OPRecallService) {}

  @Get('recallDocument/:documentId/:version')
  @ApiResponse({
    status: 200,
    description: 'Document recall status updated successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 403, description: 'User does not have permission' })
  @CheckPermission(EPermissionAction.MANIPULATE_OPRECALL, OPRecall)
  async recallDocument(
    @Query('userRole') userRole: ERole,
    @Param('documentId') documentId: number,
    @Param('version') version: string,
  ): Promise<RecallResult> {
    return this.opRecallService.recallDocument(
      documentId,
      version,
      userRole as ERole,
    );
  }

  @Put('documentSentForReview/:documentId/:version')
  @ApiResponse({
    status: 200,
    description: 'Document recall status updated successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 403, description: 'User does not have permission' })
  @CheckPermission(EPermissionAction.MANIPULATE_OPRECALL, OPRecall)
  async documentSentForReview(
    @Body() body: { stage: string; userRole: ERole },
    @Param('documentId') documentId: number,
    @Param('version') version: string,
  ): Promise<void> {
    this.opRecallService.documentSentForReview(
      documentId,
      version,
      body.userRole,
    );
  }

  @Put('reviewStarted/:documentId/:version')
  @ApiResponse({
    status: 200,
    description: 'Document review started successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 403, description: 'User does not have permission' })
  @CheckPermission(EPermissionAction.MANIPULATE_OPRECALL, OPRecall)
  async reviewStarted(
    @Body() body: { stage: string; userRole: ERole },
    @Param('documentId') documentId: number,
    @Param('version') version: string,
  ): Promise<void> {
    this.opRecallService.reviewStarted(documentId, version, body.stage);
  }

  @Get('checkRecallStatus/:documentId/:version')
  @ApiResponse({
    status: 200,
    description: 'Document recall status updated successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 403, description: 'User does not have permission' })
  @CheckPermission(EPermissionAction.MANIPULATE_OPRECALL, OPRecall)
  async checkRecallStatus(
    @Param('documentId') documentId: number,
    @Param('version') version: string,
  ): Promise<RecallResult> {
    return this.opRecallService.checkRecallStatus(documentId, version);
  }

  @Put('resetRecallStatus/:documentId/:version')
  @ApiResponse({
    status: 200,
    description: 'Document recall status reset successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 403, description: 'User does not have permission' })
  @CheckPermission(EPermissionAction.MANIPULATE_OPRECALL, OPRecall)
  async resetRecallStatus(
    @Param('documentId') documentId: number,
    @Param('version') version: string,
    @Body() body: { userRole: ERole },
  ): Promise<void> {
    this.opRecallService.resetRecallStatus(documentId, version, body.userRole);
  }
}
