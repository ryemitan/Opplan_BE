import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { User } from '@common/database/models/user.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { WorkEntityService } from './work-entity.service';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { CreateWorkEntityDto } from './dto/create-work-entity.dto';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { WorkEntityPermissionEntity } from '@common/permissions/entities';
import { CheckPermission } from '@common/decorators/permission.decorator';

@ApiTags('Work Program')
@Controller('work-entity')
export class WorkEntityController {
  constructor(private readonly workEntityService: WorkEntityService) {}

  @Post()
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async create(@GetUser() user: User, @Body() dto: CreateWorkEntityDto) {
    return this.workEntityService.add(dto, user);
  }

  @Get()
  // @CheckPermission(EPermissionAction.VIEW, WorkProgramPermissionEntity)
  async findMany(@GetUser() user: User): Promise<WorkEntity[]> {
    return await this.workEntityService.findMany();
  }
}
