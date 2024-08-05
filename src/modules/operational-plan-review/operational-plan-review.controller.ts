import { User } from '@common/database/models/user.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import {
  activeReviewIsOpened,
  createOperationPlanResponse,
  operationalPlanNotFound,
} from '@common/response-samples/operation-plan-review.response';
import { CreateReviewRequestDto } from '@modules/operational-plan-review/dto/create-review-request.dto';
import { OperationalPlanReviewService } from '@modules/operational-plan-review/operational-plan-review.service';
import { Body, Controller, Post } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('OperationalPlanReview')
@Controller('operational-plan-review')
export class OperationalPlanReviewController {
  constructor(
    protected readonly operationalPlanReviewService: OperationalPlanReviewService,
  ) {}

  @Post()
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(createOperationPlanResponse)
  @ApiResponse(operationalPlanNotFound)
  @ApiResponse(activeReviewIsOpened)
  @CheckPermission(
    EPermissionAction.REQUEST_DOCUMENT_REVIEW,
    'OperationalPlanReview',
  )
  async createRequest(
    @Body() data: CreateReviewRequestDto,
    @GetUser() user: User,
  ) {
    return this.operationalPlanReviewService.createOpReviewRequest(
      data.documentId,
      user.id,
    );
  }
}
