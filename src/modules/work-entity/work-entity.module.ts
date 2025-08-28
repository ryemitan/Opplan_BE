import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { WorkEntityType } from '@common/database/models/work-entity-type.model';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { WorkEntityRepository } from './work-entity.repository';
import { WorkEntityController } from './work-entity.controller';
import { WorkEntityService } from './work-entity.service';
import { DivisionRepository } from '@modules/division/division.repository';
import { DepartmentRepository } from '@modules/department/department.repository';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

@Module({
  imports: [
    SequelizeModule.forFeature([
      WorkEntityType,
      WorkEntity,
      Department,
      Division,
    ]),
    UserModule,
  ],
  providers: [
    WorkEntityService,
    WorkEntityRepository,
    DivisionRepository,
    DepartmentRepository,
  ],
  controllers: [WorkEntityController],
  exports: [WorkEntityService, WorkEntityRepository],
})
export class WorkEntityModule {}
