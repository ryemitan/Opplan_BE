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
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import { userNotFoundResponse } from '@common/response-samples/user.response';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { SubsidiaryPermissionEntity } from '@common/permissions/entities';
import { SubsidiaryService } from './subsidiary.service';
import {
  createSubsidiaryResponse,
  deleteSubsidiaryResponse,
  getSubsidiariesListResponse,
  getSubsidiaryResponse,
  subsidiaryNotFoundResponse,
  updateSubsidiaryResponse,
} from '@common/response-samples/subsidiary.response';
import {
  CreateSubsidiaryDto,
  GetAllSubsidiariesDto,
  UpdateSubsidiaryDto,
} from './dto/subsidiary.dto';
import { TSubsidiaryResponse } from '@common/types/subsidiary.types';
import { TCreatedResponse } from '@common/types/common.types';

@ApiTags('Subsidiary')
@Controller('subsidiary')
export class SubsidiaryController {
  constructor(protected readonly subsidiaryService: SubsidiaryService) {}

  @Post()
  @ApiResponse(createSubsidiaryResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userNotFoundResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_SUBSIDIARY,
    SubsidiaryPermissionEntity,
  )
  create(
    @Body() createSubsidiaryDto: CreateSubsidiaryDto,
    @GetUser() user: User,
  ): Promise<TCreatedResponse> {
    return this.subsidiaryService.create(createSubsidiaryDto, user);
  }

  @Get('/')
  @ApiResponse(getSubsidiariesListResponse)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW, SubsidiaryPermissionEntity)
  findAll(
    @GetUser() user: User,
    @Query() paginationDto: GetAllSubsidiariesDto,
  ): Promise<{ rows: TSubsidiaryResponse[]; count: number }> {
    return this.subsidiaryService.findAll(paginationDto, user);
  }

  @Get(':id')
  @ApiResponse(getSubsidiaryResponse)
  @ApiResponse(subsidiaryNotFoundResponse)
  @CheckPermission(EPermissionAction.VIEW, SubsidiaryPermissionEntity)
  findById(@Param() idDto: IdDtoPG): Promise<TSubsidiaryResponse> {
    return this.subsidiaryService.findById(idDto.id);
  }

  @Put(':id')
  @ApiResponse(subsidiaryNotFoundResponse)
  @ApiResponse(updateSubsidiaryResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_SUBSIDIARY,
    SubsidiaryPermissionEntity,
  )
  update(
    @Param() idDto: IdDtoPG,
    @Body() updateSubsidiaryReq: UpdateSubsidiaryDto,
    @GetUser() user: User,
  ): Promise<void> {
    return this.subsidiaryService.updateById(
      idDto.id,
      updateSubsidiaryReq,
      user,
    );
  }

  @Delete(':id')
  @ApiResponse(subsidiaryNotFoundResponse)
  @ApiResponse(deleteSubsidiaryResponse)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.MANIPULATE_SUBSIDIARY,
    SubsidiaryPermissionEntity,
  )
  deleteById(@Param() idDto: IdDtoPG, @GetUser() user: User): Promise<number> {
    return this.subsidiaryService.deleteById(idDto.id, user);
  }
}
