import { Module } from '@nestjs/common';
import { ObjectiveService } from './objective.service';
import { ObjectiveController } from './objective.controller';
import { SequelizeModule } from '@nestjs/sequelize';
import { Division } from '@common/database/models/division.model';
import { UserModule } from '@modules/user/user.module';
import { DivisionModule } from '@modules/division/division.module';
import { ObjectiveRepository } from '@modules/objective/repositories/objective.repository';
import { Objective } from '@common/database/models/objective.model';
import { DepartmentModule } from '@modules/department/department.module';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Objective,
      ObjectiveToDivision,
      ObjectiveToDepartment,
      Division,
    ]),
    UserModule,
    DepartmentModule,
    DivisionModule,
  ],
  controllers: [ObjectiveController],
  providers: [ObjectiveService, ObjectiveRepository],
  exports: [ObjectiveService],
})
export class ObjectiveModule {}
