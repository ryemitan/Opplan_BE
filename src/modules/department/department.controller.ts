import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { IdDto } from '@common/validation/common.dto';
import { DepartmentService } from '@modules/department/department.service';
import {
  CreateDepartmentDto,
  GetAllDepartmentsDto,
} from '@modules/department/dto/department.dto';
import { Department } from '@common/database/models/department.model';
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

@ApiTags('Department')
@Controller('department')
export class DepartmentController {
  constructor(protected readonly departmentService: DepartmentService) {}

  @Post()
  @ApiResponse(createDepartmentResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userNotFoundResponse)
  create(@Body() createDepartmentDto: CreateDepartmentDto) {
    return this.departmentService.create(createDepartmentDto);
  }

  @Get('/')
  @ApiResponse(getDepartmentListResponse)
  findAll(
    @Query() paginationDto: GetAllDepartmentsDto,
  ): Promise<{ rows: Department[]; count: number }> {
    return this.departmentService.findAll(paginationDto);
  }

  @Get(':id')
  @ApiResponse(getDepartmentResponse)
  @ApiResponse(departmentNotFoundResponse)
  findById(@Param() idDto: IdDto): Promise<Department> {
    return this.departmentService.findById(idDto.id);
  }

  @Patch(':id')
  @ApiResponse(departmentNotFoundResponse)
  @ApiResponse(updateDepartmentResponse)
  update(
    @Param() idDto: IdDto,
    @Body() changeDepartmentReq: CreateDepartmentDto,
  ): Promise<void> {
    return this.departmentService.updateById(idDto.id, changeDepartmentReq);
  }

  @Delete(':id')
  @ApiResponse(departmentNotFoundResponse)
  @ApiResponse(deleteDepartmentResponse)
  deleteById(@Param() idDto: IdDto): Promise<number> {
    return this.departmentService.deleteById(idDto.id);
  }
}
