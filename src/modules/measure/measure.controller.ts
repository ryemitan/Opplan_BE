import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import { IdDtoPG } from '@common/validation/common.dto';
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
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { MeasureService } from '@modules/measure/measure.service';
import { ManipulateMeasureDto } from '@modules/measure/dto/manipulate-measure.dto';
import { GetMeasureListDto } from '@modules/measure/dto/get-measure-list.dto';
import {
  createMeasureResponse,
  deleteMeasureResponse,
  getMeasureResponse,
  getMeasuresListResponse,
  measureNotFoundResponse,
  updateMeasureResponse,
} from '@common/response-samples/measure';
import {
  TMeasureWithHasOPFlag,
  TMeasureWithOPTitles,
} from '@common/types/measure.types';
import { TCreatedResponse } from '@common/types/common.types';
import { MeasurePermissionEntity } from '@common/permissions/entities';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';

@ApiTags('Measure')
@Controller('measure')
export class MeasureController {
  constructor(protected readonly measureService: MeasureService) {}

  @Post()
  @UseGuards(OktaAuthGuard)
  @ApiResponse(createMeasureResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(measureNotFoundResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_MEASURE,
    MeasurePermissionEntity,
  )
  create(
    @Body() createMeasureDto: ManipulateMeasureDto,
    @GetUser() user: User,
  ): Promise<TCreatedResponse> {
    return this.measureService.create(createMeasureDto, user);
  }

  @Get('/')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(getMeasuresListResponse)
  @CheckPermission(EPermissionAction.VIEW, MeasurePermissionEntity)
  findAll(
    @Query() getMeasureListDto: GetMeasureListDto,
  ): Promise<{ rows: TMeasureWithHasOPFlag[]; count: number }> {
    return this.measureService.findAll(getMeasureListDto);
  }

  @Get(':id')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(getMeasureResponse)
  @ApiResponse(measureNotFoundResponse)
  @CheckPermission(EPermissionAction.VIEW, MeasurePermissionEntity)
  findById(@Param() idDto: IdDtoPG): Promise<TMeasureWithOPTitles> {
    return this.measureService.findById(idDto.id);
  }

  @Put(':id')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(measureNotFoundResponse)
  @ApiResponse(updateMeasureResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_MEASURE,
    MeasurePermissionEntity,
  )
  update(
    @Param() idDto: IdDtoPG,
    @Body() manipulateMeasureDto: ManipulateMeasureDto,
    @GetUser() user: User,
  ): Promise<void> {
    return this.measureService.updateById(idDto.id, manipulateMeasureDto, user);
  }

  @Delete(':id')
  @ApiResponse(measureNotFoundResponse)
  @ApiResponse(deleteMeasureResponse)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.MANIPULATE_MEASURE,
    MeasurePermissionEntity,
  )
  delete(@Param() idDto: IdDtoPG, @GetUser() user: User): Promise<number> {
    return this.measureService.deleteById(idDto.id, user);
  }
}
