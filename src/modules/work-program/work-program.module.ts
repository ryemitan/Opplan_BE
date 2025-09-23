import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { WorkProgram } from '@common/database/models/work-program.model';
import { WorkProgramToDepartment } from '@common/database/models/work-programs-to-departments.model';
import { WorkProgramToDivision } from '@common/database/models/work-programs-to-divisions.model';
import { WorkProgramController } from './work-program.controller';
import { WorkProgramService } from './work-program.service';
import { WorkProgramRepository } from './work-program.repository';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [
    SequelizeModule.forFeature([
      WorkProgram,
      WorkProgramToDepartment,
      WorkProgramToDivision,
      Department,
      Division,
    ]),
    UserModule,
  ],
  providers: [WorkProgramService, WorkProgramRepository],
  controllers: [WorkProgramController],
  exports: [WorkProgramService],
})
export class WorkProgramModule {}
