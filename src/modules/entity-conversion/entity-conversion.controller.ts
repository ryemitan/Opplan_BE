import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { GetUser } from '@common/decorators/get-user.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { DepartmentPermissionEntity } from '@common/permissions/entities';
import { IdDtoPG } from '@common/validation/common.dto';
import { User } from '@common/database/models/user.model';
import { TDivisionResponse } from '@common/types/division.types';
import {
  convertDepartmentToDivisionResponse,
  conversionBlockedResponse,
  convertToDivisionNotFoundResponse,
  upgradePreflightNotFoundResponse,
} from '@common/response-samples/entity-conversion.response';
import { EntityConversionService } from '@modules/entity-conversion/entity-conversion.service';
import { ConvertDepartmentToDivisionDto } from '@modules/entity-conversion/dto/convert-department-to-division.dto';
import { ConversionPreflightEntity } from '@modules/entity-conversion/entities/conversion-preflight.entity';

/**
 * AOP-4875 P4 / AOP-6910 — promote a Department **or Management Unit** to a
 * Division. Mounted under the existing `department` path (route does not collide
 * with DepartmentController) so the conversion concern stays inside its own
 * module.
 */
@ApiTags('Department')
@Controller('department')
export class EntityConversionController {
  constructor(
    private readonly entityConversionService: EntityConversionService,
  ) {}

  /**
   * AOP-6910 AC 4.a — read-only pre-upgrade check. Declared before the POST so
   * the two routes are read together; path shapes do not collide.
   */
  @Get(':id/convert-to-division/preflight')
  @ApiOkResponse({ type: ConversionPreflightEntity })
  @ApiResponse(upgradePreflightNotFoundResponse)
  @CheckPermission(EPermissionAction.CONVERT, DepartmentPermissionEntity)
  getUpgradePreflight(
    @Param() idDto: IdDtoPG,
  ): Promise<ConversionPreflightEntity> {
    return this.entityConversionService.getUpgradePreflight(idDto.id);
  }

  @Post(':id/convert-to-division')
  @ApiBody({ type: ConvertDepartmentToDivisionDto })
  @ApiResponse(convertDepartmentToDivisionResponse)
  @ApiResponse(conversionBlockedResponse)
  @ApiResponse(convertToDivisionNotFoundResponse)
  @CheckPermission(EPermissionAction.CONVERT, DepartmentPermissionEntity)
  convertToDivision(
    @Param() idDto: IdDtoPG,
    @Body() dto: ConvertDepartmentToDivisionDto,
    @GetUser() user: User,
  ): Promise<TDivisionResponse> {
    return this.entityConversionService.convertDepartmentToDivision(
      idDto.id,
      dto,
      user,
    );
  }
}
