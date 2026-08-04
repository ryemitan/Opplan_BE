import { Controller, Param, Post } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { GetUser } from '@common/decorators/get-user.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { DepartmentPermissionEntity } from '@common/permissions/entities';
import { IdDtoPG } from '@common/validation/common.dto';
import { User } from '@common/database/models/user.model';
import { TDivisionResponse } from '@common/types/division.types';
import { departmentNotFoundResponse } from '@common/response-samples/department.response';
import {
  convertDepartmentToDivisionResponse,
  conversionBlockedResponse,
} from '@common/response-samples/entity-conversion.response';
import { EntityConversionService } from '@modules/entity-conversion/entity-conversion.service';

/**
 * AOP-4875 P4 — promote a Department to a Division. Mounted under the existing
 * `department` path (route does not collide with DepartmentController) so the
 * conversion concern stays inside its own module.
 */
@ApiTags('Department')
@Controller('department')
export class EntityConversionController {
  constructor(
    private readonly entityConversionService: EntityConversionService,
  ) {}

  @Post(':id/convert-to-division')
  @ApiResponse(convertDepartmentToDivisionResponse)
  @ApiResponse(conversionBlockedResponse)
  @ApiResponse(departmentNotFoundResponse)
  @CheckPermission(EPermissionAction.CONVERT, DepartmentPermissionEntity)
  convertToDivision(
    @Param() idDto: IdDtoPG,
    @GetUser() user: User,
  ): Promise<TDivisionResponse> {
    return this.entityConversionService.convertDepartmentToDivision(
      idDto.id,
      user,
    );
  }
}
