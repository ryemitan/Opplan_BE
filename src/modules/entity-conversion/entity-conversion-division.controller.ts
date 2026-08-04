import { Body, Controller, Param, Post } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { GetUser } from '@common/decorators/get-user.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { DivisionPermissionEntity } from '@common/permissions/entities';
import { IdDtoPG } from '@common/validation/common.dto';
import { User } from '@common/database/models/user.model';
import { TDepartmentResponse } from '@common/types/department.types';
import { divisionNotFoundResponse } from '@common/response-samples/division.response';
import {
  convertDivisionToDepartmentResponse,
  conversionBlockedResponse,
} from '@common/response-samples/entity-conversion.response';
import { EntityConversionService } from '@modules/entity-conversion/entity-conversion.service';
import { ConvertDivisionToDepartmentDto } from '@modules/entity-conversion/dto/convert-division-to-department.dto';

/**
 * AOP-4875 P5 — demote a Division to a Department. Mounted under the existing
 * `division` path (route does not collide with DivisionController) so the
 * conversion concern stays inside its own module — mirrors the P4 controller.
 */
@ApiTags('Division')
@Controller('division')
export class EntityConversionDivisionController {
  constructor(
    private readonly entityConversionService: EntityConversionService,
  ) {}

  @Post(':id/convert-to-department')
  @ApiResponse(convertDivisionToDepartmentResponse)
  @ApiResponse(conversionBlockedResponse)
  @ApiResponse(divisionNotFoundResponse)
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
