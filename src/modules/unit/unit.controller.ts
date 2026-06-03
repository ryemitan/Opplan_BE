import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  NotFoundException,
  Query,
  Put,
  BadRequestException,
} from '@nestjs/common';
import { UnitService } from './unit.service';
import { CreateUnitDto } from './dto/create-unit.dto';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiHttpExceptionRes } from '@common/open-api/decorators/api-http-exception-response.decorator';
import { UnitEntity } from '@modules/unit/entities/unit.entity';
import { IdDtoPG } from '@common/validation/common.dto';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { UpdateUnitDto } from '@modules/unit/dto/update-unit.dto';
import { UNIT_ERROR_VOCABULARY } from '@common/error-vocabularies/unit.error.vocabulary';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';
import { GetUnitByEntityTypeDto } from '@modules/unit/dto/get-unit-by-entity-type.dto';
import { getUnitByEntityTypeResponse } from '@common/response-samples/unit.response';
import { GetUnitListDto } from '@modules/unit/dto/get-unit-list.dto';
import { UnitPermissionEntity } from '@common/permissions/entities';
import { IDbUnit } from '@modules/unit/interfaces/db-unit.interface';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';

@ApiTags('Unit')
@Controller('unit')
export class UnitController {
  constructor(private readonly unitService: UnitService) {}

  @Post()
  @ApiHttpExceptionRes(
    NotFoundException,
    USER_ERROR_VOCABULARY.USER_NOT_FOUND.message,
    DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND.message,
    DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND.message,
  )
  @ApiHttpExceptionRes(
    BadRequestException,
    COMMON_ERROR_VOCABULARY.DUPLICATE_SHORT_NAME.message,
  )
  @CheckPermission(EPermissionAction.MANIPULATE_UNIT, UnitPermissionEntity)
  public async create(
    @Body() body: CreateUnitDto,
    @GetUser() user: User,
  ): Promise<void> {
    await this.unitService.create(body, user);
  }

  @Get(':id')
  @ApiHttpExceptionRes(
    NotFoundException,
    UNIT_ERROR_VOCABULARY.UNIT_NOT_FOUND.message,
  )
  @CheckPermission(EPermissionAction.MANIPULATE_UNIT, UnitPermissionEntity)
  public async findOne(@Param() idDto: IdDtoPG): Promise<UnitEntity> {
    return await this.unitService.findOne(idDto.id);
  }

  @Put(':id')
  @ApiHttpExceptionRes(
    NotFoundException,
    UNIT_ERROR_VOCABULARY.UNIT_NOT_FOUND.message,
    USER_ERROR_VOCABULARY.USER_NOT_FOUND.message,
    DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND.message,
    DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND.message,
  )
  @ApiHttpExceptionRes(
    BadRequestException,
    COMMON_ERROR_VOCABULARY.DUPLICATE_SHORT_NAME.message,
  )
  @CheckPermission(EPermissionAction.MANIPULATE_UNIT, UnitPermissionEntity)
  public async update(
    @Param() idDto: IdDtoPG,
    @Body() body: UpdateUnitDto,
    @GetUser() user: User,
  ): Promise<void> {
    await this.unitService.update(idDto.id, body, user);
  }

  @Get()
  @ApiPagePaginatedRes(UnitEntity)
  @CheckPermission(EPermissionAction.MANIPULATE_UNIT, UnitPermissionEntity)
  public async findMany(
    @Query() query: GetUnitListDto,
  ): Promise<PaginationOutputEntity<UnitEntity>> {
    return await this.unitService.findMany(query);
  }

  @Get('/entity-type/:id')
  @ApiResponse(getUnitByEntityTypeResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_UNIT, UnitPermissionEntity)
  findManyByType(
    @Param() idDto: IdDtoPG,
    @Query() query: GetUnitByEntityTypeDto,
  ): Promise<PaginationOutputEntity<IDbUnit>> {
    return this.unitService.findManyByEntityType(query, idDto.id);
  }

  @Delete(':id')
  @ApiHttpExceptionRes(
    NotFoundException,
    UNIT_ERROR_VOCABULARY.UNIT_NOT_FOUND.message,
  )
  @CheckPermission(EPermissionAction.MANIPULATE_UNIT, UnitPermissionEntity)
  public async delete(
    @Param() idDto: IdDtoPG,
    @GetUser() user: User,
  ): Promise<void> {
    return await this.unitService.delete(idDto.id, user);
  }
}
