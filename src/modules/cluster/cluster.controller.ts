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
import { ClusterService } from '@modules/cluster/cluster.service';
import {
  CreateClusterDto,
  GetAllClustersDto,
  UpdateClusterDto,
} from '@modules/cluster/dto/cluster.dto';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { IdDtoPG } from '@common/validation/common.dto';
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

@ApiTags('Cluster')
@Controller('cluster')
export class ClusterController {
  constructor(protected readonly clusterService: ClusterService) {}

  @Post()
  @ApiResponse(createClusterResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userNotFoundResponse)
  create(@Body() createClusterDto: CreateClusterDto) {
    return this.clusterService.create(createClusterDto);
  }

  @Get('/')
  @ApiResponse(getClustersListResponse)
  findAllClusters(
    @Query() paginationDto: GetAllClustersDto,
  ): Promise<{ rows: TClusterResponse[]; count: number }> {
    return this.clusterService.findAll(paginationDto);
  }

  @Get(':id')
  @ApiResponse(getClusterResponse)
  @ApiResponse(clusterNotFoundResponse)
  findClustersById(@Param() idDto: IdDtoPG): Promise<TClusterResponse> {
    return this.clusterService.findById(idDto.id);
  }

  @Put(':id')
  @ApiResponse(clusterNotFoundResponse)
  @ApiResponse(updateClusterResponse)
  updateCluster(
    @Param() idDto: IdDtoPG,
    @Body() changeClusterReq: UpdateClusterDto,
  ): Promise<void> {
    return this.clusterService.updateById(idDto.id, changeClusterReq);
  }

  @Delete(':id')
  @ApiResponse(clusterNotFoundResponse)
  @ApiResponse(deleteClusterResponse)
  deleteClusterById(@Param() idDto: IdDtoPG): Promise<number> {
    return this.clusterService.deleteById(idDto.id);
  }
}
