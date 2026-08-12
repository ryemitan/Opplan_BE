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
import { ObjectivesToOperationPlansRepository } from '@modules/objective/repositories/objectives-to-operation-plans.repository';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';
import { OperationPlanComponentModule } from '@modules/operation-plan-components/operation-plan-component.module';
import { ObjectiveEdge } from '@common/database/models/objective-edge.model';
import { ObjectiveDataModule } from './objective-data.module';
import { Cluster } from '@common/database/models/cluster.model';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Objective,
      ObjectiveToDivision,
      ObjectiveToDepartment,
      Division,
      ObjectivesToOperationPlans,
      ObjectiveEdge,
      Cluster,
    ]),
    UserModule,
    DepartmentModule,
    DivisionModule,
    OperationPlanComponentModule,
    ObjectiveDataModule,
    // Supplies ObjectiveTierResolver (AOP-6922). Acyclic: AssessmentLevelModule
    // imports neither ObjectiveModule nor TierModule.
    AssessmentLevelModule,
  ],
  controllers: [ObjectiveController],
  providers: [
    ObjectiveService,
    ObjectiveRepository,
    ObjectivesToOperationPlansRepository,
    ClusterRepository,
  ],
  exports: [ObjectiveService],
})
export class ObjectiveModule {}
