import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import {
  clusterNotFoundResponse,
  createClusterResponse,
  deleteClusterResponse,
  getClusterResponse,
  getClustersListResponse,
  updateClusterResponse,
} from '@common/response-samples/cluster.response';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import { userNotFoundResponse } from '@common/response-samples/user.response';
import { TClusterResponse } from '@common/types/cluster.types';
import { TCreatedResponse } from '@common/types/common.types';
import { IdDtoPG } from '@common/validation/common.dto';
import { ClusterService } from '@modules/cluster/cluster.service';
import {
  CreateClusterDto,
  GetAllClustersDto,
  UpdateClusterDto,
} from '@modules/cluster/dto/cluster.dto';
import { GetReportingToOptionsDto } from '@modules/cluster/dto/get-reporting-to-options.dto';
import { ValidateReportingToDto } from '@modules/cluster/dto/validate-reporting-to.dto';
import {
  TClusterReportingToOption,
  TReportingToValidationResult,
} from '@common/types/cluster.types';
import { validateReportingToResponse } from '@common/response-samples/cluster.response';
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
import { ClusterPermissionEntity } from '@common/permissions/entities';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';

@ApiTags('Cluster')
@Controller('cluster')
export class ClusterController {
  constructor(protected readonly clusterService: ClusterService) {}

  @Post()
  @ApiResponse(createClusterResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userNotFoundResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_CLUSTER,
    ClusterPermissionEntity,
  )
  create(
    @Body() createClusterDto: CreateClusterDto,
    @GetUser() user: User,
  ): Promise<TCreatedResponse> {
    return this.clusterService.create(createClusterDto, user);
  }

  @Get('/')
  @ApiResponse(getClustersListResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_CLUSTER,
    ClusterPermissionEntity,
  )
  findAllClusters(@Query() paginationDto: GetAllClustersDto): Promise<{
    rows: TClusterResponse[];
    count: number;
    multipleRootClusters: boolean;
  }> {
    return this.clusterService.findAll(paginationDto);
  }

  @Get('reporting-to-options')
  @ApiResponse(getClustersListResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_CLUSTER,
    ClusterPermissionEntity,
  )
  findReportingToOptions(
    @Query() query: GetReportingToOptionsDto,
  ): Promise<{ rows: TClusterReportingToOption[]; count: number }> {
    return this.clusterService.findReportingToOptions(query);
  }

  @Get('validate-reporting-to')
  @ApiResponse(validateReportingToResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_CLUSTER,
    ClusterPermissionEntity,
  )
  validateReportingTo(
    @Query() query: ValidateReportingToDto,
  ): Promise<TReportingToValidationResult> {
    return this.clusterService.validateReportingTo(query);
  }

  @Get(':id')
  @ApiResponse(getClusterResponse)
  @ApiResponse(clusterNotFoundResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_CLUSTER,
    ClusterPermissionEntity,
  )
  findClustersById(@Param() idDto: IdDtoPG): Promise<TClusterResponse> {
    return this.clusterService.findById(idDto.id);
  }

  @Put(':id')
  @ApiResponse(clusterNotFoundResponse)
  @ApiResponse(updateClusterResponse)
  @CheckPermission(
    EPermissionAction.MANIPULATE_CLUSTER,
    ClusterPermissionEntity,
  )
  updateCluster(
    @Param() idDto: IdDtoPG,
    @Body() changeClusterReq: UpdateClusterDto,
    @GetUser() user: User,
  ): Promise<void> {
    return this.clusterService.updateById(idDto.id, changeClusterReq, user);
  }

  @Delete(':id')
  @ApiResponse(clusterNotFoundResponse)
  @ApiResponse(deleteClusterResponse)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.MANIPULATE_CLUSTER,
    ClusterPermissionEntity,
  )
  deleteClusterById(
    @Param() idDto: IdDtoPG,
    @GetUser() user: User,
  ): Promise<number> {
    return this.clusterService.deleteById(idDto.id, user);
  }
}
