import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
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
import { IdDtoPG } from '@common/validation/common.dto';
import { DepartmentService } from '@modules/department/department.service';
import {
  CreateDepartmentDto,
  GetAllDepartmentsDto,
  UpdateDepartmentDto,
} from '@modules/department/dto/department.dto';
import {
  createDepartmentResponse,
  deleteDepartmentResponse,
  departmentNotFoundResponse,
  getDepartmentListResponse,
  getDepartmentResponse,
  updateDepartmentResponse,
} from '@common/response-samples/department.response';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import { userNotFoundResponse } from '@common/response-samples/user.response';
import { TDepartmentResponse } from '@common/types/department.types';
import { TCreatedResponse } from '@common/types/common.types';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { DepartmentPermissionEntity } from '@common/permissions/entities';

@ApiTags('Department')
@Controller('department')
export class DepartmentController {
  constructor(protected readonly departmentService: DepartmentService) {}

  @Post()
  @ApiResponse(createDepartmentResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userNotFoundResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_DEPARTMENT,
    DepartmentPermissionEntity,
  )
  create(
    @Body() createDepartmentDto: CreateDepartmentDto,
    @GetUser() user: User,
  ): Promise<TCreatedResponse> {
    return this.departmentService.create(createDepartmentDto, user);
  }

  @Get('/')
  @ApiResponse(getDepartmentListResponse)
  @CheckPermission(
    EPermissionAction.VIEW_DEPARTMENT,
    DepartmentPermissionEntity,
  )
  findAll(
    @Query() paginationDto: GetAllDepartmentsDto,
    @GetUser() user: User,
  ): Promise<{ rows: TDepartmentResponse[]; count: number }> {
    return this.departmentService.findAll(paginationDto, user);
  }

  @Get(':id')
  @ApiResponse(getDepartmentResponse)
  @ApiResponse(departmentNotFoundResponse)
  @CheckPermission(
    EPermissionAction.VIEW_DEPARTMENT,
    DepartmentPermissionEntity,
  )
  findById(@Param() idDto: IdDtoPG): Promise<TDepartmentResponse> {
    return this.departmentService.findById(idDto.id, true);
  }

  @Put(':id')
  @ApiResponse(departmentNotFoundResponse)
  @ApiResponse(updateDepartmentResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_DEPARTMENT,
    DepartmentPermissionEntity,
  )
  update(
    @Param() idDto: IdDtoPG,
    @Body() changeDepartmentReq: UpdateDepartmentDto,
    @GetUser() user: User,
  ): Promise<void> {
    return this.departmentService.updateById(
      idDto.id,
      changeDepartmentReq,
      user,
    );
  }

  @Delete(':id')
  @ApiResponse(departmentNotFoundResponse)
  @ApiResponse(deleteDepartmentResponse)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.MANIPULATE_DEPARTMENT,
    DepartmentPermissionEntity,
  )
  deleteById(@Param() idDto: IdDtoPG, @GetUser() user: User): Promise<number> {
    return this.departmentService.deleteById(idDto.id, user);
  }
}
