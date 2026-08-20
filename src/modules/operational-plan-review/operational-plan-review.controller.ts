import { User } from '@common/database/models/user.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import {
  activeReviewIsOpened,
  baseOperationPlanResponse,
  cannotFindReviewResponse,
  onlyCeoCanApproveResponse,
  onlyCeoCanRejectResponse,
  onlyHeadOfDepartmentCanApproveResponse,
  onlyHeadOfDepartmentCanRejectResponse,
  onlyManagingDirectorCanApproveResponse,
  onlyManagingDirectorCanRejectResponse,
  onlyPlatformAdminCanApproveResponse,
  onlyPlatformAdminCanRejectResponse,
  operationalPlanNotFound,
  reopenRecallBlockedResponse,
  reviewFeedbackResponse,
} from '@common/response-samples/operation-plan-review.response';
import { IdDtoPG, PaginationDto } from '@common/validation/common.dto';
import {
  OpReviewDto,
  ReviewFeedbackDto,
} from '@modules/operational-plan-review/dto/create-review-request.dto';
import { OperationalPlanReviewService } from '@modules/operational-plan-review/operational-plan-review.service';
import { ReviewFeedbackService } from '@modules/review-feedback/review-feedback.service';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { OperationPlanReviewPermissionEntity } from '@common/permissions/entities';
import { FeedbackResponseDataDto } from '@modules/operational-plan-review/dto/feedback-response-data.dto';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';

@ApiTags('OperationalPlanReview')
@Controller('operational-plan-review')
export class OperationalPlanReviewController {
  constructor(
    protected readonly operationalPlanReviewService: OperationalPlanReviewService,
    protected readonly reviewFeedbackService: ReviewFeedbackService,
  ) {}

  @Post('/request/:documentId')
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(baseOperationPlanResponse)
  @ApiResponse(operationalPlanNotFound)
  @ApiResponse(activeReviewIsOpened)
  @CheckPermission(
    EPermissionAction.REQUEST_DOCUMENT_REVIEW,
    OperationPlanReviewPermissionEntity,
  )
  async createRequest(@Param() data: OpReviewDto, @GetUser() user: User) {
    return this.operationalPlanReviewService.createOpReviewRequest(
      data.documentId,
      user,
    );
  }

  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(baseOperationPlanResponse)
  @ApiResponse(operationalPlanNotFound)
  @CheckPermission(
    EPermissionAction.REQUEST_EXECUTIVE_REVIEW,
    OperationPlanReviewPermissionEntity,
  )
  @Post('/request/executive/:documentId')
  async createExecutiveReviewRequest(
    @Param() data: OpReviewDto,
    @GetUser() user: User,
  ) {
    return this.operationalPlanReviewService.requestExecutiveReview(
      data.documentId,
      user,
    );
  }

  @Post('/approve/:documentId')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.CAN_APPROVE_DOCUMENT_REVIEW,
    OperationPlanReviewPermissionEntity,
  )
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(operationalPlanNotFound)
  @ApiResponse(cannotFindReviewResponse)
  @ApiResponse(baseOperationPlanResponse)
  @ApiResponse(onlyPlatformAdminCanApproveResponse)
  @ApiResponse(onlyManagingDirectorCanApproveResponse)
  @ApiResponse(onlyHeadOfDepartmentCanApproveResponse)
  @ApiResponse(onlyCeoCanApproveResponse)
  async approve(@GetUser() user: User, @Param() data: OpReviewDto) {
    return this.operationalPlanReviewService.approveOpReview(
      data.documentId,
      user,
    );
  }

  @Post('/reject/:documentId')
  @CheckPermission(
    EPermissionAction.CAN_REJECT_DOCUMENT_REVIEW,
    OperationPlanReviewPermissionEntity,
  )
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(operationalPlanNotFound)
  @ApiResponse(cannotFindReviewResponse)
  @ApiResponse(baseOperationPlanResponse)
  @ApiResponse(onlyPlatformAdminCanRejectResponse)
  @ApiResponse(onlyManagingDirectorCanRejectResponse)
  @ApiResponse(onlyHeadOfDepartmentCanRejectResponse)
  @ApiResponse(onlyCeoCanRejectResponse)
  async reject(
    @GetUser() user: User,
    @Param() data: OpReviewDto,
    @Body() feedbackData: ReviewFeedbackDto,
  ) {
    return this.operationalPlanReviewService.rejectOpReview(
      data.documentId,
      user,
      feedbackData.feedback,
    );
  }

  @Get('/feedback/:documentId')
  @CheckPermission(
    EPermissionAction.CAN_VIEW_FEEDBACKS,
    OperationPlanReviewPermissionEntity,
  )
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(reviewFeedbackResponse)
  async getFeedbacks(
    @Param() param: OpReviewDto,
    @Query() query: PaginationDto,
  ) {
    return this.reviewFeedbackService.getFeedbacks(param.documentId, query);
  }

  @Post('feedback/:id/response')
  @CheckPermission(
    EPermissionAction.CAN_ADD_FEEDBACK_RESPONSE,
    OperationPlanReviewPermissionEntity,
  )
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  async addFeedbackResponse(
    @Param() idDto: IdDtoPG,
    @Body() query: FeedbackResponseDataDto,
    @GetUser() user: User,
  ) {
    return this.reviewFeedbackService.addResponse(
      idDto.id,
      query.response,
      user,
    );
  }

  @Put('feedback/response/:id')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  async editFeedbackResponse(
    @Param() idDto: IdDtoPG,
    @Body() query: FeedbackResponseDataDto,
    @GetUser() user: User,
  ) {
    return this.reviewFeedbackService.editResponse(
      idDto.id,
      query.response,
      user,
    );
  }

  @Delete('feedback/response/:id')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  async deleteFeedbackResponse(@Param() idDto: IdDtoPG, @GetUser() user: User) {
    return this.reviewFeedbackService.deleteResponse(idDto.id, user);
  }

  @Post('reopen/:documentId')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.CAN_REOPEN_DOCUMENT,
    OperationPlanReviewPermissionEntity,
  )
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(reopenRecallBlockedResponse)
  async reopenDocument(@Param() idDto: OpReviewDto, @GetUser() user: User) {
    return this.operationalPlanReviewService.reopenDocument(
      idDto.documentId,
      user,
    );
  }

  @Delete('/recall/:documentId')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(reopenRecallBlockedResponse)
  @CheckPermission(
    EPermissionAction.REQUEST_DOCUMENT_REVIEW,
    OperationPlanReviewPermissionEntity,
  )
  async makeRecall(@Param() data: OpReviewDto, @GetUser() user: User) {
    return this.operationalPlanReviewService.recallDocument(
      data.documentId,
      user,
    );
  }

  @Put('/altered/:documentId')
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(baseOperationPlanResponse)
  @ApiResponse(operationalPlanNotFound)
  @ApiResponse(activeReviewIsOpened)
  @CheckPermission(
    EPermissionAction.REQUEST_DOCUMENT_REVIEW,
    OperationPlanReviewPermissionEntity,
  )
  async reviewWasEdited(@Param() data: OpReviewDto, @GetUser() user: User) {
    return this.operationalPlanReviewService.reviewerEditedDocument(
      data.documentId,
      user,
    );
  }
}
