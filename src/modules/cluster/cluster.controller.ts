import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ClusterService } from '@modules/cluster/cluster.service';
import { CreateClusterDto } from '@modules/cluster/dto/cluster.dto';
import { Cluster } from '@common/database/models/cluster.model';

@Controller('cluster')
export class ClusterController {
  constructor(protected readonly clusterService: ClusterService) {}

  @Post()
  create(@Body() createClusterDto: CreateClusterDto) {
    return this.clusterService.create(createClusterDto);
  }

  @Get('/')
  findAllClusters(): Promise<Cluster[]> {
    return this.clusterService.findAll();
  }

  @Get(':id')
  findClustersById(@Param() id: number): Promise<Cluster> {
    return this.clusterService.findById(id);
  }

  @Patch(':id')
  updateCluster(
    @Param() id: number,
    @Body() changeClusterReq: CreateClusterDto,
  ): Promise<void> {
    return this.clusterService.updateById(id, changeClusterReq);
  }

  @Delete(':id')
  DeleteClustersById(@Param() id: number): Promise<void> {
    return this.clusterService.deleteById(id);
  }
}
