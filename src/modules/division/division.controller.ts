import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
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

@ApiTags('Division')
@Controller('division')
export class DivisionController {
  constructor(protected readonly divisionService: DivisionService) {}

  @Post()
  @ApiResponse(createDivisionResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userNotFoundResponse)
  create(@Body() createDivisionDto: CreateDivisionDto) {
    return this.divisionService.create(createDivisionDto);
  }

  @Get('/')
  @ApiResponse(getDivisionsListResponse)
  findAll(
    @Query() paginationDto: GetAllDivisionsDto,
  ): Promise<{ rows: TDivisionResponse[]; count: number }> {
    return this.divisionService.findAll(paginationDto);
  }

  @Get(':id')
  @ApiResponse(getDivisionResponse)
  @ApiResponse(divisionNotFoundResponse)
  findById(@Param() idDto: IdDtoPG): Promise<TDivisionResponse> {
    return this.divisionService.findById(idDto.id);
  }

  @Put(':id')
  @ApiResponse(divisionNotFoundResponse)
  @ApiResponse(updateDivisionResponse)
  update(
    @Param() idDto: IdDtoPG,
    @Body() changeDivisionReq: UpdateDivisionDto,
  ): Promise<void> {
    return this.divisionService.updateById(idDto.id, changeDivisionReq);
  }

  @Delete(':id')
  @ApiResponse(divisionNotFoundResponse)
  @ApiResponse(deleteDivisionResponse)
  deleteById(@Param() idDto: IdDtoPG): Promise<number> {
    return this.divisionService.deleteById(idDto.id);
  }
}
