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
import {
  CreateDivisionDto,
  GetAllDivisionsDto,
} from '@modules/division/dto/division.dto';
import { DivisionService } from '@modules/division/division.service';
import { Division } from '@common/database/models/division.model';
import { IdDto } from '@common/validation/common.dto';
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
  findAllClusters(
    @Query() paginationDto: GetAllDivisionsDto,
  ): Promise<{ rows: Division[]; count: number }> {
    return this.divisionService.findAll(paginationDto);
  }

  @Get(':id')
  @ApiResponse(getDivisionResponse)
  @ApiResponse(divisionNotFoundResponse)
  findClustersById(@Param() idDto: IdDto): Promise<Division> {
    return this.divisionService.findById(idDto.id);
  }

  @Patch(':id')
  @ApiResponse(divisionNotFoundResponse)
  @ApiResponse(updateDivisionResponse)
  updateCluster(
    @Param() idDto: IdDto,
    @Body() changeDivisionReq: CreateDivisionDto,
  ): Promise<void> {
    return this.divisionService.updateById(idDto.id, changeDivisionReq);
  }

  @Delete(':id')
  @ApiResponse(divisionNotFoundResponse)
  @ApiResponse(deleteDivisionResponse)
  DeleteClustersById(@Param() idDto: IdDto): Promise<number> {
    return this.divisionService.deleteById(idDto.id);
  }
}
