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
import {
  CreateDivisionDto,
  GetAllDivisionsDto,
  UpdateDivisionDto,
} from '@modules/division/dto/division.dto';
import { DivisionService } from '@modules/division/division.service';
import { IdDtoPG } from '@common/validation/common.dto';
import {
  createDivisionResponse,
  deleteDivisionResponse,
  divisionNotFoundResponse,
  getDivisionResponse,
  getDivisionsListResponse,
  updateDivisionResponse,
} from '@common/response-samples/division.response';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import { userNotFoundResponse } from '@common/response-samples/user.response';
import { TDivisionResponse } from '@common/types/division.types';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';

@ApiTags('Division')
@Controller('division')
export class DivisionController {
  constructor(protected readonly divisionService: DivisionService) {}

  @Post()
  @ApiResponse(createDivisionResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userNotFoundResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_DIVISION, 'Division')
  create(@Body() createDivisionDto: CreateDivisionDto) {
    return this.divisionService.create(createDivisionDto);
  }

  @Get('/')
  @ApiResponse(getDivisionsListResponse)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW_DIVISION, 'Division')
  findAll(
    @GetUser() user: User,
    @Query() paginationDto: GetAllDivisionsDto,
  ): Promise<{ rows: TDivisionResponse[]; count: number }> {
    return this.divisionService.findAll(paginationDto, user);
  }

  @Get(':id')
  @ApiResponse(getDivisionResponse)
  @ApiResponse(divisionNotFoundResponse)
  @CheckPermission(EPermissionAction.VIEW_DIVISION, 'Division')
  findById(@Param() idDto: IdDtoPG): Promise<TDivisionResponse> {
    return this.divisionService.findById(idDto.id);
  }

  @Put(':id')
  @ApiResponse(divisionNotFoundResponse)
  @ApiResponse(updateDivisionResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_DIVISION, 'Division')
  update(
    @Param() idDto: IdDtoPG,
    @Body() changeDivisionReq: UpdateDivisionDto,
  ): Promise<void> {
    return this.divisionService.updateById(idDto.id, changeDivisionReq);
  }

  @Delete(':id')
  @ApiResponse(divisionNotFoundResponse)
  @ApiResponse(deleteDivisionResponse)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE_DIVISION, 'Division')
  deleteById(@Param() idDto: IdDtoPG): Promise<number> {
    return this.divisionService.deleteById(idDto.id);
  }
}
