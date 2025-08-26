import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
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
import { UpdateWorkEntityDto } from './dto/update-work-entity.dto';

@ApiTags('Work Program')
@Controller('work-entity')
export class WorkEntityController {
  constructor(private readonly workEntityService: WorkEntityService) {}

  @Post()
  // @TODO: change to CREATE
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async create(@GetUser() user: User, @Body() dto: CreateWorkEntityDto) {
    return this.workEntityService.create(dto, user);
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
    @Param('id') rootId: number,
    @GetUser() user: User,
  ): Promise<IPaginationOutput<WorkEntityEntity>> {
    return await this.workEntityService.getTree(rootId);
  }

  @Put(':id')
  // @TODO: change to UPDATE
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async update(
    @Param('id') id: number,
    @Body() dto: UpdateWorkEntityDto,
    @GetUser() user: User,
  ) {
    return this.workEntityService.update(id, dto, user);
  }

  @Delete(':id')
  // @TODO: change to DELETE
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async delete(@Param('id') id: number, @GetUser() user: User): Promise<void> {
    return this.workEntityService.delete(id, user);
  }
}
