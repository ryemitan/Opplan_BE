import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkProgramService } from './work-program.service';
import { User } from '@common/database/models/user.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { WorkProgramPermissionEntity } from '@common/permissions/entities';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { IFullDbWorkProgram } from './interfaces/full-db-work-program.interface';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';

@ApiTags('Work Program')
@Controller('work-program')
export class WorkProgramController {
  constructor(private readonly workProgramService: WorkProgramService) {}

  @Get()
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW, WorkProgramPermissionEntity)
  async findMany(@GetUser() user: User): Promise<IFullDbWorkProgram[]> {
    return await this.workProgramService.findMany();
  }
}
