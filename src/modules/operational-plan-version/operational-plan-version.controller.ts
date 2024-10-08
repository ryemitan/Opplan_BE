import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { OperationalPlanVersionService } from '@modules/operational-plan-version/operational-plan-version.service';
import { IdDtoMongo, PaginationDto } from '@common/validation/common.dto';
import { GetVersionListParamDto } from '@modules/operational-plan-version/dto/get-version-list-param.dto';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import {
  getOpPlanListResponse,
  getOpPlanVersionResponse,
} from '@common/response-samples/operational-plan-version.response';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { OperationPlanPermissionEntity } from '@common/permissions/entities';

@ApiTags('OperationalPlanVersion')
@Controller('operational-plan-version')
export class OperationalPlanVersionController {
  constructor(
    protected readonly operationalPlanVersionService: OperationalPlanVersionService,
  ) {}

  @Get('list/:documentId')
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getOpPlanListResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  async getList(
    @Query() params: PaginationDto,
    @Param() pathParams: GetVersionListParamDto,
  ) {
    return this.operationalPlanVersionService.getPreviousVersionsList(
      pathParams.documentId,
      params,
    );
  }

  @Get(':id')
  @CheckPermission(
    EPermissionAction.VIEW_OP_PLAN,
    OperationPlanPermissionEntity,
  )
  @ApiResponse(getOpPlanVersionResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  async getById(@GetUser() user: User, @Param() idDto: IdDtoMongo) {
    return this.operationalPlanVersionService.getPreviousVersionById(
      idDto.id,
      user,
    );
  }
}
