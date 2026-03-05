import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { IdDtoPG, PaginationDto } from '@common/validation/common.dto';
import { TargetTypeService } from '@modules/target-type/target-type.service';
import { TargetType } from '@common/database/models/target-type.model';
import {
  getTargetTypeResponse,
  getTargetTypesListResponse,
  targetTypeNotFoundResponse,
} from '@common/response-samples/target-type';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { TargetTypePermissionEntity } from '@common/permissions/entities';

@ApiTags('Target type')
@Controller('target-type')
export class TargetTypeController {
  constructor(protected readonly targetTypeService: TargetTypeService) {}

  @Get('/')
  @ApiResponse(getTargetTypesListResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @CheckPermission(
    EPermissionAction.VIEW_TARGET_TYPE,
    TargetTypePermissionEntity,
  )
  findAll(
    @Query() paginationDto: PaginationDto,
  ): Promise<{ rows: TargetType[]; count: number }> {
    return this.targetTypeService.findAll(paginationDto);
  }

  @Get(':id')
  @ApiResponse(getTargetTypeResponse)
  @ApiResponse(targetTypeNotFoundResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @CheckPermission(
    EPermissionAction.VIEW_TARGET_TYPE,
    TargetTypePermissionEntity,
  )
  findById(@Param() idDto: IdDtoPG): Promise<TargetType> {
    return this.targetTypeService.findById(idDto.id);
  }
}
