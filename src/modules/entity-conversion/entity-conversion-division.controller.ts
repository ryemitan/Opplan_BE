import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { GetUser } from '@common/decorators/get-user.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { DivisionPermissionEntity } from '@common/permissions/entities';
import { IdDtoPG } from '@common/validation/common.dto';
import { User } from '@common/database/models/user.model';
import { TDepartmentResponse } from '@common/types/department.types';
import {
  convertDivisionToDepartmentResponse,
  conversionBlockedResponse,
  convertToDepartmentNotFoundResponse,
  downgradePreflightNotFoundResponse,
} from '@common/response-samples/entity-conversion.response';
import { EntityConversionService } from '@modules/entity-conversion/entity-conversion.service';
import { ConvertDivisionToDepartmentDto } from '@modules/entity-conversion/dto/convert-division-to-department.dto';
import { ConversionPreflightEntity } from '@modules/entity-conversion/entities/conversion-preflight.entity';

/**
 * AOP-4875 P5 / AOP-7082 — demote a Division to a Department **or Management
 * Unit**. Mounted under the existing `division` path (route does not collide
 * with DivisionController) so the conversion concern stays inside its own
 * module — mirrors the P4 controller.
 */
@ApiTags('Division')
@Controller('division')
export class EntityConversionDivisionController {
  constructor(
    private readonly entityConversionService: EntityConversionService,
  ) {}

  /**
   * AOP-7082 AC 4.a — read-only pre-downgrade check. Declared before the POST so
   * the two routes are read together; path shapes do not collide. Carries the
   * same CONVERT permission as the mutation it precedes: it reveals the
   * Division's OP-plan coverage, so it must not be readable by anyone who could
   * not perform the downgrade itself.
   */
  @Get(':id/convert-to-department/preflight')
  @ApiOkResponse({ type: ConversionPreflightEntity })
  @ApiResponse(downgradePreflightNotFoundResponse)
  @CheckPermission(EPermissionAction.CONVERT, DivisionPermissionEntity)
  getDowngradePreflight(
    @Param() idDto: IdDtoPG,
  ): Promise<ConversionPreflightEntity> {
    return this.entityConversionService.getDowngradePreflight(idDto.id);
  }

  @Post(':id/convert-to-department')
  @ApiBody({ type: ConvertDivisionToDepartmentDto })
  @ApiResponse(convertDivisionToDepartmentResponse)
  @ApiResponse(conversionBlockedResponse)
  @ApiResponse(convertToDepartmentNotFoundResponse)
  @CheckPermission(EPermissionAction.CONVERT, DivisionPermissionEntity)
  convertToDepartment(
    @Param() idDto: IdDtoPG,
    @Body() dto: ConvertDivisionToDepartmentDto,
    @GetUser() user: User,
  ): Promise<TDepartmentResponse> {
    return this.entityConversionService.convertDivisionToDepartment(
      idDto.id,
      dto,
      user,
    );
  }
}
