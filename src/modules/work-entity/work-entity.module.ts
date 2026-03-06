import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { WorkEntityType } from '@common/database/models/work-entity-type.model';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { WorkEntityRepository } from './repositories/work-entity.repository';
import { WorkEntityController } from './work-entity.controller';
import { WorkEntityService } from './work-entity.service';
import { DivisionRepository } from '@modules/division/division.repository';
import { DepartmentRepository } from '@modules/department/department.repository';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { WorkEntitiesToOperationPlans } from '@common/database/models/work-entities-to-operation-plans.model';
import { WorkEntityToOperationPlansRepository } from './repositories/work-entity-to-operation-plans-repository';
import { OperationPlanComponentModule } from '@modules/operation-plan-components/operation-plan-component.module';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OperationPlan,
  OperationPlanSchema,
} from '@common/database/schemas/operation-plan.schema';
import { WorkEntityStep } from '@common/database/models/work-entity-step.model';
import { WorkEntityStepRepository } from './repositories/work-entity-step.repository';
import { FileModule } from '@modules/file/file.module';
import { Cluster } from '@common/database/models/cluster.model';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';

@Module({
  imports: [
    SequelizeModule.forFeature([
      WorkEntityType,
      WorkEntity,
      WorkEntitiesToOperationPlans,
      WorkEntityStep,
      Department,
      Division,
      Cluster,
    ]),
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
    ]),
    UserModule,
    OperationPlanComponentModule,
    FileModule,
  ],
  providers: [
    WorkEntityService,
    WorkEntityRepository,
    WorkEntityToOperationPlansRepository,
    WorkEntityStepRepository,
    DivisionRepository,
    DepartmentRepository,
    ClusterRepository,
    OperationPlanRepository,
  ],
  controllers: [WorkEntityController],
  exports: [WorkEntityService, WorkEntityRepository, WorkEntityStepRepository],
})
export class WorkEntityModule {}
