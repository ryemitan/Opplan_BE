import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { User } from '@common/database/models/user.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { WorkEntityService } from './work-entity.service';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { CreateWorkEntityDto } from './dto/create-work-entity.dto';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { WorkEntityPermissionEntity } from '@common/permissions/entities';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { WorkEntityEntity } from './entities/work-entity.entity';

@ApiTags('Work Program')
@Controller('work-entity')
export class WorkEntityController {
  constructor(private readonly workEntityService: WorkEntityService) {}

  @Post()
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async create(@GetUser() user: User, @Body() dto: CreateWorkEntityDto) {
    return this.workEntityService.add(dto, user);
  }

  @Get('/')
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async getFullTree(
    @GetUser() user: User,
  ): Promise<IPaginationOutput<WorkEntityEntity>> {
    return await this.workEntityService.getTree();
  }

  @Get('/:id')
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async getSubTree(
    @GetUser() user: User,
    @Param('id') rootId: number,
  ): Promise<IPaginationOutput<WorkEntityEntity>> {
    return await this.workEntityService.getTree(rootId);
  }
}
